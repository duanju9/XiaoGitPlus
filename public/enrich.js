// One foreground queue for the portrait, a confirmed batch, and the optional
// automatic pass. A foreground grant belongs to one GitHub session only.
(() => {
  'use strict';
  const key = 'xgit.enrich.v1', ttl = 72 * 3600000, maxRows = 60, maxBatch = 5;
  const valid = id => typeof id === 'string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(id);
  const number = v => Number.isSafeInteger(v) && v > 0 ? v : 0;
  const identity = x => number(x?.repoId) || x.id.toLowerCase();
  const visible = () => typeof document === 'undefined' || !document.hidden;
  const epoch = () => globalThis.xgitAccount?.epoch?.();
  const aborted = () => Object.assign(Error('已停止核验。'),{name:'AbortError'});
  const origins = ['核验元数据','README','核验正式版附件','核验发布记录','规则推测','弱推测','核验目录 · 按 SKILL.md 推测'];
  const spdx = ['', 'MIT','Apache-2.0','GPL-2.0','GPL-2.0-only','GPL-3.0','GPL-3.0-only','GPL-3.0-or-later',
    'AGPL-3.0','AGPL-3.0-only','MPL-2.0','BSD-2-Clause','BSD-3-Clause','Unlicense','CC0-1.0','CC-BY-4.0','ISC'];
  function origin(source) {
    if (source.includes('核验目录')) return 6;
    if (/弱推测/.test(source)) return 5;
    if (/推测|本地编辑判断/.test(source)) return 4;
    if (source.includes('README')) return 1;
    if (source.includes('附件')) return 2;
    return source.includes('发布') ? 3 : 0;
  }

  // Derive the digest anew from verified public evidence. No rendered text,
  // translated title, local classification edit, URL, file name, or README
  // string can cross this boundary; persist only dates, IDs and enum codes.
  function summarize(id, info, basic) {
    const {infer, defs, signalKeys} = window.xgitAtlas;
    const result = infer({id},info,info.checked), claims = [], signals = [];
    for (const [axis,def] of Object.entries(defs)) {
      for (const [v,option] of def.options.entries()) {
        const yes = result.reasons[axis][option] || result.conflicts[axis]?.[option][0];
        const no = result.denials[axis]?.[option];
        // Dependent rules are recalculated using the current local corrections.
        if (yes && !/^(按|由项目类型|本地编辑判断)/.test(yes)) claims.push([axis,v,origin(yes),0]);
        if (no) claims.push([axis,v,origin(no),1]);
      }
    }
    for (const [i,name] of signalKeys.entries()) if (result.signals[name]) signals.push([i,origin(result.signals[name])]);
    return [info.checked, number(info.repoId), number(Date.parse(info.pushed)), info.archived ?? null,
      Math.max(0,spdx.indexOf(info.license)), number(Date.parse(info.releases?.[0]?.at)), basic, claims, signals];
  }
  function unpack(row) {
    const {defs,signalKeys} = window.xgitAtlas;
    if (!Array.isArray(row) || row.length!==9) throw Error();
    const [checked,repoId,pushed,archived,license,release,basic,claims,signals] = row;
    if (!number(checked) || checked>Date.now() || repoId!==number(repoId) || pushed!==number(pushed) || pushed>checked ||
        ![true,false,null].includes(archived) || !Number.isInteger(license) || !Object.hasOwn(spdx,license) || release!==number(release) ||
        release>checked || typeof basic!=='boolean' || !Array.isArray(claims) || claims.length>170 ||
        !Array.isArray(signals) || signals.length>signalKeys.length) throw Error();
    const info={checked,repoId,archived,license:spdx[license],basic,cached:true,expires:checked+ttl,claims:[],cachedSignals:{},warnings:[]};
    if (pushed) info.pushed=new Date(pushed).toISOString();
    if (release) info.releaseAt=new Date(release).toISOString();
    function source(i) {
      if (!Number.isInteger(i) || !origins[i]) throw Error();
      return '结构缓存 · '+origins[i];
    }
    const seen = new Set();
    for (const entry of claims) {
      if (!Array.isArray(entry) || entry.length!==4) throw Error();
      const [k,v,i,no] = entry;
      if (typeof k!=='string' || !Object.hasOwn(defs,k) || !Number.isInteger(v) || !defs[k].options[v] ||
          ![0,1].includes(no) || seen.has(`${k}/${v}/${no}`)) throw Error();
      seen.add(`${k}/${v}/${no}`);
      info.claims.push([k,defs[k].options[v],source(i),!!no]);
    }
    for (const entry of signals) {
      if (!Array.isArray(entry) || entry.length!==2 || !Number.isInteger(entry[0]) || !signalKeys[entry[0]]) throw Error();
      info.cachedSignals[signalKeys[entry[0]]] = source(entry[1]);
    }
    return info;
  }

  function create({storage,readOnly=false,stopped=()=>false,allowed=()=>true,lens,probe=window.xgitProbe,
    place=()=>'',changed=()=>{},notify=()=>{}}) {
    let enabled=false, warning='', raw, rows=new Map(), active=null, last=null;
    let automatic=false, left=0, quota=null, reset=0, blockedUntil=0, restriction='';
    let issued = new WeakSet();
    const attempted=new Map();
    function cache(rowsToUse) {
      const summaries=[];
      for (const [id,row] of rowsToUse) {
        const info=unpack(row);
        if (info.expires>Date.now()) summaries.push([id,info]);
      }
      lens.useSummaries(summaries);
      return new Map(summaries.map(([id])=>[id,rowsToUse.get(id)]));
    }
    function restore() {
      warning=''; enabled=false; rows=new Map();
      if (!storage) return;
      try {
        raw=storage.getItem(key);
        if (raw===null) { lens.useSummaries([]); return; }
        if (raw.length>180000) throw Error();
        const info=JSON.parse(raw);
        if (info?.v!==1 || Object.keys(info).length!==2 || !Array.isArray(info.rows) || info.rows.length>maxRows) throw Error();
        const decoded=new Map();
        for (const pair of info.rows) {
          if (!Array.isArray(pair) || pair.length!==2 || !valid(pair[0]) || pair[0]!==pair[0].toLowerCase() || decoded.has(pair[0])) throw Error();
          decoded.set(pair[0],pair[1]);
        }
        rows=cache(decoded); enabled=true;
        // An expired conclusion should not leave a permanent repository list
        // on disk. Never rewrite a damaged, read-only or concurrently edited key.
        if (rows.size!==decoded.size && !readOnly && !stopped() && storage.getItem(key)===raw) {
          const clean=JSON.stringify({v:1,rows:[...rows]});
          storage.setItem(key,clean); raw=clean;
        }
      } catch {
        lens.useSummaries([]);
        warning='结构缓存无法读取，未覆盖原记录。可先清除缓存。';
      }
    }
    function write(next) {
      if (stopped() || readOnly || warning || !storage) throw Error(warning || '设备存储不可写。');
      if (storage.getItem(key)!==raw) { restore(); throw Error('其他页面已改动缓存，请重新确认。'); }
      const encoded=next && JSON.stringify({v:1,rows:[...next]});
      if (encoded?.length>180000) throw Error('缓存容量不足。');
      try { if (encoded) storage.setItem(key,encoded); else storage.removeItem(key); }
      catch { throw Error('保存失败，请检查本机空间。'); }
      raw=encoded; enabled=!!next; rows=cache(next || []);
    }
    function persist(x, info, basic) {
      if (!enabled || readOnly || stopped() || !allowed(x.id)) return;
      try {
        const id=x.id.toLowerCase(), next=new Map(rows);
        next.delete(id); next.set(id,summarize(id,info,basic));
        if (next.size>maxRows) next.delete(next.keys().next().value);
        write(next);
      } catch {
        enabled=false;
        warning='结构缓存变更或写入失败，已暂停写入；本批结果仍可在本次页面查看。';
      }
    }
    restore();
    const safe=x=> x && valid(x.id) && (x.private===undefined || x.private===false) &&
      (!x.visibility || x.visibility==='public') && !x.disabled && allowed(x.id);
    const foreground=()=>!stopped() && visible();
    const browsing=()=>['发现','热榜'].includes(place());
    function limited() {
      const now=Date.now();
      if (blockedUntil && now>=blockedUntil) { blockedUntil=0; quota=null; reset=0; restriction=''; }
      if (!blockedUntil && reset && now>=reset) { reset=0; quota=null; }
      return !!blockedUntil || quota===0;
    }
    function state() {
      const restricted=limited();
      return {enabled,readOnly:readOnly || !storage,warning,count:rows.size,active:!!active,automatic,left,
        limited:restricted,restriction,quota,reset:blockedUntil || reset, progress:active?.progress || last};
    }
    function preview(items,{priority=[],basic=false,single=false,auto=false,refresh=false,includeTree=false}={}) {
      const tree = includeTree === true && single === true && !auto && !basic && items?.length === 1;
      const ordered = [], seen = new Set(), names = new Set(), entries=[];
      const ids = new Map();
      for (const x of items || []) if (safe(x)) ids.set(x.id.toLowerCase(),x);
      for (const p of priority) {
        const id=p?.id?.toLowerCase?.();
        if (ids.has(id)) { ordered.push(ids.get(id)); ids.delete(id); }
      }
      ordered.push(...ids.values());
      let ready=0, skipped=0, requests=0;
      for (const x of ordered) {
        const name=x.id.toLowerCase(), uid=identity(x);
        if (seen.has(uid) || names.has(name)) continue;
        seen.add(uid); names.add(name);
        const proof=lens.proof(x.id,x), recent=attempted.get(uid);
        // Do not let a private correction decide which endpoints are requested.
        const doc=!single && (lens.manual(x.id) ? window.xgitAtlas.infer(x,proof) : lens.describe(x)).shape==='资料';
        const light=!!(basic || doc);
        if (!single && !refresh && ((proof && (light || !proof.basic)) ||
            (recent && Date.now()-recent.at<600000 && (light || !recent.basic)))) { skipped++; continue; }
        ready++;
        if (entries.length>=Math.min(maxBatch,auto?left:maxBatch)) continue;
        entries.push(Object.freeze({id:x.id,repoId:number(x.repoId),basic:light}));
        requests+=tree?4:light?2:3;
      }
      const plan=Object.freeze({entries:Object.freeze(entries),ready,skipped,requests,single,auto,tree,epoch:epoch()});
      issued.add(plan); return plan;
    }
    function stop(disable=true) {
      if (disable) { automatic=false; left=0; }
      if (active) {
        active.cancelled=true;
        active.progress.cancelled=true;
        for (const controller of active.controllers.values()) controller.abort();
      }
      notify();
    }
    function setAuto(on) {
      if (!on) {
        if (active?.plan.auto) stop();
        automatic=false; left=0;
      } else if (!automatic && foreground() && !limited()) { automatic=true; left=maxBatch; }
      notify();
    }
    function start(plan,{signal}={}) {
      if (active) {
        if (active.plan===plan) return active.promise;
        return Promise.reject(Error('已有核验在进行，请完成或停止后再试。'));
      }
      if (!issued.has(plan) || plan.epoch!==epoch()) return Promise.reject(Error('请重新确认本批范围。'));
      issued.delete(plan);
      if (!foreground() || signal?.aborted || (plan.auto && (!automatic || !browsing()))) return Promise.reject(aborted());
      if (limited()) return Promise.reject(Error(restriction || '访问受限，请稍后再试。'));
      if (!plan.entries.length || !probe?.inspect) return Promise.reject(Error('本批没有可补全的项目。'));
      if (!plan.auto && !plan.single) { automatic=false; left=0; }
      const progress={total:plan.entries.length,done:0,failed:0,partial:0,requests:0,skipped:0,cancelled:false,limited:false,results:[]};
      const job=active={plan,progress,cancelled:false,controllers:new Map(),index:0};
      const cancel=()=>{ if (active===job) stop(false); };
      signal?.addEventListener('abort',cancel,{once:true});
      const current=()=>active===job && !job.cancelled && plan.epoch===epoch() && foreground() && (!plan.auto || browsing());
      const recordQuota=(controller,info)=>{
        if (!current()) return;
        if (info.remaining!=null) quota=quota==null ? info.remaining : Math.min(quota,info.remaining);
        if (info.reset>Date.now()) reset=info.reset;
        if (info.limited) {
          progress.limited=true; automatic=false; left=0;
          restriction=info.reason || '';
          blockedUntil=reset || Date.now()+60000;
          // Keep the response that consumed the final unit, but never start
          // another request (including an optional source in the other lane).
          for (const ctrl of job.controllers.values()) if (ctrl!==controller) ctrl.abort();
        }
        notify();
      };
      async function worker() {
        while (current() && !limited() && job.index<plan.entries.length) {
          const x=plan.entries[job.index++], uid=identity(x);
          if (!safe(x)) { progress.skipped++; continue; }
          const controller=new AbortController();
          job.controllers.set(uid,controller);
          if (plan.auto) left--;
          if (plan.auto) {
            attempted.set(uid,{at:Date.now(),basic:x.basic});
            if (attempted.size>250) attempted.delete(attempted.keys().next().value);
          }
          const allowedNow=()=>current() && safe(x) && !controller.signal.aborted;
          try {
            const info=await probe.inspect(x.id,{signal:controller.signal,repoId:x.repoId,allowed:allowedNow,
              includeTree:plan.tree,
              includeReleases:!x.basic && (plan.single || (data=>window.xgitAtlas.infer(x,data).shape!=='资料')),
              onRequest(){
                if (!allowedNow() || limited() || progress.requests>=plan.requests) return false;
                progress.requests++;
                if (quota!==null && --quota===0 && !reset) reset=Date.now()+60000;
                notify(); return true;
              },onQuota:info=>recordQuota(controller,info)});
            if (!allowedNow()) continue;
            lens.remember(x.id,{...info,basic:x.basic});
            persist(x,info,x.basic);
            attempted.set(uid,{at:Date.now(),basic:x.basic});
            if (attempted.size>250) attempted.delete(attempted.keys().next().value);
            const partial=info.warnings.some(s=>!/最近一页未见正式版/.test(s));
            progress.done++;
            if (partial) progress.partial++;
            progress.results.push({id:x.id,status:partial?'部分资料':'已补全'});
          } catch (error) {
            if (current() && allowedNow() && error?.name!=='AbortError') {
              progress.failed++; progress.results.push({id:x.id,status:'未取到资料'});
              if (plan.single) job.failure=error;
            } else progress.skipped++;
          } finally { job.controllers.delete(uid); notify(); }
        }
      }
      job.promise=(async()=>{
        try {
          await Promise.all([worker(),worker()]);
          progress.limited ||= limited();
          progress.cancelled ||= !current();
          if (plan.single && job.failure) throw job.failure;
          return progress;
        } finally {
          signal?.removeEventListener('abort',cancel);
          if (active===job) {
            if (plan.auto && (!left || progress.limited || progress.cancelled)) automatic=false;
            last=progress; active=null; notify();
            if (!plan.single && progress.done && !stopped()) changed();
          }
        }
      })();
      notify(); return job.promise;
    }
    async function inspect(x,{signal,includeTree=false}={}) {
      // A portrait opened during a batch reuses its request instead of
      // creating a third lane. A cancelled consumer cannot repopulate it.
      const same=active && active.plan.tree === includeTree && active.plan.entries.find(e=>e.id.toLowerCase()===x.id.toLowerCase());
      const answer=await (same ? active.promise : start(preview([x],{single:true,includeTree}),{signal}));
      if (signal?.aborted || !foreground() || !safe(x) || answer.cancelled) throw aborted();
      if (!answer.results.some(r=>r.id.toLowerCase()===x.id.toLowerCase() && r.status!=='未取到资料'))
        throw Error('未能完成核验，请稍后再试。');
      return lens.proof(x.id,x);
    }
    function auto(items) {
      if (!automatic || !left || active || !foreground() || !browsing() || limited()) return;
      const plan=preview(items,{auto:true});
      if (!plan.entries.length) return;
      return start(plan);
    }
    function drop(id) {
      const next=new Map(rows);
      if (next.delete(id.toLowerCase())) write(next);
      lens.remember(id); attempted.clear();
    }
    function clear() {
      stop(); active=null; last=null; issued=new WeakSet(); attempted.clear(); lens.forget();
      enabled=false; rows.clear();
      try { storage?.removeItem(key); raw=null; warning=''; }
      catch { warning='未能清除结构缓存，请检查存储权限。'; throw Error(warning); }
      notify();
    }
    if (typeof document!=='undefined') document.addEventListener('visibilitychange',()=>{ if (!visible()) stop(); });
    window.addEventListener?.('pagehide',()=>stop());
    window.addEventListener?.('xgit-account-changed',()=>{
      stop(); active=null; last=null; issued=new WeakSet(); attempted.clear();
      quota=null; reset=blockedUntil=0; restriction=''; notify();
    });
    window.addEventListener?.('storage',event=>{
      if ((event.key===key || event.key===null) && !stopped()) { stop(); restore(); changed(); }
    });
    return {preview,start,stop,inspect,state,auto,setAuto,drop,clear,
      setCache(on){ write(on?rows:null); notify(); }};
  }
  window.xgitEnrich=Object.freeze({create,key,ttl,maxRows,maxBatch});
})();
