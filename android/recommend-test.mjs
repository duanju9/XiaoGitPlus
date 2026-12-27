// Inspect the actual staged feed using a temporary profile, no Android account or live API.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
const asset=n=>readFileSync(`${process.argv[2]}/assets/${n}`,'utf8');
const repo='airwindows/airwindows';
async function test(personal){
  const dom=new JSDOM(asset('index.html'),{url:'https://appassets.androidplatform.net/index.html',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,queries=[],calls=[];
  try{
    w.Response=Response;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.IntersectionObserver=class {observe(){}disconnect(){}unobserve(){}};
    w.localStorage.xgit=JSON.stringify({ack:1,personal,save:[repo],reading:'original'});
    w.XGitBridge={has:()=>true,saved:()=>false,request(id,action,base,body){
      assert.equal(action,'chat');calls.push(JSON.parse(body));
      const result={choices:[{message:{content:'{"audio":6,"unrelated":6}'}}],usage:{total_tokens:22}};
      queueMicrotask(()=>w.xgitReply(id,200,Buffer.from(JSON.stringify(result)).toString('base64')));
    }};
    w.fetch=async url=>{
      if(url==='/data.json')return Response.json(JSON.parse(asset('data.json')));
      const u=new URL(url);assert.equal(u.pathname,'/search/repositories');
      queries.push(u.searchParams.get('q'));assert.equal(u.searchParams.get('per_page'),'24');
      return Response.json({items:Array.from({length:24},(_,i)=>({full_name:`owner/batch${queries.length}-${i}`,name:'tool',topics:['audio'],description:'Sound tools',language:'C',stargazers_count:9000-i}))});
    };
    w.eval(asset('icons.js'));
    const mobile=asset('mobile.js').split('import("./app.js")')[0].replace(/^import .*;$/m,'');
    const api=await w.eval(`(async()=>{${asset('github.js').replace('export async function','async function')}\n${mobile}\nreturn (async()=>{${asset('app.js')}\nreturn {state,record,profile,rank,more,seed,db,analyze,get busy(){return busy}};})();})()`);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(api.seed.length,24);assert.equal(api.state.interval,20);assert.equal(api.state.autoAI,false);
    assert.deepEqual([...api.state.weights],[80,40,35]);assert.equal(api.busy,false);
    assert.equal(queries[0],(personal?'topic:audio':'stars:>2000')+' archived:false');
    assert.equal(calls.length,0);
    if(!personal){assert.equal(api.profile().length,0);return;}
    assert.deepEqual([...api.profile()[0]],['audio',6]);
    await api.more(true);assert.equal(queries[1],'stars:>2000 archived:false');
    const x=api.db.get(repo);api.record('like',x);assert.equal(api.state.count,0);
    api.state.pins=['audio'];api.state.recording=true;api.state.autoAI=true;
    api.record('view',x);assert.equal(api.state.count,0);
    for(let i=0;i<19;i++)api.record('tag',null,'audio');
    assert.equal(calls.length,0);api.record('tag',null,'audio');
    await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,1);
    const prompt=calls[0].messages[1].content;assert.match(prompt,/"audio":\{"tag":20\}/);assert.ok(!prompt.includes(repo));
    assert.deepEqual(Object.keys(api.state.rules),['audio']);assert.equal(api.state.count,0);
    const candidates=[{id:'test/other',topics:['other'],stars:8500},{id:'test/plugin',topics:['audio'],stars:100}];
    assert.equal(api.rank(candidates)[0].id,'test/plugin');api.state.hide=['test/plugin'];assert.equal(api.rank(candidates).length,1);
    console.log('PASS: 24 curated cards, generic vs saved audio topic, alternating public search, local ranking, hiding, AI only at 20 interactions, no raw repo in summary');
  }finally{w.close();}
}
await test(false);await test(true);
