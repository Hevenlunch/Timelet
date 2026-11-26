param([string]$SdkRoot = '', [string]$JdkRoot = '')
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
$source = Join-Path $PSScriptRoot 'src'
if (!$SdkRoot) {
    $portable = Join-Path (Split-Path $project -Parent) '旅行地图/android-test/tools'
    $SdkRoot = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT }
        elseif ($env:ANDROID_HOME) { $env:ANDROID_HOME }
        elseif (Test-Path -LiteralPath $portable) { $portable }
        else { Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
}
$SdkRoot = (Resolve-Path -LiteralPath $SdkRoot).Path
if (!$JdkRoot) {
    $portableJdk = Get-ChildItem -LiteralPath (Join-Path $SdkRoot 'jdk') -Directory -ErrorAction SilentlyContinue |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'bin/javac.exe') } | Select-Object -First 1
    $JdkRoot = if ($portableJdk) { $portableJdk.FullName } else { $env:JAVA_HOME }
}
if (!$JdkRoot) {
    $compiler = Get-Command javac.exe -ErrorAction SilentlyContinue
    if ($compiler) { $JdkRoot = Split-Path (Split-Path $compiler.Source -Parent) -Parent }
}
$buildTools = Get-ChildItem -LiteralPath (Join-Path $SdkRoot 'build-tools') -Directory |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'aapt2.exe') } |
    Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
$platform = Join-Path $SdkRoot 'platforms/android-35/android.jar'
if (!(Test-Path -LiteralPath $platform)) { $platform = Join-Path $SdkRoot 'platform/android-35/android.jar' }
if (!$JdkRoot -or !$buildTools -or !(Test-Path -LiteralPath $platform)) {
    throw 'Android SDK Platform 35, Android Build Tools and a JDK (17+) are required.'
}
$java = Join-Path $JdkRoot 'bin/java.exe'
$javac = Join-Path $JdkRoot 'bin/javac.exe'
$jar = Join-Path $JdkRoot 'bin/jar.exe'
$keytool = Join-Path $JdkRoot 'bin/keytool.exe'
$aapt2 = Join-Path $buildTools 'aapt2.exe'
$zipalign = Join-Path $buildTools 'zipalign.exe'
$d8 = Join-Path $buildTools 'lib/d8.jar'
$apksigner = Join-Path $buildTools 'lib/apksigner.jar'

function Invoke-BuildTool([string]$tool, [string[]]$arguments) {
    & $tool @arguments
    if ($LASTEXITCODE -ne 0) { throw "$tool failed ($LASTEXITCODE)" }
}

$manifest = [xml][IO.File]::ReadAllText((Join-Path $source 'AndroidManifest.xml'))
$namespace = 'http://schemas.android.com/apk/res/android'
$package = $manifest.DocumentElement.GetAttribute('package')
$version = $manifest.DocumentElement.GetAttribute('versionName', $namespace)
$code = $manifest.DocumentElement.GetAttribute('versionCode', $namespace)
$minSdk = $manifest.manifest.'uses-sdk'.GetAttribute('minSdkVersion', $namespace)
$workRoot = [IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot 'work'))
if ($workRoot.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Work directory must be project-local.' }
$work = Join-Path $workRoot.FullName ([Guid]::NewGuid().ToString('N'))
$signing = Join-Path $PSScriptRoot 'signing'
$output = Join-Path $PSScriptRoot 'output'
$assetRoot = Join-Path $work 'assets'
$web = Join-Path $assetRoot 'web'
$pushed = $false

try {
    foreach ($dir in @($web, "$work/classes", "$work/dex", "$work/generated", "$work/res/drawable-nodpi", $signing, $output)) {
        [IO.Directory]::CreateDirectory($dir) | Out-Null
    }
    $entryFiles = @('index.html','style.css','app.mjs','android-platform.mjs','calendar.mjs','data.mjs','flow-views.mjs',
        'icons.mjs','media.mjs','places.mjs','ui-controls.mjs','recognize.mjs','recognition-worker.js','photo-worker.js','views.mjs','manifest.webmanifest','assets','vendor')
    foreach ($entry in $entryFiles) {
        Copy-Item -LiteralPath (Join-Path $project "web/$entry") -Destination $web -Recurse
    }
    Copy-Item -LiteralPath "$source/AndroidManifest.xml" -Destination $work
    Get-ChildItem -LiteralPath "$source/res" -Directory | Copy-Item -Destination "$work/res" -Recurse
    Copy-Item -LiteralPath "$project/web/assets/icon.png" -Destination "$work/res/drawable-nodpi/app_icon.png"
    Copy-Item -LiteralPath $platform -Destination "$work/android.jar"
    Push-Location -LiteralPath $work
    $pushed = $true

    Invoke-BuildTool $aapt2 @('compile','--dir','res','-o','resources.zip')
    Invoke-BuildTool $aapt2 @('link','-o','unsigned.apk','--manifest','AndroidManifest.xml','-I','android.jar',
        '-R','resources.zip','--auto-add-overlay','--java','generated')
    $files = @(Get-ChildItem -LiteralPath @("$source/java","$work/generated") -Filter '*.java' -Recurse -File |
        Select-Object -ExpandProperty FullName)
    Invoke-BuildTool $javac (@('-encoding','UTF-8','--release','8','-classpath','android.jar','-d','classes') + $files)
    Invoke-BuildTool $jar @('cf','classes.jar','-C','classes','.')
    Invoke-BuildTool $java @('-cp',$d8,'com.android.tools.r8.D8','--min-api',$minSdk,'--lib','android.jar','--output','dex','classes.jar')
    Invoke-BuildTool $jar @('uf','unsigned.apk','assets','-C','dex','classes.dex')
    Invoke-BuildTool $zipalign @('-f','4','unsigned.apk','aligned.apk')

    $key = Join-Path $signing 'shiguang-apple.p12'
    $password = Join-Path $signing 'password.txt'
    if ((Test-Path -LiteralPath $key) -ne (Test-Path -LiteralPath $password)) {
        throw 'Restore both files of the existing signing identity before rebuilding.'
    }
    if (Test-Path -LiteralPath $key) {
        $env:SHIGUANG_APPLE_KEY_PASSWORD = [IO.File]::ReadAllText($password).Trim()
    } else {
        $env:SHIGUANG_APPLE_KEY_PASSWORD = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
        Invoke-BuildTool $keytool @('-genkeypair','-storetype','PKCS12','-keystore','new-key.p12','-alias','shiguang-apple',
            '-storepass:env','SHIGUANG_APPLE_KEY_PASSWORD','-keypass:env','SHIGUANG_APPLE_KEY_PASSWORD',
            '-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Shiguang Apple')
        [IO.File]::WriteAllText("$work/new-password.txt", $env:SHIGUANG_APPLE_KEY_PASSWORD)
        [IO.File]::Move("$work/new-key.p12", $key)
        [IO.File]::Move("$work/new-password.txt", $password)
    }
    Invoke-BuildTool $java @('-jar',$apksigner,'sign','--ks',$key,'--ks-key-alias','shiguang-apple',
        '--ks-pass','env:SHIGUANG_APPLE_KEY_PASSWORD','--key-pass','env:SHIGUANG_APPLE_KEY_PASSWORD',
        '--v2-signing-enabled','true','--v3-signing-enabled','true','--v4-signing-enabled','false',
        '--out','signed.apk','aligned.apk')
    Invoke-BuildTool $java @('-jar',$apksigner,'verify','--verbose','--print-certs','signed.apk')
    Invoke-BuildTool $zipalign @('-c','4','signed.apk')
    $badging = Invoke-BuildTool $aapt2 @('dump','badging','signed.apk')
    $badging
    if ($badging[0] -notlike "package: name='$package' versionCode='$code' versionName='$version'*") {
        throw 'Packaged identity differs from manifest.'
    }

    $archive = [IO.Compression.ZipFile]::OpenRead("$work/signed.apk")
    try {
        $files = @(Get-ChildItem -LiteralPath $assetRoot -Recurse -File)
        $entries = @($archive.Entries | Where-Object { $_.FullName.StartsWith('assets/') -and $_.Name })
        if ($entries.Count -ne $files.Count) { throw 'Packaged asset count differs from source.' }
        foreach ($file in $files) {
            $name = 'assets/' + [IO.Path]::GetRelativePath($assetRoot,$file.FullName).Replace('\','/')
            $entry = $archive.GetEntry($name)
            if (!$entry) { throw "Missing APK asset: $name" }
            $stream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
            finally { $stream.Dispose() }
            if ($hash -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
                throw "APK asset differs from source: $name"
            }
        }
        foreach ($name in @('AndroidManifest.xml','resources.arsc','classes.dex')) {
            if (!$archive.GetEntry($name)) { throw "Missing APK entry: $name" }
        }
        Write-Host "Verified $($files.Count) packaged assets."
    } finally { $archive.Dispose() }

    $apk = Join-Path $output "$version.apk"
    Copy-Item -LiteralPath "$work/signed.apk" -Destination $apk -Force
    Get-FileHash -LiteralPath $apk -Algorithm SHA256 | Format-List Hash,Path
} finally {
    if ($pushed) { Pop-Location }
    Remove-Item Env:SHIGUANG_APPLE_KEY_PASSWORD -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $work) {
        $folder = Get-Item -LiteralPath $work
        if ($folder.PSIsContainer -and $folder.Parent.FullName -eq $workRoot.FullName -and
                !($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            Remove-Item -LiteralPath $folder.FullName -Recurse -Force
        }
    }
}
