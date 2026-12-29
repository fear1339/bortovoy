package ru.garage.log;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import org.json.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://garage.invalid/";
    private static final String APP_PAGE = ORIGIN+"index.html";
    private static final String RELEASE_PAGE = "https://github.com/fear1339/bortovoy/releases/latest";
    private static final String RELEASE_API = "https://api.github.com/repos/fear1339/bortovoy/releases/latest";
    private static final int PICK_PHOTOS = 10, SAVE_PHOTO = 11;
    private static final int PHOTO_LIMIT = 9*1024*1024;
    private static final String JPEG_PREFIX = "data:image/jpeg;base64,";
    private static final Object PHOTO_LOCK = new Object();
    private WebView web;
    private CarVision vision;
    private CloudEdit cloud;
    private ValueCallback<Uri[]> pending;
    private boolean pickMultiple;
    private final AtomicReference<byte[]> export = new AtomicReference<>();
    private static final Set<String> LINKS = new HashSet<>(Arrays.asList(
        "market.yandex.ru","www.ozon.ru","www.avito.ru","yandex.ru","forums.drom.ru","www.drive2.ru"));

    // This bridge only accesses one private snapshot. WebView calls it on its own
    // bridge thread, and JS waits until the data is synced and atomically published.
    private static final class GarageStore {
        private static final int MAX_BYTES = 8*1024*1024;
        private static final Object LOCK = new Object();
        private final File file, pending;
        private String loaded;

        GarageStore(File dir) {
            file = new File(dir,"garage.json");
            pending = new File(dir,"garage.pending");
        }

        private String snapshot() throws IOException {
            if (Files.notExists(file.toPath())) return "";
            long size = Files.size(file.toPath());
            if (size<=0 || size>MAX_BYTES) throw new IOException();
            return StandardCharsets.UTF_8.newDecoder().decode(
                ByteBuffer.wrap(Files.readAllBytes(file.toPath()))).toString();
        }

        // Empty means no native snapshot yet. Null means unreadable, never migrate over it.
        @JavascriptInterface public String read() {
            synchronized (LOCK) {
                try { loaded = snapshot(); }
                catch (IOException | RuntimeException e) { loaded = null; }
                return loaded;
            }
        }

        @JavascriptInterface public boolean commit(String value) {
            synchronized (LOCK) {
                try {
                    if (value==null || value.length()>MAX_BYTES || loaded==null
                            || !loaded.equals(snapshot())) return false;
                    byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
                    if (bytes.length>MAX_BYTES) return false;
                    JSONObject garage = new JSONObject(value);
                    if (garage.optInt("version")!=2 || garage.getJSONObject("profiles")
                            .optJSONObject(garage.getString("active"))==null) return false;
                    try (FileOutputStream stream = new FileOutputStream(pending)) {
                        stream.write(bytes);
                        stream.getFD().sync();
                    }
                    Files.move(pending.toPath(),file.toPath(),StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
                    loaded = value;
                    return true;
                } catch (IOException | JSONException | RuntimeException e) {
                    return false;
                }
            }
        }
    }

    // Keep the large per-angle files independent of the service journal. Neither
    // the containing directory nor a file name can be supplied by the page.
    private final class PhotoStore {
        private File slotFile(String profile, String slot) {
            if (profile==null || !profile.matches("polo|kia|legacy") ||
                    slot==null || !slot.matches("front|front3|side|back3|rear|extra"))
                throw new IllegalArgumentException();
            return new File(getNoBackupFilesDir(),"photo-"+profile+"-"+slot+".json");
        }

        @JavascriptInterface public boolean has(String profile, String slot) {
            try { return !Files.notExists(slotFile(profile,slot).toPath()); }
            catch (RuntimeException e) { return false; }
        }

        @JavascriptInterface public String read(String profile, String slot) {
            synchronized (PHOTO_LOCK) {
                try {
                    File file=slotFile(profile,slot);
                    if (Files.notExists(file.toPath())) return "";
                    long size=Files.size(file.toPath());
                    if (size<=0 || size>PHOTO_LIMIT) return null;
                    return StandardCharsets.UTF_8.newDecoder().decode(
                        ByteBuffer.wrap(Files.readAllBytes(file.toPath()))).toString();
                } catch (IOException | RuntimeException e) { return null; }
            }
        }

        @JavascriptInterface public boolean commit(String profile, String slot, String json) {
            synchronized (PHOTO_LOCK) {
                try {
                    File file=slotFile(profile,slot);
                    if (json==null || json.length()>PHOTO_LIMIT) return false;
                    byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
                    if (bytes.length>PHOTO_LIMIT) return false;
                    JSONObject view=new JSONObject(json);
                    if (view.optInt("version")!=1 || view.optJSONArray("layers")==null ||
                            !view.optString("image").startsWith(JPEG_PREFIX+"/9j")) return false;
                    File temp=new File(file.getParentFile(),file.getName()+".pending");
                    try {
                        try (FileOutputStream stream=new FileOutputStream(temp)) {
                            stream.write(bytes);
                            stream.getFD().sync();
                        }
                        Files.move(temp.toPath(),file.toPath(),StandardCopyOption.ATOMIC_MOVE,
                            StandardCopyOption.REPLACE_EXISTING);
                    } finally {
                        Files.deleteIfExists(temp.toPath());
                    }
                    return true;
                } catch (IOException | JSONException | RuntimeException e) { return false; }
            }
        }

        @JavascriptInterface public boolean remove(String profile, String slot) {
            synchronized (PHOTO_LOCK) {
                try {
                    File file=slotFile(profile,slot);
                    Files.deleteIfExists(new File(file.getParentFile(),file.getName()+".pending").toPath());
                    Files.deleteIfExists(file.toPath());
                    return true;
                } catch (IOException | RuntimeException e) { return false; }
            }
        }

        // The WebView bridge thread must return before Android can open the picker.
        // True acknowledges a queued request. The final result is shown after writing.
        @JavascriptInterface public boolean exportJpeg(String dataUrl) {
            if (dataUrl==null || dataUrl.length()>PHOTO_LIMIT ||
                    !dataUrl.startsWith(JPEG_PREFIX) || export.get()!=null) return false;
            byte[] jpeg;
            try {
                jpeg=android.util.Base64.decode(dataUrl.substring(JPEG_PREFIX.length()),android.util.Base64.NO_WRAP);
            } catch (IllegalArgumentException e) { return false; }
            int n=jpeg.length;
            if (n<4 || jpeg[0]!=(byte)0xff || jpeg[1]!=(byte)0xd8 ||
                    jpeg[n-2]!=(byte)0xff || jpeg[n-1]!=(byte)0xd9 ||
                    !export.compareAndSet(null,jpeg)) return false;
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) { export.set(null); return; }
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("image/jpeg")
                        .putExtra(Intent.EXTRA_TITLE,"Bortovoy-"+System.currentTimeMillis()+".jpg"), SAVE_PHOTO);
                } catch (ActivityNotFoundException | SecurityException e) {
                    export.set(null);
                    notice("Не удалось открыть выбор места для сохранения");
                }
            });
            return true;
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff101415);
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.addView(web);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) {
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
            getWindow().setDecorFitsSystemWindows(false);
            frame.requestApplyInsets();
        }
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // Only the bundled index may be a top-level document. Its CSP disallows frames.
        web.addJavascriptInterface(new GarageStore(getNoBackupFilesDir()),"GarageStore");
        web.addJavascriptInterface(new PhotoStore(),"PhotoStore");
        vision = new CarVision(web);
        web.addJavascriptInterface(vision,"CarVision");
        cloud = new CloudEdit(this,web);
        web.addJavascriptInterface(cloud,"CloudEdit");
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView w, String url, android.graphics.Bitmap icon) {
                if (!APP_PAGE.equals(url)) {
                    w.removeJavascriptInterface("GarageStore");
                    w.removeJavascriptInterface("PhotoStore");
                    w.removeJavascriptInterface("CarVision");
                    w.removeJavascriptInterface("CloudEdit");
                    cloud.close();
                    w.stopLoading();
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (r.isForMainFrame() && r.hasGesture() && "https".equals(u.getScheme())
                        && (LINKS.contains(u.getEncodedAuthority()) || RELEASE_PAGE.equals(u.toString()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW,u)); }
                    catch (ActivityNotFoundException e) { notice("Установите браузер"); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                String url = r.getUrl().toString();
                try {
                    if (url.startsWith(ORIGIN) && (!r.isForMainFrame() || APP_PAGE.equals(url))) {
                        String path = url.substring(ORIGIN.length());
                        if (path.matches("vin/[A-HJ-NPR-Z0-9]{17}"))
                            return decode(path.substring(4));
                        if ("release".equals(path) && "GET".equals(r.getMethod())) return release();
                        if (path.matches("index\\.html|(app|updates|three\\.min|models|cabin|viewer|editor|part-art|autofit|body|cloud)\\.js|(style|updates|editor)\\.css"
                                + "|(garage|parts|rs-body|(polo|kia)(-(stock|gt|rs|cabin))?)\\.png|(polo|kia)\\.jpg")) {
                            String mime = path.endsWith("jpg") ? "image/jpeg" : path.endsWith("png") ? "image/png" :
                                path.endsWith("js") ? "application/javascript" :
                                path.endsWith("css") ? "text/css" : "text/html";
                            return new WebResourceResponse(mime,"UTF-8",getAssets().open(path));
                        }
                    }
                } catch (IOException ignored) {}
                return new WebResourceResponse("text/plain","UTF-8",503,"Unavailable",null,
                    new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (pending != null) {
                    callback.onReceiveValue(null);
                    return true;
                }
                pending = callback;
                pickMultiple = params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,pickMultiple),PICK_PHOTOS);
                } catch (ActivityNotFoundException | SecurityException e) {
                    pending = null;
                    callback.onReceiveValue(null);
                    notice("Нет приложения для выбора фото");
                }
                return true;
            }
        });
        web.loadUrl(APP_PAGE);
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    }

    private WebResourceResponse decode(String vin) throws IOException {
        return fetchJson(new URL("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/"+vin+"?format=json"),false);
    }

    private WebResourceResponse release() throws IOException {
        return fetchJson(new URL(RELEASE_API),true);
    }

    private WebResourceResponse fetchJson(URL url, boolean isRelease) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(10000);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        if (isRelease) {
            conn.setRequestProperty("Accept","application/vnd.github+json");
            conn.setRequestProperty("User-Agent","Bortovoy-Android");
        }
        try {
            int status=conn.getResponseCode();
            if (isRelease && (status==403 || status==429 || status==404))
                return new WebResourceResponse("text/plain","UTF-8",status,"Release unavailable",
                    Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(new byte[0]));
            if (status!=200) throw new IOException();
            try (InputStream input=conn.getInputStream(); ByteArrayOutputStream data=new ByteArrayOutputStream()) {
                byte[] buffer=new byte[4096];
                int n;
                while ((n=input.read(buffer))!=-1) {
                    if (data.size()+n>524288) throw new IOException();
                    data.write(buffer,0,n);
                }
                byte[] json=isRelease?releaseInfo(data.toByteArray()):data.toByteArray();
                return new WebResourceResponse("application/json","UTF-8",200,"OK",
                    Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(json));
            }
        } finally { conn.disconnect(); }
    }

    // Keep remote links, release notes and other untrusted text out of the WebView.
    private byte[] releaseInfo(byte[] json) throws IOException {
        try {
            JSONObject item=new JSONObject(new String(json,StandardCharsets.UTF_8));
            String tag=item.getString("tag_name");
            if (!tag.matches("v[0-9]{1,6}(\\.[0-9]{1,6}){1,2}") || item.optBoolean("draft")
                    || item.optBoolean("prerelease")) throw new IOException();
            String latest=tag.substring(1);
            String current=getPackageManager().getPackageInfo(getPackageName(),0).versionName;
            JSONArray assets=item.getJSONArray("assets");
            for(int i=0;i<assets.length();i++){
                JSONObject asset=assets.getJSONObject(i);
                if (("Bortovoy-"+latest+".apk").equals(asset.optString("name"))
                        && "uploaded".equals(asset.optString("state")) && asset.optLong("size")>0)
                    return new JSONObject().put("current",current).put("latest",latest)
                        .toString().getBytes(StandardCharsets.UTF_8);
            }
            throw new IOException();
        } catch (JSONException | android.content.pm.PackageManager.NameNotFoundException e) {
            throw new IOException(e);
        }
    }

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (request==SAVE_PHOTO) {
            byte[] jpeg=export.getAndSet(null);
            if (result!=RESULT_OK) return;
            Uri uri=data==null?null:data.getData();
            if (jpeg==null || !contentUri(uri)) {
                notice("Не удалось сохранить фото. Попробуйте ещё раз.");
                return;
            }
            new Thread(() -> writeJpeg(uri,jpeg),"PhotoExport").start();
        } else if (request==PICK_PHOTOS && pending!=null) {
            ValueCallback<Uri[]> callback=pending;
            pending=null;
            Set<Uri> uris=new LinkedHashSet<>();
            if (result==RESULT_OK && data!=null) {
                ClipData clip=data.getClipData();
                int limit=pickMultiple?6:1;
                if (clip!=null) {
                    for (int i=0;i<clip.getItemCount() && uris.size()<limit;i++) {
                        Uri uri=clip.getItemAt(i).getUri();
                        if (contentUri(uri)) uris.add(uri);
                    }
                    if (pickMultiple && clip.getItemCount()>limit)
                        notice("Можно выбрать до шести фото. Взяты первые шесть.");
                }
                if (uris.isEmpty() && contentUri(data.getData())) uris.add(data.getData());
            }
            callback.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));
        }
    }

    private static boolean contentUri(Uri uri) {
        return uri!=null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()) &&
            uri.getAuthority()!=null && !uri.getAuthority().isEmpty();
    }

    private void writeJpeg(Uri uri, byte[] jpeg) {
        try (OutputStream out=getContentResolver().openOutputStream(uri,"wt")) {
            if (out==null) throw new IOException();
            out.write(jpeg);
        } catch (IOException | RuntimeException e) {
            runOnUiThread(() -> notice("Не удалось записать JPEG. Выберите другую папку."));
            return;
        }
        runOnUiThread(() -> notice("Фото сохранено в JPEG"));
    }

    private void notice(String message) { Toast.makeText(this,message,Toast.LENGTH_SHORT).show(); }
    @android.annotation.SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { back(); }
    private void back() {
        web.evaluateJavascript("(window.dismissUpdate && dismissUpdate()) || (window.goBack && goBack())", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onDestroy() {
        if (pending!=null) pending.onReceiveValue(null);
        vision.close();
        cloud.close();
        web.destroy();
        super.onDestroy();
    }
}
