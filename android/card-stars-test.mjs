// node android/card-stars-test.mjs <offline Android stage>. No live account, model or network.
import assert from 'node:assert/strict';
import {fixture,build,origin} from './suite-fixture.mjs';

const rows=[
  {id:'kit/Paper',title:'整理一整年的阅读笔记，按主题和时间快速找到每一页',stars:1234567},
  {id:'kit/Zero',title:'Zero',stars:0},
  {id:'kit/Pending',title:'待核对的项目',stars:0,starsUnknown:true},
  {id:'kit/Missing',title:'没有返回统计的项目'},
].map(x=>({...x,desc:'一款可以离线使用的笔记工具',topics:[],imgs:[],branch:'main'}));
const home={'kit/Paper':'1,234,567','kit/Zero':'0','kit/Pending':'—','kit/Missing':'—'};
const saved={'kit/Paper':'1,234,567','kit/Zero':'0','old/OnlyId':'—'};
const remote={'one/ExampleKit':'98,765','two/ExampleKit':'0','three/ExampleKit':'—'};

function init(){
  Math.random=()=>0;
  localStorage.xgit=JSON.stringify({ack:1,reading:'original',save:['kit/Paper','kit/Zero','old/OnlyId']});
  const reply=(id,value)=>queueMicrotask(()=>xgitReply(id,200,btoa(typeof value==='string'?value:JSON.stringify(value))));
  let chat=0;
  window.XGitBridge={has:()=>true,saved:()=>false,clear:()=>{},
    github(id,op){
      if(op!=='current')throw Error('unexpected account action: '+op);
      reply(id,{status:200,data:{login:''}});
    },
    request(id,op){
      if(op==='trending')return reply(id,'<article class="Box-row"><h2><a href="/kit/Pending">Pending</a></h2>'+
        '<a href="/kit/Pending/stargazers">12,345</a><span>42 stars today</span></article>');
      if(op!=='chat')throw Error('unexpected bridge action: '+op);
      const content=chat++?'0|Notes\n1|Offline\n2|Print':'ExampleKit';
      reply(id,{choices:[{message:{content}}],usage:{total_tokens:1}});
    }};
}
function route(r,u){
  const headers={'Access-Control-Allow-Origin':'*'};
  if(u.pathname==='/search/repositories'){
    const items=u.searchParams.get('q').startsWith('ExampleKit ')?[
      {id:1,full_name:'one/ExampleKit',stargazers_count:98765},
      {id:2,full_name:'two/ExampleKit',stargazers_count:0},
      {id:3,full_name:'three/ExampleKit'},
    ]:[];
    return r.fulfill({headers,json:{items}});
  }
  if(u.href==='https://opengraph.githubassets.com/1/kit/Paper')return r.fulfill({headers,contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="white"/></svg>'});
  return r.fulfill({headers,status:404});
}

// A CSS-hidden total is still in textContent. Check the actual rendered digits,
// not just the existence of a tag or the dimensions of its parent article.
function inspect(cards){
  const luminance=color=>color.match(/[\d.]+/g).slice(0,3).reduce((sum,v,i)=>{
    const c=Number(v)/255;
    return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  },0);
  const contrast=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  const correctPaint=(paint,on)=>{
    const [r,g,b]=((on?paint.fill:paint.stroke).match(/\d+/g)||[]).map(Number);
    return on ? r>=230 && g>=160 && g<=235 && b<=110 : paint.fill==='none' && r<=b+10;
  };
  return Object.fromEntries(cards.map(card=>{
    const id=card.dataset.id, tag=card.querySelector(':scope > button.tag.row[data-act=ghStar]');
    if(!tag || card.querySelectorAll('.tag').length!==1)throw Error('missing or duplicate total: '+id);
    if(tag.dataset.star!=='unknown' || tag.hasAttribute('aria-pressed') || tag.matches('[role=img]'))throw Error('signed-out Star state: '+id);
    const icon=tag.querySelector(':scope > svg.lucide-star');
    if(!icon || tag.childElementCount!==1 || tag.lastChild.nodeType!==Node.TEXT_NODE)throw Error('expected only icon and count: '+id);
    tag.scrollIntoView({block:'center',behavior:'instant'});
    const range=document.createRange();range.selectNodeContents(tag.lastChild);
    const text=range.getBoundingClientRect(), box=tag.getBoundingClientRect(), outer=card.getBoundingClientRect();
    const inside=(a,b)=>a.width>0 && a.height>0 && a.left>=b.left-1 && a.right<=b.right+1 && a.top>=b.top-1 && a.bottom<=b.bottom+1;
    const star=icon.getBoundingClientRect();
    if(box.width<44 || box.height<44 || box.width>star.width+text.width+32)throw Error('tiny or stretched Star button: '+id);
    if(!inside(star,box) || !inside(text,box) || !inside(box,outer) || star.right>text.left ||
       text.left<0 || text.right>innerWidth || !tag.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))throw Error('hidden/clipped: '+id);
    if(!tag.contains(document.elementFromPoint(star.left+star.width/2,star.top+star.height/2)))throw Error('covered icon: '+id);
    for(const fraction of [.1,.5,.9])if(!tag.contains(document.elementFromPoint(text.left+text.width*fraction,text.top+text.height/2)))throw Error('covered: '+id);
    for(const other of card.querySelectorAll(':scope > :not(.tag),button:not(.tag)')){
      const b=other.getBoundingClientRect();
      if(b.width && b.height && b.left<box.right && b.right>box.left && b.top<box.bottom && b.bottom>box.top)throw Error('overlap: '+id+' '+other.className);
    }
    let bg=tag;
    while(bg && getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
    const style=getComputedStyle(tag), color=style.color, paper=bg?luminance(getComputedStyle(bg).backgroundColor):1;
    if(parseFloat(style.fontSize)<13 || contrast(luminance(color),paper)<4.5)throw Error('small or low contrast: '+id);
    const value=tag.innerText.trim(), label='GitHub Stars：'+(value==='—'?'未知':value);
    if(tag.textContent.trim()!==value || ![tag.title,tag.getAttribute('aria-label')].every(s=>s?.startsWith(label) && s.slice(label.length).trim()))throw Error('missing total or accessible state: '+id);

    // Exercise the real CSS in each layout without invoking any GitHub action.
    const paint=getComputedStyle(icon.querySelector('path,polygon') || icon), unknown=paint.stroke;
    try {
      for(const state of ['unknown','off','on','checking','off']){
        tag.dataset.star=state;
        if(paint.stroke==='none' || contrast(luminance(paint.stroke),paper)<3)throw Error('faint Star outline: '+id+' '+state);
        if(!correctPaint(paint,state==='on'))throw Error('wrong Star paint: '+[id,state,paint.fill,paint.stroke].join(' '));
        if(state==='off' && paint.stroke===unknown)throw Error('unknown looks verified: '+id);
        if(style.color!==color || range.getBoundingClientRect().left!==text.left)throw Error('count changed with Star state: '+id);
        if(state==='checking'){
          const ring=getComputedStyle(tag,'::before');
          if(ring.content==='none' || (matchMedia('(prefers-reduced-motion: reduce)').matches && ring.animationName!=='none'))throw Error('missing or moving reduced-motion indicator: '+id);
        }
      }
    } finally { tag.dataset.star='unknown'; }
    return [id,value];
  }));
}

await fixture(async({p,nav,click,calls})=>{
  await p.route(origin+'/data.json',r=>r.fulfill({json:rows}));
  await p.reload();
  const check=async(page,expected)=>{
    const cards=p.locator(`body[data-xg-page="${page}"] #feed article`);
    await cards.first().waitFor();
    assert.deepEqual(await cards.evaluateAll(inspect),expected,page);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 && !document.querySelector('dialog[open]')),page);
  };
  const layout=async(mode,width)=>{
    await nav('设置');await p.setViewportSize({width,height:780});
    await click(`[data-xga-layout=${mode}]`);await nav('发现');
    await p.waitForSelector(`html[data-xg-layout=${mode}] #feed article`);
  };
  const paper='#feed article[data-id="kit/Paper"]';
  await p.waitForSelector(paper+' canvas.xci-image');
  await p.waitForSelector('#feed article[data-id="kit/Zero"] .xgc-poster');
  assert.equal(await p.locator('#feed .col').count(),2);
  await p.screenshot({path:build+'/card-stars-home.png'});
  await check('发现',home);
  await p.keyboard.press('Tab');
  const star=p.locator(paper+' > .tag');
  await star.focus();
  assert.ok(await star.evaluate(b=>b.tabIndex===0 && b.matches(':focus-visible') && parseFloat(getComputedStyle(b).outlineWidth)>=2),'keyboard Star focus');
  await click(paper+' [data-xgc=actions]');
  assert.match(await p.innerText('#xgcSheet'),/GitHub Star · 1,234,567/);
  await click('#xgcSheet [data-xgc=close]');

  await click('[data-xgc=search]');await p.fill('#query','ExampleKit');await p.press('#query','Enter');
  await p.waitForSelector('.xgc-result .xgf-why');await check('搜索',remote);
  assert.equal(await p.locator('#feed .cover:visible').count(),0);
  await p.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await p.waitForSelector('html[data-xg-theme=dark]');
  await layout('compact',360);await check('发现',home);
  await nav('AI 探索');await p.fill('#ask','笔记工具');await click('[data-act=explore]');await check('AI 探索',remote);
  await nav('收藏');await check('收藏',saved);
  await click('[data-fav=batch]');await click('[data-fav-check]');
  assert.equal(await p.locator('[data-fav-check]:checked').count(),1);
  await click('[data-fav=batch]');await check('收藏',saved);

  await layout('list',320);
  await p.locator(paper+' .dots').focus();await check('发现',home);
  await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:build+'/card-stars-list.png'});
  await nav('收藏');await check('收藏',saved);
  await layout('normal',1024);await check('发现',home);
  await layout('normal',360);await nav('热榜');await check('热榜',{'kit/Pending':'12,345'});
  assert.match(await p.innerText('.trend-gain'),/今日 \+42 Star/);
  assert.deepEqual(calls.filter(u=>u.startsWith('https://api.github.com/repos/')),[],'no per-card repository reads');
  console.log('PASS card Stars: signed-out outline, simulated off/on/checking, keyboard, reduced motion, home, search, AI, favorites/batch, Trending vs gain, exact/zero/unknown, image/fallback, two columns, compact, list, desktop and dark');
},{init,route,width:360});
