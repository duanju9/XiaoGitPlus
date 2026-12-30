// Two isolated storage origins, a shared in-memory Gist service and real WebCrypto.
// Never use a network connection, real login or paid model for this test.
import assert from 'node:assert/strict';
import {touch as click} from './ui-nav.mjs';
import {createRequire} from 'node:module';
import {webcrypto} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
const context=await browser.newContext({viewport:{width:360,height:780},isMobile:true,hasTouch:true,locale:'zh-CN'});
const dir=process.argv[2],files=new Map(),errors=[],pw='correct-test-phrase-642';
let scope=false,uid='12345',loseReply=false,writes=0,calls=0,broken=false,missOnce=false;
const bundles=new Map();
const read=p=>p.evaluate(()=>JSON.parse(localStorage.xgit));
const msg=(p,s)=>p.waitForFunction(s=>document.querySelector('#syncMessage')?.innerText.includes(s)&&!document.querySelector('#syncPanel button:disabled'),s);
const open=async p=>{await click(p,'aside [data-nav="设置"]');await click(p,'[data-act=cloudSync]');};
const check=async p=>{await click(p,'#syncCheck');await msg(p,'尚未上传');};
async function unlock(p,pass=pw){
  await p.fill('#syncPass',pass);
  if(await p.locator('#syncRepeat').count())await p.fill('#syncRepeat',pass);
  await click(p,'#syncUnlock');
}
async function now(p){await click(p,'#syncNow');await msg(p,'同步完成');}
async function phone(label,initial){
  const p=await context.newPage();
  p.setDefaultTimeout(12000);p.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});
  const origin=`https://${label}.test`;
  await p.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin&&/^\/[\w.-]+$/.test(u.pathname)){
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:'org/base',title:'示例',desc:'公开仓库',branch:'main',lang:'Go',topics:[],imgs:[],stars:4}]});
      return route.fulfill({path:(bundles.get(label)||dir)+'/assets'+u.pathname});
    }
    return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},json:{message:'not allowed'}});
  });
  await p.exposeFunction('mockGit',async(action,payload)=>{
    const v=JSON.parse(payload),ok=data=>({status:200,data});
    if(action==='current')return ok({login:'alice',saved:true});
    if(action==='begin'){assert.deepEqual(v,{client:'',as:'alice',gist:true});return ok({user_code:'FAKE-0000',interval:5,ticket:9,expires_in:900});}
    if(action==='activate')return ok({open:true,copied:true});
    if(action==='cancel')return ok({login:'alice'});
    if(action==='logout')return ok({login:''});
    if(action==='api' || action==='publicGet'){
      if(action==='publicGet'){
        assert.equal(v.as,'alice');assert.deepEqual(Object.keys(v).sort(),['as','path','raw']);
        assert.doesNotMatch(payload,/test-phrase|secret-archive|never-sync-this|private model|never-upload/);
        if(v.path.startsWith('/search/repositories?'))return ok({items:[]});
        if(v.path.endsWith('/git/trees/HEAD?recursive=1'))return ok({tree:[],truncated:false});
      }else assert.equal(v.method,'GET');
      if(v.path.endsWith('/readme'))return ok({type:'file',encoding:'base64',path:'README.md',content:Buffer.from('This is a demonstration for an open source project.').toString('base64')});
      return ok({full_name:'org/base',private:false,visibility:'public'});
    }
    assert.equal(v.as,'alice');assert.doesNotMatch(payload,/test-phrase|secret-archive|org\/base|never-sync-this|private model/);calls++;
    if(!scope)return {status:403};
    if(action==='syncList'){
      const list=missOnce?[]:[...files].map(([device,{id}])=>({id,device}));
      missOnce=false;return ok({uid,items:list});
    }
    assert.equal(v.uid,uid);const saved=files.get(v.device);assert.equal(saved?.id||'',v.id);
    if(action==='syncRead')return ok({id:v.id,content:broken?saved.content.slice(0,-8)+'aaaaAAAA':saved.content});
    assert.equal(action,'syncWrite');assert.match(v.content,/^XGS1\./);writes++;
    const item={id:v.id||(100+files.size).toString(16),content:v.content};files.set(v.device,item);
    if(loseReply){loseReply=false;return {status:0};}
    return ok(item);
  });
  await p.addInitScript(initial=>{
    if(!localStorage.xgit){
      const {organization,...profile}=initial;
      localStorage.xgit=JSON.stringify({ack:1,personal:false,recording:false,prompt:'never-sync-this',model:'private model',...profile});
      if(organization)localStorage['xgit.favorites.v1']=JSON.stringify(organization);
    }
    const reply=(id,data)=>window.xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(data)))));
    window.XGitBridge={has:()=>true,saved:()=>false,github:async(id,action,raw)=>reply(id,await window.mockGit(action,raw)),request:(id,act)=>{
      if(act==='chat')return reply(id,{choices:[{message:{content:'secret-archive: answer'}}],usage:{total_tokens:3}});
      if(act==='translate')return window.xgitReply(id,503,'');throw Error('Unexpected service '+act);
    }};
  },initial);
  await p.goto(origin+'/index.html');await p.locator('article').first().waitFor();return p;
}
async function decrypt(device,content){
  const parts=content.split('.');
  const material=await webcrypto.subtle.importKey('raw',Buffer.from(pw),'PBKDF2',false,['deriveKey']);
  const key=await webcrypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:Buffer.from(parts[1],'base64')},material,{name:'AES-GCM',length:256},false,['decrypt']);
  return Buffer.from(await webcrypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(parts[2],'base64'),additionalData:Buffer.from(`XGS1:${uid}:${device}:cloud`)},key,Buffer.from(parts[3],'base64'))).toString();
}
async function folderCases(){
  files.clear();scope=true;
  const org=p=>p.evaluate(()=>xgitFavorites.decode(localStorage.getItem(xgitFavorites.key)));
  const groupNames=async(p,id)=>{const x=await org(p);return (x.items[id]?.groups||[]).map(g=>x.groups.find(f=>f.id===g).name).sort();};
  const go=async(p,enabled)=>{
    await open(p);await check(p);
    if(enabled!==undefined)await p.locator('#syncFolders').setChecked(enabled);
    await unlock(p);await msg(p,'同步完成');
  };
  const mine=async p=>{const {device}= (await read(p)).syncBox;return decrypt(device,files.get(device).content);};
  const legacy=process.env.XG_SYNC_OLD;
  if(legacy)bundles.set('first',legacy);
  const first=await phone('first',{save:['org/base','ext/Tool','masked/Repo'],hide:['masked/Repo'],organization:{v:1,
    groups:[{id:'g1',name:'每周阅读'},{id:'g2',name:'Dev Tools'},{id:'g3',name:'暂时空着'}],items:{
      'org/base':{groups:['g1','g2'],note:'never-upload-private',status:'using'},
      'ext/tool':{groups:['g2'],note:'',status:'parked'},
      'masked/repo':{groups:['g1'],note:'never-upload-hidden',status:''},
      'unsaved/private':{groups:['g1'],note:'never-upload-dormant',status:''}}},
    extra:{'ext/Tool':{id:'ext/Tool',title:'真正的项目标题',desc:'工具介绍',stars:3,imgs:[],topics:[]}}});
  const second=await phone('second',{save:['org/base','ext/Tool','third/repo'],organization:{v:1,
    groups:[{id:'g1',name:'本机已有'},{id:'g9',name:'ＤＥＶ tools'}],items:{
      'org/base':{groups:['g1'],note:'never-upload-b',status:'later'},'third/repo':{groups:['g9'],note:'',status:''}}}});
  await go(first);await go(second,false);
  assert.deepEqual(await groupNames(second,'org/base'),['本机已有']);
  assert.doesNotMatch(await mine(first),/每周阅读|Dev Tools|never-upload|unsaved\/private/);
  if(legacy){
    bundles.delete('first');await first.reload();await go(first,true);
  }else{await first.check('#syncFolders');await msg(first,'收藏夹 3');}
  const sent=await mine(first);assert.match(sent,/每周阅读/);assert.match(sent,/暂时空着/);
  assert.doesNotMatch(JSON.stringify(JSON.parse(sent).folders),/masked\/repo/i);
  assert.deepEqual(await groupNames(first,'masked/repo'),['每周阅读']);
  assert.doesNotMatch(sent,/never-upload|unsaved\/private|using|parked|"links"|"status"|"note"/);
  assert.doesNotMatch(JSON.stringify(await read(first)),/每周阅读|暂时空着|never-upload/);
  await now(second);await msg(second,'云端有收藏夹');
  assert.deepEqual(await groupNames(second,'org/base'),['本机已有']);assert.doesNotMatch(await mine(second),/每周阅读/);
  await second.check('#syncFolders');await msg(second,'收藏夹 4');
  assert.deepEqual(await groupNames(second,'org/base'),['Dev Tools','每周阅读','本机已有'].sort());
  const after=await org(second);assert.equal(after.items['org/base'].note,'never-upload-b');assert.equal(after.items['org/base'].status,'later');
  assert.equal(after.groups.find(g=>g.name==='Dev Tools').id,'g9');assert.equal(after.groups.find(g=>g.name==='本机已有').id,'g1');
  assert.ok(after.groups.some(g=>g.name==='暂时空着'));assert.equal((await read(second)).extra['ext/Tool'].title,'真正的项目标题');
  await now(first);assert.deepEqual(await groupNames(first,'third/repo'),['Dev Tools']);
  const count=writes;await now(first);await now(second);assert.equal(writes,count,'unchanged replicas should not churn');
  await second.check('#syncAuto');await click(second,'#syncClose');await click(second,'aside [data-nav="收藏"]');
  await click(second,'[data-fav=manage]');await click(second,'.fav-group-row:has-text("每周阅读") [data-rename]');
  await second.fill('#favName','阅读清单');await click(second,'#favoritePanel [data-submit]');
  await click(second,'#favoritePanel [data-cancel]');
  await second.waitForFunction(t=>JSON.parse(localStorage.xgit).syncBox.at>t,(await read(second)).syncBox.at,{timeout:18000});
  await now(first);assert.equal((await org(first)).groups.find(g=>g.id==='g1').name,'阅读清单');
  assert.deepEqual(await groupNames(first,'unsaved/private'),['阅读清单']);
  await click(second,'[data-act=cloudSync]');await second.uncheck('#syncAuto');await click(second,'#syncClose');
  await click(second,'[data-fav=manage]');await click(second,'.fav-group-row:has-text("阅读清单") [data-delete]');
  await click(second,'#favoritePanel [data-submit]');await click(second,'#favoritePanel [data-cancel]');
  await click(second,'[data-act=cloudSync]');await now(second);
  await first.reload();await go(first);assert.equal(await first.isChecked('#syncFolders'),true);
  assert.deepEqual(await groupNames(first,'org/base'),['Dev Tools','本机已有'].sort());
  assert.equal((await org(first)).items['org/base'].note,'never-upload-private');
  assert.equal((await org(first)).items['unsaved/private'].note,'never-upload-dormant');
  assert.ok((await read(first)).save.includes('org/base'));assert.doesNotMatch(await mine(first),/阅读清单|never-upload/);
  await first.uncheck('#syncFolders');await click(first,'#syncClose');await click(first,'aside [data-nav="收藏"]');
  await click(first,'[data-fav=manage]');await first.fill('#favName','已暂停的分组');await click(first,'#favoritePanel [data-submit]');
  await click(first,'#favoritePanel [data-cancel]');await click(first,'#reading [data-reading=zh]');await click(first,'[data-act=cloudSync]');await now(first);
  assert.doesNotMatch(await mine(first),/已暂停的分组/);assert.match(await mine(first),/暂时空着/);
  await now(second);assert.doesNotMatch(JSON.stringify(await org(second)),/已暂停的分组/);
  await first.check('#syncFolders');await msg(first,'收藏夹 4');await now(second);assert.match(JSON.stringify(await org(second)),/已暂停的分组/);
  const before=await org(second),n=writes;
  await second.evaluate(()=>localStorage.setItem(xgitFavorites.key,'{'));
  await click(second,'#syncNow');await msg(second,'已变动');assert.equal(writes,n);
  assert.equal(await second.evaluate(()=>localStorage.getItem(xgitFavorites.key)),'{');
  await second.evaluate(v=>localStorage.setItem(xgitFavorites.key,JSON.stringify(v)),before);
  if(legacy){
    bundles.set('oldreader',legacy);const old=await phone('oldreader',{like:['legacy/safe']});await go(old);
    assert.ok((await read(old)).save.includes('org/base'));assert.equal((await org(old)).groups.length,0);
    await now(first);assert.ok((await read(first)).like.includes('legacy/safe'));
    console.log('PASS: 2.3.0 existing replica upgrade, backfill and old client v1 compatibility');
  }
  // The common replacement-phone case: same project, different casing, no
  // group storage. Removing all checks must move it to 默认收藏夹 everywhere.
  const third=await phone('third',{save:['ORG/Base']});await go(third,true);
  assert.deepEqual(await groupNames(third,'org/base'),['Dev Tools','本机已有'].sort());
  assert.deepEqual((await read(third)).save.filter(id=>id.toLowerCase()==='org/base'),['org/base']);
  assert.deepEqual((await org(third)).items['org/base'].note,'');
  await click(third,'#syncClose');await click(third,'aside [data-nav="收藏"]');
  assert.match(await third.innerText('article[data-id="org/base"] h3'),/示例/);
  await click(third,'article[data-id="org/base"] .fav-card');
  for(const box of await third.locator('.fav-checks input').all())await box.uncheck();
  await click(third,'#favoritePanel [data-submit]');await click(third,'[data-act=cloudSync]');
  await now(third);await now(first);
  assert.deepEqual(await groupNames(first,'org/base'),[]);assert.ok((await read(first)).save.includes('org/base'));
  assert.equal((await org(first)).items['org/base'].note,'never-upload-private');
  // A missing document is not the empty document written by the editor when
  // a person explicitly deletes every folder. Restore the checkpoint safely.
  const snapshot=await org(third);
  await third.evaluate(()=>localStorage.removeItem(xgitFavorites.key));await third.reload();await go(third);
  assert.deepEqual((await org(third)).groups,snapshot.groups);
  assert.deepEqual(await groupNames(third,'ext/tool'),['Dev Tools']);
  await now(first);assert.equal((await org(first)).groups.length,4);
  console.log('PASS: new device with mixed casing, move to default, lost folder document does not delete cloud folders');
  assert.deepEqual(errors,[]);console.log('PASS: opt-in on two phones, empty and same-name folders, ID collision, multi-membership, automatic rename, delete, re-open, dormant privacy, pause, stale write and title restore');
}
try{
  if(process.env.XG_FOLDERS_ONLY){await folderCases();}
  else if(process.env.XG_FROM_PC){
    scope=true;
    const phoneData=JSON.parse(readFileSync(process.env.XG_PHONE)),pcData=JSON.parse(readFileSync(process.env.XG_FROM_PC));
    files.set(phoneData.device,{id:'abc',content:phoneData.content});files.set(pcData.device,{id:'def',content:pcData.content});
    const target=await phone('return',{like:[],save:[]});await open(target);await check(target);await unlock(target);await msg(target,'同步完成');
    const result=await read(target);assert.ok(result.like.includes('org/base')&&result.save.includes('org/base')&&result.history.includes('outside/other'));
    assert.equal(files.size,3);assert.equal(errors.length,0);console.log('PASS: Android → Electron → Android; decrypted PC like + original saved project and history');
  }else{
  const A=await phone('a',{save:['org/base'],history:['outside/other'],reading:'zh',pins:['robot'],weights:[10,20,70],boards:[{name:'硬件榜',query:'gpio',wish:'never-sync-this',days:7,stars:50,popularity:60,lang:'C',boost:[]}],extra:{'outside/other':{id:'outside/other',title:'Other project',desc:'公开项目简介',stars:2,imgs:[],topics:[]}}});
  const B=await phone('b',{like:['org/base'],save:['another/project'],reading:'both'});
  await click(A,'aside [data-nav="收藏"]');await click(A,'.fav-card');await A.fill('#favNote','never-upload-note');
  await A.fill('#favName','never-upload-group');await click(A,'[data-create]');await click(A,'#favoritePanel [data-submit]');
  const annotations=await A.evaluate(()=>localStorage.getItem(xgitFavorites.key));
  assert.match(annotations,/never-upload-note/);assert.doesNotMatch(JSON.stringify(await read(A)),/never-upload/);
  assert.equal(calls,0);await open(A);await click(A,'#syncCheck');await msg(A,'需要 GitHub');
  await click(A,'#syncAuth');await click(A,'#ghConnect');await A.locator('#ghCode b').waitFor();await click(A,'#ghDismiss');scope=true;
  await check(A);await A.fill('#syncPass',pw);await A.fill('#syncRepeat','mismatch');await click(A,'#syncUnlock');await msg(A,'不一致');assert.equal(writes,0);
  loseReply=true;await unlock(A);await msg(A,'结果未知');assert.equal(files.size,1);
  missOnce=true;await click(A,'#syncNow');await msg(A,'暂未找到本机副本');assert.equal(writes,1);
  await now(A);assert.equal(writes,1);
  assert.equal((await read(A)).boards[0].wish,'never-sync-this');
  await A.locator('#syncChat').check();await click(A,'#syncClose');
  await A.evaluate(()=>xgitLab.ask('org/base'));await A.fill('#labInput','secret-archive: question');await click(A,'#labSend');await A.locator('.lab-answer').waitFor();await click(A,'#labClose');
  await click(A,'[data-act=cloudSync]');await now(A);assert.doesNotMatch(JSON.stringify(await read(A)),/secret-archive|correct-test-phrase/);
  const [device,{content}]=[...files][0];
  if(process.env.XG_FIXTURE)writeFileSync(process.env.XG_FIXTURE,JSON.stringify({uid,device,content}),{flag:'wx'});
  const payload=await decrypt(device,content);
  assert.match(payload,/secret-archive/);assert.doesNotMatch(payload,/never-upload|never-sync-this|private model|recording|autoAI|secretKey|apiKey|correct-test-phrase/);
  await open(B);await check(B);const before=writes;await unlock(B,'wrong-password-123');await msg(B,'不正确');assert.equal(writes,before);assert.deepEqual((await read(B)).save,['another/project']);
  await unlock(B);await msg(B,'同步完成');assert.equal(files.size,2);const b=await read(B);
  assert.deepEqual(new Set(b.save),new Set(['org/base','another/project']));assert.equal(b.reading,'zh');assert.deepEqual(b.weights,[10,20,70]);assert.deepEqual(b.pins,['robot']);assert.equal(b.boards[0].name,'硬件榜');assert.equal(b.recording,false);assert.equal(b.extra['outside/other'].title,'Other project');
  await B.screenshot({path:dir+'/sync.png'});
  await click(B,'#syncArchive summary');await click(B,'#syncArchive button');await B.locator('.lab-answer').waitFor();assert.match(await B.locator('.lab-answer').innerText(),/secret-archive/);await click(B,'#labClose');
  await now(A);assert.deepEqual((await read(A)).like,['org/base']);assert.ok((await read(A)).save.includes('another/project'));
  await click(A,'#syncClose');await click(A,'aside [data-nav="收藏"]');await click(A,'#reading [data-reading=both]');await click(A,'[data-act=cloudSync]');
  await click(B,'aside [data-nav="收藏"]');await click(B,'article[data-id="org/base"] .source');await click(B,'dialog[open] [data-act="收藏"]');
  await click(B,'#favoritePanel [data-unsave]');await click(B,'dialog[open] [data-act="关闭"]');await click(B,'[data-act=cloudSync]');await now(B);
  await now(A);assert.deepEqual((await read(A)).save,['another/project']);assert.equal((await read(A)).reading,'both');
  assert.equal(await A.evaluate(()=>localStorage.getItem(xgitFavorites.key)),annotations);
  assert.equal(await B.evaluate(()=>localStorage.getItem(xgitFavorites.key)),null);
  await now(B);assert.equal((await read(B)).reading,'both');assert.deepEqual((await read(B)).save,['another/project']);
  const count=writes;broken=true;await click(A,'#syncNow');await msg(A,'已损坏');assert.equal(writes,count);broken=false;
  await click(A,'#syncLock');assert.equal(await A.locator('#syncArchive').count(),0);uid='9876';await click(A,'#syncCheck');await msg(A,'另一个');assert.equal(writes,count);uid='12345';
  await A.reload();await open(A);assert.equal(await A.locator('#syncNow').count(),0);await check(A);await unlock(A);await msg(A,'同步完成');assert.equal(files.size,2);
  await A.locator('#syncAuto').check();await click(A,'#syncClose');await click(A,'aside [data-nav="收藏"]');const c=writes;
  await click(A,'#reading [data-reading=original]');await A.waitForFunction(()=>document.querySelector('[data-sync-label]').textContent.includes('自动同步'));
  await A.waitForFunction(t=>JSON.parse(localStorage.xgit).syncBox.at>t,(await read(A)).syncBox.at,{timeout:16000});assert.ok(writes>c);
  await now(B);assert.equal((await read(B)).reading,'original');
  assert.deepEqual(errors,[]);console.log('PASS: two devices, OAuth opt-in, password mismatch, lost POST, consent, encrypted chat archive, restore, deletion, authentication failure, relock, account isolation, automatic sync;',writes,'mock writes');
  await click(A,'[data-act=cloudSync]');await click(A,'#syncLock');await click(B,'#syncLock');await folderCases();
  }
}finally{await browser.close();}
