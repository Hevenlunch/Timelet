# 拾光appleV1.3.1

安卓安装包位于 output/拾光appleV1.3.1.apk。支持 Android 9 及以上，建议使用更新过的 Android System WebView。应用以项目根目录的 Apple 风格网页为界面。

在 PowerShell 7 中运行 `pwsh -File android/build.ps1`。构建使用 JDK 17、Android SDK Platform 35 和 Android Build Tools，可用 `-SdkRoot` 和 `-JdkRoot` 指定目录。应用 ID 是 `com.shiguang.apple`，本版 versionCode 为 5。后续覆盖升级需保留 signing 目录下的原签名文件及密码，并增加 versionCode。

相机和前台定位按需授权。相册和备份通过 Android 系统选择器操作。Android 10 及以上将保存的图片写入系统相册的「拾光」目录。安卓快门默认在拾光内拍照，可点选对焦位置、调整曝光，暗片会在后台提亮暗部。照片先进入记录流程，再并行写入系统相册。系统相机也可手动打开。保存记录时，拾光保存同一原片及用于列表显示的缩略图。前置取景使用镜像，支持的镜头会提供变焦滑杆，拍摄页也可以打开系统相机。导入照片时会读取原图中的 EXIF 时间与 GPS，部分 Android 10 以上设备会要求授予照片位置信息权限。Android 9 拍照时需授权写入相册，拒绝后可以通过系统文件选择器手动保存原片。照片、识别模型和数据存储均可离线使用，天气查询需要联网，回忆提醒在打开拾光时显示。

