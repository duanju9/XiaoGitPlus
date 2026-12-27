// Evaluated only in a project website. This expression has no network or native API.
// Change text nodes, not HTML or children: preserve site listeners, links and form state.
(key, initial) => {
  'use strict';
  if (!document.body || window!==top) return false;
  window.__xgitSite?.stop?.();
  const skip='script,style,template,noscript,svg,math,canvas,iframe,audio,video,pre,code,kbd,samp,var,form,label,input,textarea,select,button,option,[contenteditable],[role=textbox],[role=button],[aria-live],[aria-hidden=true],[hidden],[inert],[translate=no],.notranslate,.highlight,.monaco-editor,.CodeMirror';
  const terms=new Map(Object.entries({download:'下载',downloads:'下载',documentation:'文档',features:'功能',usage:'用法',installation:'安装',install:'安装',examples:'示例',support:'支持',overview:'概览',pricing:'价格',about:'简介',release:'版本发布',releases:'版本发布',manual:'手册',tutorial:'教程',demo:'演示',plugins:'插件',changelog:'更新日志',license:'许可证',faq:'常见问题'}));
  const cache=new Map(), rendered=new Map();
  let current=initial,dirty=true,pending=[];
  const mark=()=>{dirty=true;};
  const changes=new MutationObserver(mark);
  changes.observe(document.body,{subtree:true,childList:true,characterData:true});
  for(const event of ['scroll','resize','toggle','visibilitychange'])window.addEventListener(event,mark,true);
  function eligible(node){
    const el=node.parentElement;
    return node.isConnected&&el&&!el.isContentEditable&&!el.closest(skip);
  }
  function paint(node,row){
    if(!eligible(node)||node.data!==row.shown){rendered.delete(node);return;}
    const text=current==='original'?row.raw:row.raw.replace(/\S[\s\S]*\S|\S/,s=>current==='zh'?row.zh:s+' （'+row.zh+'）');
    row.shown=text;
    if(node.data!==text)node.data=text;
  }
  function mode(next){
    current=next;pending=[];dirty=true;
    for(const [node,row] of rendered)paint(node,row);
  }
  function split(text){
    const out=[];
    while(text.length>560){
      const prefix=text.slice(0,560);
      let i=Math.max(prefix.lastIndexOf('. '),prefix.lastIndexOf('! '),prefix.lastIndexOf('? '));
      if(i<160)i=prefix.lastIndexOf(' ');
      if(i<1)return [];
      out.push(text.slice(0,i+1).trim());text=text.slice(i+1).trim();
    }
    if(text)out.push(text);return out;
  }
  function pull(){
    if(!dirty||document.hidden||current==='original'||pending.length)return {texts:[]};
    dirty=false;
    for(const [node,row] of rendered)if(!node.isConnected||node.data!==row.shown)rendered.delete(node);
    const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const range=document.createRange(),batch=new Set();
    let count=0;
    for(let node; (node=walk.nextNode()) && ++count<=30000 && batch.size<6;){
      if(rendered.has(node)||node.length>12000)continue;
      const raw=node.data,text=raw.trim().replace(/\s+/g,' ');
      if(text.length<2||!/[a-z]{2}/i.test(text)||/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text))continue;
      if(/https?:\/\/|\S+@\S+|(?:^|\s)\S+\.(?:zip|exe|apk|dmg|tar|gz|deb)\b|^(?:\$ |# )?(?:npm|pnpm|yarn|pip3?|git|sudo|curl|wget|docker|brew|apt|cargo|npx)\s/i.test(text))continue;
      const term=terms.get(text.toLowerCase().replace(/:$/,''));
      if(!term&&!/\b[a-z]{2,}\b.*\b[a-z]{2,}\b/i.test(text))continue;
      if(!eligible(node))continue;
      range.selectNodeContents(node);
      const rect=range.getBoundingClientRect();
      if(!rect.height||!rect.width||rect.bottom< -90||rect.top>innerHeight+380||getComputedStyle(node.parentElement).visibility!=='visible')continue;
      const pieces=split(text);if(!pieces.length)continue;
      if(!term&&!pieces.every(p=>cache.has(p))){
        for(const p of pieces)if(batch.size<6&&!cache.has(p))batch.add(p);
        continue;
      }
      const zh=term||pieces.map(p=>cache.get(p)).join('');
      if(!/[\u3400-\u9fff]/.test(zh))continue;
      const row={raw,zh,shown:raw};rendered.set(node,row);paint(node,row);
    }
    pending=[...batch];return {texts:pending};
  }
  function accept(values){
    if(!pending.length||!Array.isArray(values)||values.length!==pending.length)return false;
    pending.forEach((p,i)=>{cache.set(p,values[i]);if(cache.size>600)cache.delete(cache.keys().next().value);});
    pending=[];dirty=true;return true;
  }
  function stop(){
    changes.disconnect();mode('original');
    for(const event of ['scroll','resize','toggle','visibilitychange'])window.removeEventListener(event,mark,true);
  }
  window.__xgitSite=Object.freeze({key,mode,pull,accept,stop});
  return true;
}
