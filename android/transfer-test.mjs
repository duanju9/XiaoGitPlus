// Two fresh storage contexts. Exercise real Web Crypto and the same migration
// validators as the editor, without using accounts, files or machine state.
import {fixture} from './suite-fixture.mjs';
import assert from 'node:assert/strict';
await fixture(async({p,nav,click})=>{
  const phrase='test-only transfer 127';
  const result=await p.evaluate(async phrase=>{
    const base={stopped:()=>false,toast:()=>{}};
    function device(){
      const map=new Map();const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
      const context={...base,storage};
      const modules={knowledge:xgitKnowledge.create({...context,records:()=>[]}),trials:xgitTrials.create(context),reports:xgitReports.create(context)};
      return {...context,modules,map};
    }
    const a=device(),b=device(),uid='1'.repeat(32);
    const note={id:'test/demo',title:'研究备忘',uid,at:1,tags:['整理'],archived:false,category:'研究/引用',text:'private-entry'};
    const trial={id:'test/demo',status:'trying',at:1,result:'experience',platform:'android',checks:['source']};
    const report={id:'test/demo',title:'Demo',at:1,sections:['用途','平台','许可','维护'],scope:'README',sources:[{label:'README',text:'source'}],analysis:''};
    const profile={save:['test/demo'],pins:['ai'],like:[],follow:[],prompt:'do-not-export',model:'hidden-model',syncBox:{password:'never-export'}};
    a.map.set('xgit',JSON.stringify(profile));a.map.set('xgit.knowledge.v1',JSON.stringify({v:1,notes:[note]}));
    a.map.set('xgit.trials.v1',JSON.stringify({v:1,items:[trial]}));a.map.set('xgit.reports.v1',JSON.stringify({v:1,rows:[report]}));
    b.map.set('xgit',JSON.stringify({save:['old/book','test/demo'],prompt:'local-configuration'}));
    const key=xgitFavorites.key;
    a.map.set(key,JSON.stringify({v:1,groups:[{id:'g1',name:'收藏笔记'},{id:'g2',name:'Tools'},{id:'g3',name:'空夹'}],items:{
      'test/demo':{groups:['g1','g2'],status:'using',note:'not-in-backup'}}}));
    b.map.set(key,JSON.stringify({v:1,groups:[{id:'g1',name:'原有夹'},{id:'g8',name:'ＴＯＯＬＳ'}],items:{
      'test/demo':{groups:['g1'],status:'',note:'keep-on-receiver'}}}));
    const kinds=['base','knowledge','reports','trials'];
    const raw=xgitTransfer.collect(a,kinds,false),serial=JSON.stringify(raw);
    const first=await xgitTransfer.seal(raw,phrase),second=await xgitTransfer.seal(raw,phrase);
    const obj=JSON.parse(first);obj.data=(obj.data.startsWith('a')?'b':'a')+obj.data.slice(1);
    let failures=0;
    for(const [s,key] of [[first,'wrong-test-password'],[JSON.stringify(obj),phrase],['{}',phrase]]){
      try{await xgitTransfer.unseal(s,key);}catch{failures++;}
    }
    const payload=await xgitTransfer.unseal(first,phrase),draft=xgitTransfer.prepare(b,payload);
    const noWrite=b.map.size===2&&xgitFavorites.decode(b.map.get(key)).groups.length===2;
    xgitBackup.commit(b.storage,draft);
    b.map.set('xgit.knowledge.v1',JSON.stringify({v:1,notes:[{...note,text:'newer-entry'}]}));
    const retry=xgitTransfer.prepare(b,payload);xgitBackup.commit(b.storage,retry);
    const invalid=structuredClone(payload);invalid.stores.knowledge=JSON.stringify({v:1,notes:[{...note,secret:'unauthorized'}]});
    let rejected=0;for(const bad of [invalid,{stores:{secret:'{}'}},{stores:{trials:'null'}}])try{xgitTransfer.prepare(b,bad);}catch{rejected++;}
    const result=xgitFavorites.decode(b.map.get(key)),item=result.items['test/demo'];
    return {distinct:first!==second,sealed:!(/test\/demo|research|experience|private-entry|收藏笔记/.test(first)),
      scoped:!(/do-not-export|hidden-model|never-export|not-in-backup/.test(serial)),failures,noWrite,rejected,
      groups:result.groups.map(g=>g.name),member:item.groups.map(id=>result.groups.find(g=>g.id===id).name),note:item.note,status:item.status,
      profile:JSON.parse(b.map.get('xgit')),notes:b.modules.knowledge.list().map(x=>x.text),
      trials:b.modules.trials.list().map(x=>x.id),reports:b.modules.reports.list().map(x=>x.id)};
  },phrase);
  assert.deepEqual(result,{distinct:true,sealed:true,scoped:true,failures:3,noWrite:true,rejected:3,
    groups:['原有夹','ＴＯＯＬＳ','收藏笔记','空夹'],member:['原有夹','收藏笔记','ＴＯＯＬＳ'],note:'keep-on-receiver',status:'using',
    profile:{save:['old/book','test/demo'],prompt:'local-configuration',like:[],follow:[],pins:['ai']},
    notes:['newer-entry'],trials:['test/demo'],reports:['test/demo']});
  const progress=await p.evaluate(async()=>{
    await xgitBookshelf.catalog();
    const db=await new Promise((ok,no)=>{const q=indexedDB.open('xgit-bookshelf',1);q.onsuccess=()=>ok(q.result);q.onerror=no;});
    const write=(values)=>new Promise((ok,no)=>{
      const tx=db.transaction(['books','texts'],'readwrite');tx.oncomplete=ok;tx.onabort=no;
      for(const [repo,progress,text,savedAt] of values){
        const id=JSON.stringify([repo,'HEAD','README.md']);
        tx.objectStore('books').put({id,repo,path:'README.md',ref:'HEAD',progress,savedAt,bytes:text.length});
        tx.objectStore('texts').put(text,id);
      }
    });
    const a='test/aa',b='test/bb',c='test/cc',d='test/dd';
    await write([[a,.7,'ORIGINAL',1],[b,.9,'ORIGINAL',2],[c,.5,'ORIGINAL',3],[d,.6,'ORIGINAL',4]]);
    const raw=await xgitBookshelf.exportMarks();
    await write([[a,.1,'ORIGINAL',5],[b,.2,'ORIGINAL',6],[c,.1,'REVISED',7],[d,.8,'ORIGINAL',8]]);
    const first=await xgitBookshelf.previewMarks(raw);
    await write([[b,.5,'ORIGINAL',9]]);
    let refused=false;try{await first.commit(()=>true);}catch{refused=true;}
    const before=(await xgitBookshelf.catalog()).map(x=>x.progress);
    const second=await xgitBookshelf.previewMarks(raw),changed=await second.commit(()=>true);
    const after=(await xgitBookshelf.catalog()).map(x=>x.progress);db.close();
    return {refused,before,changed,after,onlyDigests:!raw.includes('test/') && !raw.includes('ORIGINAL')};
  });
  assert.deepEqual(progress,{refused:true,before:[.1,.5,.1,.8],changed:2,after:[.7,.9,.1,.8],onlyDigests:true});
  await nav('设置');await click('#xgTransfer summary');
  await p.evaluate(()=>{XGitBridge.document=(ticket,name,text)=>{if(name)window.pack=text; xgitDocumentReply(ticket,200,name?'':btoa(window.pack));};});
  await p.fill('#xgTransfer [data-pass]',phrase);await p.fill('#xgTransfer [data-repeat]',phrase);
  await click('#xgTransfer [data-make]');await click('#xgTransfer [data-show]');
  const encrypted=await p.inputValue('[data-cipher]');await click('#xgTransfer [data-next]');
  assert.equal(await p.inputValue('#xgTransfer [data-pass]'),'');
  assert.match(await p.evaluate(()=>pack),/XiaoGit\/transfer\/1/);
  await p.fill('#xgTransfer [data-pass]',phrase);await click('#xgTransfer [data-open]');
  await p.waitForSelector('#xgTransfer [data-next]');assert.match(await p.textContent('#xgTransfer [role=status]'),/收藏 \+0/);
  await click('#xgTransfer [data-cancel]');assert.equal(await p.inputValue('#xgTransfer [data-pass]'),'');
  await click('#xgTransfer details summary');await p.fill('#xgTransfer [data-pass]',phrase);await p.fill('#xgTransfer [data-paste]',encrypted);
  await click('[data-unpack]');await p.waitForSelector('#xgTransfer [data-next]');
  assert.equal(await p.inputValue('#xgTransfer [data-paste]'),'');
  await click('[data-cancel]');
  await p.fill('#xgTransfer [data-pass]',phrase);await p.fill('#xgTransfer [data-repeat]',phrase);
  await click('[data-marks]');await click('#xgTransfer [data-next]');await p.fill('#xgTransfer [data-pass]',phrase);await click('#xgTransfer [data-open]');
  await p.waitForFunction(()=>/同一文档 4 篇，进度前移 0 篇/.test(document.querySelector('#xgTransfer [role=status]').textContent));
  console.log('PASS: progress-only transfer, exact document identity, updated HEAD ignored, no regression, stale batch rolled back');
  console.log('PASS: two-context private records exchange, real Web Crypto, wrong passphrase, tampering, merge isolation, picker preview and reset');
});
