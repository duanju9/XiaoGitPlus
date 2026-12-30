// Offline WebView integration. Real packaged vocabulary and curated index, fake
// GitHub pages and model. No test account, API key or third-party calls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture,build,origin} from './suite-fixture.mjs';
const targets=['flyhero/antumi','imhuso/mira','stablyai/orca'];
const packaged=JSON.parse(readFileSync(build+'/assets/data.json','utf8'));
const workbenches=packaged.filter(x=>targets.includes(x.id));
assert.equal(workbenches.length,3);
const seen=[], headers={'Access-Control-Allow-Origin':'*'};
const project=(full_name,id,description='',stargazers_count=5)=>({full_name,id,description,stargazers_count,
  private:false,visibility:'public',topics:[],language:'TypeScript',default_branch:'main'});
const hot=project('famous/mirage',87,'Rendering library',900000);
const result=project('niche/ZephyrKit',81,'Coding agents workspaces in parallel',1);
const main=workbenches.find(x=>x.id==='flyhero/antumi');
const antumi=project(main.id,main.repoId,main.desc,2333);
const many=Array.from({length:24},(_,i)=>project(`famous/library${i}`,100+i,'Popular unrelated project',100000-i));
let hold,release;
function init(){
  localStorage.xgit=JSON.stringify({ack:1,reading:'original',personal:false,recording:false,budget:100000,
    hide:['muted/hidden'],comments:{'imhuso/mira':['secret-comment']},
    extra:{'mine/local':{id:'mine/local',title:'unshared-title',desc:'private-memo',topics:[],imgs:[],stars:2}}});
  localStorage['xgit.finder.v1']=JSON.stringify({v:1,aliases:[{id:'imhuso/mira',name:'仅限本机称呼'}]});
  window.modelLog=[];window.idea='different words';window.selection='0|模型只选一项';window.enabled=true;
  const reply=(id,o)=>queueMicrotask(()=>xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(o))))));
  window.XGitBridge={has:()=>window.enabled,saved:()=>false,clear:()=>{},github(id,op){
    if(op!=='current')throw Error('unexpected account op '+op);
    reply(id,{status:200,data:{login:''}});
  },request(id,op,base,body){
    if(op!=='chat')throw Error('unexpected native request '+op);
    const input=JSON.parse(body);modelLog.push(input);
    const content=input.messages.at(-1).content.includes('候选：')?selection:idea;
    reply(id,{choices:[{message:{content},finish_reason:'stop'}],usage:{total_tokens:9}});
  }};
}
async function route(r,u){
  if(u.pathname!=='/search/repositories')return r.fulfill({headers,status:404});
  const term=u.searchParams.get('q').replace(/ archived:false$/,'');
  if(term==='stars:>2000')return r.fulfill({headers,json:{items:[]}});
  const page=Number(u.searchParams.get('page'));
  seen.push([term,page,u.searchParams.get('sort'),u.searchParams.get('per_page')]);
  let items=[];
  switch(term.toLowerCase()){
    case 'mira': items=[hot,project('other/Mira',99,'A game',800000),project('muted/Hidden',95,'SECRET-HIDDEN'),
      {...project('bad/Mira',94,'SECRET-PRIVATE'),private:true}];break;
    case 'antumi':case 'antumi in:name':items=[project('hot/antumix',83,'tool',999999),antumi];break;
    case 'orca':case 'orca in:name':items=[project('another/orca',84,'whale')];break;
    case 'zephyrkit':items=[project('hot/ZephyrKitPlus',75,'hot',990000)];break;
    case 'zephyrkit in:name':items=[result,{...result,full_name:'NICHE/zephyrkit'},
      {...result,full_name:'other/renamed'},project('extra/four',76,'kit')];break;
    case 'coding agents workspace':items=[project('others/workbench',86,'A desktop workspace for coding agents')];break;
    case 'multi-agent':items=page===1?many:[project('pg/Second',201,'multi-agent framework')];break;
    case 'offline notes':items=[project('useful/Cabinet',78,'Store notes offline')];break;
    case 'quotalimited':case 'partial in:name':return r.fulfill({headers,status:429,json:{}});
    case 'partial':items=[project('kept/PartialKit',79)];break;
    case 'laggard in:name':hold();await new Promise(resolve=>{release=resolve;});items=[project('late/Laggard',77)];break;
  }
  return r.fulfill({headers,json:{items}});
}
await fixture(async({p,click,nav,calls})=>{
  await p.route(origin+'/data.json',r=>r.fulfill({json:workbenches}));
  await p.reload();await p.waitForSelector('#feed article[data-id="imhuso/mira"]');
  const ids=()=>p.locator('#feed article').evaluateAll(xs=>xs.map(x=>x.dataset.id));
  const hasAll=async()=>{const set=await ids();for(const id of targets)assert.ok(set.includes(id),`${id} absent: ${set}`);};
  const submit=async text=>{
    if(!await p.locator('#query').isVisible())await click('[data-xgc=search]');
    await p.fill('#query',text);await p.press('#query','Enter');
  };
  const query=async text=>{
    const before=seen.length;
    await submit(text);
    await p.waitForFunction(()=>document.querySelector('.xgf-head')&&!document.querySelector('.xgf-head [disabled]'));
    assert.ok(seen.length-before<=3,'unbounded expansion');
    return seen.slice(before).map(([q])=>q);
  };
  assert.deepEqual(await query('Mira'),['Mira','mira user:imhuso']);assert.equal((await ids())[0],'imhuso/mira');
  assert.match(await p.innerText('.xgf-why'),/内置项目|本机/);
  assert.match(await p.locator('.xgf-why').first().innerText(),/同名 2 个/);
  assert.ok(!(await ids()).some(id=>/bad|muted/.test(id)));
  await query('Antumi');assert.equal((await ids())[0],'flyhero/antumi');
  assert.equal(await p.innerText('article[data-id="flyhero/antumi"] > .tag'),'2,333');
  assert.doesNotMatch(await p.innerText('article[data-id="flyhero/antumi"]'),/星数快照/);
  assert.deepEqual(await query('ZephyrKit'),['ZephyrKit','ZephyrKit in:name']);
  assert.equal((await ids())[0],result.full_name);assert.equal(new Set((await ids()).map(id=>id.toLowerCase())).size,3);
  assert.deepEqual(await query('帮我找一个能离线用的笔记工具'),['帮我找一个能离线用的笔记工具','offline notes','notes']);
  assert.ok((await ids()).includes('useful/Cabinet'));
  await query('多智能体协作工作台');await hasAll();assert.ok((await ids()).includes('others/workbench'));
  assert.equal(await p.locator('#end [data-act=more]').count(),0,'supplemental size must not decide pagination');
  await query('multi-agent collaboration');await hasAll();
  await query('Orca 不如 Mira，Mira 不如 Antumi');await hasAll();
  await query('orca mira antumi');await hasAll();
  await query('Mira 多智能体协作');assert.equal((await ids())[0],'imhuso/mira');
  await p.screenshot({path:build+'/smart-search.png'});
  assert.deepEqual(await query('QuotaLimited'),['QuotaLimited']);assert.match(await p.innerText('.xgf-head'),/额度/);
  await query('Partial');assert.ok((await ids()).includes('kept/PartialKit'));assert.match(await p.innerText('.xgf-head'),/补充搜索未完成/);
  const waiting=new Promise(resolve=>{hold=resolve;});await submit('Laggard');await waiting;
  await query('Mira');release();assert.ok(!(await ids()).includes('late/Laggard'));
  const before=seen.length;await query('仅限本机称呼');assert.equal(seen.length,before);assert.deepEqual(await ids(),['imhuso/mira']);
  await click('[data-xgc=back]');await click('[data-act=assistant]');
  const panel=p.locator('#xgit-assistant'),find=async q=>{await panel.getByLabel('本机找项目').fill(q);await click('[data-assist=find]');};
  await find('帮我找多智能体协作项目');
  for(const id of targets)assert.ok((await panel.innerText()).includes(id));
  assert.match(await panel.innerText(),/GitHub Stars：2,333/);
  assert.equal(await panel.getByLabel('联网搜索词').inputValue(),'multi-agent');
  await find('orca 不如 Mira，Mira 不如 antumi');for(const id of targets)assert.ok((await panel.innerText()).includes(id));
  await find('不要多智能体协作');assert.match(await panel.innerText(),/否定条件/);
  await find('随手记的临时名字');assert.equal(await panel.getByLabel('联网搜索词').inputValue(),'');
  assert.equal(seen.length,before);assert.equal(await p.evaluate(()=>modelLog.length),0);
  await click('[data-assist=close]');await nav('AI 探索');
  const explore=async text=>{
    const n=seen.length,m=await p.evaluate(()=>modelLog.length);
    await p.fill('#ask',text);await click('[data-act=explore]');
    await p.waitForFunction(()=>document.querySelector('[data-act=explore]:enabled'));
    assert.ok(seen.length-n<=3 && (await p.evaluate(()=>modelLog.length))-m<=2);
  };
  await explore('对比 Orca、Mira 和 Antumi 的多智能体协作');await hasAll();
  assert.match(await p.innerText('#result'),/点名项目/);
  await explore('帮我查 ZephyrKit');assert.ok((await ids()).includes(result.full_name));
  await p.evaluate(()=>{window.selection='99|无效序号';window.idea='broad topic';});
  await explore('找多智能体协作工作台');await hasAll();assert.match(await p.innerText('#result'),/本地相关度/);
  const count=await p.evaluate(()=>modelLog.length);
  await p.evaluate(()=>{scrollTo(0,document.body.scrollHeight);window.dispatchEvent(new Event('scroll'));});
  assert.equal(await p.evaluate(()=>modelLog.length),count,'scroll must not trigger a paid request');
  await click('[data-act=more]');await p.waitForSelector('article[data-id="pg/Second"]');
  assert.equal(seen.at(-1)[1],2);
  await explore('多 Agent 工作台');await hasAll();assert.ok(!(await ids()).includes('pg/Second'));
  await explore('多智能体协作工作台\n'+'能分工审查与测试。'.repeat(36));await hasAll();
  assert.ok(seen.every(([q])=>!q.includes('分工审查')));
  const logs=await p.evaluate(()=>modelLog);
  assert.ok(logs.every(c=>c.max_tokens===600));
  assert.doesNotMatch(JSON.stringify(logs),/private-memo|secret-comment|SECRET-PRIVATE|SECRET-HIDDEN|unshared-title|仅限本机称呼|imhuso\/mira/);
  const boundary=seen.length;
  await p.evaluate(()=>{window.enabled=false;});await explore('Mira');
  assert.deepEqual(await ids(),['imhuso/mira']);assert.match(await p.innerText('#result'),/内置匹配/);
  await p.evaluate(()=>{window.enabled=true;});await p.fill('#ask','仅限本机称呼');await click('[data-act=explore]');
  await p.waitForSelector('.xgf-head');assert.equal(await p.evaluate(()=>modelLog.length),logs.length);
  assert.equal(seen.length,boundary);
  assert.ok(seen.every(([,page,sort,n])=>!sort && n==='24' && page>=1 && page<=2));
  assert.ok(calls.every(u=>!/(?:仅限本机称呼|secret-comment|private-memo|unshared-title|SECRET-)/.test(decodeURIComponent(u))));
  console.log('PASS: project names, multilingual search, homonyms, new low-star repository, dedup, partial quota, stale request, assistant privacy, AI shortlist/selection, pagination and no scroll billing');
},{init,route,width:360});
