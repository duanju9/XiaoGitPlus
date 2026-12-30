import assert from 'node:assert/strict';
import {fixture,build} from './suite-fixture.mjs';
await fixture(async ({p,click,nav})=>{
  await p.evaluate(()=>{
    localStorage.xgitTranslations='[]';
    localStorage['xgit.favorites.v1']=JSON.stringify({v:1,groups:[{id:'g1',name:'阅读'}],items:{'test/core':{groups:['g1'],note:'私人注记',status:'using'}}});
    window.XGitBridge.document=(ticket,name,text)=>{
      window.savedFile={name,text};xgitDocumentReply(ticket,200,'');
    };
  });
  await nav('设置');await click('#xgBackup summary');
  const act=k=>click('#xgBackup [data-'+k+']');
  await act('export');await act('accept');
  const {name,text}=await p.evaluate(()=>savedFile);assert.match(name,/^XiaoGit-.*\.json$/);
  assert.doesNotMatch(text,/not-for-export|syncBox|私人注记|secretKey|xgitTranslations/);
  await act('notes');await act('export');await act('accept');
  assert.match(await p.evaluate(()=>savedFile.text),/私人注记/);
  await act('trim');await act('accept');assert.equal(await p.evaluate(()=>localStorage.xgitTranslations),undefined);
  await act('paste');await p.fill('#xgBackup textarea','{');await act('preview');
  assert.match(await p.textContent('#xgBackup [role=status]'),/无效|有效/);
  const data=JSON.parse(text);data.lists.save.push('org/Extra','ORG/extra');data.lists.pins=['audio'];
  data.lists.prompt='wrong';data.lists.syncBox={token:'wrong'};data.organization.groups[0].name='工作';
  data.organization.items['test/core'].note='外部';
  const incoming=JSON.stringify(data);
  const result=await p.evaluate(text=>{
    const {plan,commit}=xgitBackup;
    const before=JSON.stringify(localStorage),draft=plan(localStorage,text);
    let quota=false,stale=false,bad=0;
    try {commit({getItem:k=>localStorage.getItem(k),removeItem:k=>localStorage.removeItem(k),setItem(k,v){if(k==='xgit')throw Error();localStorage.setItem(k,v);}},draft);}catch(e){quota=e.message.includes('回滚');}
    const same=before===JSON.stringify(localStorage);
    localStorage['xgit.releases.v1']='{"v":1,"repos":[]}';
    try {commit(localStorage,draft);}catch(e){stale=e.message.includes('变化');}
    for(const id of ['../bad','x/..','x/a/b','x/a<script>']) {
      const x=JSON.parse(text);x.lists.save.push(id);try {plan(localStorage,JSON.stringify(x));}catch{bad++;}
    }
    return {quota,same,stale,bad};
  },incoming);
  assert.deepEqual(result,{quota:true,same:true,stale:true,bad:4});
  await act('paste');await p.fill('#xgBackup textarea',incoming);await act('preview');
  assert.match(await p.textContent('#xgBackup [role=status]'),/收藏 \+1/);
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.xgit).save.length),1);
  await p.screenshot({path:build+'/backup.png'});
  await Promise.all([p.waitForEvent('domcontentloaded'),act('accept')]);
  await nav('收藏');await p.waitForSelector('article[data-id="org/Extra"]');
  const [x,g]=await p.evaluate(()=>[JSON.parse(localStorage.xgit),JSON.parse(localStorage['xgit.favorites.v1'])]);
  assert.deepEqual(x.save,['test/core','org/Extra']);assert.equal(x.prompt,'not-for-export');assert.equal(x.syncBox,null);
  assert.equal(g.items['test/core'].note,'私人注记');assert.equal(g.items['test/core'].groups.length,2);
  assert.deepEqual(g.items['test/core'].groups.map(id=>g.groups.find(row=>row.id===id).name),['阅读','工作']);
  assert.deepEqual(x.pins,['audio']);assert.equal(g.groups.length,2);
  console.log('PASS: opt-in notes, export isolation, invalid input, cache, rollback, concurrency, conflict resolution and restart');
});
