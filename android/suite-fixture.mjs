import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {touch,navigate} from './ui-nav.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
export const build=process.argv[2], origin='https://appassets.androidplatform.net';
export async function fixture(test,{init,route,width=360,stages=[build]}={}) {
  let current=0;
  const browser=await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
  try {
    const p=await browser.newPage({viewport:{width,height:780},locale:'zh-CN',isMobile:true,hasTouch:true});
    const errors=[], calls=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});p.setDefaultTimeout(8500);
    const csp=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
    await p.route('**/*', r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin && /^\/[\w.-]+$/.test(u.pathname)) {
        if(u.pathname==='/data.json')return r.fulfill({json:[{id:'test/core',title:'开源工具',lang:'Go',topics:['audio'],desc:'音乐管理',imgs:[],stars:3000}]});
        return r.fulfill({path:stages[current]+'/assets'+u.pathname,headers:{'Content-Security-Policy':csp}});
      }
      calls.push(u.href);
      if(route) return route(r,u);
      return r.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
    });
    await p.addInitScript(()=>{
      if(!sessionStorage.hasSeed && !localStorage.xgit) localStorage.xgit=JSON.stringify({ack:1,save:['test/core'],reading:'original',prompt:'not-for-export',syncBox:null});
      sessionStorage.hasSeed='yes';
      window.XGitBridge ??= {has:()=>false,saved:()=>false,clear:()=>{},github(id,op){
        if(!['current','logout'].includes(op))throw Error('unexpected account access');
        queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:200,data:{login:''}}))));
      }};
    });
    if(init) await p.addInitScript(init);
    await p.goto(origin+'/index.html');await p.waitForSelector('article');
    const click=selector=>touch(p,selector);
    const upgrade=async()=>{
      assert.ok(++current<stages.length);
      await p.reload();await p.waitForSelector('article');
    };
    await test({p,calls,click,upgrade,nav:name=>navigate(p,name)});
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
