// Exercise staged assets and live public GitHub HTML. Only localhost does translation.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const folder=process.argv[2],assets=folder+'/assets',base='https://appassets.androidplatform.net';
const local='http://127.0.0.1:5178',address='https://github.com/react/react';
const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(15000),redirect:'error'});assert.ok(r.ok,r.status);return r.text();};
const [html,md]=await Promise.all([get(address),get('https://raw.githubusercontent.com/react/react/HEAD/README.md')]);
let batches=0;
async function translate(texts){
  assert.ok(texts.length<=6&&texts.every(t=>t.length<=900));
  assert.doesNotMatch(texts.join(' '),/npm run demo|DO_NOT_TRANSLATE|Authorization|private-draft/);
  const r=await fetch(local+'/translate',{method:'POST',headers:{'Content-Type':'application/json',Origin:local},body:JSON.stringify({texts}),signal:AbortSignal.timeout(21500)});
  assert.ok(r.ok,'localhost '+r.status);batches++;return (await r.json()).translations;
}
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try{
  const page=await browser.newPage({viewport:{width:375,height:810},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(21000);
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===base&&/^\/[\w.-]+$/.test(u.pathname)){
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:'react/react',title:'React',desc:'框架',topics:[],imgs:[],stars:42}]});
      return route.fulfill({path:assets+u.pathname});
    }
    if(u.href===address)return route.fulfill({body:html,headers:{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none';script-src 'none';style-src 'unsafe-inline';base-uri 'none'"}});
    return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},json:{}});
  });
  await page.exposeFunction('localTranslate',translate);
  await page.addInitScript(({md,base})=>{
    if(location.origin!==base)return;
    localStorage.xgit=JSON.stringify({ack:1,reading:'both'});window.calls=0;
    const respond=(id,data)=>queueMicrotask(()=>xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(data))))));
    window.XGitBridge={readingMode:m=>window.mode=m,has:()=>false,saved:()=>false,github(id,act,payload){
      const {path,method}=JSON.parse(payload);let data={login:'test'};
      if(act==='api'){
        if(method!=='GET')throw Error('unexpected account write');
        if(path.endsWith('/readme'))data={type:'file',encoding:'base64',content:md,path:'README.md'};
        else if(path.endsWith('/issues/4'))data={number:4,user:{login:'reader'},body:'Run `npm run demo` to start the server.\n\n```sh\nDO_NOT_TRANSLATE\n```\n\n这是中文，不需要翻译。',title:'How to start the server',comments:1};
        else if(path.includes('/comments'))data=[{id:1,user:{login:'abc'},body:'Please follow the instructions above.'}];
        else if(path.includes('/releases'))data=[{name:'Latest version',tag_name:'v1',body:'This version includes several important bug fixes.'}];
        else if(path.startsWith('/user/starred/'))data=false;
        else data={full_name:'react/react',private:false,visibility:'public'};
      }
      respond(id,{status:200,data});
    },async request(id,act,unused,body){
      if(act!=='translate')throw Error('Unexpected bridge '+act);
      window.calls++;if(window.deny)return window.xgitReply(id,503,'');
      const {texts}=JSON.parse(body);respond(id,{translations:await window.localTranslate(texts)});
    }};
  },{md:Buffer.from(md).toString('base64'),base});
  const first=s=>page.locator(s).first(),click=s=>first(s).click(),switchTo=m=>click('.xr-language [data-reading='+m+']');
  await page.goto(base+'/index.html');await first('article').waitFor();
  await page.evaluate(()=>xgitReader.open('react/react'));
  await first('.xr-copy p .xbi-zh').waitFor();
  const sample=await first('.xr-copy p .xbi-zh').innerText();console.log('React app:',sample);assert.match(sample,/React.*(界面|用户|构建)/);
  assert.ok(await first('.xr-copy p .xbi-en').isVisible());
  await first('.xr-copy p .xbi-zh').evaluate(n=>{document.activeElement.blur();n.parentElement.scrollIntoView({block:'center'});});
  await page.screenshot({path:folder+'/bilingual.png'});
  await switchTo('zh');assert.ok(!await first('.xr-copy p .xbi-en').isVisible());assert.equal(await page.evaluate(()=>mode),'zh');
  await switchTo('original');assert.ok(!await first('.xr-copy p .xbi-zh').isVisible());assert.equal(await page.evaluate(()=>JSON.parse(localStorage.xgit).reading),'original');
  await page.evaluate(()=>{window.deny=true;xgitReader.navigate('https://github.com/react/react/issues/4')});
  await first('pre code').waitFor();await switchTo('both');await first('.xr-retry').waitFor();
  await page.evaluate(()=>window.deny=false);await click('.xr-retry');await first('.xr-translatable .xbi-zh').waitFor();
  assert.equal(await first('pre code').innerText().then(s=>s.trim()),'DO_NOT_TRANSLATE');
  assert.equal(await first('.xr-copy p code').innerText(),'npm run demo');
  await first('.xr-copy p .xbi-zh code').waitFor();
  assert.equal(await first('.xr-copy p .xbi-zh code').innerText(),'npm run demo');
  await page.evaluate(()=>xgitReader.navigate('https://github.com/react/react/releases'));await click('.xr-release summary');await first('.xr-release .xbi-zh').waitFor();
  await click('.xr-close');assert.deepEqual(errors,[]);
  await page.goto(address);await first('article.markdown-body').waitFor();assert.ok(!await page.evaluate(()=>!!window.XGitBridge));
  const script=readFileSync(assets+'/immersive.js','utf8');
  await page.evaluate(script);await page.evaluate(()=>{window.xgitImmersive.original('both');document.querySelector('article.markdown-body').scrollIntoView()});
  for(let i=0;i<5;i++){
    const {texts}=await page.evaluate(()=>window.xgitImmersive.pull());if(!texts.length)break;
    await page.evaluate(a=>window.xgitImmersive.accept(a),await translate(texts));
    if(await first('article.markdown-body p .xbi-zh').isVisible())break;
  }
  const z=await first('article.markdown-body p .xbi-zh').innerText();console.log('React original:',z);assert.match(z,/界面|用户|构建/);
  await page.evaluate(()=>xgitImmersive.original('original'));assert.ok(!await first('article.markdown-body .xbi-zh').isVisible());
  await page.evaluate(()=>xgitImmersive.original('zh'));assert.ok(!await first('article.markdown-body p .xbi-en').isVisible());
  assert.deepEqual(errors,[]);console.log('PASS: original page with scripts denied, reader modes, code blocks, retry, Issue, release, local batches:',batches);
}finally{await browser.close();}
