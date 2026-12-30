package local.xiaogit.reader;

import android.content.SharedPreferences;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.concurrent.Callable;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.*;

/** Only the bundled GitHub reader uses this transport; never give its bearer to WebView. */
final class GitHubSession {
    private static final String API = "https://api.github.com";
    // Public identifier for the community Android client. Device Flow has no client secret.
    private static final String DEFAULT_CLIENT = "Ov23liYFWUIlgQR7LAe3";
    private static final String REPO = "[A-Za-z0-9-]+/[A-Za-z0-9_.-]+";
    private final SharedPreferences store;
    private final Callable<SecretKey> deviceKey;
    private String bearer = "", login = "", device = "", client = "";
    private String displayCode = "";
    private boolean deviceGist, restoreFailed;
    private final Object syncLock = new Object();
    private SyncIndex syncIndex;
    private GitHubPublic publicReads = new GitHubPublic();
    private long validUntil,accountId;
    private int generation, retentionChange;
    GitHubSession(SharedPreferences prefs, Callable<SecretKey> key) {
        store = prefs; deviceKey = key;
        if (store.contains("data")) try {
            JSONObject saved=storedLogin();
            login=saved.getString("login"); bearer=saved.getString("token"); accountId=saved.optLong("id",0);
        } catch (Exception ignored) {
            // A temporarily unavailable keystore is not a logout. Keep the
            // encrypted record, and prevent anonymous requests until resolved.
            restoreFailed=true;
        }
    }
    private JSONObject storedLogin() throws Exception {
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,deviceKey.call(),new GCMParameterSpec(128,Base64.decode(store.getString("iv",""),2)));
        c.updateAAD(bytes("github-v1"));
        JSONObject saved=new JSONObject(new String(c.doFinal(Base64.decode(store.getString("data",""),2)),StandardCharsets.UTF_8));
        if (saved.getString("login").isEmpty() || saved.getString("token").isEmpty()) throw new JSONException("Incomplete stored login");
        return saved;
    }
    private boolean writeStoredLogin(String iv,String data) {
        SharedPreferences.Editor edit=store.edit().clear();
        if (data!=null) edit.putString("iv",iv).putString("data",data);
        return edit.commit();
    }
    // Called under the account lock. Finish encryption before touching the old record.
    private int storeLogin(String name,String token,long id,boolean remember) {
        String iv=null,data=null;
        if (remember) try {
            Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE,deviceKey.call()); c.updateAAD(bytes("github-v1"));
            byte[] plain=bytes(new JSONObject().put("login",name).put("token",token).put("id",id).toString());
            iv=Base64.encodeToString(c.getIV(),Base64.NO_WRAP);
            data=Base64.encodeToString(c.doFinal(plain),Base64.NO_WRAP);
        } catch (Exception locked) { return 423; }
        try {
            String old=store.contains("data") ? store.getString("data","") : null;
            String oldIv=old==null ? null : store.getString("iv","");
            if (writeStoredLogin(iv,data)) return 200;
            // Android may have changed the in-process preferences even on a
            // failed commit. Don't report a failed opt-in as saved on reopen.
            writeStoredLogin(oldIv,old);
        } catch (RuntimeException failed) { /* Report storage failure, not a network outage. */ }
        return 507;
    }
    private static byte[] bytes(String value) { return value.getBytes(StandardCharsets.UTF_8); }
    private static JSONObject response(int code, Object data) throws JSONException {
        return new JSONObject().put("status",code).put("data",data);
    }
    private synchronized JSONObject current() throws JSONException {
        if (restoreFailed) return response(401,false);
        return response(200, new JSONObject().put("login", login).put("saved",store.contains("data")));
    }
    private synchronized void resetDevice() {
        generation++; client=""; device=""; displayCode=""; validUntil=0;
        deviceGist=false; syncIndex=null; publicReads=new GitHubPublic();
    }
    synchronized String activationCode(int ticket) {
        return ticket==generation && validUntil>android.os.SystemClock.elapsedRealtime() ? displayCode : "";
    }
    private JSONObject connect(String token, boolean remember, int gen, boolean gist) throws Exception {
        if (!token.matches("[A-Za-z0-9_.-]{12,512}")) return response(401,false);
        JSONObject profile = send(API+"/user", "GET", token, null, gist);
        int status=profile.getInt("status");
        if (status!=200) return response(status>=400 ? status : 502,false);
        JSONObject data=profile.optJSONObject("data");
        if (data==null || !(data.opt("login") instanceof String) || data.getString("login").isEmpty()) return response(502,false);
        String name=data.getString("login");
        long id=data.optLong("id",0);
        synchronized(this) {
            if (gen != generation) return response(409,false);
            String expectedLogin=login;
            long expectedId=accountId;
            if (restoreFailed) {
                // A failed cold start must not turn renewal into an account switch.
                JSONObject previous;
                try { previous=storedLogin(); } catch (Exception locked) { return response(423,false); }
                expectedLogin=previous.getString("login"); expectedId=previous.optLong("id",0);
            }
            if (!expectedLogin.isEmpty() && (!expectedLogin.equalsIgnoreCase(name) || expectedId>0 && id!=expectedId)) {
                resetDevice();
                return response(409,false);
            }
            status=storeLogin(name,token,id,remember);
            if (status!=200) return response(status,false);
            bearer=token; login=name; accountId=id; restoreFailed=false; resetDevice();
            return current();
        }
    }
    // User-initiated only. No generic URL, token or response body crosses the bridge.
    private JSONObject recheck(JSONObject p,boolean retain) throws Exception {
        if (p.length()!=(retain ? 2 : 1) || !(p.opt("as") instanceof String) ||
                retain && !(p.opt("remember") instanceof Boolean)) return response(400,false);
        final int gen,change;
        final String user,secret;
        final long uid;
        final GitHubPublic reader;
        final boolean restoring;
        synchronized(this) {
            if (!login.equals(p.getString("as"))) return response(409,false);
            gen=generation; reader=publicReads; restoring=restoreFailed;
            if (retain) {
                if (restoring || login.isEmpty() || bearer.isEmpty()) return response(409,false);
                retentionChange++;
                // Opt-out must work offline, even if GitHub has revoked the token
                // or the device key is locked. Supersede any unfinished opt-in.
                if (!p.getBoolean("remember")) {
                    int status=storeLogin(login,bearer,accountId,false);
                    return status==200 ? current() : response(status,false);
                }
            }
            change=retentionChange;
            if (restoring && login.isEmpty() && bearer.isEmpty()) {
                JSONObject saved;
                try { saved=storedLogin(); } catch (Exception locked) { return response(423,false); }
                user=saved.getString("login"); secret=saved.getString("token"); uid=saved.optLong("id",0);
            } else {
                if (login.isEmpty() || bearer.isEmpty()) return response(409,false);
                user=login; secret=bearer; uid=accountId;
            }
        }
        JSONObject result=send(API+"/user","GET",secret,null);
        synchronized(this) {
            if (reader!=publicReads || gen!=generation || restoring!=restoreFailed ||
                    retain && change!=retentionChange ||
                    (!restoring && (!user.equals(login) || !secret.equals(bearer)))) return response(409,false);
            int status=result.getInt("status");
            if (status!=200) return response(status>=400 ? status : 502,false);
            JSONObject data=result.optJSONObject("data");
            if (data==null || !(data.opt("login") instanceof String)) return response(502,false);
            long id=data.optLong("id",0);
            if (!user.equalsIgnoreCase(data.getString("login")) || (uid>0 && id!=uid)) return response(409,false);
            if (retain) {
                if (id<=0 || !(data.opt("id") instanceof Integer || data.opt("id") instanceof Long)) return response(502,false);
                status=storeLogin(user,secret,id,true);
                if (status!=200) return response(status,false);
            } else publicReads=reader.revalidated();
            if (restoring) { login=user; bearer=secret; restoreFailed=false; }
            accountId=id;
            return current();
        }
    }
    String handle(String action, String raw) {
        if ("publicGet".equals(action)) {
            final GitHubPublic reader;
            final int gen;
            final String user,secret;
            synchronized(this) { reader=publicReads; gen=generation; user=login; secret=bearer; }
            // Do not hold the account lock over a metadata check or the actual read.
            String result=reader.handle(raw,user,secret,()->currentSession(gen,user,secret,reader));
            return currentSession(gen,user,secret,reader) ? result : "{\"status\":409,\"data\":false}";
        }
        try { return run(action, new JSONObject(raw)).toString(); }
        catch (Exception ignored) { return "{\"status\":0}"; }
    }
    private synchronized boolean currentSession(int gen,String user,String secret,GitHubPublic reader) {
        return gen==generation && login.equals(user) && bearer.equals(secret) && reader==publicReads;
    }
    private JSONObject run(String action, JSONObject p) throws Exception {
        if (action.equals("recheck") || action.equals("retain")) return recheck(p,action.equals("retain"));
        final String secret, code, clientId, user;
        final int gen;
        final boolean gist;
        synchronized(this) {
            if (action.equals("current")) return current();
            if (action.equals("cancel") || action.equals("logout")) {
                resetDevice();
                if (action.equals("logout")) {
                    if (!store.edit().clear().commit()) return response(507,false);
                    bearer=""; login=""; accountId=0; restoreFailed=false;
                }
                return current();
            }
            gist=action.equals("begin") ? Boolean.TRUE.equals(p.opt("gist")) : deviceGist;
            if (action.equals("begin") && gist && p.has("as") && !login.equals(p.opt("as"))) return response(401,false);
            if (action.equals("begin") || action.equals("token")) resetDevice();
            secret=bearer; user=login; code=device; clientId=client; gen=generation;
        }
        if (action.equals("token")) return connect(p.getString("token"),Boolean.TRUE.equals(p.opt("remember")),gen,false);
        if (action.equals("begin")) {
            String id = p.optString("client", "").trim();
            if (id.isEmpty()) id=DEFAULT_CLIENT;
            if (!id.matches("[A-Za-z0-9]{8,100}")) return response(400,false);
            JSONObject result = send("https://github.com/login/device/code", "POST", "", new JSONObject()
                .put("client_id",id).put("scope",gist ? "public_repo read:discussion gist" : "public_repo read:discussion"));
            if (result.getInt("status")!=200) return result;
            JSONObject data = result.optJSONObject("data");
            if (data==null || !data.has("device_code") || !"https://github.com/login/device".equals(data.optString("verification_uri"))) return response(400,false);
            String visible=data.getString("user_code");
            int ttl=Math.min(900,data.optInt("expires_in",900));
            if(!visible.matches("[A-Z0-9]{4}-[A-Z0-9]{4}") || ttl<=0) return response(400,false);
            synchronized(this) {
                if (generation!=gen) return response(409,false);
                client=id; device=data.getString("device_code"); deviceGist=gist;
                displayCode=visible;validUntil=android.os.SystemClock.elapsedRealtime()+ttl*1000L;
            }
            return response(200,new JSONObject().put("user_code",visible).put("ticket",gen)
                .put("expires_in",ttl).put("interval",data.optInt("interval",5)));
        }
        if (action.equals("poll")) {
            if (code.isEmpty() || p.optInt("ticket",-1)!=gen || activationCode(gen).isEmpty()) return response(409,false);
            JSONObject result = send("https://github.com/login/oauth/access_token", "POST", "", new JSONObject()
                .put("client_id",clientId).put("device_code",code).put("grant_type","urn:ietf:params:oauth:grant-type:device_code"));
            if (result.getInt("status")!=200) return result;
            JSONObject data = result.optJSONObject("data");
            if (data == null) return response(400,false);
            if (data.has("access_token")) return connect(data.getString("access_token"),Boolean.TRUE.equals(p.opt("remember")),gen,gist);
            return response(200, new JSONObject().put("error",data.optString("error","unknown")));
        }
        if (action.equals("syncList") || action.equals("syncRead") || action.equals("syncWrite")) {
            if (secret.isEmpty() || user.isEmpty() || !user.equals(p.opt("as"))) return response(401,false);
            // Serialize sync operations without holding the login lock over the network.
            synchronized(syncLock) {
                try {
                    JSONObject data=sync(action,p,secret,user,gen);
                    synchronized(this) {
                        checkSession(gen);
                        return response(200,data);
                    }
                } catch (SyncFailure e) { return response(e.status,false); }
            }
        }
        if (!action.equals("api") || secret.isEmpty() || !user.equals(p.optString("as"))) return response(401,false);
        String method = p.getString("method"), path = p.getString("path");
        JSONObject body = p.optJSONObject("body");
        if (path.contains("..") || path.contains("/./") || path.length()>600) return response(400,false);
        String repo = "/repos/"+REPO;
        boolean allowed = false;
        if (method.equals("GET")) {
            allowed = path.matches("(/user/(starred|following)|/users/[A-Za-z0-9-]+/(received_events|events)/public|"+repo+"(/readme|/releases|/git/trees/HEAD|/issues(/[0-9]+(/comments)?|/comments/[0-9]+)?)?)([?][a-z0-9_=&]+)?") || path.matches("/user/starred/"+REPO);
            body=null;
        } else if (method.equals("PUT") || method.equals("DELETE")) {
            allowed = path.matches("/user/starred/"+REPO); body=null;
        } else if (method.equals("POST") && path.equals("/graphql") && body != null) {
            String query = body.getString("query").trim();
            allowed = query.startsWith("query Reader") && !query.contains("mutation") && !query.contains("subscription");
        } else if (body != null && (method.equals("POST") || method.equals("PATCH"))) {
            allowed = path.matches(repo + (method.equals("POST") ? "/issues(/[0-9]+/comments)?" : "/issues/(comments/)?[0-9]+"));
            JSONObject safe = new JSONObject().put("body", body.getString("body"));
            if (body.has("title")) safe.put("title", body.getString("title"));
            body = safe;
        }
        if (!allowed) return response(403,false);
        if (method.equals("GET") && path.matches("/user/starred[?]per_page=20&page=[1-9][0-9]{0,5}")) {
            JSONObject page=send(API+path,method,secret,null);
            if (page.getInt("status")==200) page.put("data",GitHubPublic.starPage(page.optJSONArray("data")));
            return page;
        }
        if (path.equals("/user/starred") || path.startsWith("/user/starred?")) return response(403,false);
        return send(API+path,method,secret,body);
    }

    // Sync never accepts a caller-supplied URL, filename, visibility, or JSON body.
    // Only a complete inventory for this login can authorize a subsequent write.
    private static final String SYNC_DESC="XiaoGit encrypted sync v1";
    private static final String SYNC_PREFIX="xiaogit-sync-v1-";
    private static final int SYNC_LIMIT=500000;
    private static final class SyncFailure extends Exception {
        final int status;
        SyncFailure(int status) { this.status=status; }
    }
    private static final class SyncIndex {
        final String uid;
        final HashMap<String,String> devices=new HashMap<>();
        final HashMap<String,byte[]> read=new HashMap<>();
        SyncIndex(String uid) { this.uid=uid; }
    }
    private synchronized void checkSession(int gen) throws SyncFailure {
        if (gen!=generation || bearer.isEmpty() || login.isEmpty()) throw new SyncFailure(409);
    }
    private JSONObject syncRequest(String secret,int gen,String path,String method,JSONObject body) throws Exception {
        checkSession(gen);
        JSONObject result=send(API+path,method,secret,body,true);
        checkSession(gen);
        int status=result.getInt("status");
        if (status!=(method.equals("POST") ? 201 : 200)) throw new SyncFailure(status>=200 && status<300 ? 412 : status);
        return result;
    }
    private static String uidOf(JSONObject user) throws SyncFailure {
        Object id=user==null ? null : user.opt("id");
        if (!(id instanceof Long || id instanceof Integer) || ((Number)id).longValue()<=0) throw new SyncFailure(412);
        return id.toString();
    }
    private static String gistId(JSONObject gist) throws SyncFailure {
        Object id=gist==null ? null : gist.opt("id");
        if (!(id instanceof String) || !((String)id).matches("[0-9a-f]{1,64}")) throw new SyncFailure(412);
        return (String)id;
    }
    private static String filename(String device) { return SYNC_PREFIX+device+".txt"; }
    private static boolean truncated(JSONObject data) {
        return data.has("truncated") && !Boolean.FALSE.equals(data.opt("truncated"));
    }
    // A renamed/corrupted sync record must not be mistaken for a fresh account.
    private static String identify(JSONObject gist,String uid,boolean listing) throws SyncFailure {
        JSONObject files=gist.optJSONObject("files");
        if (files==null || truncated(gist)) throw new SyncFailure(412);
        boolean ours=SYNC_DESC.equalsIgnoreCase(gist.optString("description","").trim());
        String name="";
        Iterator<String> names=files.keys();
        while (names.hasNext()) {
            name=names.next();
            if (name.toLowerCase(Locale.ROOT).startsWith(SYNC_PREFIX)) ours=true;
        }
        if (!ours && listing) return null;
        if (!SYNC_DESC.equals(gist.opt("description")) || !Boolean.FALSE.equals(gist.opt("public")) ||
                !uid.equals(uidOf(gist.optJSONObject("owner"))) || files.length()!=1 ||
                !name.matches(SYNC_PREFIX+"[0-9a-f]{32}[.]txt")) throw new SyncFailure(412);
        JSONObject file=files.optJSONObject(name);
        if (file==null || !name.equals(file.opt("filename")) || truncated(file)) throw new SyncFailure(412);
        Object size=file.opt("size");
        if (!(size instanceof Long || size instanceof Integer) || ((Number)size).longValue()<=0) throw new SyncFailure(412);
        if (((Number)size).longValue()>SYNC_LIMIT) throw new SyncFailure(413);
        return name.substring(SYNC_PREFIX.length(),SYNC_PREFIX.length()+32);
    }
    private static boolean base64(String text,int length) {
        if (text.isEmpty() || text.length()%4!=0) return false;
        try {
            byte[] data=Base64.decode(text,Base64.NO_WRAP);
            return (length==0 ? data.length>=16 : data.length==length) &&
                Base64.encodeToString(data,Base64.NO_WRAP).equals(text);
        } catch (IllegalArgumentException invalid) { return false; }
    }
    private static String envelope(Object raw) throws SyncFailure {
        if (!(raw instanceof String)) throw new SyncFailure(412);
        String value=(String)raw;
        if (value.length()>SYNC_LIMIT) throw new SyncFailure(413);
        // Canonical standard Base64; fixed-width delimiters, no recursive regex on ciphertext.
        if (value.length()<71 || !value.startsWith("XGS1.") || value.charAt(29)!='.' || value.charAt(46)!='.' ||
                !base64(value.substring(5,29),16) || !base64(value.substring(30,46),12) || !base64(value.substring(47),0))
            throw new SyncFailure(412);
        return value;
    }
    private static String checkedContent(JSONObject gist,String uid,String id,String device) throws SyncFailure {
        if (!id.equals(gistId(gist)) || !device.equals(identify(gist,uid,false))) throw new SyncFailure(412);
        JSONObject file=gist.optJSONObject("files").optJSONObject(filename(device));
        String value=envelope(file.opt("content"));
        if (!Boolean.FALSE.equals(file.opt("truncated")) || file.optLong("size")!=value.length()) throw new SyncFailure(412);
        return value;
    }
    private JSONObject inventory(String secret,String login,int gen) throws Exception {
        synchronized(this) { checkSession(gen); syncIndex=null; }
        JSONObject profile=syncRequest(secret,gen,"/user","GET",null).optJSONObject("data");
        if (profile==null || !login.equalsIgnoreCase(profile.optString("login",""))) throw new SyncFailure(409);
        SyncIndex index=new SyncIndex(uidOf(profile));
        synchronized(this) {
            checkSession(gen);
            if (accountId>0 && !Long.toString(accountId).equals(index.uid)) throw new SyncFailure(409);
        }
        HashSet<String> seen=new HashSet<>();
        JSONArray items=new JSONArray();
        for (int page=1;page<=5;page++) {
            JSONObject result=syncRequest(secret,gen,"/gists?per_page=100&page="+page,"GET",null);
            JSONArray rows=result.optJSONArray("data");
            if (rows==null || rows.length()>100) throw new SyncFailure(412);
            for (int i=0;i<rows.length();i++) {
                JSONObject gist=rows.optJSONObject(i);
                String id=gistId(gist);
                if (!seen.add(id)) throw new SyncFailure(412);
                String device=identify(gist,index.uid,true);
                if (device==null) continue;
                if (index.devices.put(device,id)!=null) throw new SyncFailure(412);
                items.put(new JSONObject().put("id",id).put("device",device));
            }
            if (!result.optBoolean("more",rows.length()==100)) break;
            if (page==5) throw new SyncFailure(413);
        }
        synchronized(this) { checkSession(gen); syncIndex=index; }
        return new JSONObject().put("uid",index.uid).put("items",items);
    }
    private JSONObject sync(String action,JSONObject params,String secret,String user,int gen) throws Exception {
        if (action.equals("syncList")) return inventory(secret,user,gen);
        final boolean write=action.equals("syncWrite");
        final SyncIndex index;
        synchronized(this) { checkSession(gen); index=syncIndex; }
        if (index==null || !index.uid.equals(params.opt("uid"))) throw new SyncFailure(409);
        if (!(params.opt("device") instanceof String) || !(params.opt("id") instanceof String)) throw new SyncFailure(400);
        String device=params.getString("device"),id=params.getString("id");
        if (!device.matches("[0-9a-f]{32}") || (!write && id.isEmpty()) ||
                (!id.isEmpty() && !id.matches("[0-9a-f]{1,64}"))) throw new SyncFailure(400);
        String known=index.devices.get(device);
        if (id.isEmpty() ? known!=null : !id.equals(known)) throw new SyncFailure(412);
        String value=write ? envelope(params.opt("content")) : null;
        if (write) {
            // A failed/ambiguous write consumes this inventory too. Never replay a POST/PATCH.
            if (index.read.size()!=index.devices.size()) throw new SyncFailure(412);
            synchronized(this) { checkSession(gen); syncIndex=null; }
        }
        if (!id.isEmpty()) {
            JSONObject gist=syncRequest(secret,gen,"/gists/"+id,"GET",null).optJSONObject("data");
            String previous=checkedContent(gist,index.uid,id,device);
            byte[] digest=MessageDigest.getInstance("SHA-256").digest(bytes(previous));
            if (!write) {
                index.read.put(device,digest);
                return new JSONObject().put("id",id).put("content",previous);
            }
            if (!Arrays.equals(index.read.get(device),digest)) throw new SyncFailure(412);
        }
        boolean create=id.isEmpty();
        JSONObject body=new JSONObject().put("files",new JSONObject().put(filename(device),new JSONObject().put("content",value)));
        if (create) body.put("public",false).put("description",SYNC_DESC);
        JSONObject saved=syncRequest(secret,gen,create ? "/gists" : "/gists/"+id,create ? "POST" : "PATCH",body).optJSONObject("data");
        if (create) id=gistId(saved);
        if (!value.equals(checkedContent(saved,index.uid,id,device))) throw new SyncFailure(412);
        return new JSONObject().put("id",id).put("content",value);
    }

    private JSONObject send(String url,String method,String token,JSONObject body) throws Exception {
        return send(url,method,token,body,false);
    }
    private JSONObject send(String url,String method,String token,JSONObject body,boolean sync) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        try {
            c.setConnectTimeout(10000); c.setReadTimeout(20000); c.setUseCaches(false); c.setInstanceFollowRedirects(false);
            c.setRequestMethod(method); c.setRequestProperty("User-Agent","XiaoGit-Android/1.1.2");
            c.setRequestProperty("Accept","application/json");
            if (!token.isEmpty()) c.setRequestProperty("Authorization","Bearer "+token);
            if (body != null || method.equals("PUT")) {
                byte[] data=bytes(body==null ? "" : body.toString());
                c.setDoOutput(true); c.setRequestProperty("Content-Type","application/json"); c.setFixedLengthStreamingMode(data.length);
                try (OutputStream out = c.getOutputStream()) {out.write(data);}
            }
            int status=c.getResponseCode();
            if (status==204) return response(status,true);
            if (status<200 || status>=300) return response("0".equals(c.getHeaderField("X-RateLimit-Remaining")) ? 429 : status,false);
            if (sync) {
                String scopes=c.getHeaderField("X-OAuth-Scopes");
                if (scopes!=null) {
                    boolean granted=false;
                    for (String scope:scopes.split("[,\\s]+")) if (scope.equals("gist")) granted=true;
                    if (!granted) return response(403,false);
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in=c.getInputStream()) {
                byte[] buf=new byte[8192]; int n;
                while ((n=in.read(buf))!=-1) {
                    if (out.size()+n>2400000) return response(413,false);
                    out.write(buf,0,n);
                }
            }
            JSONObject result=response(status,new JSONTokener(out.toString("UTF-8")).nextValue());
            if (sync) {
                String links=c.getHeaderField("Link");
                if (links!=null) result.put("more",links.contains("rel=\"next\"") || links.contains("rel=next"));
            }
            return result;
        } finally { c.disconnect(); }
    }
}
