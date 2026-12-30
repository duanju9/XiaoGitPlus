// Staged app on a mobile viewport, mock account and model, public data via a strict allowlist.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
assert.ok(process.argv.includes('--live'),'Optional external fixtures require --live');
const dir=process.argv[2]+'/assets',origin='https://appassets.androidplatform.net';
const project='ZitaoTech/Hackberry-Pi_Zero';
const root='https://raw.githubusercontent.com/'+project+'/HEAD/';
const network=async url=>{
  const res=await fetch(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
  assert.ok(res.ok,`${url}: ${res.status}`);return res.text();
};
const md=await network(root+'README.mdx');
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try{
  const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(11000);
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===origin&&/^\/[\w.-]+$/.test(u.pathname)){
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:'test/local',title:'local',stars:4,imgs:[],desc:'本地项目',topics:[]}]});
      return route.fulfill({path:dir+u.pathname});
    }
    if(u.href.startsWith(root))errors.push('unexpected guest raw fetch');
    return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},json:{message:'quota exhausted'}});
  });
  await page.exposeFunction('signedGuide',path=>{
    assert.match(path,/^(?:Screen|I2C-Port|Keyboard|Schematic)\/README\.md$/);return network(root+path);
  });
  await page.addInitScript(({md,project})=>{
    localStorage.xgit=JSON.stringify({ack:1,save:['test/local'],reading:'original'});
    const reply=(id,obj)=>queueMicrotask(()=>window.xgitReply(id,200,btoa(unescape(encodeURIComponent(typeof obj==='string'?obj:JSON.stringify(obj))))));
    window.paths=[];window.questions=[];
    window.XGitBridge={has:()=>true,saved:()=>true,async github(id,act,payload){
      const {path,method,as,raw}=JSON.parse(payload);let data;
      if(act==='current')data={login:'demo',saved:true};
      else if(as!=='demo' || (act!=='publicGet' && (act!=='api'||method!=='GET')))throw Error('unexpected account action');
      else {
        window.paths.push(path);
        const meta={full_name:project,description:'硬件测试',private:false,visibility:'public'};
        if(path.startsWith('/search/repositories?')){
          const q=new URL('https://api.github.com'+path).searchParams.get('q');
          const days=[1,7,30].find(n=>q.startsWith('pushed:>='+new Date(Date.now()-n*86400000).toISOString().slice(0,10)));
          data={items:days?[{full_name:'team/'+({1:'daily',7:'weekly',30:'monthly'})[days],stargazers_count:7,private:false}]:[]};
        }else if(raw && path.startsWith('/repos/'+project+'/contents/') && path.endsWith('?ref=HEAD'))data=await signedGuide(path.split('/contents/')[1].split('?')[0]);
        else if(path.startsWith('/user/starred?'))data=[{full_name:'team/private',private:true},meta];
        else if(path==='/repos/'+project)data=meta;
        else if(path.endsWith('/readme'))data={type:'file',encoding:'base64',content:md,path:'README.mdx'};
        else if(path.endsWith('/git/trees/HEAD?recursive=1'))data={tree:['Screen','I2C-Port','Keyboard','Schematic'].map(s=>({path:s+'/README.md',type:'blob'}))};
        else if(path==='/user/starred/'+project)return reply(id,{status:204,data:true});
        else throw Error('unexpected path: '+path);
      }
      reply(id,{status:200,data});
    },request(id,act,period,body){
      if(act==='chat'){window.questions.push(JSON.parse(body).messages);return reply(id,{choices:[{message:{content:'模拟回答 [1]'}}],usage:{total_tokens:1}});}
      throw Error('Unexpected request '+act);
    }};
  },{md:Buffer.from(md).toString('base64'),project});
  const loc=s=>page.locator(s),click=s=>loc(s).first().click(),text=s=>loc(s).first().textContent();
  await page.goto(origin+'/index.html');
  await click('aside [data-nav="收藏"]');await click('[data-act=savedAsk]');await click('[data-add-repo="test/local"]');
  await click('[data-library=stars]');await click(`[data-add-repo="${project}"]`);
  assert.doesNotMatch(await text('#labLibrary'),/team\/private/);
  await click('[data-library=hot]');await click('.library-list button');assert.equal(await loc('#labItems button').count(),3);
  assert.equal(await page.evaluate(()=>questions.length),0);await click('#labClose');
  await click('#top [data-act=ghHome]');await click('.xr-star-item .xr-ask');
  assert.match(await text('#labItems'),/Hackberry-Pi_Zero/);
  await loc('#labInput').fill('核心架构是什么？');await click('#labCheck');await loc('#labEvidence summary').waitFor();
  console.log(await text('#labEvidence summary'));assert.match(await text('#labEvidence'),/GitHub 官方 API/);
  assert.equal(await page.evaluate(()=>questions.length),0);await click('#labSend');await loc('.lab-answer').waitFor();
  const messages=await page.evaluate(()=>questions[0]);assert.match(messages[1].content,/Raspberry Pi/i);assert.match(messages[1].content,/GPIO10/);
  assert.doesNotMatch(JSON.stringify(messages),/team\/private|test\/local|Authorization|\/user\/starred|access_token/);
  await click('.lab-refs a');await loc('.xr-copy').waitFor();assert.match(await text('.xr-copy'),/handheld Linux terminal/i);
  await page.evaluate(()=>xgitBack());await loc('.lab-answer').waitFor();await page.evaluate(()=>xgitBack());await loc('.xr-star-item').waitFor();
  await click('.xr-compare');assert.equal(await loc('#labItems button').count(),3);await click('#labClose');await click('.xr-close');
  await click('aside [data-nav="热榜"]');await loc('.trend-gain').first().waitFor();assert.match(await text('.trend-source'),/官方 API.*总 Star/);
  const first=await loc('article').first().getAttribute('data-id');await click('article [data-act=labAsk]');assert.ok((await text('#labItems')).includes(first));await click('#labClose');
  for(const period of ['weekly','monthly']){await click(`[data-trend=${period}]`);await loc(`[data-id="team/${period}"]`).waitFor();assert.match(await text('.trend-source'),/官方 API.*总 Star/);}
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>questions.length),1);
  console.log('PASS 360px: local + Star + trending → comparison, Star → hardware Q&A → README → back, official API preferred, private excluded, rank switching');
}finally{await browser.close();}
