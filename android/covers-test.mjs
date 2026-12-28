// Synthetic original assets, no GitHub connection or real account.
import {fixture,build,origin} from './suite-fixture.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';

// Encode a small graph with one or more real GIF frames. Reset the LZW
// dictionary every four pixels so all fixture codes fit in four bits.
function chart(count) {
  const w=320,h=264,word=x=>[x&255,x>>8],out=[...Buffer.from('GIF89a'),...word(w),...word(h),0xf2,0,0,
    ...Buffer.from('122535203b49375a6359e5b2efcd75ffffff2257532d8f80','hex'),
    33,255,11,...Buffer.from('NETSCAPE2.0'),3,1,0,0,0];
  for(let f=0;f<count;f++) {
    out.push(33,249,4,4,45,0,0,0,44,0,0,0,0,...word(w),...word(h),0,3);
    const data=[];let nibble;
    function code(x){if(nibble===undefined)nibble=x;else {data.push(nibble|x<<4);nibble=undefined;}}
    const yAt=x=>Math.round(174-.28*x+24*Math.sin(x/30+f*.7)+6*Math.sin(x/11));
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      if (!(x%4)) code(8);
      const d=y-yAt(x),cursor=190+f*20;
      let c=y%32===0 || x%32===0?1:0;
      if(d>0 && y<211)c=(y%32===0 || x%32===0)?7:6;
      if(Math.abs(x-cursor)<1 && y>46 && y<211)c=2;
      if(Math.abs(d)<3)c=3;
      if(Math.hypot(x-cursor,y-yAt(cursor))<8)c=4;
      if(y>42 && y<49 && x>88 && x<150)c=5;
      if(y>56 && y<60 && x>88 && x<124)c=3;
      code(c);
    }
    code(9);if(nibble!==undefined)code(0);
    for(let i=0;i<data.length;i+=255)out.push(Math.min(255,data.length-i),...data.slice(i,i+255));
    out.push(0);
  }
  return Buffer.from([...out,59]);
}
const raw='https://raw.githubusercontent.com/team/mock/main/';
const sample=(id,title,imgs,topics=[])=>({id,title,imgs:imgs.map(n=>n.startsWith('https:')?n:raw+n),desc:title,topics,stars:2630,branch:'main'});
const rows=[sample('openai/skills','实用 Skill 合集',['logo.png','demo'],['skills','codex']),
  sample('team/guide','Git 实践课',['broken.png','workshop.png'],['tutorial']),
  sample('team/Atlas','一眼读懂地图数据',[],['map']),
  sample('team/Forecast','跟踪每日变化',['single.gif']),
  sample('team/River','波形图工具',['movie.gif']),
  sample('team/Empty','失效链接',['bad1','bad2','bad3','bad4']),
  sample('team/Manual','项目演示附件',['https://github.com/user-attachments/assets/opaque']),
  sample('team/Private','带凭据的地址',['https://bad:secret@raw.githubusercontent.com/user/private/main/demo','demo?token=never','demo?signature=never']),
  sample('team/Photo','第三方项目截图',['https://img.example.test/screen.jpg']),
];
const samples=new Map([['demo',chart(3)],['single.gif',chart(1)],['movie.gif',chart(2)]]);
let hold,release;
const requests=[],bad=[];
await fixture(async({p,nav})=>{
  // During the account switch there must be just one pending cover. Unrelated
  // concurrent downloads can reach Playwright after the browser cancelled them.
  const switching=[rows[1]];
  await p.route(origin+'/data.json',r=>r.fulfill({json:hold?switching:rows}));
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=660;c.height=510;const g=c.getContext('2d');
    g.fillStyle='#e4eafb';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#fafcff';g.beginPath();g.roundRect(70,72,520,355,24);g.fill();
    g.fillStyle='#4357cb';g.font='bold 46px sans-serif';g.fillText('Git',134,162);
    g.fillStyle='#354167';g.font='24px sans-serif';g.fillText('COMMIT   /   03',292,156);
    for (let i=0;i<3;i++) {
      g.fillStyle='#cbd5ed';g.fillRect(145,205+i*70,6,73);
      g.fillStyle=['#445fc9','#12af9b','#ed8b60'][i];g.beginPath();g.arc(148,211+i*70,15,0,2*Math.PI);g.fill();
      g.fillStyle='#344063';g.font='26px monospace';g.fillText(['git status','git add .','git commit'][i],200,220+i*70);
    }
    return c.toDataURL();
  });
  samples.set('workshop.png',Buffer.from(png.split(',')[1],'base64'));
  for(const [name,data] of samples)writeFileSync(build+'/cover-'+name,data);
  const art=i=>p.locator(`article[data-id="${rows[i].id}"] .art`), detail=p.locator('dialog[open] .media');
  const shot=name=>p.screenshot({path:build+'/cover-'+name+'.png'});
  const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const show=async i=>{await art(i).click();await detail.waitFor();};
  const close=async()=>{await p.click('.detail [data-act=关闭]');await detail.waitFor({state:'hidden'});await frame();};
  const enter=async(i=0)=>{await p.reload();await art(i).waitFor();await frame();};
  const redraw=async i=>{
    const old=await art(i).elementHandle(),photo=await art(i).locator('.xci-image').elementHandle();
    await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
    await p.waitForFunction(node=>!node.isConnected,old);await frame();
    assert(await photo.evaluate(n=>n.isConnected && getComputedStyle(n).opacity==='1'));
  };
  await enter();
  const play=art(0).getByRole('button',{name:'播放动图'});
  await play.waitFor();await art(1).locator('img').waitFor();
  assert.equal(await art(0).locator('img').count(),1);
  assert.equal(await art(0).locator('img').evaluate(n=>n.src.startsWith('data:image/webp')),true);
  assert.ok(!requests.includes('logo.png') && requests.includes('broken.png') && requests.includes('workshop.png'));
  assert.ok(requests.every(n=>!n.includes('README') && !n.includes('token') && !n.includes('signature')));
  const badge=p.locator('article[data-id="openai/skills"] .cover .xgv-chips');await badge.waitFor();assert.match(await badge.innerText(),/Skill/);
  const a=await play.boundingBox(),b=await badge.boundingBox();assert(a.y+a.height<=b.y);
  const box=await art(0).boundingBox();await shot('phone');
  const downloads=requests.filter(s=>s==='demo').length;
  await play.click();await art(0).locator('img[src^="data:image/gif"]').waitFor();assert(!await detail.count());
  await art(0).getByRole('button',{name:/停止/}).click();assert.equal(await art(0).locator('img').count(),1);
  await play.click();await art(0).locator('img[src^="data:image/gif"]').evaluate(n=>n.dispatchEvent(new Event('error')));
  await play.waitFor();assert.equal(await art(0).locator('img').count(),1);await redraw(0);
  assert.deepEqual(await art(0).boundingBox(),box);assert.equal(downloads,requests.filter(s=>s==='demo').length);
  await show(0);await detail.getByText('预置链接 · 动图').waitFor();await shot('detail');
  await detail.locator('.next').click();await detail.getByText('本机插画 · 原图未加载').or(detail.getByText('预置链接 · 动图')).waitFor();await close();
  await show(1);await detail.getByText('预置链接 · 静态').waitFor();await close();
  await show(2);await detail.getByText('GitHub 预览 · 静帧').waitFor();await shot('preview');await close();
  assert(requests.includes('og:team/Atlas'));
  await show(3);await detail.getByText('预置链接 · 静态').waitFor();assert.equal(await detail.locator('.xci-action').count(),0);await close();
  await show(4);await detail.getByText('预置链接 · 动图').waitFor();await close();
  await art(5).scrollIntoViewIfNeeded();await frame();await show(5);await detail.getByText(/原图未加载/).waitFor();assert(!requests.includes('bad4'));await close();
  await art(6).scrollIntoViewIfNeeded();await art(6).locator('canvas.xci-image').waitFor();
  assert(requests.includes('opaque'));assert.equal(await art(6).locator('img').count(),0);
  await art(6).locator('.xci-action').click();await art(6).locator('img[src$="/opaque"]').waitFor();
  await show(6);await detail.getByText('预置链接 · 静帧').waitFor();
  assert.equal(await art(6).locator('img').count(),0);await detail.locator('canvas').waitFor();
  await detail.locator('.xci-action').click();await detail.getByText('预置链接 · 原图').waitFor();
  await detail.getByRole('button',{name:/停止/}).click();await detail.locator('canvas:visible').waitFor();
  const count=requests.filter(n=>n==='opaque').length;
  await close();await art(6).locator('canvas').waitFor();
  await p.context().setOffline(true);await redraw(6);
  await show(6);await detail.getByText('预置链接 · 静帧').waitFor();await close();
  await p.context().setOffline(false);assert.equal(requests.filter(n=>n==='opaque').length,count);
  await show(7);assert.equal(await detail.locator('.xci-action').count(),0);await close();
  await art(8).scrollIntoViewIfNeeded();await art(8).locator('canvas').waitFor();assert(requests.includes('screen.jpg'));
  await show(8);await detail.getByText('预置链接 · 静帧').waitFor();await shot('external');await close();
  assert.deepEqual(bad,[]);console.log('PASS: true multi-frame GIF with/without extension, still PNG, single GIF, opaque attachment and third-party stills, failed play, redraw and offline reuse, stable layout, Skill, ranked choice and 3-try limit');

  // No extra scan. Reuse a sanitized image first seen during an explicit README read.
  await p.evaluate(()=>xgitReader.open('team/Atlas'));await p.waitForSelector('.xr-copy img');await p.click('.xr-close');
  await art(2).scrollIntoViewIfNeeded();await art(2).locator('.xci-layer[data-xci-source="README 配图"] img').waitFor();
  await show(2);await detail.getByText('README 配图 · 静态').waitFor();await shot('readme');await close();
  await redraw(2);
  await p.setViewportSize({width:1240,height:840});await p.evaluate(()=>scrollTo(0,0));await p.waitForSelector('body>aside:visible');
  await p.waitForSelector('#feed .art img');await frame();await shot('wide');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.setViewportSize({width:390,height:780});await p.waitForSelector('.xgc-card');
  await p.emulateMedia({reducedMotion:'reduce'});await play.waitFor();
  assert.equal(await p.locator('.art img[src^="data:image/gif"]').count(),0);
  await nav('设置');await p.getByText(/默认自动加载屏幕内的封面/).waitFor();await p.check('#coverManual');
  await p.getByText(/已开启省流，点按才加载封面/).waitFor();requests.length=0;await nav('发现');
  await play.waitFor();assert.deepEqual(requests,[]);await enter();
  await art(0).getByRole('button',{name:/加载原图/}).waitFor();assert.deepEqual(requests,[]);
  await art(0).locator('.xci-action').click();await play.waitFor();assert.deepEqual(requests,['demo']);
  assert.equal(await art(0).locator('img').count(),1);await nav('设置');await p.uncheck('#coverManual');
  await p.evaluate(()=>Object.defineProperty(navigator,'connection',{value:{saveData:true},configurable:true}));
  requests.length=0;await nav('发现');await play.waitFor();await art(1).getByRole('button',{name:/加载原图/}).waitFor();assert.deepEqual(requests,[]);
  await p.evaluate(()=>{const data=JSON.parse(localStorage.xgit);data.save=['openai/skills'];localStorage.xgit=JSON.stringify(data);sessionStorage.signed='yes';});
  requests.length=0;await enter();await art(0).locator('canvas').waitFor();await art(1).locator('canvas').waitFor();await shot('signed');
  assert(requests.includes('og:openai/skills'));assert(requests.every(n=>n.startsWith('og:') || ['opaque','screen.jpg'].includes(n)));
  assert.equal(await art(0).locator('img,button').count(),0);
  await nav('收藏');await art(0).locator('canvas').waitFor();await frame();requests.length=0;
  await show(0);await detail.getByText('GitHub 预览 · 静帧').waitFor();await close();
  assert.equal(await p.locator('#feed .art img,#feed .art button').count(),0);assert.deepEqual(requests,[]);
  await p.evaluate(()=>{sessionStorage.signed='';const d=JSON.parse(localStorage.xgit);d.save=[];localStorage.xgit=JSON.stringify(d);});
  await p.emulateMedia({reducedMotion:'no-preference'});
  hold=new Promise(resolve=>{release=resolve;});
  try {
    await Promise.all([p.waitForRequest(raw+'broken.png'),enter(1)]);
    await art(1).locator('[aria-busy="true"]').getByText('自动加载封面…').waitFor();await shot('loading');
    const old=await art(1).elementHandle();
    await p.evaluate(()=>window.dispatchEvent(new Event('resize')));
    await p.waitForFunction(node=>!node.isConnected,old);await frame();
    assert.equal(await p.evaluate(()=>window.pendingCover?.aborted),false);
    assert.deepEqual(requests,['broken.png']);
    assert.equal(await p.evaluate(()=>{
      window.dispatchEvent(new Event('xgit-account-changed'));
      return window.pendingCover?.aborted;
    }),true);
  } finally {release();}
  await frame();assert.deepEqual(requests,['broken.png']);assert.equal(await p.locator('.art .xci-layer').count(),0);
  await p.context().setOffline(true);await nav('收藏');await nav('发现');await art(1).waitFor();await frame();
  assert.deepEqual(requests,['broken.png']);assert.equal(await p.locator('.art .xci-image').count(),0);assert.deepEqual(bad,[]);
  console.log('PASS: README replaces public preview, wide/mobile, reduced motion, persisted and system saver, signed without raw, cached-only favorites, loading hint, account change abort, offline and no credentials');
},{width:390,init:()=>{
  Math.random=()=>0;
  const fetch=window.fetch.bind(window);
  window.fetch=(url,opts)=>{
    if (String(url).endsWith('/broken.png')) window.pendingCover=opts?.signal;
    return fetch(url,opts);
  };
  if(!sessionStorage.covers){localStorage.xgit=JSON.stringify({ack:1,reading:'original',save:[]});sessionStorage.covers='yes';}
  window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(id,op){
    const data=op==='current'?{login:sessionStorage.signed?'mock':''}:{items:[],total_count:0};
    queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:200,data}))));
  }};
},route:async(r,u)=>{
  const headers={'Access-Control-Allow-Origin':'*'},name=u.pathname.split('/').at(-1);
  if (['raw.githubusercontent.com','opengraph.githubassets.com','img.example.test'].includes(u.hostname) || name==='opaque') {
    const h=await r.request().allHeaders();if (h.authorization || h.cookie || h.referer || u.username || u.search)bad.push(name);
    if (u.hostname==='opengraph.githubassets.com') {
      if (u.pathname==='/1/test/core') return r.fulfill({contentType:'image/gif',body:samples.get('single.gif')});
      assert(rows.some(x=>u.pathname==='/1/'+x.id));requests.push('og:'+u.pathname.slice(3));
      return r.fulfill({contentType:'image/png',body:samples.get('workshop.png')});
    }
    requests.push(name);
    // No CORS headers: decoding a cross-origin still must not read the pixels back.
    if(name==='opaque')return r.fulfill({contentType:'image/gif',body:samples.get('demo')});
    if(name==='screen.jpg')return r.fulfill({contentType:'image/png',body:samples.get('workshop.png')});
    if(name==='README.md') return r.fulfill({headers,body:`# Guide\n\n![Screenshot](${raw}workshop.png)`});
    if(hold && name==='broken.png')await hold;
    const body=samples.get(name);
    if(body)return r.fulfill({headers,contentType:name==='workshop.png'?'image/png':'image/gif',body});
    return r.fulfill({headers,status:404,body:''});
  }
  return r.fulfill({headers,json:{items:[],total_count:0}});
}});
