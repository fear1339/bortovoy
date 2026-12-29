package ru.garage.log;

import android.graphics.Bitmap;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.Base64;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;

// Standalone check with android.jar on the JVM classpath. On Android pass "response"
// to also exercise the platform JSON and JPEG decoders. No network or user files.
public final class CloudEditCheck {
    private static final class Mock extends HttpsURLConnection {
        final ByteArrayOutputStream data = new ByteArrayOutputStream();
        Mock() throws Exception { super(new URL("https://mock.invalid/")); }
        public void connect() { throw new AssertionError("Unexpected connect"); }
        public void disconnect() {}
        public boolean usingProxy() { return false; }
        public String getCipherSuite() { return null; }
        public Certificate[] getLocalCertificates() { return null; }
        public Certificate[] getServerCertificates() { return null; }
        public OutputStream getOutputStream() { return data; }
        int length() { return fixedContentLength; }
    }

    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    public static void main(String[] args) throws Exception {
        for (int w : new int[]{1,11,100,150,178,299,300,301,10000}) {
            String[] parts = CloudEdit.size(w,100).split("x");
            int x = Integer.parseInt(parts[0]), y = Integer.parseInt(parts[1]);
            check(x%16==0 && y%16==0 && x<=3*y && y<=3*x && x*y>=1500000 && x*y<=1600000);
            check(CloudEdit.size(100,w).equals(y+"x"+x));
        }
        Mock mock = new Mock();
        byte[] image = "JPEG".getBytes(StandardCharsets.UTF_8);
        CloudEdit.upload(mock,"synthetic-token",image,"Бампер","1536x1024",() -> true);
        check("POST".equals(mock.getRequestMethod()) && !mock.getInstanceFollowRedirects());
        check(!mock.getUseCaches() && mock.getReadTimeout()>0 && mock.getConnectTimeout()>0);
        check(mock.length()==mock.data.size());
        check("Bearer synthetic-token".equals(mock.getRequestProperty("Authorization")));
        String boundary = mock.getRequestProperty("Content-Type").split("boundary=")[1];
        String body = mock.data.toString("UTF-8");
        check(!body.contains("synthetic-token") && body.split("filename=").length==2);
        for (String pair : new String[]{"model:gpt-image-2.6-sunburst","store:false","n:1","prompt:Бампер",
                "size:1536x1024","output_format:jpeg","output_compression:93","quality:high"}) {
            String[] p = pair.split(":");
            check(body.contains("name=\""+p[0]+"\"\r\n\r\n"+p[1]+"\r\n"));
        }
        check(body.endsWith("name=\"image\"; filename=\"car.jpg\"\r\nContent-Type: image/jpeg\r\n\r\nJPEG\r\n--"+boundary+"--\r\n"));
        check(CloudEdit.error(401).contains("ключ") && CloudEdit.error(429).contains("лимит"));
        System.out.println("PASS: dimensions, one multipart image, parameters, headers, errors");
        Mock cancel = new Mock();
        try {
            CloudEdit.upload(cancel,"synthetic-token",image,"Бампер","1536x1024",() -> false);
            throw new AssertionError();
        } catch (InterruptedIOException expected) { check(cancel.data.size()==0); }
        try {
            CloudEdit.response(new ByteArrayInputStream(new byte[9*1024*1024+1]));
            throw new AssertionError();
        } catch (IllegalArgumentException expected) {}
        System.out.println("PASS: cancellation before upload and response size limit");
        if (args.length>0 && args[0].equals("response")) checkResponses();
    }

    private static String read(String json) throws Exception {
        return CloudEdit.response(new ByteArrayInputStream(json.getBytes(StandardCharsets.UTF_8)));
    }

    private static void checkResponses() throws Exception {
        Bitmap sample = Bitmap.createBitmap(32,32,Bitmap.Config.ARGB_8888);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        check(sample.compress(Bitmap.CompressFormat.JPEG,93,out));
        String jpeg = Base64.getEncoder().encodeToString(out.toByteArray());
        String item = "{\"b64_json\":\""+jpeg+"\"}";
        check(("data:image/jpeg;base64,"+jpeg).equals(read("{\"data\":["+item+"]}")));
        for (String bad : new String[]{"{}","{\"data\":[]}","{\"data\":["+item+","+item+"]}",
                "{\"data\":[{\"b64_json\":\"abcd\"}]}","{\"data\":[{\"b64_json\":\"bad'js\"}]}"}) {
            try { read(bad); throw new AssertionError(); }
            catch (JSONException | IllegalArgumentException expected) {}
        }
        System.out.println("PASS: valid JPEG, missing, duplicate, malformed and non-JPEG results");
    }
}
