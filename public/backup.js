// A portable, positive-list archive. Never enumerate the profile, credentials,
// model settings, Gist replica, activity log, or browser storage for export.
(() => {
  'use strict';
  const limit = 4 * 1024 * 1024;
  const size = text => new TextEncoder().encode(text).length;
  const fail = message => { throw Error(message); };
  const guard = ok => ok || fail('不支持的备份格式或内容异常，未修改本机数据');
  const {key:groupsKey, validRepo, decode:groups} = window.xgitFavorites;
  const {key:subsKey, decode:subscriptions} = window.xgitReleases;
  const keys = ['xgit', groupsKey, subsKey];
  const specs = {save:validRepo, like:validRepo, follow:v=>typeof v==='string' && /^[\w-]{1,39}$/.test(v),
    pins:v=>typeof v==='string' && /^[a-z0-9][a-z0-9-]{0,49}$/.test(v)};
  const lower = s => s.toLowerCase();
  const label = {save:'收藏', like:'点赞',follow:'关注',pins:'标签'};
  const filename = type => `XiaoGit-${type}-${new Date().toISOString().slice(0,10)}`;
  const date = n => new Date(n).toLocaleString('zh-CN');
  const kb = s => Math.ceil(size(s || '') / 1024) + ' KiB';
  let pending;
  window.xgitDocumentReply = (ticket, status, data) => {
    if (!pending || ticket !== pending.ticket) return;
    const {resolve, reject} = pending;
    pending = null;
    if (status !== 200) return reject(Error(status===499?'已取消文件选择':status===409?'请先完成前一次文件选择':'文件访问失败，请检查文件或存储位置（最多 4 MiB）'));
    try { resolve(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(data), c=>c.charCodeAt(0)))); }
    catch { reject(Error('请选择 UTF-8 备份文件')); }
  };
  function native(name='',text='') {
    return new Promise((resolve,reject)=>{
      if (pending) fail('请先完成前一次文件选择');
      const ticket = crypto.getRandomValues(new Uint32Array(1))[0] % 2147483646 + 1;
      pending = {ticket,resolve,reject};
      try { window.XGitBridge.document(ticket,name,text); }
      catch { pending=null; reject(Error('未能打开系统文件选择器')); }
    });
  }
  async function saveFile(name,text) {
    if (!text || size(text) > limit) fail('文件为空或超过 4 MiB，请减少导出内容');
    if (!/^XiaoGit-[a-zA-Z0-9_-]{1,70}\.(?:json|md)$/.test(name)) name=filename('notes')+'.md';
    if (window.XGitBridge?.document) { await native(name,text); return '系统已保存文件'; }
    const file = new Blob([text],{type:name.endsWith('.json')?'application/json':'text/markdown'});
    if (navigator.canShare && typeof File==='function') {
      const files = [new File([file],name,{type:file.type})];
      if (navigator.canShare({files}) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        await navigator.share({files}); return '已交给系统，请在所选位置核实文件';
      }
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(file); a.download=name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    return '已请求保存，请在下载目录确认文件';
  }
  async function pickFile() {
    if (window.XGitBridge?.document) return native();
    const input=document.createElement('input');
    input.type='file'; input.accept='.json,application/json';
    const f=await new Promise(resolve=>{
      input.onchange=()=>resolve(input.files[0]); input.oncancel=()=>resolve(null); input.click();
    });
    if (!f) fail('已取消文件选择');
    if (!f.size || f.size>limit) fail('文件为空或超过 4 MiB');
    return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
  }
  const take = (s, names=keys) => new Map(names.map(key=>[key,s.getItem(key)]));
  function profile(raw) {
    const x=JSON.parse(raw || '{}');
    guard(x && typeof x==='object' && !Array.isArray(x));
    for (const [key,valid] of Object.entries(specs)) {
      if (!Object.hasOwn(x,key)) x[key]=[];
      guard(Array.isArray(x[key]) && x[key].every(valid));
    }
    return x;
  }
  function organization(data,notes) {
    const entries=Object.entries(data.items).map(([repo,item])=>[repo,{
      groups:[...item.groups], status:item.status, note:notes?item.note:''
    }]).filter(([,v])=>v.groups.length || v.status || v.note);
    return {v:1,groups:data.groups.map(({id,name})=>({id,name})),items:Object.fromEntries(entries)};
  }
  function encode(storage,notes=false) {
    const values=take(storage), x=profile(values.get('xgit'));
    const lists=Object.fromEntries(Object.keys(specs).map(k=>[k,x[k]]));
    const data={format:'XiaoGit/1', at:Date.now(), lists,
      organization:organization(groups(values.get(groupsKey)),notes),
      subscriptions:{v:1,repos:subscriptions(values.get(subsKey))}};
    const text=JSON.stringify(data);
    if(size(text)>limit) fail('备份超过 4 MiB，未导出');
    return text;
  }
  function mergeGroups(current,incoming) {
    let conflicts=0, additions=0, privateCount=0, seq=Date.now();
    const normalized=name=>lower(name.normalize('NFKC'));
    const ids=new Map(), before=current.groups.length;
    for(const {id,name} of incoming.groups){
      let found=current.groups.find(g=>normalized(g.name)===normalized(name));
      if (!found) {
        while(current.groups.some(g=>g.id==='g'+seq)) seq++;
        current.groups.push(found={id:'g'+seq++, name});
      }
      ids.set(id,found.id);
    }
    if(current.groups.length>100) fail('合并后超过 100 个分组，请先整理');
    for(const [id,info] of Object.entries(incoming.items)) {
      if (info.note) privateCount++;
      const old=current.items[id] || {groups:[],note:'',status:''};
      const item={groups:[...new Set([...old.groups,...info.groups.map(g=>ids.get(g))])],
        note:old.note || info.note, status:old.status || info.status};
      if (['note','status'].some(k=>old[k] && info[k] && old[k]!==info[k])) conflicts++;
      if (item.groups.length!==old.groups.length || item.note!==old.note || item.status!==old.status) {
        current.items[id]=item; additions++;
      }
    }
    const value=JSON.stringify(current); groups(value);
    return {value,summary:`分组 +${current.groups.length-before} · 整理 +${additions} · 文件含备注 ${privateCount} 条 · 冲突保留本机 ${conflicts} 项`};
  }
  function plan(storage,text) {
    if (typeof text!=='string' || text.length>limit || size(text)>limit) fail('文件超过 4 MiB');
    const data=JSON.parse(text);
    guard(data?.format==='XiaoGit/1' && Number.isSafeInteger(data.at) && data.at>0 && data.at<8.64e15);
    guard(Object.keys(specs).every(k=>Array.isArray(data.lists?.[k])) && data.organization && data.subscriptions);
    const incoming=profile(JSON.stringify(data.lists));
    const before=take(storage), changes=new Map(), x=profile(before.get('xgit'));
    const lines=[`备份时间：${date(data.at)}`];
    const summary=[];
    for(const k of Object.keys(specs)) {
      const seen=new Set(x[k].map(lower)), count=x[k].length;
      for (const v of incoming[k]) if (!seen.has(lower(v))) {seen.add(lower(v)); x[k].push(v);}
      summary.push(`${label[k]} +${x[k].length-count}`);
    }
    const org=mergeGroups(groups(before.get(groupsKey)),groups(JSON.stringify(data.organization)));
    const subs=subscriptions(before.get(subsKey)), count=subs.length;
    for(const row of subscriptions(JSON.stringify(data.subscriptions))) {
      if (!subs.some(r=>lower(r.repo)===lower(row.repo))) subs.push(row);
    }
    if (subs.length>20 || subs.reduce((n,r)=>n+r.entries.length,0)>300) fail('合并将超过订阅容量，请先整理，本机数据未变');
    const serial=JSON.stringify({v:1,repos:subs}); subscriptions(serial);
    changes.set(groupsKey,org.value); changes.set(subsKey,serial);
    changes.set('xgit', JSON.stringify(x)); // Publish membership last.
    lines.push(summary.join(' · '),org.summary,`订阅 +${subs.length-count}，同仓保留本机记录`);
    return {before,changes,lines};
  }
  // Different stores cannot share a transaction. Compare immediately before
  // each write, and restore only values still equal to what this attempt wrote.
  function commit(storage,{before,changes}) {
    const stale=()=>fail('预览后数据已变化，请重新预览');
    for(const [key,value] of before) if(storage.getItem(key)!==value) stale();
    const done=[];
    try {
      for(const [key,value] of changes) {
        if(!before.has(key) || storage.getItem(key)!==before.get(key)) stale();
        if(value===before.get(key)) continue;
        storage.setItem(key,value); done.push(key);
      }
    } catch {
      let incomplete=false;
      for(const key of done.reverse()) try {
        if(storage.getItem(key)!==changes.get(key)) {incomplete=true;continue;}
        if(before.get(key)===null) storage.removeItem(key); else storage.setItem(key,before.get(key));
      } catch {incomplete=true;}
      fail(incomplete?'恢复中断且未能完整回滚，请保留备份并重新核对本机记录':'写入中断，已回滚。请检查剩余空间或关闭其他页面');
    }
  }
  function mount(host,ctx) {
    const {storage,stopped,current,clearCache}=ctx;
    const box=document.createElement('details'); box.id='xgBackup';
    box.innerHTML=`<summary>备份、恢复与空间管理</summary>
      <small>可迁移收藏、点赞、关注、标签、分组、使用状态和订阅。不会备份账号、模型、历史、留言、聊天或离线原文。导出的 JSON 未加密，请妥善保管。研究卡、试用记录、笔记和进度请使用下方「加密迁移」。</small>
      <label><input type="checkbox" data-notes>包含私人备注（也包括取消收藏后保留的备注）</label>
      <div class="xg-actions"><button data-export>导出 JSON</button><button data-import>选择备份</button><button data-paste>手动传入</button></div>
      <div data-manual hidden><textarea placeholder="在此粘贴 JSON 备份" rows="4" maxlength="4194304" spellcheck="false" autocomplete="off"></textarea><button data-preview>检查备份</button></div>
      <p role="status"></p><div class="xg-actions"><button data-accept hidden></button><button data-dismiss hidden>取消</button></div>
      <hr><p data-usage></p><div class="xg-actions"><button data-trim>清理临时缓存</button><button data-shelf>管理离线原文</button></div>
      <small>只清除页面快照、翻译缓存与临时取材，不清除个人资料、模型或离线副本。继续使用后可再次产生缓存。</small>`;
    host.append(box);
    const $=s=>box.querySelector(s), status=$('[role=status]'), yes=$('[data-accept]'), cancel=$('[data-dismiss]');
    const manual=$('[data-manual]'), field=$('textarea');
    let seq=0;
    const reset=()=>{
      seq++; status.textContent=''; yes.hidden=cancel.hidden=true; yes.onclick=null;
      field.value=''; manual.hidden=true;
    };
    const check=()=>{
      if(stopped() || current()!==storage.getItem('xgit')) fail('本机数据已变更或不可读，请重新打开');
    };
    const run=fn=>async e=>{
      e?.stopPropagation();
      ++seq;
      try { check(); await fn(); }
      catch(e) { if (box.open) status.textContent=e instanceof SyntaxError?'文件不是有效备份，未导入':e.message || '备份数据不可读，未继续'; }
    };
    const confirm=(label,action)=>{
      yes.textContent=label; yes.hidden=cancel.hidden=false;
      yes.onclick=run(async()=>{ yes.hidden=cancel.hidden=true;yes.onclick=null;await action(); });
    };
    const usage=async()=>{
      const get=k=>storage.getItem(k) || '';
      const info=$('[data-usage]');
      const notes=get('xgit.reports.v1')+get('xgit.trials.v1')+get('xgit.knowledge.v1');
      const temp=get('xgitTranslations')+get('xgitPage')+get('xgit.research.v1');
      info.textContent=`主资料 ${kb(get('xgit'))} · 整理及订阅 ${kb(get(groupsKey)+get(subsKey))} · 研究、试用和笔记 ${kb(notes)} · 页面、翻译与临时取材 ${kb(temp)}（按 UTF-8 估算）`;
      try {
        const books=await window.xgitBookshelf.catalog();
        info.textContent+=` · 离线 ${books.length} 篇 / ${Math.ceil(books.reduce((n,x)=>n+x.bytes,0)/1024)} KiB`;
      } catch { info.textContent+=' · 书架不可用'; }
    };
    const preview=text=>{
      reset(); check(); const draft=plan(storage,text);
      status.textContent=draft.lines.join('\n')+'\n只合并不删除。确认后页面重载，原同步会锁定。重新同步时收藏等将按原设置合并。';
      confirm('确认合并并重载',()=>apply(ctx,draft));
    };
    box.ontoggle=()=>{ reset(); if(box.open) usage().catch(()=>{status.textContent='无法读取本机存储';}); else $('[data-notes]').checked=false; };
    box.onclick=e=>e.stopPropagation(); cancel.onclick=reset;
    $('[data-notes]').onchange=reset;
    $('[data-export]').onclick=run(()=>{
      reset(); const notes=$('[data-notes]').checked;
      const text=encode(storage,notes), data=JSON.parse(text);
      status.textContent=`${data.lists.save.length} 个收藏 · ${data.organization.groups.length} 组 · ${data.subscriptions.repos.length} 个订阅 · ${kb(text)}\n${notes?'包含私人备注':'不含私人备注'}，文件未加密。`;
      confirm('确认导出',async()=>{
        if(encodeWithoutClock(encode(storage,notes))!==encodeWithoutClock(text)) fail('数据已变化，请重新导出');
        status.textContent=await saveFile(filename('backup')+'.json',text);
      });
    });
    function encodeWithoutClock(text){const x=JSON.parse(text);delete x.at;return JSON.stringify(x);}
    $('[data-import]').onclick=run(async()=>{
      reset(); const token=seq;
      try {const data=await pickFile();if (token===seq && box.isConnected && box.open) preview(data);}
      catch(e){ if (box.open) status.textContent=e instanceof SyntaxError?'无效备份文件，未导入':e.message || '文件不可用'; }
    });
    $('[data-paste]').onclick=()=>{reset();manual.hidden=false;field.focus();};
    $('[data-preview]').onclick=run(()=>preview(field.value));
    $('[data-trim]').onclick=run(()=>{
      reset(); status.textContent='确定清理页面快照、临时取材和翻译缓存？';
      confirm('只清缓存',()=>{clearCache();status.textContent='临时缓存已清理';return usage();});
    });
    $('[data-shelf]').onclick=()=>window.xgitBookshelf.open();
  }
  function apply(ctx,draft) {
    if(ctx.stopped() || ctx.current()!==draft.before.get('xgit')) fail('主资料已变更，请重新预览');
    ctx.lock(); commit(ctx.storage,draft); ctx.reload();
  }
  window.xgitBackup=Object.freeze({encode,plan,commit,apply,mount,pickFile,saveFile});
})();
