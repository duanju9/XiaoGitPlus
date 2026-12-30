// node android/compact-test.mjs [offline Android stage]
// The optional browser pass uses only Playwright-fulfilled requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../.android-build/tests/package.json',import.meta.url));
const {JSDOM}=require('jsdom');
const js=readFileSync(new URL('../public/compact.js',import.meta.url),'utf8');
const pages=['发现','关注','热榜','AI 探索','收藏','浏览历史','我的','设置'];
const layout=`<header><div class="logo"></div><form id="search"><input id="query"><button>搜</button></form></header>
  <aside>${pages.map(name=>`<button data-nav="${name}">${name}</button>`).join('')}</aside>
  <main><div id="top"><div class="tabs"><button data-act="tab1">主题</button></div></div>
  <div id="reading"><div class="reading-modes"><button data-reading="zh">中文</button></div></div>
  <div id="feed"><article data-id="sample/Demo"><div class="cover"><div class="art"><div class="poster">Demo</div></div></div>
  <h3>示例</h3><button class="xgv-chips"><span class="xgv-kind">小工具</span></button>
  <div class="meta"><button class="author"></button><button data-act="点赞"></button></div>
  <div class="lab-actions"><button data-act="labPick" aria-pressed="true"></button><button data-act="labOpen">对比 2</button></div>
  </article></div></main><dialog></dialog>`;
function unit() {
  const {window:w}=new JSDOM(layout,{url:'https://local.invalid/',runScripts:'outside-only'});
  try {
    const d=w.document,$=s=>d.querySelector(s),tap=key=>$(`[data-xgc="${key}"]`).click();
    const calls=[];
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
    const media=new w.EventTarget(); media.matches=true; w.matchMedia=()=>media;
    w.scrollTo=()=>{};
    w.eval(js);
    let stopped=false, blocked=false;
    const api=w.xgitCompact.create({stopped:()=>stopped,allowed:id=>id==='sample/Demo'&&!blocked,saved:()=>true,
      nav:p=>calls.push(p),refresh:()=>calls.push('refresh'),assistant:()=>calls.push('assistant'),
      filter:()=>calls.push('filters'),setKind:k=>calls.push(k),newest:()=>calls.push('newest'),
      backSearch:()=>calls.push('back'),run:(kind,id)=>calls.push([kind,id])});
    const home={page:'发现',cat:0,mode:0,busy:false,filters:2,kind:'小工具'};
    api.update(home);
    const width=(v,layout='normal',page='发现')=>api.columns({page,layout,width:v-16});
    assert.deepEqual([320,360,390,430,780].map(x=>width(x)),[1,2,2,2,3]);
    assert.equal(width(390,'compact'),2); assert.equal(width(390,'list'),1);
    assert.equal(width(780,'normal','搜索'),1);
    d.documentElement.style.fontSize='20px'; assert.equal(width(390),1); d.documentElement.style.fontSize='';
    assert.equal($('.xgc-badge').textContent,'2');
    assert.equal($('.xgc-rail [aria-pressed=true]').textContent,'小工具');
    assert.equal(api.guideTarget('aside [data-nav="AI 探索"]').dataset.xgc,'assistant');
    assert.equal(api.guideTarget('#search').dataset.xgc,'search');
    tap('kind'); tap('newest'); tap('filter'); tap('assistant');
    assert.deepEqual(calls.splice(0),['','newest','filters','assistant']);
    const aside=$('aside'),tabs=$('.tabs'),reading=$('.reading-modes');
    d.onclick=e=>{
      const b=e.target.closest('button');
      if (b?.dataset.nav) calls.push(b.dataset.nav);
      else if (b?.dataset.act) calls.push([b.dataset.act,b.closest('article')?.dataset.id]);
    };
    tap('menu'); assert.equal($('#xgcSheet aside'),aside);
    assert.equal($('#xgcSheet .reading-modes'),reading);
    assert.ok(api.back()); assert.equal($('body>aside'),aside); assert.equal($('#reading .reading-modes'),reading);
    tap('menu'); $('#xgcSheet [data-nav="设置"]').click();
    assert.deepEqual(calls.splice(0),['设置']); assert.equal($('#xgcSheet'),null);
    tap('more'); assert.equal($('#xgcSheet .tabs'),tabs);
    $('#xgcSheet').dispatchEvent(new w.Event('cancel',{cancelable:true})); assert.equal($('#top .tabs'),tabs);
    const input=$('#query'); tap('search'); input.value='未交给搜索的文本';
    for(let i=0;i<10;i++) api.update({...home,busy:i%2===1});
    assert.equal(input,d.activeElement); assert.equal(input.value,'未交给搜索的文本');
    assert.equal(d.querySelectorAll('.xgc-dock').length,1);
    assert.ok(api.back()); assert.equal(input.value,''); assert.equal(api.back(),false);
    tap('search'); input.value='user:sample'; api.update({...home,page:'搜索'});
    assert.ok(api.back()); assert.deepEqual(calls.splice(0),['back']); api.update(home);
    const article=$('article'),x={id:'sample/Demo',title:'示例',desc:'<svg onload=alert()>',lang:'<img src=x>'};
    api.decorate(article,x); api.decorate(article,x);
    assert.equal(article.querySelectorAll('.xgc-poster').length,1);
    assert.equal(article.querySelector('img,[onload]'),null);
    assert.equal($('.xgc-byline').textContent,x.id);
    tap('actions'); assert.equal($('#xgcSheet [data-xgc=save]').textContent,'修改收藏夹');
    assert.equal($('#xgcSheet [data-xgc=pick]').textContent,'取消对比'); tap('share');
    tap('actions'); tap('ask'); tap('actions'); tap('versions');
    assert.deepEqual(calls.splice(0),[['分享',x.id],['labAsk',x.id],['versions',x.id]]);
    tap('actions'); blocked=true; tap('hide'); tap('actions'); assert.equal($('#xgcSheet'),null);
    blocked=false;
    const swipe=(x,y,cancel=false)=>{
      for(const [type,touches] of [['touchstart',[{clientX:0,clientY:0}]],['touchmove',[{clientX:x,clientY:y}]],
        [cancel?'touchcancel':'touchend',[]]]) {
        const e=new w.Event(type,{bubbles:true}); Object.defineProperty(e,'touches',{value:touches}); article.dispatchEvent(e);
      }
    };
    swipe(0,26); swipe(150,80); swipe(0,90,true);
    api.update({...home,busy:true}); swipe(0,95);
    api.update({...home,page:'AI 探索'}); swipe(0,95);
    assert.deepEqual(calls,[]);
    api.update(home); swipe(0,95); assert.deepEqual(calls.splice(0),['refresh']);
    media.matches=false; media.dispatchEvent(new w.Event('change'));
    assert.equal(width(960),0); assert.equal(api.guideTarget('#search'),null);
    tap('collapse'); assert.ok(d.body.classList.contains('xgc-folded'));
    stopped=true; api.clear(); tap('assistant'); assert.deepEqual(calls,[]);
    assert.equal(w.localStorage.length,0); assert.equal(w.sessionStorage.length,0);
    console.log('PASS compact: responsive columns, real nav, focus/return, gestures, actions, blocked projects, no storage');
  } finally {w.close();}
}
unit();

if (process.argv[2]) {
  const {fixture,build,origin}=await import('./suite-fixture.mjs');
  const samples=[
    ['field/LivingNotes','把生活开支记明白，找到适合自己的节奏','中文生活经验指南和知识清单',''],
    ['mint/MintSend','不用上传云端，在手机和电脑间互传文件','一款 Android 跨端文件传输小工具','Kotlin'],
    ['sail/WaveKit','拆开一个前端框架，看看组件怎么协作','用于 Web 应用的前端框架','TypeScript'],
    ['tiny/LiteAI','旧电脑也能运行的本地 AI 助手','本地推理命令行工具','Python'],
    ['reader/Leaf',' LEAF ','随手收集好书，记录每一篇读书笔记。','Dart'],
    ['field/Maps','一张地图，看见身边的小路','户外旅行地图工具','Swift'],
    ['studio/Sound_board','Sound Board','音频编辑软件','C++'],
    ['sample/'+'example-'.repeat(11),'非常长的项目名称，也应该给操作留出足够空间','前端框架','Rust'],
  ].map(([id,title,desc,lang])=>({id,title,desc,lang,topics:[],stars:9,imgs:[],branch:'main'}));
  const init=()=>{
    Math.random=()=>0;
    if (!sessionStorage.compactTest) {
      localStorage.xgit=JSON.stringify({ack:1,reading:'original',personal:false,recording:false});
      sessionStorage.compactTest='1';
    }
  };
  await fixture(async({p,click})=>{
    await p.route(origin+'/data.json',r=>r.fulfill({json:samples})); await p.reload();
    const shot=name=>p.screenshot({path:`${build}/compact-${name}.png`});
    const tap=key=>click(`[data-xgc="${key}"]`);
    const visible=s=>p.locator(s).first().isVisible();
    const back=async()=>assert.equal(await p.evaluate(()=>window.xgitBack()),true);
    const columns=()=>p.locator('#feed .feed-group:first-child>.col').count();
    const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    const project='#feed article[data-id="field/LivingNotes"]';
    const actions=()=>click(project+' [data-xgc=actions]');
    const resize=async(width,height=780)=>{
      const before=await p.locator('#feed article').first().elementHandle();
      await p.setViewportSize({width,height});
      await p.waitForFunction(el=>!el.isConnected,before); await fits();
    };
    await p.waitForSelector(project); await shot('home');
    assert.equal(await columns(),2); assert.ok(!await visible('aside'));
    assert.equal(await p.locator('.xgc-top button:visible').count(),3);
    assert.equal(await p.locator('.xgc-dock button:visible').count(),5);
    assert.match(await p.locator(project+' h3').innerText(),/生活开支/);
    assert.ok(await visible('article[data-id="reader/Leaf"] .project-copy .source'));
    assert.ok(await visible('article[data-id="studio/Sound_board"] .project-copy .source'));
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.xgc-dock button,.xgc-top button,.xgc-rail button,[data-xgc=filter],.xgc-card .meta button,[data-xgc=actions]')]
      .every(b=>b.clientWidth>=44 && b.clientHeight>=44)));
    await p.emulateMedia({colorScheme:'dark'});
    await resize(320); assert.equal(await columns(),1); await shot('narrow-dark');
    await resize(360); assert.equal(await columns(),2); await shot('dark');
    await p.emulateMedia({colorScheme:'light'});
    await resize(430); assert.equal(await columns(),2); await shot('wide-phone');
    await resize(780,390); assert.equal(await columns(),3); await shot('landscape');
    await resize(1024); assert.ok(await visible('aside')); assert.ok(!await visible('.xgc-dock'));
    await tap('collapse'); assert.ok((await p.locator('aside').boundingBox()).width<100); await fits(); await shot('desktop');
    await tap('collapse'); await resize(390);
    await tap('menu'); await shot('menu');
    assert.deepEqual(await p.locator('#xgcSheet aside [data-nav]:visible').allTextContents(),pages);
    await tap('channels'); await shot('channels'); assert.ok(await visible('#xgcSheet [data-act=boardNew]'));
    await back(); await p.waitForSelector('body>aside',{state:'attached'});
    await tap('assistant'); await p.waitForSelector('#xgit-assistant[open]'); await shot('assistant');
    assert.ok(await visible('#xgit-assistant [data-xgc=ai]')); await back();
    await tap('filter'); await p.waitForSelector('#atlasFilters[open]'); await back();
    await click('[data-xgc=kind][data-kind="框架"]'); await p.waitForSelector('[data-atlas=reset]');
    assert.equal(await p.innerText('.xgc-badge'),'1'); await shot('kind'); await click('[data-atlas=reset]');
    // Replace only the real cover controller's layer, not the card. The
    // transport, retry and failure paths are exercised in covers-test.mjs.
    await p.locator(project+' .art').evaluate(node=>{
      const layer=document.createElement('div'),image=new Image();
      layer.className='xci-layer';image.className='xci-image';layer.append(image);node.append(layer);
      image.src='data:image/svg+xml,'+encodeURIComponent('<svg width="8" height="8" xmlns="http://www.w3.org/2000/svg"><rect width="8" height="8" fill="navy"/></svg>');
    });
    await p.waitForSelector(project+' .art .xci-image');
    assert.ok(!await visible(project+' .xgc-poster'));
    await p.locator(project+' .art .xci-image').evaluate(image=>image.closest('.xci-layer').remove());
    assert.ok(await visible(project+' .xgc-poster'));
    await actions(); await shot('actions'); await tap('save');
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),[]);
    await click('#favoritePanel [data-submit]');
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),[samples[0].id]);
    await actions(); await tap('share'); await p.waitForSelector('#share[open]'); await back();
    await actions(); await tap('ask'); await p.waitForSelector('#research[open]'); await back();
    await click(project+' .art'); await p.waitForSelector('dialog[open] .detail'); await back();
    await p.evaluate(()=>window.scrollTo(0,220));
    const y=await p.evaluate(()=>scrollY); assert.ok(y>0);
    await tap('search'); await p.fill('#query','草稿'); await back();
    assert.equal(await p.evaluate(()=>scrollY),y);
    await tap('search'); await p.fill('#query','user:field'); await p.press('#query','Enter');
    await p.waitForSelector('article .xgf-why .xgf-id'); await shot('search');
    assert.equal(await columns(),1); assert.match(await p.locator('article .xgf-why .xgf-id').first().innerText(),/^field\//);
    assert.equal(await p.locator('article .xgc-identity').count(),0,'the author finder supplies the identity, no duplicate line');
    await back(); await p.waitForSelector(project); assert.equal(await p.evaluate(()=>scrollY),y);
    for (const [mode,size,count] of [['normal',20,1],['compact',16,2],['list',16,1]]) {
      await tap('me'); await tap('settings');
      await click(`[data-xga-layout=${mode}]`); await click(`[data-xga-size="${size}"]`);
      await tap('home'); await p.waitForSelector(project); await tap('home');
      assert.equal(await columns(),count); await fits(); await shot(mode==='normal'?'large':mode);
      if (mode==='list') assert.ok(await visible(project+' [data-act=ghRead]'));
    }
    console.log('PASS compact UI: 320–430, dark, large/compact/list, landscape, desktop, images, real app actions, Android Back and search position');
  },{init,width:390});
}
