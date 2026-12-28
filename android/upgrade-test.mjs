// Optional: point XG_UPGRADE_STAGES at the local, trusted, already verified
// release assets. Switch only the served bundle, never the browser profile.
import assert from 'node:assert/strict';
import {realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fixture,build} from './suite-fixture.mjs';
const throughV2=['1.1.14','1.1.15','1.1.16','1.1.17','1.1.18','1.1.19','1.1.20','1.2.0','1.3.0','2.0.0'];
const roots=[...(process.env.XG_UPGRADE_STAGES||'').split(':'),build];
// XG_UPGRADE_STAGES contains each verified, immutable predecessor in order.
const names=[...throughV2,'2.0.1','2.1.0','2.1.1','2.2.0'];
assert.equal(roots.length,names.length);
for(const dir of roots){
  assert.match(dir,/^\.android-build\/build\.[A-Za-z0-9]{8}$/);
  assert.equal(realpathSync(dir+'/assets'),resolve(dir,'assets'));
}
const route=(r,u)=>{
  const headers={'Access-Control-Allow-Origin':'*'};
  if(u.hostname==='raw.githubusercontent.com'&&u.pathname.endsWith('README.md'))return r.fulfill({body:'# Old guide\n\nUpgrade fixture document for an Android audio tool.\n\n## License\n\nMIT',contentType:'text/plain',headers});
  if(u.pathname==='/repos/test/core/releases')return r.fulfill({headers,json:[{id:1,draft:false,prerelease:false,tag_name:'v1.0',name:'First stable',published_at:new Date().toISOString(),assets:[]}]});
  return r.fulfill({headers,json:{items:[]}});
};
const v2=throughV2.length-1, target=names.length-1;
const orders=[names.map((_,i)=>i),[0,v2]];
if(target!==v2)orders.push([0,target],[v2,target]);
orders.push([target-3,target],[target-2,target],[target-1,target]);
for(const order of orders)await fixture(async({p,click,nav,upgrade,calls})=>{
  const marker='只在升级测试里使用的旧备注';
  const retained={};
  const get=k=>p.evaluate(k=>localStorage.getItem(`xgit.${k}.v1`),k);
  const btn=(root,name)=>p.locator(root).getByRole('button',{name,exact:true}).first().click();
  for(const i of order){
    if(i!==order[0])await upgrade();
    assert.equal(await p.getAttribute('meta[name=xgit-android]','content'),names[i]);
    const profile=await p.evaluate(()=>JSON.parse(localStorage.xgit));
    assert.deepEqual(profile.save,['test/core']);assert.equal(profile.prompt,'not-for-export');
    for(const [k,v] of Object.entries(retained))assert.equal(await get(k),v,`${k} changed at ${names[i]}`);
    if(i===order[0]){
      await nav('收藏');await click('.fav-card');await p.fill('#favNote',marker);await click('#favoritePanel [data-submit]');
      await click('article h3');await click('[data-act=watch]');await p.waitForSelector('[data-watch]:has-text("已订阅")');
      await click('[data-act="关闭"]');await click('article [data-act=ghRead]');
      await click('.xb-save button:enabled');await p.waitForSelector('.xb-save button:text("联网更新")');
      for(const k of ['favorites','releases'])retained[k]=await get(k);
      assert.ok(retained.favorites.includes(marker));assert.ok(retained.releases.includes('v1.0'));continue;
    }
    switch(names[i]){
      case '1.1.15':
        assert.ok(await p.evaluate(()=>xgitBackup.encode(localStorage,true).includes('旧备注')));
        assert.ok(await p.evaluate(()=>!xgitBackup.encode(localStorage,false).includes('旧备注')));break;
      case '1.1.16':
        await nav('设置');await p.check('#personal');await btn('body','偏小众');
        retained.discovery=await get('discovery');assert.ok(retained.discovery);break;
      case '1.1.17':
        await click('article h3');await click('[data-act=study]');await click('[data-report=load]');
        await click('[data-report=save]');await p.waitForSelector('[data-report=delete]');
        retained.reports=await get('reports');assert.ok(retained.reports.includes('Upgrade fixture'));break;
      case '1.1.18':
        await click('article h3');await click('[data-act=study]');await click('[data-report=trial]');
        await btn('#xgit-trials','加入试用');await p.fill('#xgit-trials textarea:not([readonly])','历史试用结果');
        await btn('#xgit-trials','开始试用');retained.trials=await get('trials');assert.ok(retained.trials.includes('历史试用结果'));break;
      case '1.1.19':
        await nav('收藏');await click('[data-act=tab2]');await click('[data-cmd=briefing]');
        assert.match(await p.innerText('#xgit-briefing'),/v1\.0|First stable/);break;
      case '1.1.20':
        await nav('设置');await click('[data-xga-theme=dark]');retained.appearance=await get('appearance');assert.ok(retained.appearance);break;
      case '1.2.0':{
        await nav('收藏');await click('[data-act=knowledge]');const kb=p.locator('#xg-knowledge');
        await btn('#xg-knowledge','新建笔记');await kb.getByLabel('标题').fill('旧笔记');await kb.getByLabel('关联仓库').fill('test/core');
        await kb.getByLabel('正文').fill('旧知识库内容');await btn('#xg-knowledge','保存笔记');
        retained.knowledge=await get('knowledge');assert.ok(retained.knowledge.includes('旧知识库内容'));break;
      }
      case '1.3.0':
        await nav('设置');await click('#xgTransfer>summary');
        for(const k of ['notes','reports','trials','knowledge'])await p.check(`#xgTransfer [value=${k}]`);
        for(const k of ['pass','repeat'])await p.fill(`#xgTransfer [data-${k}]`,'upgrade-only mock phrase');
        await click('#xgTransfer [data-make]');await click('#xgTransfer [data-show]');
        assert.ok(await p.evaluate(async()=>{
          const {stores}=await xgitTransfer.unseal(document.querySelector('#xgTransfer [data-cipher]').value,'upgrade-only mock phrase');
          return stores.base.includes('旧备注')&&stores.trials.includes('历史试用结果')&&stores.reports.includes('Upgrade fixture')&&stores.knowledge.includes('旧知识库内容');
        }));break;
      case '2.0.0':
      case '2.1.0':
      case '2.1.1':
      case '2.2.0':
      case '2.0.1':{
        await nav('收藏');assert.equal(await p.innerText('.fav-note'),marker);
        if(['2.1.0','2.1.1','2.2.0'].includes(names[i])) {
          assert.equal(await p.locator('[data-act=versionLibrary]').count(),1);
          assert.ok(await p.locator('[data-xgc=saved]').isVisible());
          assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.finder.v1')),null);
        }
        await click('[data-act=assistant]');const panel=await p.innerText('#xgit-assistant');
        assert.doesNotMatch(panel,/旧备注|旧知识库内容|历史试用结果/);
        if(retained.trials){assert.match(panel,/试用中/);assert.equal(await p.getAttribute('html','data-xg-theme'),'dark');}
        const old=await p.evaluate(async()=>{const [book]=await xgitBookshelf.catalog();xgitBookshelf.open(book.id);return book.repo;});
        assert.equal(old,'test/core');await p.waitForSelector('.xb-copy');assert.match(await p.innerText('.xb-copy'),/Upgrade fixture/);break;
      }
    }
  }
  assert.ok(calls.every(u=>!/旧备注|旧知识库内容|历史试用结果/.test(decodeURIComponent(u))));
  console.log('PASS: same-origin staged upgrade',order.map(i=>names[i]).join(' -> '),'retained',Object.keys(retained).join(', '),'and offline document');
},{route,stages:order.map(i=>roots[i])});
