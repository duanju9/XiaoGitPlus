// Keep the packaged seed cards unmodified. Simulate only the Android account
// and the API responses. The generic fixture normally substitutes a tiny feed.
import {fixture,build,origin} from './suite-fixture.mjs';
import assert from 'node:assert/strict';
const id='openai/skills', root='/repos/'+id;
const init=()=>{
  localStorage.xgit=JSON.stringify({ack:1,save:[],reading:'original',personal:false,recording:false});
  const repo='openai/skills', base='/repos/'+repo;
  window.reads=[];window.missed=[];window.partial=true;
  const reply=(action,v)=>{
    const ok=data=>({status:200,data,remaining:3600});
    if(action==='current')return ok({login:'demo-reader',saved:true});
    if(action==='logout')return ok({login:''});
    if(action==='api'&&v.as==='demo-reader'&&v.method==='GET'&&v.path==='/user/starred?per_page=20&page=1')return ok([]);
    if(action!=='publicGet'||v.as!=='demo-reader'||typeof v.raw!=='boolean'||Object.keys(v).sort().join()!=='as,path,raw'){
      missed.push([action,v.path]);return {status:403};
    }
    if(v.path.startsWith('/search/repositories?'))return ok({items:[],total_count:0});
    reads.push(v.path);
    if(v.path===base)return ok({id:17,full_name:repo,private:false,visibility:'public',description:'Skill collection for Codex.'});
    if(v.path===base+'/readme')return ok({type:'file',encoding:'base64',content:btoa('# Skills\n')});
    if(v.path===base+'/releases?per_page=30')return ok([]);
    if(v.path===base+'/git/trees/HEAD?recursive=1'){
      const item=key=>({path:`skills/${key}/SKILL.md`,type:'blob',mode:'100644',size:45});
      return ok({truncated:partial,tree:partial?[item('one')]:[item('one'),item('two')]});
    }
    missed.push(v.path);return {status:404};
  };
  window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(i,action,body){
    const data=reply(action,JSON.parse(body));queueMicrotask(()=>xgitReply(i,200,btoa(JSON.stringify(data))));
  },request(i,action){missed.push(action);xgitReply(i,403,'');}};
};
await fixture(async({p,calls,click})=>{
  await p.route(origin+'/data.json',r=>r.fulfill({path:build+'/assets/data.json'}));
  await p.reload();await p.waitForSelector('#feed article');
  const shot=name=>p.screenshot({path:build+'/skill-'+name+'.png'});
  const rail=v=>click(`button[data-xgc=kind][data-kind="${v}"]`);
  const list=()=>p.locator('#feed article').evaluateAll(els=>els.map(x=>x.dataset.id).sort());
  const reads=()=>p.evaluate(()=>reads.splice(0));
  const badge=repo=>p.locator(`#feed article[data-id="${repo}"] .xgv-chips`);
  const fit=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const skills=['anthropics/skills','openai/skills','vercel-labs/agent-skills'];
  await rail('Skill');assert.deepEqual(await list(),skills);
  assert.match(await badge(id).innerText(),/Skill 合集[\s\S]*Codex/);
  await fit();await shot('bundled');
  await click('#atlasBar [data-atlas=expand-results]');
  const preview=p.locator('#horizonSearch[open]');
  assert.match(await preview.innerText(),/AI 形态：Skill/);assert.match(await preview.innerText(),/尚未联网/);
  await preview.locator('[data-horizon=close]').click();assert.deepEqual(await list(),skills);
  await rail('给 Agent 用');assert.deepEqual(await list(),[...skills,'vercel-labs/agent-browser','github/github-mcp-server'].sort());
  await fit();await shot('consumer');
  await rail('AI Agent');assert.deepEqual(await list(),['openai/codex']);
  await rail('MCP 服务');assert.deepEqual(await list(),['github/github-mcp-server']);
  await rail('Skill');await badge(id).click();
  const portrait=p.locator('#atlasPortrait');
  const act=v=>click(`#atlasPortrait [data-atlas=${v}]`);
  const mark=portrait.locator('[data-atlas=include-tree]');
  const row=portrait.locator('[data-atlas=skill-tree]');
  const dimension=()=>portrait.locator('[data-dimension=form] summary span').innerText();
  await act('sources');assert.equal(await mark.isChecked(),false);
  assert.deepEqual(await reads(),[]);assert.match(await portrait.innerText(),/4 次资料请求/);
  const plain=[root,root+'/readme',root+'/releases?per_page=30'];
  const checked=[...plain.slice(0,2),root+'/git/trees/HEAD?recursive=1',plain[2]];
  await act('probe');await portrait.locator('[data-atlas=recheck]').waitFor();
  assert.deepEqual(await reads(),plain);assert.equal(await row.count(),0);
  await mark.check();await act('probe');assert.match(await row.innerText(),/至少 1 份/);
  assert.equal(await mark.isChecked(),false);assert.deepEqual(await reads(),checked);
  await act('overview');assert.equal(await dimension(),'Skill');
  await act('sources');await p.evaluate(()=>window.partial=false);await mark.check();await act('probe');
  assert.match(await row.innerText(),/2 份/);assert.deepEqual(await reads(),checked);
  await act('overview');assert.equal(await dimension(),'Skill 合集');await act('close');
  await p.setViewportSize({width:360,height:780});await click('[data-act=assistant]');
  const assistant=p.locator('#xgit-assistant');
  for (const [q,ok,no] of [['给 Codex 用的技能合集',id,'openai/codex'],['开发 Agent 的框架','openai/openai-agents-python',id],
    ['Skill 索引','travisvn/awesome-claude-skills',id],['给 Agent 用的','vercel-labs/agent-browser','openai/openai-agents-python']]){
    await assistant.getByLabel('本机找项目').fill(q);await click('#xgit-assistant [data-assist=find]');
    const text=await assistant.innerText();assert.ok(text.includes(ok)&&!text.includes(no),text);
    await fit();if(ok===id)await shot('assistant');
  }
  assert.deepEqual(await reads(),[]);assert.deepEqual(await p.evaluate(()=>missed),[]);
  assert.deepEqual(calls.filter(u=>u.startsWith('https://api.github.com/')),[]);
  console.log('PASS: bundled Skill/Agent rail, checked tree via signed bridge, opt-in per request, truncated vs complete count, real local assistant on 360/390');
},{init,width:390});
