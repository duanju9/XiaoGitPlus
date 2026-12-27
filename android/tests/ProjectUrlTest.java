package local.xiaogit.reader;

public final class ProjectUrlTest {
    public static void main(String[] args) {
        for(String url:new String[]{"https://docs.example.org/guide#start","https://my-team.github.io/app/","https://play.example.org/?lang=zh-CN",
            "https://github.com/duanju9/XiaoGitPlus/releases/latest","https://github.com/duanju9/XiaoGitPlus/releases/tag/v1.1.6",
            "https://github.com/airwindows/airwindows/tree/HEAD/plugins","https://github.com/baconpaul/airwin2rack/releases/tag/DAWPlugin"})
            if(ProjectUrl.browserOnly(url))throw new AssertionError(url);
        for(String url:new String[]{"https://github.com/login/device","https://github.com/settings/tokens?type=beta","https://site.example/download/app.apk?ver=2","https://github.com/t/repo/releases/download/v1/app",
            "https://github.com/user/repo/settings/actions","https://github.com/login/oauth/authorize","https://github.com/user/repo/?access_token=fixture",
            "https://www.github.com/%6cogin/","https://github.com/test/project/archive/refs/heads/main.zip","https://github.com/test/project/../settings"})
            if(ProjectUrl.host(url)==null||!ProjectUrl.browserOnly(url))throw new AssertionError(url);
        for(String url:new String[]{"http://example.org/","javascript:alert(1)","file:///etc/hosts","intent://site.example", "https://appassets.androidplatform.net/index.html","https://localhost/","https://127.0.0.1/","https://[::1]/","https://host.local/","https://site.example:3000/","https://github.com@evil.example/","https://domain.example/a%5cb"})
            if(ProjectUrl.host(url)!=null)throw new AssertionError(url);
        if(!ProjectUrl.loadError(404).contains("不存在")||!ProjectUrl.loadError(429).contains("频繁")||!ProjectUrl.loadError(0).contains("网络"))throw new AssertionError();
        System.out.println("PASS: GitHub latest and release target stay internal, downloads/auth need confirmation, local/ambiguous URLs rejected, error reasons");
    }
}
