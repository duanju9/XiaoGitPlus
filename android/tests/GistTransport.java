// Runs the staged GitHubSession class with an in-memory HTTPS handler and Android org.json.
package local.xiaogit.reader;
import android.content.SharedPreferences;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
public class GistTransport {
    static final String device="12ab".repeat(8),filename="xiaogit-sync-v1-"+device+".txt";
    static String scopes="public_repo, read:discussion",content="XGS1.AAAAAAAAAAAAAAAAAAAAAA==.AAAAAAAAAAAAAAAA."+"a+/3".repeat(50000);
    static int writes,owner=42;
    static boolean shared=false,corrupt=false;
    static JSONObject saved;
    static JSONObject gist() throws Exception {
        JSONObject file=new JSONObject().put("filename",filename).put("size",content.length()).put("truncated",corrupt).put("content",content);
        return new JSONObject().put("owner",new JSONObject().put("id",owner)).put("id","f123").put("public",shared).put("description","XiaoGit encrypted sync v1").put("files",new JSONObject().put(filename,file));
    }
    static class Memory extends HttpURLConnection {
        ByteArrayOutputStream body=new ByteArrayOutputStream();
        Memory(URL url){super(url);}
        public void setRequestMethod(String m){method=m;}
        public void connect(){}public void disconnect(){}public boolean usingProxy(){return false;}
        public OutputStream getOutputStream(){return body;}
        public String getHeaderField(String name){return "X-OAuth-Scopes".equals(name)?scopes:null;}
        public int getResponseCode(){return method.equals("POST")?201:200;}
        public InputStream getInputStream(){
            try{
                assert url.getHost().equals("api.github.com")&&!getInstanceFollowRedirects();
                assert "Bearer fake-test".equals(getRequestProperty("Authorization"));
                String route=url.getFile(),data;
                if(route.equals("/user"))data="{\"id\":42,\"login\":\"alice\"}";
                else if(route.equals("/gists?per_page=100&page=1")){
                    JSONArray list=new JSONArray().put(new JSONObject("{\"id\":\"abc123\",\"files\":{\"unrelated.txt\":{}},\"description\":\"other file\"}"));
                    if(saved!=null)list.put(gist());data=list.toString();
                }else if(method.equals("GET")&&route.equals("/gists/f123"))data=gist().toString();
                else{
                    JSONObject request=new JSONObject(body.toString("UTF-8"));
                    assert request.getJSONObject("files").length()==1;
                    if(method.equals("POST"))assert saved==null&&route.equals("/gists")&&!request.getBoolean("public");
                    else assert method.equals("PATCH")&&route.equals("/gists/f123")&&!request.has("public");
                    writes++;content=request.getJSONObject("files").getJSONObject(filename).getString("content");saved=gist();data=saved.toString();
                }
                return new ByteArrayInputStream(data.getBytes(StandardCharsets.UTF_8));
            }catch(Exception e){throw new AssertionError(e);}
        }
    }
    static GitHubSession session;
    static JSONObject call(String action,int status,String id) throws Exception {
        JSONObject p=new JSONObject().put("as","alice").put("device",device).put("uid","42").put("id",id).put("content",content);
        JSONObject r=new JSONObject(session.handle(action,p.toString()));assert r.getInt("status")==status:action+":"+r.getInt("status");return r.optJSONObject("data");
    }
    public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol->new URLStreamHandler(){protected URLConnection openConnection(URL url){return new Memory(url);}});
        SharedPreferences fake=(SharedPreferences)java.lang.reflect.Proxy.newProxyInstance(SharedPreferences.class.getClassLoader(),new Class[]{SharedPreferences.class},(p,m,a)->false);
        session=new GitHubSession(fake,()->null);
        for(String name:new String[]{"bearer","login"}){java.lang.reflect.Field f=GitHubSession.class.getDeclaredField(name);f.setAccessible(true);f.set(session,name.equals("bearer")?"fake-test":"alice");}
        call("syncList",403,"");scopes+=", gist";
        java.lang.reflect.Field bound=GitHubSession.class.getDeclaredField("accountId");bound.setAccessible(true);
        bound.setLong(session,43);call("syncList",409,"");call("syncWrite",409,"");assert writes==0;
        bound.setLong(session,42);
        call("syncWrite",409,"");assert call("syncList",200,"").getJSONArray("items").length()==0;
        call("syncWrite",200,"");call("syncWrite",409,"");assert writes==1;
        assert call("syncList",200,"").getJSONArray("items").length()==1;
        call("syncRead",412,"abca");call("syncRead",200,"f123");call("syncWrite",200,"f123");
        call("syncList",200,"");call("syncRead",200,"f123");content=content+"aaaa";call("syncWrite",412,"f123");
        shared=true;call("syncList",412,"");shared=false;owner=43;call("syncList",412,"");owner=42;corrupt=true;call("syncList",412,"");
        assert writes==2;System.out.println("PASS: native Gist scope, list filtering, 200 KB create/read/update, changed records, public, foreign owner and truncation guards");
    }
}
