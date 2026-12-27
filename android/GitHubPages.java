package local.xiaogit.reader;

import android.app.Activity;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.SystemClock;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.function.Consumer;
import java.util.regex.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** A read-only overlay, never attached to the local WebView's JS bridge or account session. */
final class GitHubPages extends WebViewClient {
    private static final String HOST = "github.com";
    private static final int LIMIT = 3 * 1024 * 1024;
    private static final Pattern ACCOUNT = Pattern.compile(
        "^/(login|logout|sign_?in|signup|join|register|password_reset|sessions?|settings|account|oauth|auth|" +
        "two-factor|device|sso|notifications|security|copilot|codespaces|billing|organizations|enterprises|" +
        "apps|marketplace|new|import|invitations)(/|$)|/(settings|sso|saml|oauth|oauth2|authorize|installations|invitations)(/|$)");
    private static final Pattern FILE = Pattern.compile(
        "^/user-attachments/|^/[^/]+/[^/]+/(archive|raw|zipball|tarball|files|attachments|" +
        "releases/(latest/)?download)(/|$)|[.](apk|aab|zip|tar|gz|xz|bz2|7z|rar|dmg|exe|msi|deb|rpm|pdf)$");
    private static final Pattern SECRET = Pattern.compile(
        "(^|[&;])(access_token|token|client_secret|code|redirect_uri|oauth_token|authenticity_token|download|raw)(=|[&;]|$)",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern UNSAFE = Pattern.compile("[\\p{Cc}\\p{Cf}]|/[.]{1,2}(/|$)");

    private static boolean safeOrigin(URI u) {
        return "https".equals(u.getScheme()) && u.getHost() != null &&
            u.getHost().equalsIgnoreCase(u.getRawAuthority()) && u.getRawUserInfo() == null && u.getPort() == -1;
    }

    static boolean readable(String address) {
        if (address == null || address.length() > 8192) return false;
        try {
            URI u = new URI(address);
            if (!safeOrigin(u) || !HOST.equalsIgnoreCase(u.getHost())) return false;
            String path = u.getPath().toLowerCase(Locale.ROOT);
            String query = u.getQuery() == null ? "" : u.getQuery();
            String fragment = u.getFragment() == null ? "" : u.getFragment();
            return !path.contains("//") && !path.contains("\\") && !path.contains("%") &&
                !UNSAFE.matcher(path).find() && !ACCOUNT.matcher(path).find() && !FILE.matcher(path).find() &&
                !SECRET.matcher(query).find() && !SECRET.matcher(fragment).find();
        } catch (URISyntaxException malformed) { return false; }
    }

    // The bridge takes repository coordinates, never a URL or a request header.
    static String directoryUrl(String repo, String json) throws Exception {
        if (repo == null || json == null || json.length() > 4096 || repo.length() > 140 ||
            !repo.matches("[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?/[a-zA-Z0-9_.-]{1,100}") ||
            repo.endsWith("/.") || repo.endsWith("/..")) throw new IllegalArgumentException();
        JSONObject input = new JSONObject(json);
        if (input.length() != 2 || !(input.get("path") instanceof String) || !(input.get("ref") instanceof String))
            throw new IllegalArgumentException();
        String path = input.getString("path"), ref = input.getString("ref");
        if (path.length() > 1600 || !ref.matches("[\\p{L}\\p{M}\\p{N}_+.-]{1,150}") || ref.startsWith(".") ||
            ref.endsWith(".") || ref.endsWith(".lock") || ref.contains("..")) throw new IllegalArgumentException();
        String prefix = "https://github.com/" + repo + "/tree/";
        if (!readable(prefix + "HEAD")) throw new IllegalArgumentException();
        StringBuilder url = new StringBuilder(prefix).append(encode(ref));
        if (!path.isEmpty()) for (String segment : path.split("/", -1)) {
            if (segment.trim().isEmpty() || segment.equals(".") || segment.equals("..") ||
                segment.getBytes(StandardCharsets.UTF_8).length > 255 ||
                !segment.matches("[\\p{L}\\p{M}\\p{N}_ .@+()!~$,\\[\\]-]+")) throw new IllegalArgumentException();
            url.append('/').append(encode(segment));
        }
        if (url.length() > 8192) throw new IllegalArgumentException();
        return url.toString();
    }
    private static String encode(String segment) throws UnsupportedEncodingException {
        return URLEncoder.encode(segment, "UTF-8").replace("+", "%20");
    }

    static String trendingUrl(String period) {
        if (!"daily".equals(period) && !"weekly".equals(period) && !"monthly".equals(period))
            throw new IllegalArgumentException();
        return "https://github.com/trending?since=" + period;
    }

    private static final Pattern ROW = Pattern.compile("<article\\b[^>]*\\sclass\\s*=\\s*[\"'][^\"']*\\bBox-row\\b[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern TAG = Pattern.compile("<(/?)([a-z0-9-]+)\\b([^>]*)>", Pattern.CASE_INSENSITIVE);
    private static final Pattern LINK = Pattern.compile("\\shref\\s*=\\s*[\"'](/[a-zA-Z0-9-]{1,39}/[a-zA-Z0-9_.-]{1,100}(?:/stargazers)?)[\"']");
    private static final Pattern LANGUAGE = Pattern.compile("\\sitemprop\\s*=\\s*[\"']programmingLanguage[\"']");

    // Share the ranking parser in github.mjs, not the page, with the bundled WebView.
    // Send only row text and structural delimiters. Omit controls, page metadata,
    // tracking attributes, images and unrelated URLs. Never navigate to this HTML.
    static String trendingRows(String url, long end) throws Exception {
        Content page = fetch(url, true, end);
        remaining(end);
        return filterTrendingRows(new String(page.bytes, StandardCharsets.UTF_8));
    }

    static String filterTrendingRows(String html) throws IOException {
        Matcher rows = ROW.matcher(html), tag = TAG.matcher(html);
        StringBuilder out = new StringBuilder();
        int count = 0, from = 0;
        while (rows.find(from)) {
            int stop = html.indexOf("</article>", rows.end());
            int cursor = html.indexOf("<h2", rows.end());
            if (stop < 0 || cursor < 0 || cursor >= stop || ++count > 100) throw new IOException();
            out.append("<article class=\"Box-row\">");
            tag.region(cursor, stop);
            while (tag.find()) {
                out.append(html, cursor, tag.start());
                cursor = tag.end();
                String name = tag.group(2).toLowerCase(Locale.ROOT);
                if (!name.equals("h2") && !name.equals("a") && !name.equals("span") && !name.equals("p")) continue;
                out.append('<').append(tag.group(1)).append(name);
                if (name.equals("a")) {
                    Matcher href = LINK.matcher(tag.group(3));
                    if (href.find()) out.append(" href=\"").append(href.group(1)).append('"');
                } else if (name.equals("span") && LANGUAGE.matcher(tag.group(3)).find()) {
                    out.append(" itemprop=\"programmingLanguage\"");
                }
                out.append('>');
            }
            out.append(html, cursor, stop).append("</article>");
            from = stop + "</article>".length();
            if (out.length() > 256 * 1024) throw new IOException();
        }
        if (count == 0) throw new IOException();
        return out.toString();
    }
    private static final Pattern DATA = Pattern.compile(
        "<script\\b[^>]{0,512}?\\sdata-target\\s*=\\s*[\"']react-app[.]embeddedData[\"'][^>]{0,512}>", Pattern.CASE_INSENSITIVE);

    static String directoryItems(String url, long end) throws Exception {
        Content page = fetch(url, true, end);
        String html = new String(page.bytes, StandardCharsets.UTF_8);
        Matcher script = DATA.matcher(html);
        if (!script.find() || !script.group().matches("(?is).*\\stype\\s*=\\s*[\"']application/json[\"'].*")) throw new IOException();
        int stop = html.indexOf("</script>", script.end());
        if (stop < 0) throw new IOException();
        // Do not forward page metadata (in particular any form/CSRF data) to JS.
        JSONArray items = new JSONObject(html.substring(script.end(), stop)).getJSONObject("payload")
            .getJSONObject("codeViewTreeRoute").getJSONObject("tree").getJSONArray("items");
        String result = new JSONObject().put("items", items).toString();
        if (result == null || result.getBytes(StandardCharsets.UTF_8).length > 1048576) throw new IOException();
        return result;
    }

    private static final class Content {
        final String mime;
        final byte[] bytes;
        Content(String mime, byte[] bytes) { this.mime = mime; this.bytes = bytes; }
    }
    private static int remaining(long end) throws SocketTimeoutException {
        long ms = end - SystemClock.elapsedRealtime();
        if (ms <= 0 || Thread.currentThread().isInterrupted()) throw new SocketTimeoutException();
        return (int)Math.min(6000L, ms);
    }

    // WebView interception alone cannot inspect every redirect hop. Return only the
    // original anonymous response, never follow Location or pass cookies/headers.
    private static Content fetch(String address, boolean document, long end) throws Exception {
        URI target = new URI(address);
        if (!safeOrigin(target) || CookieHandler.getDefault() != null) throw new IOException();
        String host = target.getHost().toLowerCase(Locale.ROOT);
        boolean staticHost = "github.githubassets.com".equals(host);
        if (document ? !HOST.equals(host) : !staticHost && !host.matches("(avatars|camo|user-images|raw)[.]githubusercontent[.]com"))
            throw new IOException();
        HttpURLConnection c = (HttpURLConnection)target.toURL().openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(remaining(end));
            c.setReadTimeout(remaining(end));
            c.setRequestMethod("GET");
            c.setRequestProperty("Accept", document ? "text/html" : "text/css,image/*,font/*");
            if (document && "/trending".equals(target.getPath())) c.setRequestProperty("Accept-Language", "en");
            c.setRequestProperty("User-Agent", "XiaoGit-Android/1.1 (public reader)");
            if (c.getResponseCode() != 200 || c.getContentLengthLong() > LIMIT) throw new IOException();
            String type = c.getContentType();
            if (type == null) throw new IOException();
            String mime = type.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
            boolean asset = mime.startsWith("image/") || (staticHost && (mime.equals("text/css") || mime.startsWith("font/")));
            if (document ? !mime.equals("text/html") : !asset) throw new IOException();
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) != -1) {
                    remaining(end);
                    if (data.size() + n > LIMIT) throw new IOException();
                    data.write(buf, 0, n);
                }
            }
            return new Content(mime, data.toByteArray());
        } finally { c.disconnect(); }
    }

    private final FrameLayout root;
    private final LinearLayout panel;
    private final TextView location;
    private final WebView view;
    private final Runnable close;
    private final Consumer<Uri> external;
    private volatile boolean closed;

    GitHubPages(Activity context, FrameLayout root, Runnable close, Consumer<Uri> external) {
        this.root = root; this.close = close; this.external = external;
        panel = new LinearLayout(context);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackgroundColor(0xffffffff);
        LinearLayout bar = new LinearLayout(context);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(button(context, "后退", this::back));
        LinearLayout source = new LinearLayout(context);
        source.setOrientation(LinearLayout.VERTICAL);
        TextView host = new TextView(context);
        host.setText("github.com · 只读");
        host.setTextColor(0xff182235);
        host.setTextSize(14);
        source.addView(host);
        location = new TextView(context);
        location.setSingleLine();
        location.setTextDirection(View.TEXT_DIRECTION_LTR);
        location.setEllipsize(TextUtils.TruncateAt.END);
        location.setTextSize(11);
        source.addView(location);
        bar.addView(source, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(button(context, "浏览器", this::openBrowser));
        bar.addView(button(context, "关闭", close));
        panel.addView(bar, -1, -2);
        view = new WebView(context);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(false);
        s.setDomStorageEnabled(false);
        s.setDatabaseEnabled(false);
        s.setGeolocationEnabled(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, false);
        view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        view.setWebViewClient(this);
        view.setDownloadListener((url, agent, disposition, type, length) -> {});
        panel.addView(view, new LinearLayout.LayoutParams(-1, 0, 1));
    }
    private static Button button(Activity context, String label, Runnable action) {
        Button b = new Button(context);
        b.setText(label); b.setTextSize(14); b.setMinWidth(0); b.setMinimumWidth(0);
        b.setOnClickListener(v -> action.run());
        return b;
    }
    void open(Uri uri) {
        root.addView(panel, -1, -1);
        location.setText(uri.getEncodedPath());
        view.loadUrl(uri.toString());
    }
    void back() {
        if (closed) return;
        if (view.canGoBack()) view.goBack(); else close.run();
    }
    void destroy() {
        closed = true;
        root.removeView(panel);
        view.stopLoading();
        panel.removeView(view);
        view.destroy();
    }
    private void openBrowser() {
        String address = view.getUrl();
        if (!closed && readable(address)) external.accept(Uri.parse(address));
    }
    @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
        if (closed) return;
        if (!readable(url)) { v.stopLoading(); return; }
        location.setText(Uri.parse(url).getEncodedPath());
    }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
        if (closed || !req.isForMainFrame() || !req.hasGesture() || req.isRedirect() || !"GET".equals(req.getMethod())) return true;
        Uri url = req.getUrl();
        if (readable(url.toString())) return false;
        if ("https".equals(url.getScheme())) external.accept(url);
        return true;
    }
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
        boolean main = req.isForMainFrame();
        String url = req.getUrl().toString();
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("Referrer-Policy", "no-referrer");
        headers.put("X-Content-Type-Options", "nosniff");
        // GitHub's static stylesheets use crossorigin=anonymous and integrity hashes.
        if (!main) headers.put("Access-Control-Allow-Origin", "https://github.com");
        headers.put("Content-Security-Policy", "default-src 'none'; base-uri 'none'; form-action 'none'; " +
            "style-src 'unsafe-inline' https://github.githubassets.com; font-src https://github.githubassets.com; " +
            "img-src data: https://github.githubassets.com https://avatars.githubusercontent.com " +
            "https://camo.githubusercontent.com https://user-images.githubusercontent.com https://raw.githubusercontent.com");
        try {
            if (closed || req.isRedirect() || !"GET".equals(req.getMethod()) || (main && !readable(url))) throw new IOException();
            Content content = fetch(url, main, SystemClock.elapsedRealtime() + 7500);
            return new WebResourceResponse(content.mime, content.mime.startsWith("text/") ? "UTF-8" : null, 200,
                "OK", headers, new ByteArrayInputStream(content.bytes));
        } catch (Exception denied) {
            String reason = main ? "无法在只读模式中打开此页。可点上方「浏览器」查看原链接。" : "";
            return new WebResourceResponse("text/plain", "UTF-8", 403, "Denied", headers,
                new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
        }
    }
}
