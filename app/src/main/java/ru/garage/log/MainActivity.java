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
import org.json.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://garage.invalid/";
    private static final String APP_PAGE = ORIGIN+"index.html";
    private static final String RELEASE_PAGE = "https://github.com/fear1339/bortovoy/releases/latest";
    private static final String RELEASE_API = "https://api.github.com/repos/fear1339/bortovoy/releases/latest";
    private WebView web;
    private ValueCallback<Uri[]> pending;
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
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView w, String url, android.graphics.Bitmap icon) {
                if (!APP_PAGE.equals(url)) {
                    w.removeJavascriptInterface("GarageStore");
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
                        if (path.matches("index\\.html|(app|updates|three\\.min|models|cabin|viewer)\\.js|(style|updates)\\.css"
                                + "|(garage|parts|(polo|kia)(-(stock|gt|rs|cabin))?)\\.png|(polo|kia)\\.jpg")) {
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
                if (pending != null) pending.onReceiveValue(null);
                pending = callback;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),10);
                } catch (ActivityNotFoundException e) {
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
        if (request!=10 || pending==null) return;
        Uri uri = result==RESULT_OK && data!=null ? data.getData() : null;
        pending.onReceiveValue(uri!=null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        pending=null;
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
        web.destroy();
        super.onDestroy();
    }
}
