// Optional: point XG_UPGRADE_STAGES at the local, trusted, already verified
// release assets. Switch only the served bundle, never the browser profile.
import assert from 'node:assert/strict';
import {realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {fixture,build} from './suite-fixture.mjs';
const throughV2=['1.1.14','1.1.15','1.1.16','1.1.17','1.1.18','1.1.19','1.1.20','1.2.0','1.3.0','2.0.0'];
const roots=[...(process.env.XG_UPGRADE_STAGES||'').split(':'),build];
// XG_UPGRADE_STAGES contains each verified, immutable predecessor in order.
const names=[...throughV2,'2.0.1','2.1.0','2.1.1','2.2.0','2.2.1','2.3.0','2.3.1','2.3.2','2.3.3','2.3.4'];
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
for(let from=v2+1;from<target;from++)orders.push([from,target]);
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
      case '2.0.1':
      case '2.1.0':
      case '2.1.1':
      case '2.2.0':
      case '2.2.1':
      case '2.3.0':
      case '2.3.1':
      case '2.3.2':
      case '2.3.3':
      case '2.3.4':{
        await nav('收藏');assert.equal(await p.innerText('.fav-note'),marker);
        if(names[i]==='2.3.4'){
          assert.ok(await p.evaluate(()=>!!(xgitCreator.create && xgitColumn.brief && xgitRelations.peers)));
          await click('article h3');await click('.detail [data-act=creator]');await click('[data-xcr=next]');
          await click('[data-xcr=draft]');await p.waitForSelector('#creatorDraft');await click('[data-xcr=close]');
          await click('[data-act="关闭"]');assert.equal(await p.innerText('.fav-note'),marker);
        }
        if(i>=names.indexOf('2.3.3')){
          assert.equal(await p.getAttribute('article > button.tag','data-star'),'unknown');
          assert.equal(await p.evaluate(()=>xgitFinder.parse('@test').text),'user:test');
        }
        if(i>=names.indexOf('2.3.2')){
          assert.equal(await p.innerText('article > .tag'),'3,000');
          assert.equal(await p.inputValue('#labLimit'),'8000');
        }
        if(i>=names.indexOf('2.1.0')) {
          assert.equal(await p.locator('[data-act=versionLibrary]').count(),1);
          assert.ok(await p.locator('[data-xgc=saved]').isVisible());
          assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.finder.v1')),null);
        }
        if(i>=names.indexOf('2.2.1')) {
          assert.ok(await p.evaluate(()=>!!(window.xgitResume?.attach && window.xgitCovers?.create)));
          assert.equal(await get('resume'),null,'upgrade must not grant reading consent');
        }
        if(i>=names.indexOf('2.3.0')) {
          await click('[data-fav=studio]');await click('[data-xs=analyze]');
          assert.equal(await p.locator('#xgit-studio [data-xs=repo]').count(),1);
          assert.doesNotMatch(await p.innerText('#xgit-studio'),/只在升级测试里使用的旧备注/);
          await click('[data-xs=back]');await click('[data-xs=back]');
          assert.equal(await get('studio'),null,'opening the studio must not migrate private records');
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

// Older trial builds share the public version name. Test each direct upgrade.
for(const trial of (process.env.XG_TRIAL_PREVIOUS||'').split(':').filter(Boolean)){
  assert.match(trial,/^\.android-build\/build\.[A-Za-z0-9]{8}$/);
  assert.equal(realpathSync(trial+'/assets'),resolve(trial,'assets'));
  await fixture(async({p,click,nav,upgrade,calls})=>{
    const data=()=>p.evaluate(()=>[localStorage['xgit.favorites.v1'],localStorage['xgit.studio.v1'],localStorage['xgit.coverManual'],JSON.parse(localStorage.xgit).save]);
    const go=x=>click(`#xgit-studio [data-xs=${x}]`);
    await nav('设置');await p.check('#coverManual');await nav('收藏');await click('.fav-card');
    await p.fill('#favNote','旧版收藏夹的备注');await p.fill('#favName','常用工具');await click('#favoritePanel [data-submit]');
    await click('.fav-groups button:has-text("常用工具")');await click('[data-fav=studio]');
    await p.fill('#xs-name','旧方案');await p.fill('#xs-goal','旧版目标：整理开源音频');await go('goal');await go('analyze');
    await go('save');await go('compose');await go('brief');await go('archive');
    const before=await data(),studio=JSON.parse(before[1]);
    assert.ok(Object.values(studio.goals).some(g=>g.includes('旧版目标')));
    assert.equal(studio.plans.length,1);assert.equal(studio.briefs.length,1);assert.equal(before[2],'1');
    await upgrade();await nav('收藏');assert.deepEqual(await data(),before);
    await click('article h3');await click('dialog[open] [data-act="收藏"]');
    assert.equal(await p.locator('.fav-pick-row:has-text("常用工具") input').isChecked(),true);
    await p.evaluate(()=>xgitBack());assert.deepEqual(await data(),before);
    assert.ok(calls.every(s=>!/旧版|常用工具|旧方案/.test(decodeURIComponent(s))));
    console.log('PASS: trial upgrade',trial,'→',build,'retained folders, notes, goals, plans, brief, saving preference and selection');
  },{route,stages:[trial,build]});
}
