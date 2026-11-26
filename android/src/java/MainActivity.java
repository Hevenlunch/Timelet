package com.shiguang.apple;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.media.MediaScannerConnection;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsAnimation;
import android.view.WindowInsetsController;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONObject;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ENTRY = "https://" + HOST + "/index.html";
    private static final int PICK = 1, CAPTURE = 2, SAVE = 3;
    private static final int CAMERA_PERMISSION = 4, LOCATION_PERMISSION = 5, GALLERY_PERMISSION = 6;
    private static final int PHOTO_LOCATION_PERMISSION = 7;
    private static final String PHOTO_LOCATION = Manifest.permission.ACCESS_MEDIA_LOCATION;
    private static final String CAMERA = Manifest.permission.CAMERA;
    private static final String COARSE = Manifest.permission.ACCESS_COARSE_LOCATION;
    private static final String FINE = Manifest.permission.ACCESS_FINE_LOCATION;
    private static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static final int WRITE = Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private FrameLayout frame;
    private WebView web;
    private PermissionRequest cameraRequest;
    private String locationOrigin;
    private GeolocationPermissions.Callback locationCallback;
    private ValueCallback<Uri[]> picker;
    private boolean pickingPhotos;
    private Uri[] awaitingPhotos;
    private File cameraFile;
    private File returnedCameraFile;
    private Transfer transfer;
    private boolean pageReady;

    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        frame = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 35) {
            getWindow().setDecorFitsSystemWindows(false);
            configureInsets();
        }
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        setContentView(frame);
        frame.requestApplyInsets();
        clearStaleFiles();
        createWebView();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
    }

    private void configureInsets() {
        final int handled = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() |
                WindowInsets.Type.ime();
        class WindowPadding extends WindowInsetsAnimation.Callback {
            private WindowInsets target;
            private boolean animatingKeyboard;
            WindowPadding() { super(DISPATCH_MODE_STOP); }

            private void apply(WindowInsets insets) {
                Insets safe = insets.getInsets(handled);
                if (frame.getPaddingLeft() != safe.left || frame.getPaddingTop() != safe.top ||
                        frame.getPaddingRight() != safe.right || frame.getPaddingBottom() != safe.bottom) {
                    frame.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                }
            }

            WindowInsets update(WindowInsets insets) {
                target = insets;
                if (!animatingKeyboard) apply(insets);
                return new WindowInsets.Builder(insets).setInsets(handled, Insets.NONE).build();
            }

            @Override public void onPrepare(WindowInsetsAnimation animation) {
                if ((animation.getTypeMask() & WindowInsets.Type.ime()) != 0) animatingKeyboard = true;
            }

            @Override public WindowInsets onProgress(WindowInsets insets,
                    java.util.List<WindowInsetsAnimation> animations) {
                if (animatingKeyboard) apply(insets);
                return insets;
            }

            @Override public void onEnd(WindowInsetsAnimation animation) {
                if ((animation.getTypeMask() & WindowInsets.Type.ime()) == 0) return;
                animatingKeyboard = false;
                if (target != null) apply(target);
            }
        }
        WindowPadding padding = new WindowPadding();
        frame.setOnApplyWindowInsetsListener((view, insets) -> padding.update(insets));
        frame.setWindowInsetsAnimationCallback(padding);
    }

    private void createWebView() {
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= 29) settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        web.addJavascriptInterface(new Bridge(), "ShiguangAndroid");
        web.setWebViewClient(new LocalClient());
        web.setWebChromeClient(new PermissionsClient());
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        appearance(systemDark());
        web.loadUrl(ENTRY);
    }

    private boolean systemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) ==
                Configuration.UI_MODE_NIGHT_YES;
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        js("window.shiguangSystemTheme?.()");
    }

    private void appearance(boolean dark) {
        int color = Color.parseColor(dark ? "#141918" : "#FAFBF9");
        frame.setBackgroundColor(color);
        if (web != null) web.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            int appearance = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) controller.setSystemBarsAppearance(dark ? 0 : appearance, appearance);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    private static boolean local(Uri uri) {
        return uri != null && "https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && uri.getPort() == -1;
    }

    private static WebResourceResponse relayWeather(Uri uri, String kind) {
        String query = uri.getEncodedQuery();
        String station = uri.getQueryParameter("station");
        boolean chinaMap = "china-map".equals(kind);
        boolean chinaNow = "china-now".equals(kind);
        byte[] body = new byte[0];
        if (!chinaMap && ((chinaNow && (station == null || !station.matches("[A-Z0-9]{5,8}"))) ||
                (!chinaNow && (query == null || !query.matches("[a-zA-Z0-9.,_%&=+\\-]{1,512}"))))) {
            return new WebResourceResponse("application/json", "UTF-8", 400, "Bad Request",
                    null, new ByteArrayInputStream(body));
        }
        String host = "archive".equals(kind) ? "archive-api.open-meteo.com" : "api.open-meteo.com";
        String endpoint = chinaMap ? "https://weather.cma.cn/api/map/weather/1" :
                chinaNow ? "https://weather.cma.cn/api/now/" + station : "https://" + host + "/v1/" + kind + "?" + query;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(endpoint).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(4500);
            connection.setReadTimeout(4500);
            connection.setRequestProperty("User-Agent", "Shiguang Weather/1.3");
            connection.setRequestProperty("Accept", "application/json");
            if (connection.getResponseCode() == 200) {
                try (InputStream input = connection.getInputStream();
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    int size;
                    while ((size = input.read(buffer)) != -1) {
                        if (output.size() + size > 512 * 1024) throw new IOException("Weather response too large");
                        output.write(buffer, 0, size);
                    }
                    body = output.toByteArray();
                }
            }
        } catch (IOException ignored) {
            // The web layer can try another weather model.
        } finally {
            if (connection != null) connection.disconnect();
        }
        boolean ok = body.length > 0;
        return new WebResourceResponse("application/json", "UTF-8", ok ? 200 : 503,
                ok ? "OK" : "Unavailable", java.util.Collections.singletonMap("Cache-Control", "no-store"),
                new ByteArrayInputStream(body));
    }

    private final class LocalClient extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            return !request.isForMainFrame() || !local(uri) || !"/index.html".equals(uri.getPath());
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!request.isForMainFrame() && "data".equals(uri.getScheme())) return null;
            String path = uri.getPath();
            if (local(uri) && !request.isForMainFrame() && "GET".equals(request.getMethod()) &&
                    path != null && path.matches("/weather-api/(forecast|archive|cma|china-map|china-now)")) {
                return relayWeather(uri, path.substring("/weather-api/".length()));
            }
            if (local(uri) && path != null && path.matches("/[A-Za-z0-9_./-]+") && !path.contains("..")) {
                String mime = mime(path);
                Map<String, String> headers = new HashMap<>();
                headers.put("X-Content-Type-Options", "nosniff");
                headers.put("Referrer-Policy", "no-referrer");
                if ("/index.html".equals(path)) {
                    headers.put("Content-Security-Policy", "default-src 'none'; " +
                            "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
                            "img-src 'self' blob: data:; media-src blob:; worker-src 'self'; " +
                            "connect-src 'self' data:; " +
                            "manifest-src 'self'; base-uri 'none'; form-action 'none'");
                    headers.put("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
                } else if ("/recognition-worker.js".equals(path)) {
                    headers.put("Content-Security-Policy",
                            "default-src 'none'; script-src 'self' 'unsafe-eval'; connect-src 'self'");
                }
                try {
                    String encoding = mime.startsWith("text/") || mime.equals("application/manifest+json") ? "UTF-8" : null;
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                            getAssets().open("web" + path));
                } catch (IOException ignored) { }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    null, new ByteArrayInputStream(new byte[0]));
        }

        @Override public void onPageFinished(WebView view, String url) {
            pageReady = true;
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            endPicker(null);
            clearTransfer();
            pageReady = false;
            frame.removeView(view);
            view.destroy();
            web = null;
            Toast.makeText(MainActivity.this, "拾光已重新打开，已保存的记录会保留", Toast.LENGTH_SHORT).show();
            createWebView();
            return true;
        }
    }

    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "mjs":
            case "js": return "text/javascript";
            case "webmanifest": return "application/manifest+json";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "svg": return "image/svg+xml";
            case "txt": return "text/plain";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean locationGranted() {
        return granted(COARSE) || granted(FINE);
    }

    private final class PermissionsClient extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest request) {
            String[] resources = request.getResources();
            if (!local(request.getOrigin()) || resources.length != 1 ||
                    !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]) || cameraRequest != null) {
                request.deny();
            } else if (granted(CAMERA)) {
                request.grant(resources);
            } else {
                cameraRequest = request;
                requestPermissions(new String[] {CAMERA}, CAMERA_PERMISSION);
            }
        }

        @Override public void onPermissionRequestCanceled(PermissionRequest request) {
            if (cameraRequest == request) cameraRequest = null;
        }

        @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (!local(Uri.parse(origin)) || locationCallback != null) {
                callback.invoke(origin, false, false);
            } else if (locationGranted()) {
                callback.invoke(origin, true, false);
            } else {
                locationOrigin = origin;
                locationCallback = callback;
                requestPermissions(new String[] {FINE, COARSE}, LOCATION_PERMISSION);
            }
        }

        @Override public void onGeolocationPermissionsHidePrompt() {
            locationCallback = null;
            locationOrigin = null;
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picker != null) { callback.onReceiveValue(null); return true; }
            picker = callback;
            try {
                if (params.isCaptureEnabled()) {
                    if (!granted(CAMERA)) {
                        endPicker(null);
                        js("window.shiguangCameraCancelled?.()");
                        return true;
                    }
                    releaseReturnedCameraFile();
                    cameraFile = AppFiles.create(MainActivity.this);
                    Uri uri = AppFiles.uri(cameraFile, "拾光拍照.jpg");
                    Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                            .putExtra(MediaStore.EXTRA_OUTPUT, uri).addFlags(READ | WRITE);
                    intent.setClipData(ClipData.newRawUri("拾光拍照", uri));
                    startActivityForResult(intent, CAPTURE);
                } else {
                    boolean images = false;
                    for (String type : params.getAcceptTypes()) if (type.startsWith("image/")) images = true;
                    pickingPhotos = images;
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(images ? "image/*" : "*/*");
                    if (images && params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    }
                    startActivityForResult(intent, PICK);
                }
            } catch (RuntimeException | IOException error) {
                if (cameraFile != null) cameraFile.delete();
                cameraFile = null;
                endPicker(null);
                if (params.isCaptureEnabled()) js("window.shiguangCameraCancelled?.()");
                Toast.makeText(MainActivity.this, "无法打开相机或文件选择器，可从相册重试", Toast.LENGTH_SHORT).show();
            }
            return true;
        }
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request == CAMERA_PERMISSION && cameraRequest != null) {
            PermissionRequest waiting = cameraRequest;
            cameraRequest = null;
            if (granted(CAMERA)) waiting.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else waiting.deny();
        }
        if (request == PHOTO_LOCATION_PERMISSION) {
            Uri[] selected = awaitingPhotos;
            awaitingPhotos = null;
            endPhotoPicker(selected);
        }
        if (request == GALLERY_PERMISSION) {
            Transfer file = currentTransfer();
            if (file != null) {
                if (granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) saveLegacyGallery(file);
                else {
                    Toast.makeText(this, "相册写入权限未授权，请手动选择原片保存位置", Toast.LENGTH_LONG).show();
                    chooseDestination(file);
                }
            }
        }
        if (request == LOCATION_PERMISSION && locationCallback != null) {
            GeolocationPermissions.Callback waiting = locationCallback;
            String origin = locationOrigin;
            locationCallback = null;
            locationOrigin = null;
            waiting.invoke(origin, locationGranted(), false);
        }
    }

    private void endPicker(Uri[] result) {
        ValueCallback<Uri[]> callback = picker;
        picker = null;
        pickingPhotos = false;
        if (callback != null) callback.onReceiveValue(result);
    }

    private Uri[] selectedFiles(Intent data) {
        if (data == null) return null;
        ClipData selected = data.getClipData();
        java.util.ArrayList<Uri> safe = new java.util.ArrayList<>();
        int count = selected == null ? 1 : Math.min(selected.getItemCount(), 13);
        for (int i = 0; i < count; i++) {
            Uri uri = selected == null ? data.getData() : selected.getItemAt(i).getUri();
            if (uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null &&
                    !(getPackageName() + ".files").equals(uri.getAuthority())) {
                safe.add(uri);
            }
        }
        return safe.isEmpty() ? null : safe.toArray(new Uri[0]);
    }

    private static boolean mediaProvider(Uri uri) {
        return "media".equals(uri.getAuthority()) ||
                "com.android.providers.media.documents".equals(uri.getAuthority());
    }

    private void endPhotoPicker(Uri[] selected) {
        if (selected == null || !pickingPhotos || Build.VERSION.SDK_INT < 29 || !granted(PHOTO_LOCATION)) {
            endPicker(selected);
            return;
        }
        new Thread(() -> {
            for (int i = 0; i < selected.length; i++) {
                Uri document = selected[i];
                if (!mediaProvider(document)) continue;
                try {
                    Uri media = "media".equals(document.getAuthority()) ? document :
                            MediaStore.getMediaUri(this, document);
                    if (media == null) continue;
                    Uri original = MediaStore.setRequireOriginal(media);
                    try (android.content.res.AssetFileDescriptor file =
                            getContentResolver().openAssetFileDescriptor(original, "r")) {
                        if (file != null) selected[i] = original;
                    }
                } catch (IOException | RuntimeException ignored) {
                    // The provider may only grant the selected document URI.
                }
            }
            runOnUiThread(() -> endPicker(selected));
        }, "ShiguangPhotoLocation").start();
    }

    private void handlePick(Uri[] selected) {
        if (selected != null && pickingPhotos && Build.VERSION.SDK_INT >= 29 && !granted(PHOTO_LOCATION) &&
                !getPreferences(MODE_PRIVATE).getBoolean("photo-location-requested", false)) {
            for (Uri uri : selected) {
                if (!mediaProvider(uri)) continue;
                getPreferences(MODE_PRIVATE).edit().putBoolean("photo-location-requested", true).apply();
                awaitingPhotos = selected;
                requestPermissions(new String[] {PHOTO_LOCATION}, PHOTO_LOCATION_PERMISSION);
                return;
            }
        }
        endPhotoPicker(selected);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK) handlePick(result == RESULT_OK ? selectedFiles(data) : null);
        if (request == CAPTURE) {
            File file = cameraFile;
            cameraFile = null;
            if (file != null) revokeUriPermission(AppFiles.uri(file, "拾光拍照.jpg"), READ | WRITE);
            if (result == RESULT_OK && file != null && file.length() > 0) {
                returnedCameraFile = file;
                endPicker(new Uri[] {AppFiles.uri(file, "拾光拍照.jpg")});
            } else {
                if (file != null) file.delete();
                endPicker(null);
                js("window.shiguangCameraCancelled?.()");
            }
        }
        if (request == SAVE) {
            Transfer file = currentTransfer();
            if (file == null) return;
            Uri destination = data == null ? null : data.getData();
            if (result != RESULT_OK || destination == null) finishTransfer(file, "cancelled");
            else new Thread(() -> copyTo(file, destination, false), "ShiguangSave").start();
        }
    }

    private static final class Transfer {
        final String name, mime;
        final File file;
        OutputStream stream;
        Transfer(String name, String mime, File file) throws IOException {
            this.name = name;
            this.mime = mime;
            this.file = file;
            stream = new BufferedOutputStream(new FileOutputStream(file));
        }
    }

    private final class Bridge {
        @JavascriptInterface public boolean weatherRelay() { return true; }
        @JavascriptInterface public void openPlantGuide() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.iplant.cn/hbl"))); }
                catch (RuntimeException ignored) { }
            });
        }
        @JavascriptInterface public void background() { runOnUiThread(() -> moveTaskToBack(true)); }
        @JavascriptInterface public void appearance(boolean dark) { runOnUiThread(() -> MainActivity.this.appearance(dark)); }
        @JavascriptInterface public boolean isDarkMode() { return systemDark(); }
        @JavascriptInterface public boolean permission(String type) {
            if ("camera".equals(type)) return granted(CAMERA);
            return "geolocation".equals(type) && locationGranted();
        }
        @JavascriptInterface public void openSettings() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", getPackageName(), null))); }
                catch (RuntimeException error) {
                    Toast.makeText(MainActivity.this, "请在系统设置中打开拾光的应用权限", Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public boolean beginFile(String name, String mime) {
            return beginTransfer(name, mime);
        }
        @JavascriptInterface public boolean writeFile(String chunk) { return appendTransfer(chunk); }
        @JavascriptInterface public void finishFile(boolean share, boolean captured) {
            runOnUiThread(() -> publishTransfer(share, captured));
        }
        @JavascriptInterface public void releaseCaptureFile() { runOnUiThread(() -> releaseReturnedCameraFile()); }
        @JavascriptInterface public void cancelFile() {
            synchronized (MainActivity.this) {
                if (transfer != null && transfer.stream != null) clearTransfer();
            }
        }
    }

    private synchronized Transfer currentTransfer() { return transfer; }

    private synchronized boolean beginTransfer(String name, String mime) {
        if (isDestroyed() || transfer != null || name == null || mime == null ||
                !(mime.matches("image/[a-zA-Z0-9.+-]+") || "application/json".equals(mime))) return false;
        File file = null;
        try {
            String safe = name.replaceAll("[\\p{Cntrl}/\\\\:*?\"<>|]", "_").trim();
            if (safe.isEmpty() || safe.length() > 200) return false;
            file = AppFiles.create(this);
            transfer = new Transfer(safe, mime, file);
            return true;
        } catch (IOException error) {
            if (file != null) file.delete();
            return false;
        }
    }

    private synchronized boolean appendTransfer(String chunk) {
        if (transfer == null || transfer.stream == null || chunk == null || chunk.length() > 32768) return false;
        try {
            transfer.stream.write(Base64.decode(chunk, Base64.NO_WRAP));
            return true;
        } catch (IOException | IllegalArgumentException error) {
            clearTransfer();
            return false;
        }
    }

    private void publishTransfer(boolean share, boolean captured) {
        Transfer file = currentTransfer();
        if (file == null) { js("window.shiguangFileResult?.('failed')"); return; }
        try {
            synchronized (this) {
                if (file.stream == null) return;
                file.stream.close();
                file.stream = null;
            }
            if (share) {
                Uri uri = AppFiles.uri(file.file, file.name);
                Intent intent = new Intent(Intent.ACTION_SEND).setType(file.mime)
                        .putExtra(Intent.EXTRA_STREAM, uri).addFlags(READ);
                intent.setClipData(ClipData.newRawUri(file.name, uri));
                startActivity(Intent.createChooser(intent, "分享照片"));
                synchronized (this) { if (transfer == file) transfer = null; }
                js("window.shiguangFileResult?.('ok')");
            } else if (file.mime.startsWith("image/") && Build.VERSION.SDK_INT >= 29) {
                new Thread(() -> saveImage(file), "ShiguangGallery").start();
            } else if (captured && file.mime.startsWith("image/")) {
                if (granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) saveLegacyGallery(file);
                else requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, GALLERY_PERMISSION);
            } else {
                chooseDestination(file);
            }
        } catch (IOException | RuntimeException error) {
            finishTransfer(file, "failed");
        }
    }

    private void chooseDestination(Transfer file) {
        try {
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(file.mime).putExtra(Intent.EXTRA_TITLE, file.name);
            startActivityForResult(intent, SAVE);
        } catch (RuntimeException error) {
            finishTransfer(file, "failed");
        }
    }

    private void saveLegacyGallery(Transfer file) {
        new Thread(() -> {
            File destination = null;
            try {
                File directory = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "拾光");
                if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot open gallery");
                File candidate = new File(directory, file.name);
                if (!candidate.createNewFile()) throw new IOException("Photo already exists");
                destination = candidate;
                Files.copy(file.file.toPath(), destination.toPath(), StandardCopyOption.REPLACE_EXISTING);
                MediaScannerConnection.scanFile(this, new String[] {destination.getAbsolutePath()}, new String[] {file.mime}, null);
                finishTransfer(file, "ok");
            } catch (IOException | RuntimeException error) {
                if (destination != null) destination.delete();
                finishTransfer(file, "failed");
            }
        }, "ShiguangLegacyGallery").start();
    }

    private void releaseReturnedCameraFile() {
        if (returnedCameraFile != null) returnedCameraFile.delete();
        returnedCameraFile = null;
    }

    private void saveImage(Transfer file) {
        ContentValues metadata = new ContentValues();
        metadata.put(MediaStore.Images.Media.DISPLAY_NAME, file.name);
        metadata.put(MediaStore.Images.Media.MIME_TYPE, file.mime);
        metadata.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/拾光");
        metadata.put(MediaStore.Images.Media.IS_PENDING, 1);
        try {
            Uri destination = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, metadata);
            copyTo(file, destination, true);
        } catch (RuntimeException error) {
            finishTransfer(file, "failed");
        }
    }

    private void copyTo(Transfer file, Uri destination, boolean media) {
        try {
            if (destination == null) throw new IOException("No destination");
            try (InputStream input = Files.newInputStream(file.file.toPath());
                 OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
                if (output == null) throw new IOException("No output stream");
                byte[] buffer = new byte[65536];
                int read;
                while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            }
            if (media) {
                ContentValues complete = new ContentValues();
                complete.put(MediaStore.Images.Media.IS_PENDING, 0);
                if (getContentResolver().update(destination, complete, null, null) < 1) throw new IOException("Image was not published");
            }
            finishTransfer(file, "ok");
        } catch (IOException | RuntimeException error) {
            if (destination != null) {
                try { getContentResolver().delete(destination, null, null); }
                catch (RuntimeException ignored) { }
            }
            finishTransfer(file, "failed");
        }
    }

    private void finishTransfer(Transfer file, String status) {
        synchronized (this) {
            if (transfer != file) return;
            clearTransfer();
        }
        runOnUiThread(() -> js("window.shiguangFileResult?.(" + JSONObject.quote(status) + ")"));
    }

    private synchronized void clearTransfer() {
        if (transfer == null) return;
        try { if (transfer.stream != null) transfer.stream.close(); }
        catch (IOException ignored) { }
        transfer.file.delete();
        transfer = null;
    }

    private void clearStaleFiles() {
        File[] files = AppFiles.directory(this).listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - 24L * 60 * 60 * 1000;
        for (File file : files) if (file.isFile() && file.lastModified() < cutoff) file.delete();
    }

    private void js(String script) {
        if (web != null) web.evaluateJavascript(script, null);
    }

    private void navigateBack() {
        if (pageReady) js("if (window.shiguangBack) window.shiguangBack();");
        else moveTaskToBack(true);
    }

    @Override public void onBackPressed() { navigateBack(); }

    @Override protected void onStart() {
        super.onStart();
        js("window.shiguangVisibility?.(true)");
    }

    @Override protected void onStop() {
        js("window.shiguangVisibility?.(false)");
        super.onStop();
    }

    @Override protected void onDestroy() {
        endPicker(null);
        releaseReturnedCameraFile();
        clearTransfer();
        if (web != null) {
            frame.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
