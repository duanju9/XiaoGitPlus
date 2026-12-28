// Local reading positions are deliberately not part of xgit, page snapshots,
// research, or the portable shelf format. No URL, title or excerpt is stored.
(() => {
  'use strict';
  const key='xgit.resume.v1', limit=150;
  let policy={}, cached, state;
  const fraction=x=>Number.isFinite(x) && x>=0 && x<=1;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const identity=({repo,path,ref,sha})=>JSON.stringify([repo.toLowerCase(),ref,path,...(sha && sha!==ref?[sha]:[])]);
  function eligible({repo,path,ref,sha}) {
    const research=window.xgitResearch;
    if (!research?.permitted(repo) || /github_pat_|gh[pousr]_|sk-[\w-]{12}/i.test(repo) ||
        !(research.isReadmePath(path) || (/\.(?:mdx?|markdown)$/i.test(path) && research.selectable(path)))) return false;
    try {
      const v=research.version(ref,sha);
      return v.ref===ref && v.sha===sha && (ref==='HEAD' || !!sha);
    } catch { return false; }
  }
  function read() {
    try {
      const raw=policy.storage.getItem(key);
      if (raw===cached && state) return state;
      const data=raw===null ? {enabled:null,revision:0,rows:[]} : JSON.parse(raw);
      if (!Array.isArray(data.rows) || !Number.isSafeInteger(data.revision) || ![true,false,null].includes(data.enabled)) return;
      cached=raw;
      return state={...data,rows:data.rows.filter(r=>r && typeof r.repo==='string' && typeof r.path==='string' &&
        typeof r.ref==='string' && /^[a-f0-9]{64}$/.test(r.digest) && Number.isSafeInteger(r.at) &&
        fraction(r.progress) && fraction(r.furthest)).slice(0,limit)};
    } catch { /* Storage disabled, corrupt, or full: reading must still work. */ }
  }
  function store(data) {
    if (policy.readOnly || policy.stopped?.()) return false;
    try {
      policy.storage.setItem(key,JSON.stringify(data));
      return true;
    } catch { return false; }
  }
  function toggle(enabled) {
    const data=read();
    if (!data || !store({...data,enabled,revision:data.revision+1})) return false;
    refresh();
    return true;
  }
  async function forget(id) {
    const data=read();
    if (!data || !store({...data,revision:data.revision+1,rows:id?data.rows.filter(r=>identity(r)!==id):[]})) {
      policy.toast?.('无法清除，请检查本机存储');return;
    }
    refresh();
    try {
      await window.xgitBookshelf?.forgetProgress(id);
      policy.toast?.(id?'已忘记此篇':'阅读位置已清空');
    } catch { policy.toast?.('续读记录已清除，离线进度未能清除'); }
  }
  async function digest(text) {
    try {
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    } catch { return null; }
  }
  // Fast local block fingerprints, never used to establish document identity.
  function fingerprint(value) {
    let a=2166136261,b=5381;
    for (let i=0;i<value.length;i++) {
      const c=value.charCodeAt(i);
      a=Math.imul(a^c,16777619); b=Math.imul(b,33)^c;
    }
    return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }
  const heading='h1,h2,h3,h4,h5,h6';
  // Index *sanitized* blocks, before the bilingual engine wraps their children.
  // On back, use just the originals. Never read author-provided IDs/data-*.
  function indexBlocks(root,fragment) {
    const section=[], names=new Map(), repeats=new Map(), blocks=[];
    let target, hash='';
    try { hash=decodeURIComponent(fragment?.slice(1) || '').toLowerCase().replace(/^user-content-/,''); } catch {}
    for (const node of root.querySelectorAll(heading+',p,pre,li,summary,tr')) {
      if (node.matches('li') && node.querySelector('p,li,pre')) continue;
      let text=node.textContent;
      if (node.querySelector('.xbi-zh')) {
        const original=node.cloneNode(true);
        original.querySelectorAll('.xbi-zh').forEach(n=>n.remove());
        text=original.textContent;
      }
      text=text.replace(/\s+/g,' ').trim();
      if (!text) continue;
      const block=fingerprint(node.tagName+':'+text);
      if (node.matches(heading)) {
        const level=Number(node.tagName[1]);
        section.length=level-1;
        const name=section.join('/')+'/'+block, ordinal=names.get(name)||0;
        names.set(name,ordinal+1);
        section.push(block+':'+ordinal);
        if (hash) {
          const slug=text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu,'').replace(/ /g,'-');
          const n=names.get('slug:'+slug)||0;
          names.set('slug:'+slug,n+1);
          if (hash===(n?slug+'-'+n:slug)) target ||= node;
        }
      }
      const group=section.join('/'), name=group+'|'+block, ordinal=repeats.get(name)||0;
      repeats.set(name,ordinal+1);
      blocks.push({node,group,block,ordinal});
    }
    return {blocks,target};
  }
  const maxY=s=>Math.max(0,s.scrollHeight-s.clientHeight);
  function capture(scroll,blocks) {
    const progress=clamp(scroll.scrollTop/(maxY(scroll)||1));
    if (!progress) return {progress};
    const top=scroll.getBoundingClientRect().top;
    // Walk backwards from the block containing the viewport's first line.
    // Skip collapsed details and don't measure the whole document on each tick.
    let lo=0,hi=blocks.length;
    while (lo<hi) {
      const mid=(lo+hi)>>1, node=blocks[mid].node;
      const box=node.getBoundingClientRect();
      const y=box.height?box.top:node.closest('details:not([open])')?.getBoundingClientRect().top;
      if (y<=top+1) lo=mid+1; else hi=mid;
    }
    let i=Math.max(0,lo-1);
    while (i>0 && !blocks[i].node.getBoundingClientRect().height) i--;
    if (!blocks[i]) return {progress};
    const {node,group,block,ordinal}=blocks[i], box=node.getBoundingClientRect();
    if (!box.height || box.top>top+50) return {progress};
    const inside=clamp((top-box.top)/box.height), gap=top-box.top-inside*box.height;
    return {progress,anchor:{group,block,ordinal,inside,gap:Math.max(-48,Math.min(48,gap))}};
  }
  function locate(blocks,anchor) {
    if (!anchor || !fraction(anchor.inside) || !Number.isFinite(anchor.gap)) return;
    return blocks.find(b=>b.group===anchor.group && b.block===anchor.block && b.ordinal===anchor.ordinal)?.node;
  }
  function align(scroll,blocks,mark) {
    const node=locate(blocks,mark.anchor);
    if (!node) { scroll.scrollTop=mark.progress*maxY(scroll); return; }
    for(let el=node.parentElement;el && el!==scroll;el=el.parentElement) if(el.tagName==='DETAILS') el.open=true;
    const r=node.getBoundingClientRect();
    scroll.scrollTop+=r.top-scroll.getBoundingClientRect().top+r.height*mark.anchor.inside+mark.anchor.gap;
  }
  function el(tag,cls,text='') {
    const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
  }
  function action(label,fn,cls='') {
    const button=el('button',cls,label);button.type='button';
    button.onclick=e=>{e.stopPropagation();if(button.isConnected && !policy.stopped?.())fn();};
    return button;
  }
  function attach({scroll,copy,source,doc,active,returning=false,fragment='',offline=false,place}) {
    const body=copy.querySelector('.xg-md');
    if (!body || !eligible(doc) || typeof source.text!=='string' || source.truncated || source.private ||
        (source.visibility && source.visibility!=='public')) return;
    const {repo,path,ref,sha}=doc, id=identity(doc), host=scroll.parentElement;
    const data=read();
    if (!fragment && (!data || data.enabled===false || (!data.enabled && offline))) return;
    const {blocks,target}=indexBlocks(body,fragment);
    let closed=false, revision, original, dirty=false, touched=false, timer, banner, hint, expiry, observer;
    let current, lastY=scroll.scrollTop, until=0, corrections=0, peak=0, endCorrection, at;
    const events=new AbortController(), signal=events.signal;
    const on=(node,type,fn,capture=false)=>node.addEventListener(type,fn,{signal,passive:true,capture});
    const live=()=>!closed && active() && copy.isConnected && !policy.stopped?.();
    function message(label,restart=false) {
      hint?.remove();clearTimeout(expiry);
      hint=el('div','xrp-hint',label);hint.setAttribute('role','status');
      if (restart) hint.append(action('从头读',()=>{
        interrupt();scroll.scrollTop=0;hint.remove();lastY=0;
        current={progress:0};dirty=true;at=Date.now();flush();
      }));
      host.append(hint);expiry=setTimeout(()=>hint.remove(),5200);
    }
    function interrupt() { touched=true;until=0;clearTimeout(endCorrection);scroll.style.overflowAnchor=''; }
    function settle(mark) {
      current=mark;corrections=0;until=performance.now()+5000;
      clearTimeout(endCorrection);
      endCorrection=setTimeout(interrupt,5000);
      scroll.style.overflowAnchor='none';
      correct();
    }
    function correct() {
      if (!live() || !current || !until || !scroll.clientHeight) return;
      if (performance.now()>until || corrections>=12) { interrupt();return; }
      const before=scroll.scrollTop;
      align(scroll,blocks,current);
      if (before!==scroll.scrollTop) corrections++;
      lastY=scroll.scrollTop;place?.(lastY);
    }
    function moved() {
      if (!live() || !scroll.clientHeight || !maxY(scroll) || lastY===scroll.scrollTop) return;
      interrupt();lastY=scroll.scrollTop;
      current=capture(scroll,blocks);peak=Math.max(peak,current.progress);
      at=Date.now();dirty=true;timer ||= setTimeout(flush,350);
    }
    function flush() {
      clearTimeout(timer);timer=null;
      if (!dirty || !original || !live()) return;
      const data=read();
      if (!data?.enabled || data.revision!==revision || !eligible(doc)) return;
      const other=r=>identity(r)!==id || r.digest!==original;
      const prior=data.rows.find(r=>!other(r));
      if (prior && prior.at>at) { dirty=false;return; }
      const row={repo,path,ref,sha,digest:original,offline,at,...current,furthest:Math.max(peak,prior?.furthest||0)};
      if (!store({...data,rows:[row,...data.rows.filter(other)].slice(0,limit)})) {
        message('暂时无法保存阅读位置');return;
      }
      dirty=false;
    }
    function checkpoint() { moved();flush(); }
    function stop(save=true) {
      if (closed) return;
      if (save) checkpoint();
      closed=true;events.abort();observer?.disconnect();clearTimeout(timer);clearTimeout(expiry);
      hint?.remove();banner?.remove();interrupt();refresh();
    }
    async function begin() {
      const initial=read();
      if (!initial?.enabled) return;
      revision=initial.revision;
      on(scroll,'scroll',moved);
      on(window,'pagehide',checkpoint);
      on(document,'visibilitychange',()=>{if(document.hidden)checkpoint();});
      for (const type of ['touchstart','pointerdown','wheel','keydown']) on(host,type,interrupt,true);
      on(host,'change',e=>{if(e.target.matches('.xga-toc'))interrupt();},true);
      on(host,'click',e=>{
        if (e.target.closest('.xga-top')) interrupt();
        if (e.target.closest('[data-reading]') && scroll.scrollTop>0) {
          const before=capture(scroll,blocks);
          queueMicrotask(()=>{if(live())settle(before);});
        }
      },true);
      // A delayed/blocked shelf lookup must not prevent saving a new position.
      const hash=await digest(source.text);
      if (!live()) return;
      if (!hash) { message('此环境无法保存阅读位置');return; }
      original=hash;
      if (dirty) flush();
      let legacy;
      if (offline) {
        if (doc.progress || doc.progressAt) legacy={progress:doc.progress,at:doc.progressAt || doc.savedAt};
      } else if (!returning && !fragment && !touched) {
        legacy=await Promise.race([window.xgitBookshelf?.localMark(id,source.text).catch(()=>null),
          new Promise(resolve=>setTimeout(resolve,500))]);
      }
      const data=read();
      if (!live() || !data?.enabled || revision!==data.revision) return;
      const matches=data.rows.filter(r=>identity(r)===id);
      let mark=matches.find(r=>r.digest===hash);
      if (legacy && fraction(legacy.progress) && (!mark || legacy.at>mark.at)) mark=legacy;
      if (!returning && !fragment && !touched && !dirty) {
        if (mark?.progress) {
          settle(mark);message('已回到上次阅读处',true);
          // Reopening A after B promotes A without moving its anchor or making
          // an old write look newer than an offline scroll. Migrate legacy
          // fractions only on an exact text match, never on render-at-zero.
          if (mark===legacy) {
            current=capture(scroll,blocks);peak=current.progress;at=legacy.at;dirty=true;flush();
          } else if (data.rows[0]!==mark) {
            store({...data,rows:[mark,...data.rows.filter(row=>row!==mark)]});
          }
        } else if (!mark && matches.length && !offline) message('内容已更新，已从头打开');
      }
      if (window.ResizeObserver) {
        let width=scroll.clientWidth,height=scroll.clientHeight,size=getComputedStyle(body).fontSize;
        observer=new ResizeObserver(()=>{
          const font=getComputedStyle(body).fontSize;
          if (current && (width!==scroll.clientWidth || height!==scroll.clientHeight || font!==size)) {
            width=scroll.clientWidth;height=scroll.clientHeight;size=font;
            settle(current);
          } else correct();
        });
        observer.observe(scroll);observer.observe(body);
      }
      on(body,'load',correct,true);
    }
    if (target && !returning) {
      const block=blocks.find(b=>b.node===target);
      settle({progress:0,anchor:{group:block.group,block:block.block,ordinal:block.ordinal,inside:0,gap:-12}});
    }
    if (data?.enabled) void begin();
    else if (data?.enabled===null && !offline && !policy.readOnly) {
      banner=el('section','xrp-ask');
      const choose=value=>{
        if (!toggle(value)) { message('未能保存选择，请检查本机存储');return; }
        banner.remove();lastY=scroll.scrollTop;
        if (value) void begin();
      };
      banner.append(el('b','','仅在本机记住阅读位置？'),el('small','','无需收藏或下载。不用于推荐，不上传。'),
        action('开启续读',()=>choose(true),'xrp-yes'),action('不用了',()=>choose(false)));
      copy.prepend(banner);
    }
    return {stop,changedAt:()=>at};
  }
  function progress(item) {
    const data=read();
    if (!data?.enabled || !item.digest) return;
    const row=data.rows.find(r=>r.digest===item.digest && identity(r)===item.id);
    if (row && row.at>=(item.progressAt||0)) return row.progress;
  }
  function rows() {
    const data=read(), seen=new Set();
    return data?.enabled?data.rows.filter(r=>{
      if (!eligible(r) || seen.has(identity(r))) return false;
      seen.add(identity(r));return r.progress>0;
    }):[];
  }
  function link(r,detail) {
    const {repo,path,ref,sha}=r, pct=Math.round(r.progress*100);
    const button=action('',()=>{
      if (eligible(r) && read()?.enabled) window.xgitReader.openRef(repo,{ref,sha,path,type:'blob'});
    },'xrp-open');
    const version=ref==='HEAD'?'默认分支':(ref===sha?'':ref+' · ')+sha.slice(0,9);
    const title=path.split('/').pop().replace(/\.(mdx?|markdown)$/i,'');
    button.append(el('b','',`${detail?'继续阅读 · ':''}${title} · ${pct}%`),
      el('span','',`${detail?path:repo+' / '+path} · ${version}`));
    button.style.setProperty('--read',pct+'%');return button;
  }
  function project(after,repo) {
    const slot=el('div','xrp-project');slot.dataset.repo=repo;after.after(slot);
    updateProject(slot);
  }
  function updateProject(slot) {
    const last=rows().find(r=>r.repo.toLowerCase()===slot.dataset.repo.toLowerCase());
    slot.replaceChildren();if (last) slot.append(link(last,true));
  }
  function recent(slot) {
    const items=rows();slot.replaceChildren();if (!items.length) return;
    const row=r=>{
      const item=el('div','xrp-item');
      const remove=action('忘记',()=>{
        const yes=action('确认忘记',()=>forget(identity(r)),'xrp-forget');
        const warning=el('small','','同时重置此版本的离线进度，不删除副本。');
        item.after(warning);
        remove.replaceWith(yes);yes.focus();
        yes.onblur=()=>{warning.remove();if(yes.isConnected)yes.replaceWith(remove);};
      },'xrp-forget');
      item.append(link(r,false),remove);return item;
    };
    slot.append(el('strong','','最近在读'),row(items[0]));
    if (items.length>1) {
      const details=el('details','');details.append(el('summary','',`其他 ${items.length-1} 篇`));
      details.ontoggle=()=>{if(details.open && details.childElementCount===1)details.append(...items.slice(1).map(row));};
      slot.append(details);
    }
  }
  function refresh() {
    const slot=document.querySelector('#resumeRecent');if (slot) recent(slot);
    document.querySelectorAll('.xrp-project').forEach(updateProject);
  }
  function settings(after) {
    const box=el('div','xrp-settings'),label=el('label',''),input=el('input','');
    input.type='checkbox';input.id='resumeReading';input.checked=!!read()?.enabled;
    input.onchange=()=>{if(!toggle(input.checked)){input.checked=!input.checked;policy.toast('未能保存选择');}};
    label.append(input,'仅在本机记住阅读位置');
    const clear=action('清空阅读位置',()=>{
      const confirm=el('div','row wrap','包括离线进度，保留原文副本。');
      confirm.append(action('确认清空',()=>{confirm.replaceWith(clear);forget();},'pill'),action('取消',()=>confirm.replaceWith(clear),'pill'));
      clear.replaceWith(confirm);
    },'pill');
    box.append(label,el('small','','独立于浏览记录。关闭后暂停在线续读，已有位置保留；离线书架仍单独记进度。'),clear);
    after.after(box);
  }
  window.addEventListener('storage',e=>{if(e.key===key || e.key===null)refresh();});
  window.xgitResume=Object.freeze({configure:options=>{policy=options;},attach,digest,progress,project,recent,settings,
    erase:()=>policy.storage.removeItem(key)});
})();
