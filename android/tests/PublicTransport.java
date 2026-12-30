// Run in its own JVM with the staged Android classes and Android org.json. All URLs are in memory.
package local.xiaogit.reader;

import android.content.SharedPreferences;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class PublicTransport {
    static final String ROOT="/repos/team/Book", FILE="/contents/%E4%B8%AD%E6%96%87/a%20b%2Bc.md?ref=HEAD";
    static final String SHA="abcdef0123456789abcdef0123456789abcdef01";
    static final String SEARCH="/search/repositories?per_page=24&page=", SUFFIX="%20archived%3Afalse%20is%3Apublic";
    static final String OPEN="{\"id\":17,\"private\":false,\"full_name\":\"Team/Book\",\"visibility\":\"public\",\"default_branch\":\"guide/rent\"}";
    static final String HIDDEN="{\"private\":true,\"full_name\":\"team/Book\",\"description\":\"HIDDEN\"}";
    static final String INTERNAL="{\"private\":false,\"visibility\":\"internal\",\"full_name\":\"team/Book\",\"description\":\"HIDDEN\"}";
    static GitHubSession session;
    static String user="alice",secret;
    static final Deque<Reply> expected=new ArrayDeque<>();
    static int opened,closed;

    static void check(boolean valid,String what) { if (!valid) throw new AssertionError(what); }
    static class Reply {
        String path,accept="application/vnd.github+json";
        int status;
        byte[] bytes;
        boolean changeSession,revokeRetention;
        Map<String,String> headers=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        Reply header(String k,String v) { headers.put(k,v); return this; }
        Reply raw() { accept="application/vnd.github.raw+json"; return this; }
    }
    static Reply expect(String path,int status,String body) {
        Reply r=new Reply(); r.path=path; r.status=status; r.bytes=body.getBytes(StandardCharsets.UTF_8);
        expected.add(r); return r;
    }
    static class Memory extends HttpURLConnection {
        final Reply reply;
        Memory(URL url) {
            super(url); opened++;
            reply=expected.poll();
            check(reply!=null,"Unexpected request: "+url);
            check(url.toString().equals("https://api.github.com"+reply.path),"Unexpected destination: "+url);
        }
        public boolean usingProxy() { return false; }
        public void connect() {}
        public void disconnect() { closed++; }
        public OutputStream getOutputStream() { throw new AssertionError("No request body"); }
        public InputStream getErrorStream() { throw new AssertionError("No error body"); }
        public String getHeaderField(String key) { return reply.headers.get(key); }
        public int getResponseCode() throws IOException {
            check("GET".equals(getRequestMethod()) && !getDoOutput(),"Read only");
            check(!getInstanceFollowRedirects() && !getUseCaches(),"No redirects or HTTP caches");
            check(("Bearer "+secret).equals(getRequestProperty("Authorization")),"Wrong identity");
            check(reply.accept.equals(getRequestProperty("Accept")),"Wrong media type");
            check(getConnectTimeout()>0 && getReadTimeout()>0,"Bounded timeouts");
            if (reply.status==0) throw new IOException("HIDDEN");
            return reply.status;
        }
        public InputStream getInputStream() {
            check(reply.status==200,"Read an error or redirect body");
            if (reply.changeSession) session.handle("cancel","{}");
            if (reply.revokeRetention) session.handle("retain","{\"as\":\"alice\",\"remember\":false}");
            return new ByteArrayInputStream(reply.bytes);
        }
    }
    static void login(String name) throws Exception {
        user=name; secret="test-only-bearer-"+name;
        expect("/user",200,"{\"login\":\""+name+"\"}").accept="application/json";
        JSONObject result=new JSONObject(session.handle("token",new JSONObject().put("token",secret).toString()));
        check(name.equals(result.getJSONObject("data").getString("login")),"Login");
    }
    static JSONObject params(String path,boolean raw) throws Exception {
        return new JSONObject().put("as",user).put("path",path).put("raw",raw);
    }
    static JSONObject call(JSONObject p,int status) throws Exception {
        String text=session.handle("publicGet",p.toString());
        JSONObject result=new JSONObject(text);
        int actual=result.getInt("status");
        check(status==-1 ? actual==400 || actual==403 : actual==status,p.optString("path")+": status "+actual+", expected "+status);
        check(!text.contains("test-only-bearer-") && !text.contains("HIDDEN"),"Non-public data returned");
        check(actual==200 || Boolean.FALSE.equals(result.opt("data")),"Error payload");
        check(expected.isEmpty() && opened==closed,"Request missing or left open");
        return result;
    }
    static JSONObject get(String path,int status) throws Exception { return call(params(path,false),status); }
    static Reply profile(int status,String value) {
        Reply r=expect("/user",status,value);r.accept="application/json";return r;
    }
    static JSONObject account(String action,JSONObject args,int status) throws Exception {
        String raw=session.handle(action,args.toString());
        JSONObject r=new JSONObject(raw);
        check(r.getInt("status")==status,action+": expected "+status+" got "+r.getInt("status"));
        check(!raw.contains(secret) && !raw.contains("HIDDEN") && expected.isEmpty() && opened==closed,"Private or incomplete "+action);
        if(status==200)check(r.getJSONObject("data").length()==2 && r.getJSONObject("data").getString("login").equals(user),"Minimal identity");
        else check(Boolean.FALSE.equals(r.opt("data")) || status==0 && !r.has("data"),"Error payload");
        return r.optJSONObject("data");
    }
    static JSONObject verify(String as,int status) throws Exception {
        return account("recheck",new JSONObject().put("as",as),status);
    }
    static void retain(boolean remember,int status) throws Exception {
        JSONObject result=account("retain",new JSONObject().put("as",user).put("remember",remember),status);
        if(status==200)check(result.getBoolean("saved")==remember,"Retention flag");
    }
    static void recovery(ClassLoader loader) throws Exception {
        // A genuine in-memory encrypted record with a temporary test-only key.
        final Map<String,String> data=new HashMap<>();
        final boolean[] writable={true};
        SharedPreferences.Editor edit=(SharedPreferences.Editor)java.lang.reflect.Proxy.newProxyInstance(loader,
            new Class[]{SharedPreferences.Editor.class},(p,m,a)->{
                if(m.getName().equals("commit"))return writable[0];
                if(m.getName().equals("clear"))data.clear();
                if(m.getName().equals("putString"))data.put((String)a[0],(String)a[1]);
                return p;
            });
        SharedPreferences prefs=(SharedPreferences)java.lang.reflect.Proxy.newProxyInstance(loader,
            new Class[]{SharedPreferences.class},(p,m,a)->{
                if(m.getName().equals("contains"))return data.containsKey(a[0]);
                if(m.getName().equals("edit"))return edit;
                return data.getOrDefault(a[0],(String)a[1]);
            });
        javax.crypto.SecretKey key=javax.crypto.KeyGenerator.getInstance("AES").generateKey();
        user="alice";secret="in-memory-credential-only";
        final String self="{\"id\":42,\"login\":\"alice\",\"email\":\"HIDDEN\"}";
        final JSONObject authorize=new JSONObject().put("token",secret).put("remember",true);
        session=new GitHubSession(prefs,()->key);profile(200,self);
        check(account("token",authorize,200).getBoolean("saved"),"Remembered");
        Map<String,String> original=new HashMap<>(data);
        boolean[] locked={true};
        session=new GitHubSession(prefs,()->{if(locked[0])throw new IOException();return key;});
        verify("",423);get(ROOT,401);
        account("retain",new JSONObject().put("as","").put("remember",false),409);
        profile(200,self);account("token",authorize,423);
        locked[0]=false;
        profile(200,"{\"id\":43,\"login\":\"alice\"}");account("token",authorize,409);
        profile(401,"HIDDEN");verify("",401);get(ROOT,401);
        profile(200,"{\"id\":43,\"login\":\"alice\"}");verify("",409);get(ROOT,401);
        profile(200,self);check(verify("",200).getBoolean("saved"),"Recovered saved account");
        expect(ROOT,200,OPEN);get(ROOT,200);
        check(original.equals(data),"Never overwrite stored login during recheck");

        // Downgrading to memory only needs neither a working key nor a request.
        locked[0]=true;writable[0]=false;retain(false,507);writable[0]=true;
        check(original.equals(data),"Failed removal must not claim success");
        retain(false,200);check(data.isEmpty(),"Removed ciphertext");
        expect(ROOT,200,OPEN);get(ROOT,200);
        GitHubSession cold=new GitHubSession(prefs,()->key);
        check(new JSONObject(cold.handle("current","{}")).getJSONObject("data").getString("login").isEmpty(),"Cold guest after opt-out");
        account("retain",new JSONObject().put("as","bob").put("remember",true),409);
        account("retain",new JSONObject().put("as",user).put("remember","true"),400);
        account("retain",new JSONObject().put("as",user).put("remember",true).put("token",secret),400);
        profile(200,self);retain(true,423);locked[0]=false;
        for(int code:new int[]{0,401,403,429,503}){profile(code,"HIDDEN");retain(true,code);}
        profile(200,"{\"id\":42,\"login\":\"bob\"}");retain(true,409);
        profile(200,"{\"id\":43,\"login\":\"alice\"}");retain(true,409);
        profile(200,self).changeSession=true;retain(true,409);
        profile(200,self).revokeRetention=true;retain(true,409);
        writable[0]=false;profile(200,self);retain(true,507);writable[0]=true;
        check(data.isEmpty() && !account("current",new JSONObject(),200).getBoolean("saved"),"Failed opt-in stays in memory");

        profile(200,self);retain(true,200);
        check(data.size()==2 && data.containsKey("iv") && data.containsKey("data") && !data.toString().contains(secret)
            && !data.get("iv").equals(original.get("iv")),"Only fresh IV and ciphertext");
        session=new GitHubSession(prefs,()->key);profile(200,self);verify("alice",200);
        expect(ROOT,401,"HIDDEN");get(ROOT,401);retain(false,200);get(ROOT,401);
        profile(200,self);verify("alice",200);expect(ROOT,200,OPEN);get(ROOT,200);
        profile(200,self);retain(true,200);session.handle("logout","{}");
        check(data.isEmpty(),"Explicit logout still forgets the login");
        System.out.println("PASS: encrypted opt-in, cold restore, locked key, failed commits, stale saves, identity binding and offline opt-out");
    }
    static void denied() throws Exception {
        get(ROOT,401); login("alice");
        call(params(ROOT,false).put("as","bob"),401);
        for (String key:new String[]{"body","headers","method","url","redirect","token"}) call(params(ROOT,false).put(key,"x"),400);
        call(params(ROOT,false).put("path",17),400);
        call(params(ROOT,false).put("raw","false"),400);
        JSONObject incomplete=params(ROOT,false); incomplete.remove("raw"); call(incomplete,400);
        for (String path:new String[]{"https://api.github.com"+ROOT,"//api.github.com"+ROOT,"/user","/gists","/graphql","/repositories/-1",
                "/repos/team/%2E%2E","/repos/team/..","/repos/team/.","/repos/team/Book?x=1","/repos/team/Book#token","/repos/team/Book\r\n",
                SEARCH+"41&q=a"+SUFFIX,SEARCH+"0&q=a"+SUFFIX,SEARCH+"1&sort=forks&q=a"+SUFFIX,SEARCH+"1&q=a",
                SEARCH+"1&q="+SUFFIX,SEARCH+"1&q=a"+SUFFIX+"&q=other",SEARCH+"1&q=a%0A"+SUFFIX,SEARCH+"1&q=a+b"+SUFFIX,
                SEARCH+"1&q="+String.join("",Collections.nCopies(241,"a"))+SUFFIX}) get(path,-1);
        for (String tail:new String[]{"/issues","/branches?per_page=30&page=0","/branches?per_page=30&page=1&token=oops",
                "/branches/guide/rent","/branches/guide%2F..%2Frent","/branches/%2Frent","/branches/guide%252Frent","/branches/%E0%80%AF",
                "/branches/feature%3Fpage%3D2","/branches/main.lock","/branches/ref%0A","/forks?sort=oldest&per_page=30&page=1",
                "/git/matching-refs/pull/123","/git/ref/tags/v1","/git/ref/heads/a%2Fb","/git/ref/heads/a//b","/git/tags/abcdeff",
                "/commits/abcdef","/commits/HEAD","/compare/"+SHA+".."+SHA,"/contents/../.env?ref=HEAD","/contents/a%2Fb?ref=HEAD",
                "/contents/%2e%2e?ref=HEAD","/contents/%252E%252E?ref=HEAD","/contents/a%5Cb?ref=HEAD","/contents/a%00?ref=HEAD",
                "/contents/a%?ref=HEAD","/contents/a%GG?ref=HEAD","/contents/a%23b?ref=HEAD","/contents/中文?ref=HEAD","/contents/a?ref=main",
                "/contents/a?ref=HEAD&ref=HEAD","/readme?ref=HEAD","/git/trees/HEAD?recursive=0","/releases/0","/releases/latest",
                "/releases?per_page=30&page=1","/releases/1/assets"}) get(ROOT+tail,-1);
        for (String path:new String[]{ROOT,ROOT+"/contents?ref=HEAD",ROOT+"/contents/?ref=HEAD",ROOT+"/readme",ROOT+"/branches/main",
                "/repositories/17",SEARCH+"1&q=a"+SUFFIX}) call(params(path,true),403);
        JSONObject old=params(ROOT+"/branches/main",false).put("method","GET");
        check(new JSONObject(session.handle("api",old.toString())).getInt("status")==403,"Old API must remain restricted");
    }
    static void routes() throws Exception {
        expect(ROOT,200,OPEN.substring(0,OPEN.length()-1)+",\"parent\":"+HIDDEN+",\"source\":"+OPEN+",\"temp_clone_token\":\"HIDDEN\"}");
        check(get(ROOT,200).getJSONObject("data").has("source"),"Public parent");
        expect(ROOT,200,OPEN); get(ROOT,200); // explicit reads are never cached
        String commit="{\"sha\":\""+SHA+"\",\"url\":\"HIDDEN\",\"commit\":{\"message\":\"ok\",\"author\":{\"name\":\"reader\",\"email\":\"HIDDEN\"}}}";
        String branch="{\"name\":\"guide/rent\",\"commit\":"+commit+",\"protection\":\"HIDDEN\"}";
        String ref="{\"ref\":\"refs/heads/guide/rent\",\"object\":{\"type\":\"commit\",\"sha\":\""+SHA+"\",\"url\":\"HIDDEN\"}}";
        String branches=ROOT+"/branches?per_page=30&page=2", encoded=ROOT+"/branches/guide%2Frent";
        expect(branches,200,"["+branch+"]"); get(branches,200);
        expect(encoded,200,branch);
        check(get(encoded,200).getJSONObject("data").getJSONObject("commit").getString("sha").equals(SHA),"Branch commit");
        for (String tail:new String[]{"/git/matching-refs/heads/guide/rent","/git/matching-refs/tags/v1.2.3"}) {
            expect(ROOT+tail,200,"["+ref+"]"); get(ROOT+tail,200);
        }
        for (String tail:new String[]{"/git/ref/heads/guide/%E4%B8%AD%E6%96%87","/git/tags/"+SHA}) {
            expect(ROOT+tail,200,ref); get(ROOT+tail,200);
        }
        for (String tail:new String[]{"/commits/012ABcd","/commits/"+SHA}) {
            expect(ROOT+tail,200,commit); get(ROOT+tail,200);
        }
        String compare=ROOT+"/compare/"+SHA+"..."+SHA, tree=ROOT+"/git/trees/HEAD?recursive=1";
        expect(compare,200,"{\"base_commit\":"+commit+",\"commits\":["+commit+"],\"files\":[{\"patch\":\"+ok\",\"raw_url\":\"HIDDEN\"}]}");
        check(get(compare,200).getJSONObject("data").getJSONArray("files").getJSONObject(0).has("patch"),"Diff fields");
        expect(tree,200,"{\"tree\":[{\"path\":\"book.md\",\"url\":\"HIDDEN\"}]}"); get(tree,200);
        for (String tail:new String[]{"/contents?ref=HEAD","/contents/?ref="+SHA,FILE,"/readme","/readme?ref="+SHA}) {
            expect(ROOT+tail,200,"{}"); get(ROOT+tail,200);
        }
        String path="/repos/TEAM/book"+FILE;
        String file="{\"type\":\"file\",\"path\":\"README.md\",\"download_url\":\"HIDDEN\",\"_links\":{\"git\":\"HIDDEN\"}}";
        expect(path,200,file); check(get(path,200).getJSONObject("data").has("path"),"File fields");
        expect(ROOT+"/contents?ref=HEAD",200,"["+file+"]"); get(ROOT+"/contents?ref=HEAD",200);
        expect(path,200,"["+file+"]").raw().header("Content-Type","application/json; charset=utf-8"); call(params(path,true),502);
        expect(path,200,"中文读物\n").raw().header("Content-Type","application/vnd.github.raw+json");
        check("中文读物\n".equals(call(params(path,true),200).getString("data")),"Raw UTF-8");
        expect(path,200,"").raw().bytes=new byte[]{(byte)0xc3,0x28}; call(params(path,true),502);
        expect(path,200,"").raw().bytes=new byte[1_048_577]; call(params(path,true),413);
        expect(path,200,"").bytes=new byte[5_000_001]; get(path,413);
        expect(path,200,"\"not a document\""); get(path,502);
        expect(path,200,"{}[]"); get(path,502);
        expect("/repositories/17",200,OPEN); get("/repositories/17",200);
        expect("/repositories/18",200,OPEN); get("/repositories/18",404);
    }
    static void filters() throws Exception {
        String mixed="["+OPEN+","+HIDDEN+","+INTERNAL+",{\"full_name\":\"a/b\"}]";
        String authors="/search/users?per_page=10&q=Octo-cat%20in%3Alogin";
        expect(authors,200,"{\"items\":[{\"login\":\"octo-cat\",\"type\":\"Organization\",\"email\":\"HIDDEN\"},{\"login\":\"bad/name\",\"type\":\"User\"},{\"login\":\"HIDDEN\",\"type\":\"Bot\"}]}");
        JSONArray people=get(authors,200).getJSONObject("data").getJSONArray("items");
        check(people.length()==1 && people.getJSONObject(0).length()==2 && people.getJSONObject(0).getString("login").equals("octo-cat"),"Author projection");
        get(authors+"&q=evil",403); get(authors.replace("Octo-cat","a--b"),403); call(params(authors,true),403);
        JSONArray onlyPublic=GitHubPublic.starPage(new JSONArray(mixed));
        check(onlyPublic.length()==1 && !onlyPublic.toString().contains("HIDDEN"),"Star list must not leak private fields");
        for (String page:new String[]{"1","2&sort=stars","40&sort=updated"}) {
            String search=SEARCH+page+"&q=%E4%B8%AD%E6%96%87%20C%2B%2B"+SUFFIX;
            expect(search,200,"{\"items\":"+mixed+"}");
            check(get(search,200).getJSONObject("data").getJSONArray("items").length()==1,"Search filter");
        }
        String forks=ROOT+"/forks?sort=newest&per_page=30&page=3";
        expect(forks,200,mixed).header("Link","<https://other.invalid/HIDDEN>; rel=\"next\"").header("X-RateLimit-Remaining","987");
        JSONObject r=get(forks,200);
        check(r.getBoolean("more") && r.getInt("remaining")==987 && r.getJSONArray("data").length()==1,"Fork filter / pagination");
        String releases=ROOT+"/releases?per_page=30", single=ROOT+"/releases/7";
        String draft="{\"id\":7,\"draft\":true,\"body\":\"HIDDEN\"}";
        String published="{\"id\":7,\"draft\":false,\"assets\":[{\"browser_download_url\":\"ok\"},{\"private\":true,\"name\":\"HIDDEN\"}]}";
        expect(releases,200,"["+draft+","+published+",{}]").header("Link","<previous>; rel=prev");
        r=get(releases,200); check(r.getJSONArray("data").length()==1 && !r.getBoolean("more"),"Draft filter");
        expect(single,200,draft); get(single,404);
        expect(single,200,published);
        check(get(single,200).getJSONObject("data").getJSONArray("assets").getJSONObject(0).has("browser_download_url"),"Asset projection");
        expect(ROOT,200,HIDDEN); get(ROOT,404);
        for (String denied:new String[]{HIDDEN,INTERNAL,"{}",OPEN.replace("Team/Book","Team/Other"),OPEN.replace("false","\"false\""),
                new JSONObject(OPEN).put("owner",new JSONObject().put("login","another")).toString(),new JSONObject(OPEN).put("name","another").toString()}) {
            expect(ROOT,200,denied); get(ROOT+"/readme",404);
        }
    }
    static void redirects() throws Exception {
        for (String loc:new String[]{"/repositories/17","/repos/Team/Book"}) {
            expect(ROOT,301,"HIDDEN").header("Location","https://api.github.com"+loc);
            check(loc.equals(get(ROOT,301).getString("location")),"Safe metadata redirect");
        }
        for (String loc:new String[]{"//api.github.com"+ROOT,"https://api.github.com.evil.invalid"+ROOT,"https://api.github.com@other.invalid"+ROOT,
                "http://api.github.com"+ROOT,ROOT+"?x=HIDDEN",ROOT+"/readme","/repositories/17#token","/repos/a/.."}) {
            expect(ROOT,302,"HIDDEN").header("Location",loc); check(!get(ROOT,302).has("location"),"Unsafe redirect");
        }
        expect(ROOT,307,"HIDDEN").header("Location",ROOT); check(!get(ROOT+FILE,307).has("location"),"Preflight redirect");
        expect(ROOT,200,OPEN); expect(ROOT+FILE,308,"HIDDEN").raw().header("Location",ROOT);
        check(!call(params(ROOT+FILE,true),308).has("location"),"File redirect");
    }
    static void statusAndSessions() throws Exception {
        for (int code:new int[]{0,304,403,404,409,422,503}) { expect(ROOT,code,"HIDDEN"); get(ROOT,code); }
        expect(ROOT,200,OPEN).header("X-RateLimit-Remaining","0").header("X-RateLimit-Reset","2000000000");
        check(get(ROOT+FILE,429).getLong("reset")==2000000000L,"No child after last quota"); get(ROOT,429);
        String search=SEARCH+"1&q=book"+SUFFIX;
        expect(search,403,"HIDDEN").header("Retry-After","10").header("X-RateLimit-Remaining","3");
        check(get(search,429).getInt("retryAfter")==10,"Secondary quota"); get(search,429);
        login("alice"); expect(ROOT,403,"HIDDEN").header("Retry-After","Sun, 06 Nov 1994 08:49:37 GMT");
        check(get(ROOT,429).getInt("retryAfter")==0,"HTTP date parsed as seconds");
        login("alice"); expect(ROOT,401,"HIDDEN"); get(ROOT+FILE,401); get(ROOT,401); get(search,401);
        verify("bob",409);
        check(new JSONObject(session.handle("recheck","{\"as\":\"alice\",\"path\":\"/user\"}")).getInt("status")==400,"No generic transport");
        for (int code:new int[]{0,401,403,429,503}) {profile(code,"HIDDEN"); verify("alice",code);get(ROOT,401);}
        profile(200,"{}");verify("alice",502);get(ROOT,401);
        profile(200,"{\"login\":\"bob\"}");verify("alice",409);get(ROOT,401);
        profile(200,"{\"login\":\"alice\"}");check(!verify("alice",200).getBoolean("saved"),"No forced persistence");
        expect(ROOT,200,OPEN);expect(ROOT+FILE,200,"{}");get(ROOT+FILE,200);
        expect(search,429,"HIDDEN").header("Retry-After","45");get(search,429);
        expect(ROOT,401,"HIDDEN");get(ROOT,401);profile(200,"{\"login\":\"alice\"}");verify("alice",200);
        get(search,429);expect(ROOT,200,OPEN);expect(ROOT+FILE,200,"{}");get(ROOT+FILE,200);
        profile(200,"{\"login\":\"alice\"}").changeSession=true;verify("alice",409);
        login("alice"); expect(ROOT,200,OPEN).changeSession=true; get(ROOT+FILE,409);
        expect(ROOT,200,OPEN); expect(ROOT+FILE,200,"{}").changeSession=true; get(ROOT+FILE,409);
        expect(ROOT,200,OPEN); expect(ROOT+FILE,200,"{}"); get(ROOT+FILE,200);
        session.handle("logout","{}");verify("alice",409);login("bob"); call(params(ROOT,false).put("as","alice"),401);
        expect(ROOT,200,HIDDEN); get(ROOT+FILE,404);
        expect(ROOT,429,"HIDDEN").header("Retry-After","HIDDEN").header("X-RateLimit-Reset","-1");
        JSONObject r=get(ROOT,429); check(!r.has("reset") && !r.has("retryAfter"),"Invalid quota headers");
        session.handle("logout","{}"); get(ROOT,401);
    }
    public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol->new URLStreamHandler(){
            protected URLConnection openConnection(URL url) { return new Memory(url); }
        });
        ClassLoader loader=SharedPreferences.class.getClassLoader();
        SharedPreferences.Editor editor=(SharedPreferences.Editor)java.lang.reflect.Proxy.newProxyInstance(loader,
            new Class[]{SharedPreferences.Editor.class},(p,m,a)->m.getName().equals("commit") ? true : p);
        boolean[] kept={true};
        SharedPreferences locked=(SharedPreferences)java.lang.reflect.Proxy.newProxyInstance(loader,
            new Class[]{SharedPreferences.class},(p,m,a)->{
                if(m.getName().equals("contains"))return kept[0];
                if(m.getName().equals("edit")){kept[0]=false;return editor;}
                return "";
            });
        session=new GitHubSession(locked,()->{throw new Exception("Unavailable test keystore");});
        check(new JSONObject(session.handle("current","{}")).getInt("status")==401 && kept[0],"Locked keystore is not guest mode");
        get(ROOT,401);
        check(new JSONObject(session.handle("logout","{}")).getInt("status")==200 && !kept[0],"Explicit logout clears saved session");
        SharedPreferences prefs=(SharedPreferences)java.lang.reflect.Proxy.newProxyInstance(loader,
            new Class[]{SharedPreferences.class},(p,m,a)->m.getName().equals("edit") ? editor : false);
        session=new GitHubSession(prefs,()->null);
        denied(); routes(); filters(); redirects(); statusAndSessions();recovery(loader);
        System.out.println("PASS: publicGet, "+opened+" in-memory HTTPS requests; bearer, routes, public-only, quotas, redirects, sizes and sessions");
    }
}
