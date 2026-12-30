package local.xiaogit.reader;

import java.io.*;
import java.net.*;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.function.BooleanSupplier;
import java.util.regex.*;
import org.json.*;

/** One login generation's public REST reads. No stored token, response body or caller-supplied URL. */
final class GitHubPublic {
    private static final String API="https://api.github.com";
    private static final int JSON_LIMIT=5_000_000, RAW_LIMIT=1_048_576;
    private static final String SLUG="[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?/(?![.]{1,2}(?:/|$))[A-Za-z0-9_.-]{1,100}";
    private static final Pattern ROOT=Pattern.compile("/repos/"+SLUG+"(?=/|$)");
    private static final String ID="[1-9][0-9]{0,15}", SHA="[a-fA-F0-9]{40}";
    private static final Pattern SEARCH=Pattern.compile("/search/repositories[?]per_page=24&page=(?:[1-9]|[1-3][0-9]|40)(?:&sort=(?:stars|updated))?&q=");
    private static final String PUBLIC=" archived:false is:public";
    private static final Pattern CONTENTS=Pattern.compile("/contents(?:/([^?]*))?[?]ref=(?:HEAD|"+SHA+")");
    private static final Pattern NEXT=Pattern.compile(";\\s*rel=\"?next\"?(?=\\s*(?:[,;]|$))",Pattern.CASE_INSENSITIVE);
    private static final Pattern CONTROL=Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]");
    private static final Pattern BAD_PART=Pattern.compile("[\\\\/?#%]");
    private static final Pattern BAD_REF=Pattern.compile("[\\s\\p{Z}~^:*\\[]");
    private enum Kind { META, SEARCH, AUTHORS, FORKS, RELEASES, RELEASE, FILE, RAW, BRANCHES, BRANCH, REFS, REF, COMMIT, COMPARE, TREE }

    String handle(String input,String user,String secret,BooleanSupplier active) {
        if (user.isEmpty() || secret.isEmpty()) return "{\"status\":401,\"data\":false}";
        try {
            if (input==null || input.length()>16_384) return failure(400).toString();
            JSONTokener tokens=new JSONTokener(input);
            Object params=tokens.nextValue();
            if (!(params instanceof JSONObject) || tokens.nextClean()!=0) return failure(400).toString();
            JSONObject p=(JSONObject)params;
            if (!user.equals(p.opt("as"))) return failure(401).toString();
            if (p.length()!=3 || !(p.opt("path") instanceof String) || !(p.opt("raw") instanceof Boolean))
                return failure(400).toString();
            String result=get(p.getString("path"),p.getBoolean("raw"),secret,active).toString();
            // JSON escaping can expand even a bounded raw file before WebView's base64 envelope.
            if (result.length()>JSON_LIMIT/3 && result.getBytes(StandardCharsets.UTF_8).length>JSON_LIMIT)
                return failure(413).toString();
            return result;
        } catch (JSONException | IllegalArgumentException invalid) { return "{\"status\":400,\"data\":false}"; }
        catch (IOException | RuntimeException unavailable) { return "{\"status\":0,\"data\":false}"; }
    }

    private static JSONObject failure(int status) throws JSONException {
        return new JSONObject().put("status",status).put("data",false);
    }

    // Validate the original wire spelling. URL normalization must not hide separators,
    // dot components, double escaping, invalid UTF-8 or an extra query parameter.
    private static String component(String encoded) throws IOException {
        String text=URLDecoder.decode(encoded,"UTF-8");
        String canonical=URLEncoder.encode(text,"UTF-8").replace("+","%20").replace("%21","!")
            .replace("%27","'").replace("%28","(").replace("%29",")").replace("%7E","~");
        if (!encoded.equals(canonical) || CONTROL.matcher(text).find()) throw new IllegalArgumentException();
        return text;
    }
    private static boolean validParts(String encoded,boolean ref,boolean branch) throws IOException {
        // Only /branches/{branch} binds a slash *inside* one encoded parameter.
        String[] parts=(branch ? component(encoded) : encoded).split("/",-1);
        int length=parts.length-1;
        for (String value:parts) {
            String s=branch ? value : component(value);
            if (s.isEmpty() || s.length()>255 || s.equals(".") || s.equals("..") || BAD_PART.matcher(s).find()) return false;
            if (ref && (s.startsWith(".") || s.endsWith(".") || s.toLowerCase(Locale.ROOT).endsWith(".lock") ||
                    s.contains("..") || s.contains("@{") || BAD_REF.matcher(s).find() ||
                    (parts.length==1 && s.equals("@")))) return false;
            length+=s.length();
        }
        return length<=(ref ? 255 : 4096);
    }
    private static Kind resource(String tail,boolean raw) throws IOException {
        Matcher file=CONTENTS.matcher(tail);
        if (file.matches()) {
            String path=file.group(1);
            if (path==null || path.isEmpty()) return raw ? null : Kind.FILE;
            if (!validParts(path,false,false)) return null;
            return raw ? Kind.RAW : Kind.FILE;
        }
        if (raw) return null;
        if (tail.isEmpty()) return Kind.META;
        if (tail.matches("/forks[?]sort=newest&per_page=30&page=[1-9][0-9]{0,5}")) return Kind.FORKS;
        if (tail.equals("/releases?per_page=30")) return Kind.RELEASES;
        if (tail.matches("/releases/"+ID)) return Kind.RELEASE;
        if (tail.matches("/readme(?:[?]ref="+SHA+")?")) return Kind.FILE;
        if (tail.matches("/branches[?]per_page=30&page=[1-9][0-9]{0,5}")) return Kind.BRANCHES;
        if (tail.matches("/git/tags/"+SHA)) return Kind.REF;
        if (tail.matches("/commits/[a-fA-F0-9]{7,40}")) return Kind.COMMIT;
        if (tail.matches("/compare/"+SHA+"[.]{3}"+SHA)) return Kind.COMPARE;
        if (tail.equals("/git/trees/HEAD?recursive=1")) return Kind.TREE;
        for (String prefix:new String[]{"/branches/","/git/matching-refs/heads/","/git/matching-refs/tags/","/git/ref/heads/"}) {
            if (!tail.startsWith(prefix)) continue;
            boolean branch=prefix.equals("/branches/");
            if (!validParts(tail.substring(prefix.length()),true,branch)) return null;
            return branch ? Kind.BRANCH : prefix.startsWith("/git/matching-") ? Kind.REFS : Kind.REF;
        }
        return null;
    }

    // Serialize only checks for the same repository, not all concurrent reads. Never
    // let a failed explicit metadata refresh leave the previous proof in effect.
    private static final class Proof { long checked; }
    private final LinkedHashMap<String,Proof> proofs=new LinkedHashMap<>();
    private synchronized Proof proof(String root) {
        String key=root.toLowerCase(Locale.ROOT);
        Proof entry=proofs.get(key);
        if (entry==null) {
            if (proofs.size()>=128) proofs.remove(proofs.keySet().iterator().next());
            proofs.put(key,entry=new Proof());
        }
        return entry;
    }
    private JSONObject get(String path,boolean raw,String secret,BooleanSupplier active) throws IOException,JSONException {
        if (path.length()>8192) return failure(400);
        if (!raw && path.matches("/search/users[?]per_page=10&q=[A-Za-z0-9][A-Za-z0-9-]{0,37}[A-Za-z0-9]%20in%3Alogin") && !path.contains("--"))
            return fetch(path,Kind.AUTHORS,secret,active);
        Matcher search=SEARCH.matcher(path);
        if (!raw && search.lookingAt()) {
            String q=component(path.substring(search.end()));
            if (!q.endsWith(PUBLIC) || q.length()>240+PUBLIC.length() || q.substring(0,q.length()-PUBLIC.length()).trim().isEmpty())
                return failure(403);
            return fetch(path,Kind.SEARCH,secret,active);
        }
        if (!raw && path.matches("/repositories/"+ID)) return fetch(path,Kind.META,secret,active);
        Matcher root=ROOT.matcher(path);
        if (!root.lookingAt()) return failure(403);
        Kind kind=resource(path.substring(root.end()),raw);
        if (kind==null) return failure(403);
        Proof entry=proof(root.group());
        synchronized(entry) {
            if (kind==Kind.META || entry.checked==0 || System.nanoTime()-entry.checked>=25_000_000_000L) {
                entry.checked=0;
                JSONObject meta=fetch(root.group(),Kind.META,secret,active);
                if (meta.getInt("status")==200) entry.checked=System.nanoTime();
                if (kind==Kind.META) return meta;
                meta.remove("location");
                if (entry.checked==0) return meta;
                if (limited(meta)) return meta.put("status",429).put("data",false);
            }
        }
        return fetch(path,kind,secret,active);
    }

    private boolean expired;
    private long coreUntil,searchUntil;
    // Keep rate limits, but retire visibility proofs and late 401 responses
    // from the old reader. This does not change the account or the sync index.
    synchronized GitHubPublic revalidated() {
        GitHubPublic fresh=new GitHubPublic();
        fresh.coreUntil=coreUntil; fresh.searchUntil=searchUntil;
        return fresh;
    }
    private synchronized JSONObject blocked(boolean search) throws JSONException {
        if (expired) return failure(401);
        long wait=(search ? searchUntil : coreUntil)-System.currentTimeMillis()/1000;
        return wait>0 ? failure(429).put("retryAfter",wait) : null;
    }
    private static boolean limited(JSONObject result) {
        return result.optInt("status")==429 || result.optLong("remaining",-1)==0 || result.has("retryAfter");
    }
    private synchronized void account(boolean search,JSONObject result) throws JSONException {
        int status=result.getInt("status");
        if (status==401) expired=true;
        if (!limited(result)) return;
        if (status==403) result.put("status",429);
        long now=System.currentTimeMillis()/1000, wait=result.optLong("retryAfter",0);
        if (result.optLong("remaining",-1)==0 || wait==0) wait=Math.max(wait,result.optLong("reset",0)-now);
        long until=now+(wait>0 ? wait : 60);
        if (search) searchUntil=Math.max(until,searchUntil); else coreUntil=Math.max(until,coreUntil);
    }
    private static void number(JSONObject out,String key,String value) throws JSONException {
        if (value==null) return;
        if (value.matches("[0-9]{1,10}")) out.put(key,Long.parseLong(value));
        else if (key.equals("retryAfter") && value.length()<=40 && value.endsWith(" GMT")) try {
            long when=ZonedDateTime.parse(value,DateTimeFormatter.RFC_1123_DATE_TIME).toEpochSecond();
            out.put(key,Math.max(0,when-System.currentTimeMillis()/1000));
        } catch (DateTimeParseException ignored) {}
    }
    private JSONObject fetch(String path,Kind kind,String secret,BooleanSupplier active) throws IOException,JSONException {
        if (!active.getAsBoolean()) return failure(409);
        boolean search=kind==Kind.SEARCH || kind==Kind.AUTHORS;
        JSONObject blocked=blocked(search);
        if (blocked!=null) return blocked;
        HttpURLConnection c=(HttpURLConnection)new URL(API+path).openConnection();
        try {
            c.setConnectTimeout(10000); c.setReadTimeout(15000); c.setUseCaches(false); c.setInstanceFollowRedirects(false);
            c.setRequestMethod("GET"); c.setRequestProperty("User-Agent","XiaoGit-Android");
            c.setRequestProperty("Accept",kind==Kind.RAW ? "application/vnd.github.raw+json" : "application/vnd.github+json");
            c.setRequestProperty("Authorization","Bearer "+secret);
            if (!active.getAsBoolean()) return failure(409);
            int status=c.getResponseCode();
            if (!active.getAsBoolean()) return failure(409);
            JSONObject result=failure(status<0 ? 0 : status);
            number(result,"remaining",c.getHeaderField("X-RateLimit-Remaining"));
            number(result,"reset",c.getHeaderField("X-RateLimit-Reset"));
            number(result,"retryAfter",c.getHeaderField("Retry-After"));
            account(search,result);
            if (kind==Kind.META && (status==301 || status==302 || status==307 || status==308)) {
                String loc=c.getHeaderField("Location");
                if (loc!=null) {
                    if (loc.regionMatches(true,0,API,0,API.length())) loc=loc.substring(API.length());
                    if (ROOT.matcher(loc).matches() || loc.matches("/repositories/"+ID)) result.put("location",loc);
                }
            }
            if (status!=200) return result; // No error or redirect body crosses the bridge.
            String link=c.getHeaderField("Link");
            if (link!=null) result.put("more",NEXT.matcher(link).find());
            // GitHub can return a JSON directory listing even for a raw request.
            String type=c.getHeaderField("Content-Type");
            if (kind==Kind.RAW && type!=null && type.matches("(?i)application/(?:vnd[.]github[+])?json\\b.*"))
                return result.put("status",502);
            try {
                String text=read(c,kind==Kind.RAW ? RAW_LIMIT : JSON_LIMIT);
                if (text==null) return result.put("status",413);
                if (kind==Kind.RAW) return result.put("data",text);
                JSONTokener tokens=new JSONTokener(text);
                Object data=tokens.nextValue();
                if (tokens.nextClean()!=0 || !(data instanceof JSONObject || data instanceof JSONArray)) return result.put("status",502);
                Object safe=project(kind,path,data);
                return safe==null ? result.put("status",404) : result.put("data",safe);
            } catch (JSONException | CharacterCodingException invalid) { return result.put("status",502); }
        } finally { c.disconnect(); }
    }
    private static String read(HttpURLConnection c,int limit) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try (InputStream in=c.getInputStream()) {
            byte[] buf=new byte[8192]; int n;
            while ((n=in.read(buf))!=-1) {
                if (out.size()+n>limit) return null;
                out.write(buf,0,n);
            }
        }
        return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(out.toByteArray())).toString();
    }

    // Expose only fields used by the public reader. Authenticated responses may also
    // include permissions, private parents, temp_clone_token and temporary download URLs.
    private static boolean visible(JSONObject obj) {
        return obj!=null && (!obj.has("private") || Boolean.FALSE.equals(obj.opt("private"))) &&
            (!obj.has("visibility") || "public".equals(obj.opt("visibility")));
    }
    private static JSONObject pick(JSONObject obj,String... keys) throws JSONException {
        if (!visible(obj)) return null;
        JSONObject safe=new JSONObject();
        for (String key:keys) {
            Object value=obj.opt(key);
            if (value==JSONObject.NULL || value instanceof String || value instanceof Number || value instanceof Boolean) safe.put(key,value);
        }
        return safe;
    }
    private interface View { JSONObject project(JSONObject row) throws JSONException; }
    private static JSONArray rows(JSONArray items,View view) throws JSONException {
        if (items==null) throw new JSONException("Missing list");
        JSONArray safe=new JSONArray();
        for (int i=0;i<items.length();i++) {
            JSONObject item=items.optJSONObject(i);
            if (!visible(item)) continue;
            JSONObject value=view.project(item);
            if (value!=null) safe.put(value);
        }
        return safe;
    }
    static JSONArray starPage(JSONArray page) throws JSONException {
        if (page==null || page.length()>20) throw new JSONException("Unexpected Star page");
        JSONArray safe=rows(page,r->repo(r,false));
        // Preserve pagination without exposing a single private repository field.
        if (page.length()==20) while (safe.length()<20) safe.put(new JSONObject().put("private",true));
        return safe;
    }
    private static JSONObject repo(JSONObject obj,boolean links) throws JSONException {
        if (!visible(obj) || !Boolean.FALSE.equals(obj.opt("private")) || !(obj.opt("full_name") instanceof String) ||
                !obj.getString("full_name").matches(SLUG)) return null;
        String[] name=obj.getString("full_name").split("/");
        JSONObject owner=obj.optJSONObject("owner"),license=obj.optJSONObject("license");
        if (obj.has("owner") && (owner==null || !(owner.opt("login") instanceof String) || !name[0].equalsIgnoreCase(owner.getString("login")))) return null;
        if (obj.has("name") && (!(obj.opt("name") instanceof String) || !name[1].equalsIgnoreCase(obj.getString("name")))) return null;
        JSONObject safe=pick(obj,"id","name","full_name","private","visibility","fork","archived","disabled",
            "description","language","default_branch","homepage","stargazers_count","created_at","updated_at","pushed_at");
        safe.put("owner",pick(owner,"login")).put("license",pick(license,"spdx_id"));
        JSONArray topics=obj.optJSONArray("topics");
        if (topics!=null) {
            JSONArray labels=new JSONArray();
            for (int i=0;i<topics.length();i++) if (topics.opt(i) instanceof String) labels.put(topics.opt(i));
            safe.put("topics",labels);
        }
        if (links) for (String key:new String[]{"parent","source"}) safe.put(key,repo(obj.optJSONObject(key),false));
        return safe;
    }
    private static JSONObject release(JSONObject obj) throws JSONException {
        if (!visible(obj) || !Boolean.FALSE.equals(obj.opt("draft"))) return null;
        JSONObject safe=pick(obj,"id","tag_name","name","published_at","draft","prerelease","body");
        JSONArray assets=obj.optJSONArray("assets");
        if (assets!=null) safe.put("assets",rows(assets,a->pick(a,"name","state","browser_download_url")));
        return safe;
    }
    private static JSONObject commit(JSONObject obj) throws JSONException {
        if (!visible(obj)) return null;
        JSONObject safe=pick(obj,"sha"),details=obj.optJSONObject("commit");
        if (visible(details)) safe.put("commit",pick(details,"message")
            .put("tree",pick(details.optJSONObject("tree"),"sha"))
            .put("author",pick(details.optJSONObject("author"),"name"))
            .put("committer",pick(details.optJSONObject("committer"),"date")));
        return safe;
    }
    private static JSONObject branch(JSONObject obj) throws JSONException {
        return pick(obj,"name").put("commit",commit(obj.optJSONObject("commit")));
    }
    private static JSONObject ref(JSONObject obj) throws JSONException {
        return pick(obj,"sha","ref").put("object",pick(obj.optJSONObject("object"),"type","sha"));
    }
    private static JSONObject file(JSONObject obj) throws JSONException {
        return pick(obj,"type","name","path","encoding","content","size","sha");
    }
    private static Object project(Kind kind,String path,Object data) throws JSONException {
        JSONObject obj=data instanceof JSONObject ? (JSONObject)data : null;
        if (obj==null) {
            JSONArray list=(JSONArray)data;
            if ((kind==Kind.FORKS || kind==Kind.RELEASES || kind==Kind.BRANCHES) && list.length()>30) throw new JSONException("Unexpected page");
            switch (kind) {
                case FORKS: return rows(list,r->repo(r,true));
                case RELEASES: return rows(list,GitHubPublic::release);
                case BRANCHES: return rows(list,GitHubPublic::branch);
                case REFS: return rows(list,GitHubPublic::ref);
                case FILE: return rows(list,GitHubPublic::file);
                default: throw new JSONException("Unexpected list");
            }
        }
        if (!visible(obj)) return null;
        switch (kind) {
            case META:
                JSONObject meta=repo(obj,true);
                if (meta==null) return null;
                if (path.startsWith("/repos/")) return path.equalsIgnoreCase("/repos/"+meta.getString("full_name")) ? meta : null;
                Object id=meta.opt("id");
                return (id instanceof Integer || id instanceof Long) && path.equals("/repositories/"+id) ? meta : null;
            case AUTHORS:
                JSONArray authors=obj.getJSONArray("items");
                if (authors.length()>10) throw new JSONException("Unexpected page");
                return new JSONObject().put("items",rows(authors,r->{
                    if (!(r.opt("login") instanceof String) || !("User".equals(r.opt("type")) || "Organization".equals(r.opt("type")))) return null;
                    String login=r.getString("login");
                    return !login.contains("--") && login.matches("[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?") ? pick(r,"login","type") : null;
                }));
            case SEARCH:
                JSONArray items=obj.getJSONArray("items");
                if (items.length()>24) throw new JSONException("Unexpected page");
                return new JSONObject().put("items",rows(items,r->repo(r,false)));
            case RELEASE:
                Object number=obj.opt("id");
                return (number instanceof Integer || number instanceof Long) && path.endsWith("/releases/"+number) ? release(obj) : null;
            case FILE: return file(obj);
            case REF: return ref(obj);
            case BRANCH: return branch(obj);
            case COMMIT: return commit(obj);
            case TREE: return pick(obj,"truncated").put("tree",rows(obj.getJSONArray("tree"),n->pick(n,"type","mode","path","size","sha")));
            case COMPARE:
                JSONObject diff=pick(obj,"status","ahead_by","behind_by","truncated","files_truncated")
                    .put("base_commit",commit(obj.optJSONObject("base_commit"))).put("merge_base_commit",commit(obj.optJSONObject("merge_base_commit")));
                if (obj.has("commits")) diff.put("commits",rows(obj.getJSONArray("commits"),GitHubPublic::commit));
                if (obj.has("files")) diff.put("files",rows(obj.getJSONArray("files"),
                    f->pick(f,"filename","previous_filename","status","truncated","patch","additions","deletions")));
                return diff;
            default: throw new JSONException("Unexpected object");
        }
    }
}
