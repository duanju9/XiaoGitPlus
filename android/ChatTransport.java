package local.xiaogit.reader;

import java.io.*;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.function.Consumer;

/** Pass bytes through immediately. Only the receiving TextDecoder knows UTF-8 boundaries. */
final class ChatTransport {
    static int post(HttpURLConnection conn, String body, boolean streaming, Consumer<byte[]> consume) throws IOException {
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        // SSE has its own per-chunk watchdog. A non-streaming provider can be
        // silent for several minutes while it assembles a long answer.
        conn.setConnectTimeout(10000); conn.setReadTimeout(streaming ? 65000 : 300000);
        conn.setRequestMethod("POST"); conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json");
        if (streaming) {
            conn.setRequestProperty("Accept", "text/event-stream, application/json");
            conn.setRequestProperty("Accept-Encoding", "identity");
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        conn.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream stream = conn.getOutputStream()) { stream.write(bytes); }
        int status = conn.getResponseCode();
        if (status != 200) return status;
        try (InputStream stream = conn.getInputStream()) {
            byte[] buffer = new byte[8192]; int n, total = 0;
            while ((n = stream.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                if ((total += n) > (streaming ? 4194304 : 1048576)) return 413;
                if (n > 0) consume.accept(Arrays.copyOf(buffer,n));
            }
        }
        return 200;
    }
}
