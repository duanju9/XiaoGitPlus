// Feed images are inert previews. Only a gesture can display an animated <img>.
// No authenticated API, persistent cache, or wider CSP is needed here.
(() => {
  'use strict';
  const raw='raw.githubusercontent.com', github=/(^|\.)(github\.com|githubusercontent\.com)$/;
  const budget=2*1024*1024, maxTries=3, maxActive=3, socialName='GitHub 预览';
  function safe(value,readme=false) {
    try {
      if (typeof value!=='string' || value.length>1024 || !/^https:\/\//i.test(value) || /[\\\s\p{Cf}]/u.test(value)) return;
      const u=new URL(value);
      if (u.username || u.password || u.port || (readme && !github.test(u.hostname)) ||
          /(?:github_pat_|gh[pousr]_|sk-[\w-]{12}|[?&#](?:[^=&#]*(?:key|token|secret|auth|signatur|password|session)|code|sig)=)/i.test(decodeURIComponent(value)) ||
          (u.search && !/^\?raw=(?:1|true)$/i.test(u.search))) return;
      u.hash='';
      return u.href;
    } catch { /* Invalid and encoded URLs do not become requests. */ }
  }
  function score(url) {
    const path=decodeURIComponent(new URL(url).pathname).toLowerCase();
    if (/badge|shields|logo|icon|\.svg$|sponsor|avatar|travis|\/actions\//.test(path)) return -5;
    if (/screenshot|screen[-_]?shot|demo|preview|showcase|product|interface|演示|截图/.test(path)) return 4;
    return /video|animation|example|gallery|hero|editor|dashboard/.test(path)?2:0;
  }
  const saver=()=>navigator.connection?.saveData || ['2g','slow-2g'].includes(navigator.connection?.effectiveType);
  // Do not trust an extension, a response MIME, or just the GIF signature as
  // evidence of animation. Re-encode a decoded first frame for a still preview.
  function format(bytes) {
    const ascii=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
    if (/^GIF8[79]a$/.test(ascii(0,6))) return 'image/gif';
    if (bytes[0]===137 && ascii(1,4)==='PNG') return 'image/png';
    if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
    if (ascii(0,4)==='RIFF' && ascii(8,12)==='WEBP') return 'image/webp';
    if (ascii(4,8)==='ftyp' && /^avi[fs]$/.test(ascii(8,12))) return 'image/avif';
  }
  function snapshot(frame,w,h,edge) {
    if (!w || !h || w*h>24000000) throw Error('图片异常');
    const canvas=document.createElement('canvas'),scale=Math.min(1,edge/Math.max(w,h));
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    canvas.getContext('2d').drawImage(frame,0,0,canvas.width,canvas.height);
    return canvas;
  }
  async function still(bytes) {
    const type=format(bytes);
    if (!type) throw Error('不支持的图片');
    const blob=new Blob([bytes],{type});
    let decoder,frame,kind='未知';
    try {
      if (window.ImageDecoder && await ImageDecoder.isTypeSupported(type)) {
        decoder=new ImageDecoder({data:bytes,type,preferAnimation:true});
        await decoder.tracks.ready;
        const track=decoder.tracks.selectedTrack;
        frame=(await decoder.decode({frameIndex:0})).image;
        if (track.frameCount>1) {
          (await decoder.decode({frameIndex:1})).image.close();
          kind='动图';
        } else if (track.frameCount===1) kind='静态';
      } else if (window.createImageBitmap) {
        frame=await createImageBitmap(blob);
        if (type==='image/jpeg') kind='静态';
      } else return null;
      const canvas=snapshot(frame,frame.displayWidth||frame.width,frame.displayHeight||frame.height,960);
      return {src:canvas.toDataURL('image/webp',.89),kind,blob:kind==='静态'?null:blob};
    } finally { frame?.close();decoder?.close(); }
  }
  async function preview(url,signal) {
    // Only raw supports bounded binary fetch in the WebView.
    if (new URL(url).hostname!==raw || !(window.ImageDecoder || window.createImageBitmap)) return null;
    const response=await fetch(url,{signal,redirect:'error',credentials:'omit',mode:'cors',referrerPolicy:'no-referrer'});
    if (!response.ok) { await response.body?.cancel();throw Error('图片获取失败'); }
    if (!response.body || Number(response.headers.get('content-length'))>budget) {
      await response.body?.cancel();return null;
    }
    const reader=response.body.getReader(),chunks=[];
    let size=0;
    while (true) {
      const {done,value}=await reader.read();if (done) break;
      if ((size+=value.byteLength)>budget) {await reader.cancel();return null;}
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);let offset=0;
    for(const chunk of chunks) { bytes.set(chunk,offset);offset+=chunk.length; }
    return still(bytes);
  }
  function create({seeds,allowed,permit,privateListing,official,stopped,storage,social,cookieFree=false}) {
    const presets=new Map(seeds.map(x=>[x.id.toLowerCase(),new Set(x.imgs)]));
    const notes=new Map(),cache=new Map(),failedUntil=new Map(),views=new Map(),requests=new Map();
    const choices=new Map(),redraw=new Map();
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let memory=0,manual=false,active=0;
    try { manual=storage.getItem('xgit.coverManual')==='1'; } catch {}
    const limited=()=>manual || saver();
    function put(map,key,value) {
      map.delete(key);
      if (map.size>=80) map.delete(map.keys().next().value);
      map.set(key,value);
    }
    function remember(repo,links) {
      if (official() || privateListing() || stopped() || !allowed(repo)) return;
      const good=links.slice(0,60).map(url=>safe(url,true)).filter(url=>url && score(url)>=0 && permit(url));
      if (!good.length) return;
      const id=repo.toLowerCase();
      put(notes,id,[...new Set([...good,...(notes.get(id)||[])])].sort((a,b)=>score(b)-score(a)).slice(0,6));
    }
    const usable=item=>permit(item.url) && !(official() && (item.source==='README 配图' || new URL(item.url).hostname===raw));
    const automatic=item=>item.source!=='README 配图' || new URL(item.url).hostname===raw;
    function previous(x) {
      const id=x.id.toLowerCase(),last=redraw.get(id)||choices.get(id);
      if (last && !(last.repoId && x.repoId && last.repoId!==x.repoId) && usable(last.item)) return last;
    }
    function options(x) {
      if (stopped() || !allowed(x.id) || x.private || (x.visibility && x.visibility!=='public')) return [];
      const last=previous(x),pick=last?.item;
      // Local-only lists may reuse an existing frame, never a remote URL/action.
      if (privateListing()) return pick && (last.frame || cache.has(pick.url)) ? [{...pick,local:true}] : [];
      const id=x.id.toLowerCase(), preset=presets.get(id), result=new Map();
      const urls=[...(x.imgs||[]),...(notes.get(id)||[])];
      for (const [pos,value] of urls.entries()) {
        const bundled=preset?.has(value), url=safe(value,!bundled);
        if (!url || result.has(url)) continue;
        const item={url,pos,source:bundled?'预置链接':'README 配图'};
        if (usable(item)) result.set(url,item);
      }
      if (pick && pick.source!==socialName) result.set(pick.url,pick);
      const sorted=[...result.values()].sort((a,b)=>Number(b.url===pick?.url)-Number(a.url===pick?.url) ||
        Number(automatic(b))-Number(automatic(a)) || score(b.url)-score(a.url));
      if ((!pick || pick.source===socialName) && !sorted.some(automatic) && /^[\w-]+\/[\w.-]+$/.test(x.id)) {
        const url=safe(social?.(x));
        if (url==='https://opengraph.githubassets.com/1/'+x.id && permit(url)) sorted.unshift({url,pos:0,source:socialName});
      }
      return sorted.slice(0,6);
    }
    function keep(url,value) {
      const weight=value.canvas ? value.canvas.width*value.canvas.height*4 : value.src.length*2+(value.blob?.size||0);
      if (cache.has(url)) {memory-=cache.get(url).weight;cache.delete(url);}
      while(cache.size && (cache.size>=24 || memory+weight>12*1024*1024)) {
        const [old,item]=cache.entries().next().value;memory-=item.weight;cache.delete(old);
        for (const view of views.values()) view.evict(old);
      }
      memory+=weight;value.weight=weight;cache.set(url,value);
    }
    function image(remote=false) {
      const img=new Image();img.alt='';img.className='xci-image';img.referrerPolicy='no-referrer';
      // Only the dedicated WebView has cookies disabled at the host level.
      if (remote && !cookieFree) img.crossOrigin='anonymous';
      return img;
    }
    function external(url,signal) {
      // Only bundled URLs and the validated public GitHub card reach here.
      // An opaque canvas can be painted or copied, never read back or exported.
      return new Promise((resolve,reject)=>{
        const img=image(true);
        function clear() {
          signal.removeEventListener('abort',fail);img.onload=img.onerror=null;img.removeAttribute('src');
        }
        function fail() {clear();reject(Error('图片获取失败'));}
        img.onload=()=>{
          try {resolve({canvas:snapshot(img,img.naturalWidth,img.naturalHeight,640),kind:'静帧'});}
          catch (err) {reject(err);} finally {clear();}
        };
        img.onerror=fail;signal.addEventListener('abort',fail,{once:true});img.src=url;
      });
    }
    function pump() {
      if (document.hidden) return;
      for (const task of requests.values()) {
        if (active>=maxActive) break;
        if (!task.clients || task.running) continue;
        task.running=true;active++;task.begin(true);
      }
    }
    function cancelUnused(url,task) {
      if (task.clients || requests.get(url)!==task) return;
      clearTimeout(task.recycle);requests.delete(url);task.controller.abort();task.begin(false);
    }
    function load(item,explicit) {
      const {url}=item;
      let task=requests.get(url);
      if (!task) {
        const controller=new AbortController(),{signal}=controller;
        task={controller,clients:0};
        task.promise=new Promise(begin=>task.begin=begin).then(async running=>{
          if (!running) return null;
          const timeout=setTimeout(()=>controller.abort(),9000);
          try {
            if (signal.aborted || stopped() || privateListing() || !usable(item) || !automatic(item) ||
                navigator.onLine===false || (!explicit && limited())) return null;
            const value=await (new URL(url).hostname===raw ? preview(url,signal) : external(url,signal));
            if (signal.aborted) throw Error('图片获取超时');
            if (value && !stopped() && !privateListing() && usable(item)) keep(url,value);
            return value;
          } finally {clearTimeout(timeout);active--;pump();}
        }).finally(()=>{
          clearTimeout(task.recycle);
          if (requests.get(url)===task) requests.delete(url);
        });
        requests.set(url,task);
      }
      clearTimeout(task.recycle);task.clients++;pump();
      return {promise:task.promise,queued:()=>!task.running,release(redrawing){
        if (--task.clients || requests.get(url)!==task) return;
        // A feed update replaces every card. Give the next intersection batch
        // time to reuse the download; navigation and account changes don't wait.
        if (redrawing) task.recycle=setTimeout(()=>cancelUnused(url,task),200);
        else cancelUnused(url,task);
      }};
    }
    function stopOthers(except) {for (const view of views.values()) if (view!==except) view.pause();}
    const watch=new IntersectionObserver(entries=>{
      for(const e of entries) {
        const view=views.get(e.target);
        if (!view) continue;
        if (e.isIntersecting) view.start();else view.leave();
      }
    });
    function mount(root,x,list=options(x),detail=false,selected=0,onPick) {
      views.get(root)?.dispose(true);
      const info=document.createElement('span'),layer=document.createElement('div');
      info.className='xci-info';layer.className='xci-layer';
      if (detail) { info.setAttribute('role','status');root.append(info);stopOthers(); }
      else layer.append(info);
      info.textContent='本机插画 · 静态';
      if (!list.length) return;
      root.append(layer);
      const button=document.createElement('button');button.type='button';button.className='xci-action';
      const id=x.id.toLowerCase();
      let i=selected,started=false,request,playing,shown,run=0,visible,allowOriginal=false;
      const valid=()=>root.isConnected && views.get(root)===view && !stopped() && allowed(x.id) &&
        !!list[i].local===!!privateListing() && usable(list[i]);
      function status(state,text,item=list[i]) {
        layer.dataset.xciState=state;layer.dataset.xciSource=item.source;
        layer.setAttribute('aria-busy',String(state==='loading'));info.textContent=text;
      }
      function control(label,icon,action) {
        button.setAttribute('aria-label',label);button.title=label;button.textContent=icon;layer.append(button);
        button.onclick=e=>{e.stopPropagation();if(valid())action();};
      }
      function idle(reason='') {
        button.remove();
        if (shown) {
          const {item,frame}=shown;
          status('ready',item.source+' · '+frame.kind+(reason?' ｜ '+reason:''),item);
          if (item.url!==list[i].url && navigator.onLine===false) started=false;
          if (item.local || item.source===socialName || item.url!==list[i].url || frame.kind==='静态') return;
          if (frame.kind==='动图') control('播放动图','▶',play);
          else control('查看原图，可能有动效','↓',play);
        } else if (navigator.onLine===false) {
          status('offline','本机插画 · 当前离线');started=false;
        } else if (reason) {
          status('error','本机插画 · '+reason);
          if (detail || (!cookieFree && list[i].source==='预置链接')) control('重试原图','↻',()=>start(true));
          else view.dispose(); // No empty layer over the local illustration.
        } else if (limited() && automatic(list[i])) {
          status('manual','本机插画 · 省流中，点按加载');control('加载原图，可能有动效','↓',()=>start(true));
        } else {
          status('manual','本机插画 · 点按查看原图');control('加载原图，可能有动效','↓',play);
        }
      }
      function paint(item,frame,photo) {
        if (!photo || photo.isConnected) {
          if (frame.canvas) {
            const c=frame.canvas;
            photo=c.isConnected?snapshot(c,c.width,c.height,640):c;
            photo.className='xci-image';photo.setAttribute('aria-hidden','true');
          } else {photo=image();photo.src=frame.src;}
        }
        if (photo!==shown?.photo) {layer.prepend(photo);shown?.photo.remove();}
        shown={item,frame,photo,repoId:x.repoId};
      }
      function accept(frame,photo) {
        const item=list[i];
        paint(item,frame,photo);
        // Selecting a different slide in the detail carousel is not a request
        // to change the feed cover. A real illustration supersedes the OG card.
        if (!item.local && (!detail || (!selected && !i) || !previous(x))) put(choices,id,{item,repoId:x.repoId});
        const cached=cache.get(item.url);
        if (cached) {cache.delete(item.url);cache.set(item.url,cached);}
        started=true;idle();
      }
      function pause() {
        allowOriginal=false;
        if (!playing) return;
        playing.onerror=playing.onload=null;playing.removeAttribute('src');playing.remove();playing=null;
        idle();
      }
      function evict(url) {
        if (visible!==false || detail || !shown || shown.item.url!==url || cache.has(url)) return;
        shown.photo.remove();shown=null;button.remove();started=false;
      }
      function leave() {
        visible=false;pause();
        if (request?.queued()) {run++;request.release();request=null;started=false;}
        if (shown) evict(shown.item.url);
      }
      async function start(explicit=false) {
        visible=true;
        if ((started && !explicit) || !valid() || list[i].local || document.hidden) return;
        const stamp=++run,tries=explicit?1:Math.min(maxTries,list.length);
        started=true;allowOriginal=explicit;button.remove();
        let manualIndex=-1;
        for (let n=0;n<tries;n++) {
          if (n) i=(i+1)%list.length;
          if (!valid()) return;
          const item=list[i],{url}=item;
          onPick?.(i);
          if (cache.has(url)) return accept(cache.get(url));
          if (navigator.onLine===false || (!explicit && limited())) return idle();
          if (!automatic(item)) {manualIndex=i;break;}
          if (explicit) failedUntil.delete(url);
          if (failedUntil.get(url)>Date.now()) continue;
          status('loading',explicit?'正在加载封面…':'自动加载封面…');
          const claim=request=load(item,explicit);
          let value;
          try { value=await claim.promise; }
          catch { value=false; }
          finally { if (claim===request) {claim.release();request=null;} }
          if (stamp!==run || !valid()) return;
          if (value) return accept(value);
          if (navigator.onLine===false) return idle();
          if (value===null) {
            if (manualIndex<0) manualIndex=i;
          } else put(failedUntil,url,Date.now()+60000);
          if (!visible || document.hidden) {i=selected;started=false;return;}
        }
        if (manualIndex>=0) {i=manualIndex;onPick?.(i);idle();if (allowOriginal && !shown) play();}
        else idle('原图未加载');
      }
      function play() {
        if (playing || !valid() || list[i].local || document.hidden) return;
        const frame=shown?.frame;
        if (!frame?.blob && navigator.onLine===false) return idle('当前离线');
        stopOthers(view);
        const img=playing=image(!frame?.blob),{url,source}=list[i];
        const failed=()=>{if(img===playing && valid()){pause();idle('原图未加载');}};
        const show=src=>{
          if (img!==playing || !valid()) return;
          img.onload=()=>{
            if (img!==playing || !valid()) return;
            // A manually opened, otherwise undecodable original also gets a
            // still underneath it. A failed play never invalidates a good still.
            if (!shown) {
              try {
                const value={canvas:snapshot(img,img.naturalWidth,img.naturalHeight,640),kind:'静帧'};
                keep(url,value);accept(value);control('停止并显示静帧','Ⅱ',pause);
              } catch { /* Oversized originals are never retained. */ }
            }
            status('ready',source+' · '+(frame?.kind==='动图'?'播放中':'原图'));
            layer.insertBefore(img,button);
          };
          img.onerror=failed;img.src=src;
        };
        control('停止并显示静帧','Ⅱ',pause);
        if (frame?.blob) {
          const reader=new FileReader();reader.onload=()=>show(reader.result);
          reader.onerror=failed;reader.readAsDataURL(frame.blob);
        } else show(url);
      }
      const view={detail,start,pause,leave,evict,resume(){if (visible && !started) start();},dispose(redrawing){
        if (redrawing && !detail && shown) {
          // drawBatch mounts replacements synchronously. Reuse the actual still
          // before the next paint, even if it just aged out of the URL cache.
          if (!redraw.size) queueMicrotask(()=>redraw.clear());
          redraw.set(id,shown);
        }
        run++;watch.unobserve(root);views.delete(root);request?.release(redrawing);pause();layer.remove();info.remove();
      }};
      views.set(root,view);
      layer.dataset.xciSource=list[i].source;
      if (!valid()) return;
      const last=previous(x),item=list[i],same=last?.item.url===item.url;
      const hit=(same && last.frame)||cache.get(item.url);
      if (hit) accept(hit,same && last.photo);
      else if (!selected && last?.item.source===socialName) {
        const old=last.frame||cache.get(last.item.url);
        if (old) {paint(last.item,old,last.photo);idle();}
      }
      if (item.local) return;
      if (detail) start();else watch.observe(root);
    }
    function release(detail,redrawing=false) {
      for(const view of views.values()) if (view.detail===detail) view.dispose(redrawing);
      if (!detail && !redrawing) for (const [url,task] of requests) cancelUnused(url,task);
    }
    function reset() {
      release(false);release(true);notes.clear();choices.clear();redraw.clear();cache.clear();failedUntil.clear();memory=0;
    }
    function settings(after) {
      const label=document.createElement('label'),input=document.createElement('input'),note=document.createElement('small');
      input.id='coverManual';input.type='checkbox';input.checked=manual;
      note.setAttribute('role','status');
      function hint() {
        note.textContent=(manual?'已开启省流，点按才加载封面。':saver()?'当前网络省流，点按才加载封面。':'默认自动加载屏幕内的封面。')+
          '动图点按播放。系统省流或慢速网络下不自动下载。';
      }
      input.onchange=()=>{
        // The switch controls traffic, not the lifetime of already loaded art.
        manual=input.checked;release(false);release(true);hint();
        try { storage.setItem('xgit.coverManual',manual?'1':'0'); }
        catch { note.textContent+='存储不可用，选择仅本次有效。'; }
      };
      label.append(input,'封面省流 · 点按才加载');hint();
      after.after(label,note);
    }
    function resume() {pump();for (const view of views.values()) view.resume();}
    window.addEventListener('online',resume);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopOthers();else resume();});
    // A full-screen reader or account dialog covers the feed without making
    // IntersectionObserver report that cards have left the viewport.
    document.addEventListener('beforetoggle',e=>{if(e.target.tagName==='DIALOG' && e.newState==='open')stopOthers();},true);
    window.addEventListener('pagehide',()=>stopOthers());
    reduced?.addEventListener?.('change',()=>stopOthers());
    return {options,mount,release,reset,remember,limited,settings};
  }
  window.xgitCovers=Object.freeze({create,safe});
})();
