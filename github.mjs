const cache = new Map();
async function get(url) {
  const hit = cache.get(url);
  if (hit && hit.time > Date.now()) return hit.value;
  const r = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error("GitHub 暂时无法返回数据（" + r.status + "）");
  const value = url.startsWith("https://api.")
    ? await r.json()
    : await r.text();
  if (cache.size > 150) cache.delete(cache.keys().next().value);
  cache.set(url, { time: Date.now() + 600000, value });
  return value;
}

// The same parser runs on Node and in the bundled WebView. Never attach remote
// markup to a DOM, including a detached one (images could trigger requests).
function trendText(fragment) {
  const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' '};
  return (fragment || '').replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (_, code) => {
      if (code[0] !== '#') return entities[code.toLowerCase()];
      const n = code[1].toLowerCase()==='x' ? parseInt(code.slice(2),16) : Number(code.slice(1));
      return n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : '\ufffd';
    }).replace(/\s+/g,' ').trim();
}

function trendItems(html, period) {
  const items=[], seen=new Set();
  const change = {daily:'today',weekly:'this week',monthly:'this month'}[period];
  const invalid = () => Error('GitHub 热榜格式发生变化，请稍后刷新');
  for (const m of html.matchAll(/<article\b([^>]*)>([\s\S]*?)<\/article\s*>/gi)) {
    if (!/\sclass\s*=\s*["'][^"']*\bBox-row\b/.test(m[1])) continue;
    const row=m[2];
    const heading=row.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1];
    const id=heading?.match(/<a\b[^>]*\shref\s*=\s*["']\/([\w-]{1,39}\/[\w.-]{1,100})["']/i)?.[1];
    // Never silently shift all following ranks if GitHub changes a row's markup.
    if (!id || /\/\.{1,2}$/.test(id) || seen.has(id.toLowerCase()) || items.length>=100) throw invalid();
    seen.add(id.toLowerCase());
    const desc=trendText(row.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    const lang=trendText(row.match(/<span\b[^>]*\sitemprop\s*=\s*["']programmingLanguage["'][^>]*>([\s\S]*?)<\/span>/i)?.[1]);
    let stars=null, gain=null;
    for(const a of row.matchAll(/<a\b[^>]*\shref\s*=\s*["']\/([\w.-]+\/[\w.-]+)\/stargazers["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      if (a[1]!==id) continue;
      const count=trendText(a[2]).replace(/,/g,'');
      if (/^\d{1,12}$/.test(count)) stars=Number(count);
      break;
    }
    if (stars===null) throw invalid();
    for (const block of row.matchAll(/<span\b[^>]*>([\s\S]*?)<\/span>/gi)) {
      const match=trendText(block[1]).match(/^([\d,]+) stars? (today|this week|this month)$/i);
      if (match && match[2].toLowerCase()===change && /^\d{1,12}$/.test(match[1].replace(/,/g,''))) {
        gain=Number(match[1].replace(/,/g,''));
        break;
      }
    }
    items.push({id,desc,lang,stars,gain,imgs:[],topics:[],branch:'HEAD',title:id.split('/')[1]});
  }
  if (!items.length) throw invalid();
  return items;
}

async function fetchTrendPage(period) {
  const response=await fetch('https://github.com/trending?since='+period, {
    method:'GET', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    headers:{Accept:'text/html','Accept-Language':'en'}, signal:AbortSignal.timeout(10000),
  });
  const limit=3*1024*1024;
  if (response.status!==200 || !/^text\/html\b/i.test(response.headers.get('content-type')||'') ||
      Number(response.headers.get('content-length'))>limit || !response.body) {
    await response.body?.cancel();
    throw Error('GitHub 热榜暂不可用（'+response.status+'）');
  }
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let size=0, html='';
  for (;;) {
    const {done,value}=await reader.read();
    if (done) return html+decoder.decode();
    size+=value.byteLength;
    if (size>limit) {await reader.cancel();throw Error('GitHub 热榜页面过大');}
    html+=decoder.decode(value,{stream:true});
  }
}

export async function github(p, s, readTrend=fetchTrendPage) {
  if (p === '/trending') {
    const since=s.getAll('since');
    const period=since.length?since[0]:'daily';
    if (since.length>1 || !['daily','weekly','monthly'].includes(period)) throw Error('GitHub 热榜周期无效');
    return trendItems(await readTrend(period),period);
  }
  if (p === "/search") {
    let q = s.get("q")?.trim().slice(0, 160) || "stars:>2000";
    let j = await get(
      "https://api.github.com/search/repositories?per_page=24&page=" +
        Math.min(40, Number(s.get("page")) || 1) +
        "&sort=stars&q=" +
        encodeURIComponent(q + " archived:false"),
    );
    return (
      j.items.map((x) => ({
        id: x.full_name,
        stars: x.stargazers_count,
        lang: x.language,
        title: x.name,
        desc: x.description || "",
        homepage: typeof x.homepage==='string' && x.homepage.length<=350 ? x.homepage : '',
        topics: x.topics,
        branch: x.default_branch,
        imgs: [],
      }))
    );
  }
  if (p === "/images") {
    const id = s.get("id"),
      b = s.get("b");
    if (!/^[\w.-]+\/[\w.-]+$/.test(id) || !/^[-\w.]+$/.test(b))
      return [];
    const base = "https://raw.githubusercontent.com/" + id + "/" + b + "/";
    const md = await get(base + "README.md").catch(() =>
      get(base + "readme.md"),
    );
    const urls = [
      ...md.matchAll(
        /!\[[^\]]*\]\(<?([^ )>]+)|<img[^>]*?\bsrc=["']([^"']+)/gi,
      ),
    ]
      .map((m) => m[1] || m[2])
      .filter(
        (x) =>
          !/badge|shields|logo|icon|\.svg|actions|sponsor|travis|avatar/i.test(
            x,
          ),
      )
      .map((x) => new URL(x.replace(/^\/(?!\/)/, ""), base))
      .filter(
        (u) =>
          u.protocol === "https:" &&
          /(^|\.)(github\.com|githubusercontent\.com)$/.test(u.hostname),
      )
      .map((u) => u.href.replace("/blob/", "/raw/"));
    return [...new Set(urls)].slice(0, 6);
  }
}
