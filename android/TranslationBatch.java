package local.xiaogit.reader;

import android.util.Base64;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/** Keep the remote page's protocol text-only, even if it replaces the helper. */
final class TranslationBatch {
    final int count;
    final String body;
    TranslationBatch(String raw) throws Exception {
        if (raw == null || raw.length() > 34000) throw new IOException();
        JSONArray texts = new JSONObject(raw).getJSONArray("texts");
        count = texts.length();
        if (count > 6) throw new IOException();
        check(texts, 900);
        body = new JSONObject().put("texts", texts).toString();
        if (body.length() > 10000) throw new IOException();
    }
    private static void check(JSONArray rows,int limit) throws Exception {
        for (int i=0;i<rows.length();i++) {
            Object v=rows.get(i);
            if (!(v instanceof String) || ((String)v).length()>limit || ((String)v).trim().isEmpty()) throw new IOException();
        }
    }
    static String reply(String output,int expected) throws Exception {
        if (output==null || output.length()>65536) throw new IOException();
        JSONArray rows=new JSONArray(output);
        if (rows.length()!=expected) throw new IOException();
        check(rows,4096);
        String data=Base64.encodeToString(rows.toString().getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP);
        return "JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('"+data+"'),c=>c.charCodeAt(0))))";
    }
}
