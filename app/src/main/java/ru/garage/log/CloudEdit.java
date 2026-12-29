package ru.garage.log;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.EditText;
import java.io.*;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.BooleanSupplier;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

// Only the packaged page may request a dialog. Each upload needs a fresh native approval.
final class CloudEdit {
    private static final String ENDPOINT = "https://api.openai.com/v1/images/edits";
    private static final String PREFIX = "data:image/jpeg;base64,";
    private static final int LIMIT = 9*1024*1024;
    private static final String TIMEOUT = "Время ожидания истекло. Запрос мог быть оплачен.";
    private final Activity host;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile Job active;
    private volatile boolean closed;

    private static final class Job {
        final int id;
        volatile HttpsURLConnection connection;
        AlertDialog dialog;
        Runnable timeout;
        Job(int id) { this.id = id; }
    }

    CloudEdit(Activity host, WebView web) {
        this.host = host;
        this.web = web;
    }

    @JavascriptInterface public synchronized boolean start(int id, String image, String prompt) {
        if (closed || active!=null || id<=0 || image==null || image.length()>LIMIT ||
                !image.startsWith(PREFIX+"/9j") || prompt==null || prompt.length()>8192 ||
                prompt.trim().isEmpty()) return false;
        Job job = new Job(id);
        active = job;
        ui.post(() -> confirm(job,image,prompt));
        return true;
    }

    @JavascriptInterface public void cancel(int id) {
        Job job = active;
        if (job!=null && job.id==id) finish(job,"","");
    }

    void close() {
        Job job;
        synchronized (this) {
            closed = true;
            job = active;
        }
        if (job!=null) finish(job,"","");
        worker.shutdownNow();
    }

    private void confirm(Job job, String image, String prompt) {
        if (active!=job || closed || host.isFinishing() || host.isDestroyed()) return;
        EditText key = new EditText(host);
        key.setHint("Личный ключ API OpenAI");
        key.setSingleLine(true);
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        key.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        if (android.os.Build.VERSION.SDK_INT>=30)
            key.setImportantForContentCapture(View.IMPORTANT_FOR_CONTENT_CAPTURE_NO);
        key.setSaveEnabled(false);
        key.setFilters(new InputFilter[]{new InputFilter.LengthFilter(512)});
        AlertDialog dialog = new AlertDialog.Builder(host)
            .setTitle("Отправить фото в OpenAI?")
            .setMessage("OpenAI получит одно выбранное фото целиком, включая лица и номера, "
                + "и описание тюнинга. Отправляйте фото только с разрешения.\n\n"
                + "Генерация платная. API оплачивается отдельно от ChatGPT. "
                + "Приложение не сохраняет ключ. После отправки отмена не гарантирует возврат оплаты.")
            .setView(key)
            .setNegativeButton("Отмена",(d,which) -> finish(job,"",""))
            .setOnCancelListener(d -> finish(job,"",""))
            .setPositiveButton("Отправить",null)
            .create();
        job.dialog = dialog;
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.setOnDismissListener(d -> key.getText().clear());
        dialog.show();
        View send = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
        send.setFilterTouchesWhenObscured(true);
        send.setOnClickListener(v -> {
            String token = key.getText().toString().trim();
            if (!token.matches("[!-~]{12,512}")) {
                key.setError("Проверьте ключ API OpenAI");
                return;
            }
            if (active!=job || closed || !send.isEnabled()) return;
            send.setEnabled(false);
            key.getText().clear();
            dialog.dismiss();
            job.dialog = null;
            job.timeout = () -> finish(job,"",TIMEOUT);
            ui.postDelayed(job.timeout,360000);
            worker.execute(() -> edit(job,image,prompt,token));
        });
    }

    // Completion, cancellation and timeout compete for one callback, even after a new start.
    private void finish(Job job, String image, String message) {
        synchronized (this) {
            if (active!=job) return;
            active = null;
        }
        HttpsURLConnection conn = job.connection;
        if (conn!=null) new Thread(conn::disconnect,"CancelEdit").start();
        host.runOnUiThread(() -> {
            if (job.timeout!=null) ui.removeCallbacks(job.timeout);
            if (job.dialog!=null) job.dialog.dismiss();
            if (!closed && !host.isFinishing() && !host.isDestroyed()) {
                // Only canonical JPEG base64 and local messages reach the page.
                web.evaluateJavascript("window.CarCloud && window.CarCloud.receive("
                    + job.id + ",'" + image + "'," + JSONObject.quote(message) + ")",null);
            }
        });
    }

    private void edit(Job job, String image, String prompt, String token) {
        String result = "", message = "";
        try {
            if (active!=job) return;
            byte[] jpeg = Base64.getDecoder().decode(image.substring(PREFIX.length()));
            BitmapFactory.Options bounds = dimensions(jpeg);
            HttpsURLConnection conn = (HttpsURLConnection)new URL(ENDPOINT).openConnection();
            job.connection = conn;
            try {
                if (active!=job) return;
                upload(conn,token,jpeg,prompt,size(bounds.outWidth,bounds.outHeight),() -> active==job);
                if (active!=job) return;
                int status = conn.getResponseCode();
                if (status==200) {
                    try (InputStream input=conn.getInputStream()) {
                        result = response(input);
                    }
                } else message = error(status);
            } finally {
                job.connection = null;
                conn.disconnect();
            }
        } catch (SocketTimeoutException e) {
            message = TIMEOUT;
        } catch (IOException e) {
            message = "Ошибка связи с OpenAI. Проверьте интернет. Запрос мог быть оплачен.";
        } catch (JSONException | RuntimeException | OutOfMemoryError e) {
            message = "Не удалось обработать фото или ответ OpenAI.";
        }
        finish(job,result,message);
    }

    private static BitmapFactory.Options dimensions(byte[] jpeg) {
        int n = jpeg.length;
        if (n<4 || jpeg[0]!=(byte)0xff || jpeg[1]!=(byte)0xd8 ||
                jpeg[n-2]!=(byte)0xff || jpeg[n-1]!=(byte)0xd9) throw new IllegalArgumentException();
        BitmapFactory.Options b = new BitmapFactory.Options();
        b.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(jpeg,0,n,b);
        if (b.outWidth<=0 || b.outHeight<=0 || b.outWidth>3840 || b.outHeight>3840 ||
                (long)b.outWidth*b.outHeight>8294400) throw new IllegalArgumentException();
        return b;
    }

    static String size(int width, int height) {
        double ratio = Math.min(3.0,Math.max(width,height)/(double)Math.min(width,height));
        int shortEdge = 16*(int)Math.round(Math.sqrt(1550000/ratio)/16);
        int longEdge = 16*(int)Math.round(shortEdge*ratio/16);
        return width>=height ? longEdge+"x"+shortEdge : shortEdge+"x"+longEdge;
    }

    private static String field(String boundary, String name, String value) {
        return "--"+boundary+"\r\nContent-Disposition: form-data; name=\""+name+"\"\r\n\r\n"+value+"\r\n";
    }

    static void upload(HttpsURLConnection conn, String token, byte[] jpeg, String prompt, String size,
                       BooleanSupplier current) throws IOException {
        String boundary = UUID.randomUUID().toString();
        byte[] head = (field(boundary,"model","gpt-image-2.6-sunburst")
            + field(boundary,"prompt",prompt) + field(boundary,"size",size)
            + field(boundary,"quality","high") + field(boundary,"n","1")
            + field(boundary,"store","false") + field(boundary,"output_format","jpeg")
            + field(boundary,"output_compression","93")
            + "--"+boundary+"\r\nContent-Disposition: form-data; name=\"image\"; filename=\"car.jpg\"\r\n"
            + "Content-Type: image/jpeg\r\n\r\n").getBytes(StandardCharsets.UTF_8);
        byte[] tail = ("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.US_ASCII);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(330000);
        conn.setRequestMethod("POST");
        conn.setRequestProperty("Authorization","Bearer "+token);
        conn.setRequestProperty("Content-Type","multipart/form-data; boundary="+boundary);
        conn.setDoOutput(true);
        // Stream once. Never buffer a replayable copy of a paid POST.
        conn.setFixedLengthStreamingMode(head.length+jpeg.length+tail.length);
        if (!current.getAsBoolean()) throw new InterruptedIOException();
        try (OutputStream out=conn.getOutputStream()) {
            if (!current.getAsBoolean()) throw new InterruptedIOException();
            out.write(head);
            for (int i=0;i<jpeg.length;i+=65536) {
                if (!current.getAsBoolean()) throw new InterruptedIOException();
                out.write(jpeg,i,Math.min(65536,jpeg.length-i));
            }
            out.write(tail);
        }
    }

    static String response(InputStream input) throws IOException, JSONException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        int n;
        while ((n=input.read(buffer))!=-1) {
            if (data.size()+n>LIMIT) throw new IllegalArgumentException();
            data.write(buffer,0,n);
        }
        JSONArray images = new JSONObject(data.toString("UTF-8")).getJSONArray("data");
        if (images.length()!=1) throw new IllegalArgumentException();
        byte[] jpeg = Base64.getDecoder().decode(images.getJSONObject(0).getString("b64_json"));
        dimensions(jpeg);
        return PREFIX+Base64.getEncoder().encodeToString(jpeg);
    }

    static String error(int status) {
        switch (status) {
            case 401: return "OpenAI не принял ключ API. Проверьте ключ.";
            case 403: case 404: return "Нет доступа к модели. Проверьте настройки проекта OpenAI.";
            case 429: return "Проверьте баланс и лимиты API OpenAI.";
            case 408: case 504: return TIMEOUT;
            case 400: case 413: case 422: return "OpenAI отклонил запрос. Попробуйте другое фото.";
            default: return "OpenAI не выполнил запрос. Проверьте состояние API.";
        }
    }
}
