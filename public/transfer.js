// Manual, local-only exchange. Independent from account sync: no implicit cloud
// copies, keys, URLs or network calls. Only explicitly selected stores travel.
(() => {
  'use strict';
  const kind='XiaoGit/transfer/1', max=4*1024*1024;
  const bytes=s=>new TextEncoder().encode(s);
  const bad=()=>{throw Error('迁移包格式不支持、口令错误或文件已损坏，未写入');};
  const check=ok=>{if(!ok)bad();};
  function b64(buf) {
    const a=new Uint8Array(buf); let text='';
    for(let i=0;i<a.length;i+=8192)text+=String.fromCharCode(...a.subarray(i,i+8192));
    return btoa(text);
  }
  function parse(s,n) {
    check(typeof s==='string' && s.length<=max);
    const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    check((!n || a.length===n) && b64(a)===s);return a;
  }
  async function derive(pass,salt) {
    if(!crypto?.subtle)throw Error('需要支持 Web Crypto 的安全环境');
    if(typeof pass!=='string' || pass.length<12 || pass.length>256 || pass.trim()!==pass)throw Error('请使用 12–256 个字符的独立口令，首尾不留空格');
    const key=await crypto.subtle.importKey('raw',bytes(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const params=iv=>({name:'AES-GCM',iv,additionalData:bytes(kind),tagLength:128});
  async function seal(payload,pass) {
    const iv=crypto.getRandomValues(new Uint8Array(12)),salt=crypto.getRandomValues(new Uint8Array(16));
    const plain=bytes(JSON.stringify(payload));
    if(plain.length>3*1024*1024-512)throw Error('内容过多，请分几次选择类别迁移');
    const encrypted=await crypto.subtle.encrypt(params(iv),await derive(pass,salt),plain);
    return JSON.stringify({format:kind,salt:b64(salt),iv:b64(iv),data:b64(encrypted)});
  }
  async function unseal(text,pass) {
    try {
      check(typeof text==='string' && text.length<=max && bytes(text).length<=max);
      const env=JSON.parse(text);
      check(env.format===kind && Object.keys(env).length===4);
      const salt=parse(env.salt,16),iv=parse(env.iv,12),data=parse(env.data);
      const raw=await crypto.subtle.decrypt(params(iv),await derive(pass,salt),data);
      const payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
      check(payload.v===1 && Object.keys(payload).length===3 && Number.isSafeInteger(payload.at) && payload.at>0 && payload.at<8.64e15);
      check(payload.stores && typeof payload.stores==='object' && !Array.isArray(payload.stores));
      return payload;
    } catch { bad(); }
  }
  const schema={base:'收藏、分组、状态与订阅等基础资料',reports:'研究报告（含已保存的 AI 分析）',trials:'试用记录与结果',knowledge:'知识库私人笔记'};
  function collect(ctx,names,notes) {
    const stores={};
    for(const n of names) {
      check(Object.hasOwn(schema,n));
      if(n==='base') stores.base=window.xgitBackup.encode(ctx.storage,notes);
      else {
        const raw=ctx.modules[n].snapshot();
        if(raw!==null)stores[n]=raw;
      }
    }
    if(!Object.keys(stores).length)throw Error('请先选择有本机数据的类别');
    return {v:1,at:Date.now(),stores};
  }
  function prepare(ctx,payload) {
    const {storage,modules}=ctx;
    const {stores}=payload;
    check(stores && typeof stores==='object' && !Array.isArray(stores) && Object.keys(stores).length>0);
    for(const n of Object.keys(stores))check(Object.hasOwn(schema,n) && typeof stores[n]==='string');
    const draft=Object.hasOwn(stores,'base')?window.xgitBackup.plan(storage,stores.base):{
      before:new Map([['xgit',storage.getItem('xgit')]]),changes:new Map(),lines:[]};
    for(const [n,raw] of Object.entries(stores)) {
      if(n==='base')continue;
      const key=`xgit.${n}.v1`;
      draft.before.set(key,storage.getItem(key));
      const {value,added,conflicts}=modules[n].merge(raw);
      check(typeof value==='string' && Number.isSafeInteger(added) && Number.isSafeInteger(conflicts));
      if(added>0)draft.changes.set(key,value);
      draft.lines.push(`${schema[n]} +${added}，冲突保留本机 ${conflicts} 项`);
    }
    if(draft.changes.has('xgit')) {
      const profile=draft.changes.get('xgit');draft.changes.delete('xgit');draft.changes.set('xgit',profile);
    }
    return draft;
  }
  function mount(host,ctx) {
    const box=document.createElement('details');box.id='xgTransfer';
    box.innerHTML=`<summary>跨设备 · 加密迁移</summary>
      <small>这是手动文件交换，不依赖 GitHub，不会自动上传。仅勾选的资料进入加密文件。请用单独的长口令，丢失无法找回。文件和口令请分开传递。</small>
      ${Object.entries(schema).map(([k,label])=>`<label><input type="checkbox" value="${k}" ${k==='base'?'checked':''}>${label}</label>`).join('')}
      <label><input type="checkbox" value="notes">基础资料包含私人备注</label>
      <label>迁移口令<input type="password" autocomplete="new-password" maxlength="256" data-pass></label>
      <label>导出时再输入一次<input type="password" autocomplete="new-password" maxlength="256" data-repeat></label>
      <div class="xg-actions"><button data-make>生成加密包</button><button data-open>打开加密包</button><button data-cancel>重置</button></div>
      <small>离线阅读进度需单独生成加密包，不含上面勾选的资料；接收设备需先保存相同仓库、路径、版本和原文的离线副本。只向前合并。</small>
      <div class="xg-actions"><button data-marks>仅导出阅读进度</button></div>
      <details><summary>无法选择文件？使用密文文本</summary><label>粘贴加密包文本<textarea data-paste rows="3" spellcheck="false" autocomplete="off" maxlength="4194304"></textarea></label><button data-unpack>验证粘贴的密文</button></details>
      <p role="status"></p><div class="xg-actions"><button data-next hidden></button><button data-show hidden>查看密文</button></div>
      <textarea data-cipher aria-label="加密包文本" spellcheck="false" readonly hidden rows="4"></textarea>
      <small>上限 4 MiB。不复制登录状态、模型配置、聊天历史或文档原文；个人笔记可能含你手动保存的问答。不会删除或覆盖冲突项。口令只在本次操作使用。</small>`;
    host.append(box);
    const $=s=>box.querySelector(s), message=$('[role=status]'),next=$('[data-next]'),show=$('[data-show]'),cipher=$('[data-cipher]');
    let revision=0;
    function reset(fields=true){
      revision++; next.onclick=null;next.hidden=true;message.textContent='';
      show.onclick=null;show.hidden=true;cipher.hidden=true;cipher.value='';
      if(fields){$('[data-pass]').value='';$('[data-repeat]').value='';$('[data-paste]').value='';}
    }
    const active=stamp=>box.isConnected && box.open && !ctx.stopped() && stamp===revision;
    function requireCurrent(){
      if(ctx.stopped() || ctx.current()!==ctx.storage.getItem('xgit'))throw Error('主资料已更改，请重新打开应用');
    }
    function execute(fn){return async()=>{
      const pass=$('[data-pass]').value, repeat=$('[data-repeat]').value, paste=$('[data-paste]').value;
      reset(); const stamp=revision;
      try { requireCurrent(); await fn(stamp,pass,repeat,paste); }
      catch(e) {if(active(stamp))message.textContent=e instanceof SyntaxError?'包内格式无效，未写入':e?.message||'未能完成迁移';}
    };}
    function offer(label,fn){next.textContent=label;next.hidden=false;next.onclick=execute(fn);}
    box.onclick=e=>e.stopPropagation();
    box.oninput=()=>{reset(false);const note=$('[value=notes]');note.disabled=!$('[value=base]').checked;if(note.disabled)note.checked=false;};
    box.ontoggle=()=>{if(!box.open){reset();for(const b of box.querySelectorAll('[type=checkbox]')){b.checked=b.value==='base';b.disabled=false;}}};
    $('[data-cancel]').onclick=()=>reset();
    function generate(marks){return execute(async(stamp,pass,repeat)=>{
      if(pass!==repeat)throw Error('两次口令不一致');
      if(pass.length<12)throw Error('请先填写至少 12 个字符的独立迁移口令');
      const selected=Object.keys(schema).filter(n=>$(`[value=${n}]`).checked);
      const notes=!marks && $('[value=notes]').checked;
      message.textContent='正在本机加密…';
      const data=marks?{v:1,at:Date.now(),stores:{marks:await xgitBookshelf.exportMarks()}}:collect(ctx,selected,notes);
      if(!active(stamp))return;
      const text=await seal(data,pass); if(!active(stamp))return;
      const label=marks?'仅离线阅读进度':Object.keys(data.stores).map(k=>schema[k]).join('、');
      message.textContent=`加密完成 · ${Math.ceil(text.length/1024)} KiB\n${label}${notes?'，含私人备注':''}。`;
      show.hidden=false;show.onclick=()=>{if(active(stamp)){cipher.hidden=false;cipher.value=text;cipher.focus();cipher.select();}};
      offer('选择位置并保存',async id=>{
        const status=await window.xgitBackup.saveFile('XiaoGit-transfer-'+data.at+'.json',text);
        if(active(id))message.textContent=status;
      });
    });}
    $('[data-make]').onclick=generate(false);$('[data-marks]').onclick=generate(true);
    function unpack(pasted){return execute(async(stamp,pass,repeat,paste)=>{
      if(pass.length<12)throw Error('请先填写迁移口令');
      const text=pasted?paste.trim():await window.xgitBackup.pickFile(); if(!active(stamp))return;
      message.textContent='正在本机验证…';
      const payload=await unseal(text,pass);if(!active(stamp))return;
      if(Object.hasOwn(payload.stores,'marks')){
        check(Object.keys(payload.stores).length===1 && typeof payload.stores.marks==='string');
        const plan=await xgitBookshelf.previewMarks(payload.stores.marks);if(!active(stamp))return;
        message.textContent=plan.summary;
        if(plan.count)offer('确认合并阅读进度',async id=>{
          const changed=await plan.commit(()=>active(id));
          if(active(id))message.textContent=`已合并 ${changed} 篇的阅读进度，离线原文未更改。`;
        });
        return;
      }
      requireCurrent();const draft=prepare(ctx,payload);
      message.textContent=`${new Date(payload.at).toLocaleString('zh-CN')} · 将合并文件内全部以下资料：\n${draft.lines.join('\n')}\n合并后锁定云端同步、重新载入。`;
      offer('确认合并并重载',()=>window.xgitBackup.apply(ctx,draft));
    });}
    $('[data-open]').onclick=unpack(false);$('[data-unpack]').onclick=unpack(true);
  }
  window.xgitTransfer=Object.freeze({mount,collect,prepare,seal,unseal});
})();
