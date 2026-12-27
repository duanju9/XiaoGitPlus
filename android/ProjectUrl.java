package local.xiaogit.reader;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Pattern;

/** Destination checks for project pages. No name resolution or server-side fetching. */
final class ProjectUrl {
    private static final Pattern DOMAIN = Pattern.compile("(?:[a-z0-9-]{1,63}\\.)+[a-z][a-z0-9-]{1,62}");
    private static final Pattern DOWNLOAD = Pattern.compile(".*(?:/releases/(?:latest/)?download/.*|\\.(?:apk|aab|exe|dmg|msi|zip|tar|gz|xz|bz2|7z|rar|deb|rpm|pdf))$");
    private static final Pattern ACCOUNT = Pattern.compile("^/(?:login|settings|sessions?|logout|account|signup|join|register|sign_?in|password_reset|oauth|auth|device|sso|billing|two-factor|security|notifications|copilot|codespaces|organizations|enterprises|apps|marketplace|new|import|invitations)(?:/|$)|/(?:settings|sso|saml|oauth|oauth2|authorize|installations|invitations)(?:/|$)");
    private static final Pattern SPECIAL = Pattern.compile("(?:^|[&;])(?:access_token|token|client_secret|code|redirect_uri|oauth_token|authenticity_token|download|raw)(?:=|[&;]|$)",Pattern.CASE_INSENSITIVE);
    static String host(String address) {
        if (address==null || address.length()>8192) return null;
        try {
            URI u=new URI(address);
            if (!"https".equals(u.getScheme()) || u.getHost()==null || u.getRawUserInfo()!=null ||
                !u.getHost().equalsIgnoreCase(u.getRawAuthority()) || u.getPath().contains("\\")) return null;
            String domain=u.getHost().toLowerCase(Locale.ROOT);
            if (!DOMAIN.matcher(domain).matches() || domain.endsWith(".localhost") || domain.endsWith(".local") ||
                domain.endsWith(".internal") || domain.equals("appassets.androidplatform.net")) return null;
            return domain;
        } catch (Exception e) { return null; }
    }
    static boolean browserOnly(String address) {
        String host=host(address);
        if(host==null)return true;
        URI u=URI.create(address);
        String path=u.getPath().toLowerCase(Locale.ROOT);
        if(DOWNLOAD.matcher(path).matches())return true;
        if(!host.equals("github.com")&&!host.equals("www.github.com"))return false;
        return ACCOUNT.matcher(path).find()||path.contains("//")||path.contains("%")||path.matches(".*(?:^|/)\\.{1,2}(?:/.*|$)")||
            path.matches("^/(?:user-attachments/.*|[^/]+/[^/]+/(?:archive|raw|zipball|tarball|files|attachments)/.*)")||
            SPECIAL.matcher(String.valueOf(u.getQuery())).find()||SPECIAL.matcher(String.valueOf(u.getFragment())).find();
    }
    static String loadError(int status){
        if(status==404)return "页面不存在或仓库未公开";
        if(status==403||status==401)return "站点限制访问或需要登录";
        if(status==429)return "访问频繁，请稍后再试";
        return status>=400?"站点返回 HTTP "+status:"网页加载失败，请检查网络";
    }
}
