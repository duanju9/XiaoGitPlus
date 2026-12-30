// Real staged card/reader UI. All responses (including 204) are fabricated;
// the transport below cannot contact GitHub or run a model.
import assert from 'node:assert/strict';
import {fixture,build} from './suite-fixture.mjs';
const tag='article[data-id="test/core"] > button.tag', panel='#xgit-reader[open]';
const init=()=>{
  window.ops=[];window.missed=[];window.starred=false;window.mode='';
  const meta=()=>({full_name:'test/core',private:false,visibility:'public',id:8,stargazers_count:starred?3001:3000});
  window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(i,action,body){
    const v=JSON.parse(body),{path,as,method}=v;
    const send=(data,status=200)=>queueMicrotask(()=>xgitReply(i,200,btoa(JSON.stringify({status,data}))));
    if(action==='current')return send({login:'test-reader',saved:true});
    if(action==='logout'||action==='cancel')return send({login:''});
    if(action==='token')return send({login:'next-reader',saved:false});
    if(action==='publicGet' && path.startsWith('/search/repositories?'))return send({items:[]});
    if(action==='publicGet' && path==='/repos/test/core/readme')return send({type:'file',path:'README.md',encoding:'base64',content:btoa('# Public document')});
    if(action==='api' && ['test-reader','next-reader'].includes(as)){
      ops.push([method,path,as]);
      if(method==='GET' && path==='/user/starred?per_page=20&page=1'){
        if(as==='next-reader')return send([]);
        if(sessionStorage.prime==='yes'){starred=true;return send([meta()]);}
        window.firstPage=()=>send([{...meta(),full_name:'TEST/Core'}]);return;
      }
      if(method==='GET' && path==='/repos/test/core'){
        if(mode==='gone')return send(false,404);
        if(mode==='private')return send({...meta(),private:true});
        if(mode==='replaced')return send({...meta(),id:9});
        if(mode==='no-id')return send({...meta(),id:undefined});
        return send(meta());
      }
      if(path==='/user/starred/test/core' && method==='GET'){
        if(mode==='slow'){window.late=()=>send(true,204);return;}
        if(mode==='invalid')return send(true,200);
        if(mode==='limited')return send(false,429);
        return starred?send(true,204):send(false,404);
      }
      if(path==='/user/starred/test/core' && ['PUT','DELETE'].includes(method) && v.body==null){
        if(mode==='lost')return send(false,0);
        window.finish=()=>{starred=method==='PUT';send(true,204);};return;
      }
    }
    missed.push([action,path]);send(false,403);
  }};
};
const route=r=>r.abort();
await fixture(async({p,click,nav,calls})=>{
  const state=async (value,total,button=tag)=>{
    await p.waitForFunction(([s,v,n])=>{
      const t=document.querySelector(s);return t && t.dataset.star===v && (n==null || t.textContent.trim()===n);
    },[button,value,total]);
    const item=p.locator(button).first();
    assert.equal(await item.getAttribute('aria-pressed'),value==='on'?'true':value==='off'?'false':null);
    assert.equal(await item.locator('svg').evaluate(el=>getComputedStyle(el.querySelector('path,polygon')||el).fill==='none'),value!=='on');
  };
  const writes=()=>p.evaluate(()=>ops.filter(([method])=>method!=='GET').map(v=>v[0]));
  const press=name=>p.locator(panel).getByRole('button',{name,exact:true}).click();
  const reset=()=>p.evaluate(()=>{mode='';delete window.finish;});
  const finish=async()=>{await p.waitForFunction(()=>!!window.finish);await p.evaluate(()=>{finish();delete window.finish;});};
  await state('unknown','3,000');
  assert.deepEqual(await p.evaluate(()=>ops),[['GET','/user/starred?per_page=20&page=1','test-reader']]);
  await click(tag);await p.waitForSelector('#xgit-reader button:text("确认加星")');
  assert.match(await p.innerText(panel),/@test-reader[\s\S]+test\/core[\s\S]+其他人可以看到/);
  assert.equal(await p.locator('dialog[open] .detail').count(),0);await state('off','3,000');
  await press('取消');assert.deepEqual(await writes(),[]);
  // An older page arrived after the exact 404; it must not repaint this row.
  await p.evaluate(()=>firstPage());await state('off','3,000');
  // The bundled card lacks an ID. Do not write to a replacement repository
  // with the same full name between the Star check and confirmation.
  await click(tag);await p.waitForSelector('#xgit-reader button:text("确认加星")');
  await p.evaluate(()=>window.mode='replaced');await press('确认加星');
  await p.waitForSelector('.xr-error');assert.deepEqual(await writes(),[]);
  await press('取消');await reset();
  await click(tag);await press('确认加星');await p.waitForFunction(()=>!!window.finish);
  await state('off','3,000');assert.deepEqual(await writes(),['PUT']);
  assert.ok(await p.locator(panel).getByRole('button',{name:'确认加星'}).isDisabled());
  await p.evaluate(()=>xgitBack());assert.ok(await p.locator(panel).isVisible());await finish();
  await state('on','3,001');await p.waitForSelector(panel,{state:'detached'});
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),['test/core']);
  await p.screenshot({path:build+'/star-on.png'});
  await click('article h3');await state('on','3,001','.detail-star');await click('.detail-star');
  await press('确认取消加星');await finish();await state('off','3,000','.detail-star');await state('off','3,000');
  assert.match(await p.innerText('.detail [data-star-note]'),/未加星/);await click('.detail [data-act=ghRead]');
  await press('☆ 加星');await press('确认加星');await finish();await p.waitForSelector('.xr-starred');
  await state('on','3,001','.detail-star');await state('on','3,001');await click('.xr-close');await click('[data-act="关闭"]');
  await nav('收藏');await state('on','3,001');await p.emulateMedia({colorScheme:'dark'});
  await click(tag);await p.evaluate(()=>window.mode='lost');await press('确认取消加星');
  await p.waitForSelector('.xr-error');assert.match(await p.innerText(panel),/未自动重发/);await press('取消');
  await state('unknown');assert.deepEqual(await writes(),['PUT','DELETE','PUT','DELETE']);
  for(const mode of ['gone','private','limited','invalid','no-id']){
    await p.evaluate(v=>window.mode=v,mode);await click(tag);await p.waitForSelector('.xr-error');
    assert.equal(await p.locator(panel).getByRole('button',{name:/^确认/}).count(),0);
    await state('unknown');await click('.xr-close');
  }
  await reset();await click(tag);await press('取消');await state('on');
  await p.evaluate(()=>window.mode='slow');await click(tag);await state('checking');
  await p.evaluate(async()=>{await xgitAccount.clear();late();});await state('unknown');
  assert.equal(await p.locator(panel).count(),0);assert.deepEqual(await writes(),['PUT','DELETE','PUT','DELETE']);
  await click(tag);await p.waitForSelector('#ghLogin[open]');assert.equal(await p.isChecked('#ghKeep'),false);
  await click('#usePat');await p.fill('#ghToken','isolated-demo-not-a-credential');await click('#ghConnect');
  await p.waitForFunction(()=>xgitAccount.user()?.login==='next-reader');await state('unknown');
  assert.deepEqual(await p.evaluate(()=>missed),[]);assert.deepEqual(await writes(),['PUT','DELETE','PUT','DELETE']);
  assert.ok(!calls.some(url=>url.startsWith('https://api.github.com/')));
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/test-reader|next-reader|isolated-demo|starred\/test/);
  await p.evaluate(()=>sessionStorage.prime='yes');await p.reload();await state('on','3,001');
  assert.equal(await p.evaluate(()=>ops.length),1,'one startup page, no per-card probes');
  console.log('PASS: Star hydration, stale reads, 404 vs private, 429, non-204, confirm/cancel, 204 PUT/DELETE, reader, detail, local favorites, lost reply, logout and cold start');
},{init,route});
