package local.xiaogit.reader;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

public final class MainActivity extends Activity {
    private static final String SITE = "https://appassets.androidplatform.net";
    private static final String HOME = SITE + "/index.html";
    private static final String LOOPBACK = "http://127.0.0.1:5178";
    private static final String ALIAS = "xiaogit.model.v1";
    private final ExecutorService network = Executors.newFixedThreadPool(3);
    private final Handler deadlines = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private GitHubPages preview;
    private volatile String readingMode = "both";
    private WebView web;
    private SharedPreferences prefs;
    private final Bridge bridge = new Bridge();
    private GitHubSession github;
    private String clipMarker;
    private int clipTicket;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("connection", MODE_PRIVATE);
        bridge.restore();
        github = new GitHubSession(getSharedPreferences("github-v1", MODE_PRIVATE), this::deviceKey);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        android.webkit.CookieManager.getInstance().setAcceptCookie(false);
        web.setImportantForAutofill(WebView.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url = req.getUrl();
                if (HOME.equals(url.toString())) return false;
                if (preview == null && req.isForMainFrame() && "https".equals(url.getScheme()) &&
                        req.hasGesture() && !req.isRedirect() && "GET".equals(req.getMethod())) {
                    if (GitHubPages.readable(url.toString())) {
                        preview = new GitHubPages(MainActivity.this, root, MainActivity.this::closePreview,
                                MainActivity.this::external, readingMode);
                        web.setVisibility(WebView.INVISIBLE);
                        preview.open(url);
                    } else external(url);
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri.toString().startsWith(SITE + "/")) {
                    String path = uri.getPath();
                    if (path != null && path.matches("/(index[.]html|(style|reader|extras)[.]css|(icons|app|mobile|github|md|purify|format|research|account|reader|immersive|sync)[.]js|data[.]json)")) {
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css" :
                            path.endsWith(".json") ? "application/json" : "text/javascript";
                        Map<String,String> headers = new HashMap<>();
                        headers.put("Cache-Control", "no-store");
                        headers.put("Referrer-Policy", "no-referrer");
                        headers.put("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src https: data:; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
                        try { return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, getAssets().open(path.substring(1))); }
                        catch (IOException ignored) { }
                    }
                } else if (!request.isForMainFrame() && "https".equals(uri.getScheme())) return null;
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Denied", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(bridge,"XGitBridge");
        root = new FrameLayout(this);
        root.addView(web, FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        setContentView(root);
        web.loadUrl(HOME);
    }

    private void external(Uri url) {
        if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
        catch (android.content.ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this,"未找到浏览器",Toast.LENGTH_SHORT).show();
        }
    }
    // The JS caller can only copy a short GitHub-issued user code and launch a fixed HTTPS page.
    // Never copy device_code, a bearer token, or arbitrary data from the page.
    private void activation(int id, String params) {
        if (isFinishing() || isDestroyed()) return;
        try {
            org.json.JSONObject options=new org.json.JSONObject(params);
            int ticket=options.getInt("ticket");
            String code=github.activationCode(ticket);
            if (code.isEmpty()) {reply(id,200,b64(utf("{\"status\":409}")));return;}
            boolean copied=false, opened=false;
            boolean foreground=preview==null && HOME.equals(web.getUrl()) && hasWindowFocus();
            if (foreground && options.optBoolean("copy",true)) try {
                ClipData clip=ClipData.newPlainText("GitHub 登录码",code.replace("-",""));
                PersistableBundle extras=new PersistableBundle();
                String marker=UUID.randomUUID().toString();
                extras.putBoolean("android.content.extra.IS_SENSITIVE",true);
                extras.putString("local.xiaogit.activation",marker);
                clip.getDescription().setExtras(extras);
                getSystemService(ClipboardManager.class).setPrimaryClip(clip);
                clipMarker=marker; clipTicket=ticket; copied=true;
            } catch (RuntimeException unavailable) { /* manual code stays visible */ }
            if (foreground && options.optBoolean("open") && (copied || !options.optBoolean("copy",true))) try {
                startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/login/device"))
                    .addCategory(Intent.CATEGORY_BROWSABLE));
                opened=true;
            } catch (android.content.ActivityNotFoundException | SecurityException unavailable) { /* show fallback */ }
            reply(id,200,b64(utf("{\"status\":200,\"data\":{\"copied\":"+copied+",\"opened\":"+opened+"}}")));
        } catch (Exception invalid) {reply(id,200,b64(utf("{\"status\":400}")));}
    }
    private void forgetFinishedCode() {
        if (clipMarker==null || !hasWindowFocus() || !github.activationCode(clipTicket).isEmpty()) return;
        try {
            ClipboardManager cb=getSystemService(ClipboardManager.class);
            ClipDescription meta=cb.getPrimaryClipDescription();
            // Check the marker only. Never read or overwrite the user's next clipboard item.
            if(meta!=null && meta.getExtras()!=null && clipMarker.equals(meta.getExtras().getString("local.xiaogit.activation"))) {
                if(android.os.Build.VERSION.SDK_INT>=28) cb.clearPrimaryClip();
                else cb.setPrimaryClip(ClipData.newPlainText("",""));
            }
        } catch(RuntimeException ignored) {} finally {clipMarker=null;}
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && web!=null && HOME.equals(web.getUrl()) && preview==null) {
            forgetFinishedCode();
            web.evaluateJavascript("window.dispatchEvent(new Event('xgit-foreground'))",null);
        }
    }
    private void closePreview() {
        if (preview == null) return;
        preview.destroy();
        preview = null;
        web.setVisibility(WebView.VISIBLE);
        web.requestFocus();
    }
    @Override public void onBackPressed() {
        if (preview != null) { preview.back(); return; }
        web.evaluateJavascript("window.xgitBack && window.xgitBack()", answer -> {
            if (!"true".equals(answer)) finish();
        });
    }
    @Override protected void onDestroy() {
        deadlines.removeCallbacksAndMessages(null);
        network.shutdownNow();
        if (preview != null) preview.destroy();
        root.removeView(web);
        web.removeJavascriptInterface("XGitBridge");
        web.destroy();
        super.onDestroy();
    }

    private SecretKey deviceKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey)store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    private static byte[] utf(String value) { return value.getBytes(StandardCharsets.UTF_8); }
    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }
    private static boolean validBase(String value) {
        try {
            URI uri = new URI(value);
            return "https".equals(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null &&
                uri.getQuery() == null && uri.getFragment() == null && value.length() <= 1024;
        } catch (Exception e) { return false; }
    }

    public final class Bridge {
        @JavascriptInterface public void readingMode(String mode) {
            if ("both".equals(mode) || "zh".equals(mode) || "original".equals(mode)) readingMode = mode;
        }
        @JavascriptInterface public void github(int id, String action, String params) {
            if ("activate".equals(action)) { runOnUiThread(()->activation(id,params)); return; }
            network.execute(() -> {
                String result = github.handle(action, params);
                if (!"api".equals(action)) runOnUiThread(MainActivity.this::forgetFinishedCode);
                reply(id, 200, b64(utf(result)));
            });
        }
        private String endpoint = "", token = "";
        private synchronized void restore() {
            if (!saved()) return;
            try {
                String base = prefs.getString("base", "");
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, deviceKey(), new GCMParameterSpec(128, Base64.decode(prefs.getString("iv", ""), Base64.NO_WRAP)));
                cipher.updateAAD(utf(base));
                token = new String(cipher.doFinal(Base64.decode(prefs.getString("secret", ""), Base64.NO_WRAP)), StandardCharsets.UTF_8);
                endpoint = base;
            } catch (Exception e) { clear(); }
        }
        @JavascriptInterface public synchronized boolean saved() { return prefs.contains("secret"); }
        @JavascriptInterface public synchronized boolean has(String base) { return base.equals(endpoint) && !token.isEmpty(); }
        @JavascriptInterface public synchronized void clear() {
            endpoint = ""; token = ""; prefs.edit().clear().commit();
        }
        @JavascriptInterface public synchronized String configure(String base, String input, boolean remember) {
            if (!validBase(base)) return "请填写有效的 HTTPS 地址";
            if (input.isEmpty() && has(base)) input = token;
            if (input.isEmpty() && !token.isEmpty()) return "地址已变，请重新填写对应密钥";
            if (!input.matches("[!-~]{0,4096}")) return "密钥含有无效字符";
            try {
                SharedPreferences.Editor edit = prefs.edit().clear();
                if (remember && !input.isEmpty()) {
                    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                    cipher.init(Cipher.ENCRYPT_MODE, deviceKey());
                    cipher.updateAAD(utf(base));
                    edit.putString("base", base).putString("iv", b64(cipher.getIV())).putString("secret", b64(cipher.doFinal(utf(input))));
                }
                if (!edit.commit()) return "存储失败";
                endpoint = base; token = input;
                return "";
            } catch (Exception e) { return "加密保存失败，请关闭保存选项重试"; }
        }
        @JavascriptInterface public synchronized void request(int id, String action, String base, String body) {
            if ("directory".equals(action) || "trending".equals(action)) {
                publicPage(id, base, body, "trending".equals(action));
                return;
            }
            boolean local = "translate".equals(action);
            if ((!local && (!"chat".equals(action) || !validBase(base) || !has(base))) || body.length() > (local ? 10000 : 120000)) {
                reply(id, 403, ""); return;
            }
            final String url = local ? null : base + "/chat/completions";
            final String secret = local ? "" : token;
            network.execute(() -> post(id, url, secret, body, local));
        }
    }

    private void publicPage(int id, String key, String body, boolean trending) {
        final String url;
        try { url = trending ? GitHubPages.trendingUrl(key) : GitHubPages.directoryUrl(key, body); }
        catch (Exception invalid) { reply(id, 400, ""); return; }
        // Include DNS, the shared executor queue and response extraction in the deadline.
        final long end = SystemClock.elapsedRealtime() + 7500;
        AtomicBoolean done = new AtomicBoolean();
        Runnable timeout = () -> { if (done.compareAndSet(false, true)) reply(id, 408, ""); };
        deadlines.postDelayed(timeout, 7500);
        network.execute(() -> {
            if (done.get()) return;
            int status = 502;
            String encoded = "";
            try {
                encoded = b64(utf(trending ? GitHubPages.trendingRows(url, end) : GitHubPages.directoryItems(url, end)));
                status = 200;
            } catch (SocketTimeoutException e) { status = 408; }
            catch (Exception unavailable) { /* fall back to the caller's other sources */ }
            if (done.compareAndSet(false, true)) {
                deadlines.removeCallbacks(timeout);
                if (SystemClock.elapsedRealtime() >= end) reply(id, 408, "");
                else reply(id, status, encoded);
            }
        });
    }

    // The isolated reader gets only a fixed, anonymous loopback transport. No URL,
    // proxy, model settings, cookies or authentication can be supplied by the page.
    static HttpURLConnection translationConnection() throws IOException {
        if (CookieHandler.getDefault() != null) throw new IOException();
        HttpURLConnection conn = (HttpURLConnection)new URL(LOOPBACK + "/translate").openConnection(Proxy.NO_PROXY);
        conn.setConnectTimeout(1300); conn.setReadTimeout(20000);
        conn.setRequestProperty("Origin", LOOPBACK);
        return conn;
    }
    static int postJson(HttpURLConnection conn, String body, ByteArrayOutputStream data, int limit) throws IOException {
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setRequestMethod("POST"); conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json");
        byte[] bytes = utf(body);
        conn.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream stream = conn.getOutputStream()) { stream.write(bytes); }
        int status = conn.getResponseCode();
        if (status != 200) return status;
        try (InputStream stream = conn.getInputStream()) {
            byte[] buffer = new byte[8192]; int n;
            while ((n = stream.read(buffer)) != -1) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedIOException();
                if (data.size() + n > limit) return 413;
                data.write(buffer, 0, n);
            }
        }
        return 200;
    }
    private void post(int id, String url, String secret, String body, boolean local) {
        HttpURLConnection conn = null;
        try {
            if (local) conn = translationConnection();
            else {
                conn = (HttpURLConnection)new URL(url).openConnection();
                conn.setConnectTimeout(10000); conn.setReadTimeout(65000);
                conn.setRequestProperty("Authorization", "Bearer " + secret);
            }
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            int status = postJson(conn, body, data, 1048576);
            reply(id, status, status == 200 ? b64(data.toByteArray()) : "");
        } catch (IOException | RuntimeException e) { reply(id, 0, ""); }
        finally { if (conn != null) conn.disconnect(); }
    }
    private void reply(int id, int status, String encoded) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed() && HOME.equals(web.getUrl()))
                web.evaluateJavascript("window.xgitReply && window.xgitReply(" + id + "," + status + ",'" + encoded + "')", null);
        });
    }
}
