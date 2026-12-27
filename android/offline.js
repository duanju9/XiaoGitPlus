// One serial, lazy Bergamot worker shared by cards, documents and the isolated preview.
// Only APK assets are loaded; no model keys, account data or network translation.
(() => {
  'use strict';
  const pair = {from:'en',to:'zh-Hans'};
  let worker, sequence=0, idle, tail=Promise.resolve();
  function dispose() {
    clearTimeout(idle);
    worker?.terminate(); worker=null;
  }
  async function asset(name, signal) {
    const response=await fetch('/'+name, {signal, credentials:'omit', redirect:'error'});
    if(!response.ok)throw Error('未找到内置翻译资源');
    return response.arrayBuffer();
  }
  function rpc(name,args,transfer=[]) {
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      worker.onerror=worker.onmessageerror=()=>reject(Error('离线翻译启动失败'));
      worker.onmessage=({data})=>{
        if(data.id!==id)return;
        if(data.error)reject(Error('内置翻译运行失败'));
        else resolve(data.result);
      };
      worker.postMessage({id,name,args},transfer);
    });
  }
  async function run(texts,signal) {
    if(!worker){
      const current=worker=new Worker('/translator-worker.js');
      await rpc('initialize',[{}]);
      const [model,shortlist,src,trg]=await Promise.all(['model.enzh.intgemm.alphas.bin',
        'lex.50.50.enzh.s2t.bin','srcvocab.enzh.spm','trgvocab.enzh.spm'].map(name=>asset(name,signal)));
      if(current!==worker||signal.aborted)throw Error('翻译已取消');
      await rpc('loadTranslationModel',[pair,{model,shortlist,vocabs:[src,trg]}],[model,shortlist,src,trg]);
    }
    if(signal.aborted)throw Error('翻译已取消');
    const rows=await rpc('translate',[{models:[pair],texts:texts.map(text=>({text,html:false,qualityScores:false}))}]);
    const translations=rows.map(row=>row.target.text.trim());
    if(translations.length!==texts.length||translations.some(t=>!t||t.length>4096))throw Error('译文无效');
    return {translations};
  }
  async function batch(texts) {
    clearTimeout(idle);
    const controller=new AbortController();
    let timer;
    try{
      return await Promise.race([run(texts,controller.signal),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('离线翻译超时')),40000);
      })]);
    }catch(err){controller.abort();dispose();throw err;}
    finally{clearTimeout(timer);if(worker)idle=setTimeout(dispose,60000);}
  }
  function translate(texts) {
    if(!Array.isArray(texts)||!texts.length||texts.length>6||texts.some(t=>typeof t!=='string'||!t.trim()||t.length>1000))
      return Promise.reject(Error('翻译内容无效'));
    const copy=texts.slice();
    const pending=tail.then(()=>batch(copy));
    tail=pending.catch(()=>{});
    return pending;
  }
  async function preview(ticket,payload) {
    let output='';
    try{
      const {texts}=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload),c=>c.charCodeAt(0))));
      output=JSON.stringify((await translate(texts)).translations);
    }catch{ /* An empty reply lets the preview keep the original and offer retry. */ }
    window.XGitBridge.previewResult(ticket,output);
  }
  window.xgitOffline=Object.freeze({translate,preview});
})();
