const cache = new Map();
const pendingPublic = new Map();
globalThis.addEventListener?.('xgit-account-changed',()=>{
  for(const item of pendingPublic.values())item.controller.abort();
  pendingPublic.clear();cache.clear();
});
async function get(url, {fresh=false,signal}={}) {
  if (signal?.aborted) throw Error('已停止查询');
  const account=globalThis.xgitAccount;
  const stamp=account?.epoch?.(), key=String(stamp)+':'+url;
  const hit = cache.get(key);
  if (!fresh && hit && hit.time > Date.now()) return hit.value;
  // Coalesce identical outstanding GETs. Each caller can stop independently.
  let item = pendingPublic.get(key);
  if (!item || item.controller.signal.aborted) {
    const controller=new AbortController();
    item={controller, clients:0};
    const timer=setTimeout(()=>controller.abort(),12000);
    pendingPublic.set(key,item);
    item.promise=(async()=>{
      try {
        const r=await (account?.githubFetch || fetch)(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
        if (!r.ok) {
          if(account?.requiresApi?.())throw Object.assign(Error(account.readError(r.status,url.includes('/search/')?'search':'core')),{status:r.status});
          if (r.status===429 || (r.status===403 && (r.headers?.get('x-ratelimit-remaining')==='0' || r.headers?.get('retry-after'))))
            throw Error('GitHub 请求次数受限（'+r.status+'），请稍后重试');
          throw Error('GitHub 暂时无法返回数据（'+r.status+'）');
        }
        const json=url.startsWith('https://api.');
        const value=json?await r.json():await r.text();
        if (json && !Array.isArray(value?.items)) throw Error('GitHub 未返回有效的项目列表');
        if (json) value.fetchedAt=Date.now();
        if(stamp!==account?.epoch?.())throw Error('GitHub 账号已变化，请重新查询');
        if (!controller.signal.aborted) {
          if (cache.size >= 150) cache.delete(cache.keys().next().value);
          cache.set(key,{time:Date.now()+600000,value});
        }
        return value;
      } catch(e) {
        if(controller.signal.aborted)throw Error('GitHub 请求超时或已取消');
        if(e instanceof TypeError)throw Error('连接失败，请检查网络后重试');
        throw e;
      } finally {
        clearTimeout(timer);
        if(pendingPublic.get(key)===item)pendingPublic.delete(key);
      }
    })();
  }
  item.clients++;
  let stop;
  try {
    if (!signal) return await item.promise;
    return await Promise.race([item.promise,new Promise((_,reject)=>{
      stop=()=>reject(Error('已停止查询'));signal.addEventListener('abort',stop,{once:true});
    })]);
  } finally {
    if(stop)signal.removeEventListener('abort',stop);
    if(--item.clients===0 && pendingPublic.get(key)===item)item.controller.abort();
  }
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

export async function github(p, s, readTrend=fetchTrendPage, signal) {
  const official=globalThis.xgitAccount?.requiresApi?.();
  if (p === '/trending') {
    if(official)throw Error('已登录时不读取匿名网页热榜，请使用 API 活跃榜');
    const since=s.getAll('since');
    const period=since.length?since[0]:'daily';
    if (since.length>1 || !['daily','weekly','monthly'].includes(period)) throw Error('GitHub 热榜周期无效');
    return trendItems(await readTrend(period),period);
  }
  if (p === "/search") {
    const q = s.get('q')?.trim() || 'stars:>2000';
    if (q.length>240 || /[\u0000-\u001f]/.test(q)) throw Error('搜索条件太长或含换行，请精简关键词');
    const sort=s.get('sort');
    // No sort parameter means GitHub best match. Keep the historical default
    // for the discovery feed/boards, not for a user's keyword search.
    const order=sort==='best'?'':sort==='updated'?'&sort=updated':'&sort=stars';
    const j = await get(
      "https://api.github.com/search/repositories?per_page=24&page=" +
        Math.min(40, Math.max(1,Math.floor(Number(s.get('page'))||1))) +
        order + '&q=' + encodeURIComponent(q + ' archived:false'+(official?' is:public':'')),
      {signal,fresh:s.get('fresh')==='1'},
    );
    return (
      j.items.slice(0,24).filter(x=>x && !x.private && (!x.visibility || x.visibility==='public') && typeof x.full_name==='string' &&
        (x.owner===undefined || typeof x.owner?.login==='string' && x.owner.login.toLowerCase()===x.full_name.split('/')[0].toLowerCase())).map((x) => ({
        id: x.full_name,
        fetchedAt: j.fetchedAt,
        repoId: Number.isSafeInteger(x.id) && x.id>0 ? x.id : undefined,
        starsUnknown: !Number.isSafeInteger(x.stargazers_count) || x.stargazers_count<0,
        stars: Number.isSafeInteger(x.stargazers_count) && x.stargazers_count>0 ? x.stargazers_count : 0,
        lang: typeof x.language==='string'?x.language.slice(0,100):'',
        title: x.full_name.split('/')[1]||'',
        desc: typeof x.description==='string'?x.description.slice(0,2000):'',
        homepage: typeof x.homepage==='string' && x.homepage.length<=350 ? x.homepage : '',
        topics: Array.isArray(x.topics)?x.topics.filter(t=>typeof t==='string').slice(0,30):[],
        branch: typeof x.default_branch==='string'?x.default_branch:'HEAD',
        createdAt: typeof x.created_at==='string'?x.created_at:undefined,
        updatedAt: typeof x.updated_at==='string'?x.updated_at:undefined,
        pushedAt: typeof x.pushed_at==='string'?x.pushed_at:undefined,
        archived: x.archived===true, fork:x.fork===true,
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
    let md;
    if(official){
      // Decode only a public README body. Its download_url is never followed.
      const response=await globalThis.xgitAccount.githubFetch('https://api.github.com/repos/'+id+'/readme',{signal:signal||AbortSignal.timeout(10000)});
      if(!response.ok)return [];
      const doc=await response.json();
      if(doc.encoding!=='base64' || typeof doc.content!=='string' || doc.content.length>400000)return [];
      md=new TextDecoder().decode(Uint8Array.from(atob(doc.content),v=>v.charCodeAt(0)));
    }else{
      const stamp=globalThis.xgitAccount?.epoch?.();
      md=await get(base + 'README.md').catch(e=>{
        if(stamp!==globalThis.xgitAccount?.epoch?.())throw e;
        return get(base + 'readme.md');
      });
    }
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
