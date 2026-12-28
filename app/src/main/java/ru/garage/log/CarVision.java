package ru.garage.log;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import ai.onnxruntime.*;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.*;
import java.nio.channels.FileChannel;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.*;

// One inference at a time, outside both the main thread and the WebView bridge.
// The WebView never receives a model path, native handle, or filesystem access.
final class CarVision {
    private static final String PREFIX = "data:image/jpeg;base64,";
    private static final int SIZE = 384, MASK = 96;
    private static final String[] LABELS = ("trunk wheel hood front_bumper front_door headlight "
        + "windshield fender back_bumper back_door tail_light back_windshield quarter_panel "
        + "grille rocker_panel license_plate roof mirror side_window").split(" ");
    private final AssetManager assets;
    private final WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ScheduledThreadPoolExecutor worker = new ScheduledThreadPoolExecutor(1);
    private final AtomicBoolean busy = new AtomicBoolean();
    private volatile boolean closed;
    // Access these only on worker. A batch reuses the loaded weights.
    private OrtSession session;
    private OrtSession.SessionOptions options;
    private ScheduledFuture<?> idle;

    CarVision(WebView web) {
        this.web = web;
        assets = web.getContext().getAssets();
        worker.setRemoveOnCancelPolicy(true);
        worker.setExecuteExistingDelayedTasksAfterShutdownPolicy(false);
    }

    @JavascriptInterface public boolean detect(int id, String data) {
        if (closed || id <= 0 || data == null || data.length() > 9*1024*1024
                || !data.startsWith(PREFIX + "/9j") || !busy.compareAndSet(false,true)) return false;
        try {
            worker.execute(() -> process(id,data));
            return true;
        } catch (RejectedExecutionException e) {
            busy.set(false);
            return false;
        }
    }

    private void process(int id, String data) {
        if (idle != null) idle.cancel(false);
        String payload = "null";
        try {
            if (closed) return;
            FloatBuffer image = preprocess(data);
            OrtEnvironment env = OrtEnvironment.getEnvironment();
            if (session == null) load(env);
            try (OnnxTensor input = OnnxTensor.createTensor(env,image,new long[]{1,3,SIZE,SIZE});
                 OrtSession.Result result = session.run(Collections.singletonMap("images",input))) {
                payload = parts(result).toString();
            }
        } catch (Exception | LinkageError | OutOfMemoryError error) {
            // Do not log image bytes or expose native exceptions to the page.
            release();
        } finally {
            busy.set(false);
        }
        final String json = payload;
        ui.post(() -> {
            if (!closed) web.evaluateJavascript("window.AutoFit && window.AutoFit.receive("
                + id + "," + json + ")",null);
        });
        if (!closed) {
            try { idle = worker.schedule(this::release,45,TimeUnit.SECONDS); }
            catch (RejectedExecutionException ignored) { /* close() is already queued */ }
        }
    }

    private void load(OrtEnvironment env) throws IOException, OrtException {
        try (AssetFileDescriptor model = assets.openFd("car-parts.onnx");
             FileInputStream stream = model.createInputStream()) {
            ByteBuffer weights = stream.getChannel().map(FileChannel.MapMode.READ_ONLY,
                model.getStartOffset(),model.getLength());
            options = new OrtSession.SessionOptions();
            options.setIntraOpNumThreads(Math.min(3,Runtime.getRuntime().availableProcessors()));
            options.setInterOpNumThreads(1);
            options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.EXTENDED_OPT);
            session = env.createSession(weights,options);
        }
    }

    private static FloatBuffer preprocess(String data) throws IOException {
        byte[] bytes = Base64.decode(data.substring(PREFIX.length()), Base64.NO_WRAP);
        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if (!"image/jpeg".equals(opts.outMimeType) || opts.outWidth < 1 || opts.outHeight < 1
                || opts.outWidth > 2048 || opts.outHeight > 2048) throw new IOException();
        opts.inJustDecodeBounds = false;
        Bitmap src = BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
        if (src == null) throw new IOException();
        int n = SIZE*SIZE;
        int[] pixels = new int[n];
        try {
            Bitmap scaled = Bitmap.createScaledBitmap(src,SIZE,SIZE,true);
            scaled.getPixels(pixels,0,SIZE,0,0,SIZE,SIZE);
            if (scaled != src) scaled.recycle();
        } finally { src.recycle(); }
        FloatBuffer tensor = ByteBuffer.allocateDirect(3*n*4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        for (int i=0;i<n;i++) {
            int p = pixels[i];
            tensor.put(i,(((p >> 16) & 255)/255f - .485f)/.229f);
            tensor.put(n+i,(((p >> 8) & 255)/255f - .456f)/.224f);
            tensor.put(2*n+i,((p & 255)/255f - .406f)/.225f);
        }
        return tensor;
    }

    private static FloatBuffer output(OrtSession.Result result, String name) {
        return ((OnnxTensor)result.get(name).get()).getFloatBuffer();
    }

    private static JSONObject parts(OrtSession.Result result) throws JSONException {
        FloatBuffer boxes = output(result,"boxes"), logits = output(result,"logits"),
            masks = output(result,"masks");
        int count = boxes.remaining()/4;
        int classes = logits.remaining()/count;
        float[] scores = new float[count];
        int[] labels = new int[count];
        List<Integer> keep = new ArrayList<>();
        for (int i=0;i<count;i++) {
            float max = -Float.MAX_VALUE;
            for (int j=0;j<LABELS.length;j++) {
                float value = logits.get(i*classes+j);
                if (value > max) { max = value; labels[i] = j; }
            }
            scores[i] = (float)(1.0/(1+Math.exp(-max)));
            if (scores[i] >= .32f) keep.add(i);
        }
        keep.sort((a,b) -> Float.compare(scores[b],scores[a]));
        byte[] mask = new byte[MASK*MASK];
        JSONArray parts = new JSONArray();
        for (int i : keep) {
            if (parts.length() == 32) break;
            JSONArray box = new JSONArray();
            for (int j=0;j<4;j++) box.put(boxes.get(4*i+j));
            for (int j=0;j<mask.length;j++) mask[j] = (byte)(masks.get(i*mask.length+j)>0?1:0);
            parts.put(new JSONObject().put("label",LABELS[labels[i]]).put("score",scores[i])
                .put("box",box).put("mask",Base64.encodeToString(mask,Base64.NO_WRAP)));
        }
        return new JSONObject().put("size",MASK).put("parts",parts);
    }

    private void release() {
        if (session != null) {
            try { session.close(); }
            catch (OrtException ignored) {}
            session = null;
        }
        if (options != null) {
            options.close();
            options = null;
        }
    }

    void close() {
        closed = true;
        worker.execute(this::release);
        worker.shutdown();
    }
}
