// The Android and Windows bridges list, read and replace only our one-file Secret Gists.
// Each installation has a separate replica. No device overwrites another's edits.
(() => {
  'use strict';
  const bad=message=>{throw new Error(message);};
  const invalid=()=>bad('同步数据格式异常，已停止合并。');
  const ensure=ok=>{if(!ok)invalid();};
  const deviceId=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
  const repo=s=>typeof s==='string'&&/^[\w-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(s);
  const uuid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const bytes=s=>new TextEncoder().encode(s);
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  function b64(input){
    const u=new Uint8Array(input);let s='';
    for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));
    return btoa(s);
  }
  const random=n=>b64(crypto.getRandomValues(new Uint8Array(n)));
  // A fresh IV for every encryption. Account, version, replica and purpose are
  // authenticated so neither cross-account nor local/remote swaps are accepted.
  async function keyFor(s,salt){
    if(!s.keys.has(salt)){
      if(s.keys.size>=16)bad('同步副本过多，请检查 Gist。');
      s.keys.set(salt,crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:decode(salt)},
        s.password,{name:'AES-GCM',length:256},false,['encrypt','decrypt']));
    }
    return s.keys.get(salt);
  }
  const algorithm=(s,id,iv,purpose)=>({name:'AES-GCM',iv:decode(iv),tagLength:128,additionalData:bytes(`XGS1:${s.uid}:${id}:${purpose}`)});
  async function seal(s,data,purpose){
    const iv=random(12),input=bytes(data);
    if(input.length>374900)bad('加密副本超过容量。请先清理问答记录，未覆盖云端。');
    const encrypted=await crypto.subtle.encrypt(algorithm(s,s.device,iv,purpose),await keyFor(s,s.salt),input);
    return `XGS1.${s.salt}.${iv}.${b64(encrypted)}`;
  }
  async function unseal(s,id,content,purpose){
    try{
      ensure(typeof content==='string'&&content.length<=500000);
      const parts=content.split('.'),[marker,salt,iv,data]=parts;
      ensure(parts.length===4&&marker==='XGS1'&&decode(salt).length===16&&decode(iv).length===12);
      const plain=await crypto.subtle.decrypt(algorithm(s,id,iv,purpose),await keyFor(s,salt),decode(data));
      if(!s.salt)s.salt=salt;
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
    }catch{bad('同步口令不正确，或加密副本已损坏。没有覆盖数据。');}
  }
  const lists=['save','like','history','hide','follow','pins','removedInterests','dismissed','boards','channels'];
  const prefs=['reading','weights','general'];
  const projects=['save','like','history','hide'];
  const MAX_CHATS=30;
  function idOf(type,value){
    if(projects.includes(type))return value.toLowerCase();
    if(type==='channels'||type==='boards')return value.name;
    if(type==='chat')return value.id;
    return prefs.includes(type)?'':value;
  }
  const nameOf=(type,v)=>type+':'+idOf(type,v);
  const compare=(a,b)=>a[1]-b[1]||(a[2]>b[2]?1:a[2]<b[2]?-1:0);
  const entries=(map,type)=>[...map.values()].filter(r=>r[0].startsWith(type+':')&&r[3]!=null).sort((a,b)=>compare(b,a));
  const canonical=m=>[...m.values()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
  const values=(m,type)=>entries(m,type).map(r=>r[3]);
  const json=JSON.stringify;
  const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
  function project(x){
    return {id:x.id,title:clip(x.title,120)||x.id.split('/')[1],desc:clip(x.desc,240),lang:clip(x.lang,36),
      topics:(Array.isArray(x.topics)?x.topics:[]).filter(t=>typeof t==='string'&&/^[a-z0-9-]{1,50}$/.test(t)).slice(0,8),
      stars:Number.isSafeInteger(x.stars)&&x.stars>=0?x.stars:0,branch:'HEAD',imgs:[]};
  }
  function validate(data,boardRules){
    ensure(data?.v===1&&Array.isArray(data.rows)&&Array.isArray(data.projects));
    const map=new Map();
    for(const row of data.rows){
      ensure(Array.isArray(row)&&row.length===4);
      const [key,t,id,v]=row;
      ensure(typeof key==='string'&&key.length<180&&key.includes(':')&&!map.has(key)&&Number.isSafeInteger(t)&&t>0&&deviceId(id));
      const type=key.split(':')[0];ensure([...lists,...prefs,'chat'].includes(type));
      if(v!==null){
        if(projects.includes(type))ensure(repo(v));
        else if(type==='follow')ensure(typeof v==='string'&&/^[\w-]{1,39}$/.test(v));
        else if(type==='reading')ensure(['both','zh','original'].includes(v));
        else if(type==='weights')ensure(Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=100));
        else if(type==='general')ensure(typeof v==='boolean');
        else if(type==='chat'){
          ensure(deviceId(v?.id)&&Array.isArray(v.repos)&&v.repos.length>0&&v.repos.length<=4&&v.repos.every(repo));
          ensure(typeof v.q==='string'&&v.q.length<=1500&&typeof v.a==='string'&&v.a.length<=20000);
          row[3]={id:v.id,repos:v.repos,q:v.q,a:v.a};
        }else if(['channels','boards'].includes(type)){
          ensure(v?.name&&json(boardRules(v))===json(v));
        }else ensure(typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,49}$/.test(v));
        ensure(key===nameOf(type,v));
      }
      map.set(key,row);
    }
    const info=new Map();
    for(const x of data.projects){ensure(repo(x?.id));info.set(x.id,project(x));}
    return {map,info};
  }
  function merge(into,from){
    for(const [key,r] of from){const old=into.get(key);if(!old||compare(old,r)<0)into.set(key,r);}
  }
  function projectState(map){
    const state={};
    for(const type of lists)state[type]=values(map,type);
    for(const type of prefs){const v=map.get(type+':')?.[3];if(v!=null)state[type]=v;}
    return state;
  }
  // An old phone must not resurrect a removed favorite just by opening the app.
  // Only differences from this phone's last applied state receive fresh stamps.
  function capture(s,state,boardRules,initial=false){
    const m=s.map,head=entries(m,'history')[0]?.[3];
    let changed=false;
    function set(k,v,rank=1){
      if(initial&&m.has(k))return;
      m.set(k,[k,initial?rank:tick(s),s.device,v]);changed=true;
    }
    for(const type of lists){
      const keys=new Set(),all=state[type];
      for(let i=all.length-1;i>=0;i--){
        const v=['boards','channels'].includes(type)?boardRules(all[i]):all[i];
        const k=nameOf(type,v);keys.add(k);
        if(json(m.get(k)?.[3])!==json(v)||(type==='history'&&!i&&head!==v))set(k,v,all.length-i);
      }
      if(!initial)for(const [k] of entries(m,type))if(!keys.has(k))set(k,null);
    }
    for(const k of prefs){
      const v=state[k]??false;
      if(json(m.get(k+':')?.[3])!==json(v))set(k+':',Array.isArray(v)?[...v]:v);
    }
    if(changed)s.version++;
    return changed;
  }
  function tick(s){s.clock=Math.max(Date.now(),s.clock+1);return s.clock;}
  function trim(s,map){
    for(const [type,n] of [['history',200],['chat',MAX_CHATS]]){
      for(const [k] of entries(map,type).slice(n))map.set(k,[k,tick(s),s.device,null]);
    }
    let size=0;
    for(const [k,,,v] of entries(map,'chat')){
      size+=bytes(json(v)).length;
      if(size>175000)map.set(k,[k,tick(s),s.device,null]);
    }
  }
  function serialize(map,info,db){
    const ids=new Set(['save','like','history'].flatMap(k=>values(map,k)));
    const projects=[];
    for(const id of [...ids].sort()){
      const item=db.get(id)||info.get(id);
      if(item)projects.push(project(item));
    }
    const data={v:1,rows:canonical(map),projects};
    if(bytes(json(data)).length>370000)data.projects=[];
    return json(data);
  }
  const messages={0:'连接中断，若正在写入则结果未知。请手动重新同步核对。',401:'请重新登录 GitHub。',403:'需要 GitHub 的 gist 读写权限。请点「授权 Gist」并在官网确认。',404:'找不到同步副本，请检查权限和云端文件。',409:'授权账号或登录状态已改变，请重新检查。',412:'Gist 有变动、已公开或结构异常。未继续覆盖，请核对后再试。',413:'同步文件或 Gist 数量超出限制，未继续覆盖。',429:'GitHub 请求过多，请稍后重试。'};
  window.xgitSyncInit=({state,db,boardRules,save,apply,resume,onLock})=>{
    const modal=document.createElement('dialog');modal.id='syncPanel';modal.setAttribute('aria-label','加密同步');
    document.body.append(modal);
    const $=q=>modal.querySelector(q),login=()=>window.xgitAccount.user()?.login||'';
    let session=null,preview=null,busy=false,generation=0,delay,interval,notice='',error=false,paused=false;
    let localWrite=Promise.resolve();
    const guard=run=>{if(run!==generation||!login())bad('账号已变更或同步已锁定。');};
    async function call(run,action,p={}){
      guard(run);
      const r=await window.xgitMobile.github(action,{as:login(),...p}).catch(()=>bad(messages[0]));
      guard(run);
      if(r.status!==200)bad(messages[r.status]||`GitHub 返回 ${r.status}，请检查权限或网络。`);
      return r.data;
    }
    async function index(run){
      const {uid,items}=await call(run,'syncList');
      ensure(typeof uid==='string'&&/^\d+$/.test(uid)&&Array.isArray(items));
      if(state.syncBox&&state.syncBox.uid!==uid)bad('本机同步已绑定另一个 GitHub 账号，请切回原账号，本次不上传。');
      if(items.length>12)bad('同步副本超过 12 份，请先在 GitHub 核对设备。');
      for(const x of items)ensure(deviceId(x.device)&&/^[a-f0-9]{1,64}$/.test(x.id));
      return {uid,items};
    }
    function commit(box,change){
      const before={...state};
      Object.assign(state,change,{syncBox:box});
      if(!save()){
        for(const k of Object.keys(state))if(!(k in before))delete state[k];
        Object.assign(state,before);bad('本机空间不足，未完成同步。');
      }
    }
    function updateStatus(){
      const box=state.syncBox;
      for(const n of document.querySelectorAll('[data-sync-label]'))n.textContent=session?(paused?'自动同步暂停':busy?'同步中…':box?.auto?'已解锁 · 自动同步':'已解锁 · 手动同步'):box?'已锁定':'默认关闭';
      const chat=document.querySelector('#syncChats');if(chat)chat.hidden=!session;
      if(!modal.open)return;
      $('#syncMessage').textContent=notice;$('#syncMessage').classList.toggle('sync-error',error);
      $('#syncLast').textContent=box?.at?'上次完成：'+new Date(box.at).toLocaleString():'尚未完成同步';
      for(const n of modal.querySelectorAll('button:not(#syncClose),input'))n.disabled=busy;
    }
    function say(text,fail=false){notice=text;error=fail;updateStatus();}
    function localCopy(s){
      const snapshot=serialize(s.map,new Map(),db),version=s.version;
      localWrite=localWrite.catch(()=>{}).then(async()=>{
        if(session!==s||version!==s.version)return;
        const cipher=await seal(s,snapshot,'local');
        if(session===s&&version===s.version)commit({...state.syncBox,cipher},{});
      });
      localWrite.catch(e=>{if(session===s){paused=true;say(e.message,true);}});
      return localWrite;
    }
    function changed(){
      if(session&&capture(session,state,boardRules)){
        localCopy(session);queue();
      }
    }
    async function sync(run,pass){
      const prior=session;
      const {items,uid}=await index(run),box=state.syncBox;
      if(!prior&&!preview)bad('请先检查云端。');
      if(!prior&&(uid!==preview.uid||!!items.length!==!!preview.items.length))bad('云端状态已变化，请重新检查。');
      const s=prior||{uid,device:box?.device||uuid(),map:new Map(),keys:new Map(),salt:'',clock:0,version:0};
      ensure(deviceId(s.device));
      if(s.uid!==uid)bad('账号已变化，已停止。');
      if(!prior){
        s.password=await crypto.subtle.importKey('raw',bytes(pass),'PBKDF2',false,['deriveKey']);pass='';
        if(box){
          const local=validate(await unseal(s,s.device,box.cipher,'local'),boardRules);
          s.map=local.map;
        }
      }
      const merged=new Map(),info=new Map();let own='',previous='';
      for(const {id,device} of items){
        const result=await call(run,'syncRead',{uid,id,device});ensure(result.id===id);
        const data=validate(await unseal(s,device,result.content,'cloud'),boardRules);
        merge(merged,data.map);
        for(const [k,v] of data.info)info.set(k,v);
        if(device===s.device){own=id;previous=json(canonical(data.map));}
      }
      if(box?.id&&box.id!==own)bad('本机的 Gist 已消失或被替换。为避免意外重建，已停止写入。');
      guard(run);
      if(!s.salt)s.salt=random(16);
      for(const m of [s.map,merged])for(const row of m.values())s.clock=Math.max(s.clock,row[1]);
      if(!box){merge(s.map,merged);capture(s,state,boardRules,true);}
      else capture(s,state,boardRules);
      merge(merged,s.map);trim(s,merged);
      const version=s.version;
      const plain=serialize(merged,info,db);validate(JSON.parse(plain),boardRules);
      const shouldWrite=!own||previous!==json(canonical(merged));
      const local=await seal(s,plain,'local');
      const content=shouldWrite?await seal(s,plain,'cloud'):'';
      guard(run);
      if(s.version!==version||capture(s,state,boardRules,!box))bad('本机数据正在变化，请稍后再同步。');
      const change=projectState(merged);change.extra={...state.extra};
      // The prompt used to generate a board is local-only. Preserve it on this phone.
      for(const k of ['channels','boards']){
        const wishes=new Map(state[k].map(b=>[b.name,b.wish]));
        change[k]=change[k].map(b=>wishes.has(b.name)?{...b,wish:wishes.get(b.name)}:{...b});
      }
      for(const id of [...change.save,...change.like,...change.history])if(!db.has(id))change.extra[id]=info.get(id)||project({id});
      const pending={uid,login:login(),device:s.device,id:own,cipher:local,auto:!!box?.auto,chat:!!box?.chat,at:box?.at||0};
      await localWrite.catch(()=>{});guard(run);
      if(s.version!==version)bad('有新改动，请再同步一次。');
      // Persist the replica identity and merged data before attempting network writes.
      // On a lost POST response a fresh listing recovers the ID instead of duplicating it.
      const oldWeights=state.weights;
      commit(pending,change);s.map=merged;s.version++;session=s;preview=null;
      apply(change,oldWeights);render();
      if(shouldWrite){
        say('已在本机合并，正在上传密文…');
        const result=await call(run,'syncWrite',{uid,device:s.device,id:own,content});
        ensure(result.content===content&&/^[0-9a-f]{1,64}$/.test(result.id)&&(!own||result.id===own));own=result.id;
      }
      guard(run);commit({...state.syncBox,id:own,at:Date.now()},{});
      paused=false;
      say(`同步完成 · ${items.length+(previous?0:1)} 份设备副本 · 收藏 ${state.save.length} · 点赞 ${state.like.length} · 问答 ${entries(s.map,'chat').length}`);
      if(s.version!==version+1)queue();
    }
    async function execute(task){
      if(busy)return;
      const run=generation;busy=true;clearTimeout(delay);say('正在检查 GitHub 账号和加密副本…');
      try{await task(run);}
      catch(e){if(run===generation){paused=true;say(e.message||'同步失败，请稍后重试。',true);}}
      finally{if(run===generation){busy=false;updateStatus();}}
    }
    function automatic(){
      if(session&&!paused&&state.syncBox.auto&&!busy&&!document.hidden&&login())void execute(sync);
    }
    function queue(){
      clearTimeout(delay);
      if(session&&state.syncBox.auto&&!paused)delay=setTimeout(automatic,8000);
    }
    function lock(){
      generation++;busy=false;session=null;preview=null;paused=false;clearTimeout(delay);clearInterval(interval);
      onLock();notice='';error=false;render();updateStatus();
    }
    function archive(repos,q,a){
      if(!session||!state.syncBox.chat||!repos.every(repo))return false;
      const v={id:uuid(),repos:[...repos],q,a:clip(a,20000)},k=nameOf('chat',v);
      session.map.set(k,[k,tick(session),session.device,v]);trim(session,session.map);
      session.version++;localCopy(session);queue();return true;
    }
    function history(){
      const list=$('#syncArchive');list.replaceChildren();
      const rows=entries(session.map,'chat');
      $('#syncHistoryTitle').textContent=`加密问答记录 · ${rows.length}`;
      for(const [k,t,,v] of rows){
        const item=document.createElement('details'),title=document.createElement('summary');
        title.textContent=v.q;item.append(title);
        const meta=document.createElement('small');meta.textContent=new Date(t).toLocaleString()+' · '+v.repos.join('、');
        const answer=document.createElement('div');answer.className='sync-answer';answer.textContent=v.a;
        const go=document.createElement('button');go.className='pill';go.textContent='继续追问';
        go.onclick=()=>{if(session&&resume(v))modal.close();else say('请等当前问答完成后再继续。',true);};
        const remove=document.createElement('button');remove.className='pill';remove.textContent='删除记录';
        remove.onclick=()=>{
          if(remove.dataset.ok!=='yes'){remove.dataset.ok='yes';remove.textContent='确认同步删除';return;}
          session.map.set(k,[k,tick(session),session.device,null]);session.version++;
          localCopy(session);queue();history();say('已从本机记录删除。下次同步传递删除标记，Gist 历史版本仍可能保留密文。');
        };
        item.append(meta,answer,go,remove);list.append(item);
      }
    }
    function render(){
      if(!modal.open)return;
      const box=state.syncBox;
      modal.innerHTML=`<div class="gh-top row"><strong>加密同步</strong><button class="pill push" id="syncClose">关闭</button></div>
        <div class="gh-body"><h3 id="syncName"></h3><small id="syncLast"></small>
        <p id="syncMessage" role="status"></p>
        ${session?`<div class="row wrap"><button class="primary" id="syncNow">立即同步</button><button class="pill" id="syncLock">锁定</button></div>
          <label><input type="checkbox" id="syncAuto"> 自动同步</label><small>解锁后有改动约 8 秒同步，回到前台或使用中每 5 分钟检查。失败后请手动重试。</small>
          <label><input type="checkbox" id="syncChat"> 保存并同步新问答</label><small>逐条保存问题、回答和仓库名，不保存取材包。最多最近 30 条或约 175 KB，关掉不清除已有记录。不要在提问中输入密钥。</small>
          <h3 id="syncHistoryTitle"></h3><div id="syncArchive"></div>`:
        `<p>安卓与 Windows 使用同一 GitHub 账号和同步口令。请先在已有数据的设备完成一次同步，再到新设备检查云端。</p>
         <small>合并收藏、点赞、关注、屏蔽、已有浏览历史（最近 200 项）、兴趣标签与权重、阅读模式和自定义榜单。新设备首次合并优先沿用云端同名设置。隐私开关、令牌、API Key 和模型配置不参与同步。</small>
         <small>每台设备在同一 GitHub 账号下保存一份加密 Secret Gist。知道链接的人能下载密文。口令不上传，忘记无法找回。关闭应用后需重新解锁。</small>
         <div class="row wrap">${login()?'<button class="pill" id="syncCheck">检查云端</button>':''}<button class="pill" id="syncAuth">${login()?'授权 Gist':'登录并授权 Gist'}</button></div>
         ${preview?`<h3>${preview.items.length||box?'解锁并合并':'创建同步口令'}</h3>
         <input type="password" id="syncPass" autocomplete="off" maxlength="256" placeholder="独立同步口令，至少 12 个字符">
         ${preview.items.length||box?'':'<input type="password" id="syncRepeat" autocomplete="off" maxlength="256" placeholder="再输入一次口令">'}
         <small>手机与电脑使用相同口令。不是 GitHub 密码。确认后会合并本机数据并上传密文。</small>
         <button class="primary" id="syncUnlock">${preview.items.length||box?'解锁并同步':'启用加密同步'}</button>`:''}`}
        <details><summary>数据与安全</summary><small>PBKDF2-SHA256（60 万次）和 AES-256-GCM。同步口令仅用于本次运行。收藏等仍保留在本机，锁定不会清除已合并数据。不同设备对同一项的修改按最近编辑时间合并，请开启自动校时。删除本机数据不删除 GitHub Gist，云端历史可能保留旧密文。请在所有设备锁定后，前往 GitHub Gist 管理备份。</small></details></div>`;
      $('#syncName').textContent=(login()?'@'+login():'未登录 GitHub')+' · '+(session?'已解锁':box?'已锁定':'未启用');
      $('#syncClose').onclick=()=>modal.close();
      if(session){
        $('#syncNow').onclick=()=>execute(sync);
        $('#syncLock').onclick=lock;
        for(const [name,key] of [['#syncAuto','auto'],['#syncChat','chat']]){
          const cb=$(name);cb.checked=!!box[key];cb.onchange=()=>{
            try{commit({...state.syncBox,[key]:cb.checked},{});if(key==='auto')queue();updateStatus();}
            catch(e){cb.checked=!cb.checked;say(e.message,true);}
          };
        }
        history();
      }else{
        $('#syncAuth').onclick=()=>window.xgitAccount.syncLogin();
        const check=$('#syncCheck');
        if(check)check.onclick=()=>execute(async run=>{
          if(!window.crypto?.subtle)bad('当前环境不支持安全加密，请更新应用或系统 WebView。');
          preview=await index(run);render();say(`找到 ${preview.items.length} 份加密副本。本机 ${state.save.length} 项收藏、${state.history.length} 项历史。尚未上传。`);
        });
        if(preview)$('#syncUnlock').onclick=()=>{
          const pass=$('#syncPass').value;
          if(pass.trim().length<12||pass!==pass.trim())return say('请使用至少 12 个字符的独立口令，首尾不要留空格。',true);
          if($('#syncRepeat')&&pass!==$('#syncRepeat').value)return say('两次口令不一致。',true);
          $('#syncPass').value='';if($('#syncRepeat'))$('#syncRepeat').value='';
          clearInterval(interval);interval=setInterval(automatic,300000);
          void execute(run=>sync(run,pass));
        };
      }
      updateStatus();
    }
    function open(chats=false){
      if(!modal.open)modal.showModal();render();
      if(chats)$('#syncHistoryTitle')?.scrollIntoView({block:'start'});
    }
    modal.addEventListener('close',()=>{modal.replaceChildren();preview=null;});
    modal.onclick=e=>e.stopPropagation();
    window.addEventListener('xgit-account-changed',()=>{
      lock();if(login()&&modal.open)say('已连接 GitHub。请点「检查云端」，验证权限并读取副本数量。');
    });
    window.addEventListener('xgit-foreground',()=>{if(Date.now()-(state.syncBox?.at||0)>45000)automatic();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-(state.syncBox?.at||0)>45000)automatic();});
    return Object.freeze({open,archive,changed,lock,updateStatus});
  };
})();
