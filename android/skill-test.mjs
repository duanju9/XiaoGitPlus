// Public repository fixtures only. Never import skills, run tools, or make a live request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

globalThis.window=new EventTarget();
globalThis.document=Object.assign(new EventTarget(),{hidden:false});
for (const name of ['atlas','lens','probe','enrich','knowledge','assistant']) await import(`../public/${name}.js`);
const {infer,defs}=window.xgitAtlas;
const describe=(desc, proof)=>infer(typeof desc==='string'?{desc}:desc,proof);
const forms=(...args)=>describe(...args).tags.form;
const examples=JSON.parse(readFileSync('public/data.json','utf8'));
const get=id=>examples.find(x=>x.id===id);
const local=new Map();
const storage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
const lens=window.xgitLens.create({storage});
function search(q){
  const conditions=window.xgitAssistant.intent(q,window.xgitKnowledge.search,defs), filters={};
  assert.ok(conditions?.length>0,q);
  for (const {key,value} of conditions) {
    assert.ok(defs[key],`${q}: stray ${key}/${value}`);
    (filters[key]??=[]).push(value);
  }
  return examples.filter(card=>lens.matches(card,filters)).map(c=>c.id).sort();
}
assert.deepEqual(search('Claude Code 的 Skills'),['anthropics/skills']);
assert.deepEqual(search('给 Codex 用的技能合集'),['openai/skills']);
assert.deepEqual(search('Skill 索引'),['travisvn/awesome-claude-skills']);
assert.deepEqual(search('给agent用的'),['anthropics/skills','github/github-mcp-server','openai/skills','vercel-labs/agent-browser','vercel-labs/agent-skills']);
assert.deepEqual(search('开发 Agent 的框架'),['openai/openai-agents-python']);
assert.deepEqual(search('Agent 本体'),['openai/codex']);
for(const id of ['stablyai/orca','imhuso/mira','flyhero/antumi']){
  const {tags}=describe(get(id));
  assert.ok(tags.agent.includes('运行与管理'),id+' must be an agent workbench');
  assert.ok(!tags.agent.includes('Agent 本体'),id+' is not a single agent');
}
assert.deepEqual(search('MCP server'),['github/github-mcp-server']);
assert.equal(get('openai/skills').starsUnknown,true);

const controls=['语言学习、求职经验和沟通技能','A game with skill trees and more than 20 skills','Alexa skills for voice games',
  'Life skills, job skills and soft skills for beginners','Workflows for GitHub Actions','A plugin that supports MCP servers',
  'A terminal-based app built with Claude Code','用 Claude Code 写的浏览器插件','Agent-based physics simulation',
  'A browser user-agent tool','Real estate agent tools','ssh-agent helper','Cursor positioning for text editors',
  'An online course for travel agents','This is not an Agent Skill','Not a Claude Code skill','No MCP server',
  'Plans for Agent Skills coming soon','Claude Code skills are not supported','不提供 Agent Skills','不支持 MCP 服务端',
  'See AGENTS.md for contributing','Mentioned at https://example.org/agent-skills/skills/admin/SKILL.md',
  'A note app using an agent framework','A web app for managing game skills'];
for (const desc of controls){
  const {tags}=describe(desc);
  for(const k of ['form','agent','client'])assert.deepEqual(tags[k],[],`${desc} -> ${k}: ${tags[k]}`);
}
for(const d of ['AGENTS.md','CLAUDE.md templates','GEMINI.md','copilot-instructions.md','.cursorrules'])
  assert.ok(forms(d).includes('指令规则'),d);
assert.deepEqual(forms('AI workflows'),['工作流']);
assert.deepEqual(forms('提示语模板'),['提示词']);
assert.deepEqual(forms('给 Agent 用的提示词'),['提示词']);
assert.deepEqual(describe('给 Agent 用的提示词模板').tags.kind,['提示词与规则']);
assert.deepEqual(forms('Agent Skill'),['Skill','单项 Skill']);
assert.deepEqual(forms('A tool to install skills for Claude Code'),['Skill 管理']);
assert.deepEqual(forms('Skill manager for Codex'),['Skill 管理']);
assert.deepEqual(forms('用于构建 AI Agent 的开发框架'),['框架与 SDK']);
assert.deepEqual(forms('给 Agent 用的技能生成器'),['Skill 管理']);
assert.deepEqual(describe('Agent Skills 规范').tags.kind,['知识教程']);
assert.deepEqual(describe('An MCP server with a set of Agent Skills').tags.kind,['MCP 服务']);
assert.deepEqual(forms('MCP server manager'),[]);
assert.deepEqual(forms('An SDK for MCP servers and clients'),['MCP SDK']);
assert.deepEqual(forms('A collection of subagents for Claude Code'),['子代理']);
assert.deepEqual(forms('A set of hooks for Claude Code'),['Hooks']);
assert.deepEqual(forms({topics:['agent-skills'],desc:'Supports Agent Skills but does not ship any.'}),[]);
assert.deepEqual(forms({id:'demo/notifier',topics:['skill','skills','agent']}),[]);
assert.deepEqual(forms({id:'demo/agent-skills',desc:'We do not provide Agent Skills.'}),[]);
assert.deepEqual(forms({id:'demo/awesome-claude-skills'}),['Skill 索引']);
assert.deepEqual(forms({id:'demo/skillkit',topics:['claude-code-skill']}),['Skill']);
assert.deepEqual(forms({id:'demo/blank'},{readme:'# Notes\n```\nA Claude Code skill\n```\n> Agent Skills\n## Roadmap\nA Codex skill'}),[]);
assert.ok(forms({id:'demo/kit'},{readme:'# Demo\nThis repository contains SKILL.md for a task.'}).includes('Skill'));
assert.deepEqual(describe('Skills for Claude Code, Codex, and Cursor').tags.client,['Claude Code','Codex','Cursor']);
assert.deepEqual(describe('A Claude Code skill. Not for Codex.').tags.client,['Claude Code']);
assert.deepEqual(describe('A Claude Code skill. Works with Codex. Codex is unsupported.').tags.client,['Claude Code']);
assert.deepEqual(describe('A Claude Code skill.',{skillTree:{count:1,truncated:true}}).tags.form,['Skill']);
assert.deepEqual(describe('A desktop app.',{skillTree:{count:2,root:true}}).tags.kind,['小工具']);
assert.equal(infer({desc:'A Codex skill.'},{},Date.now(),{form:['Skill 合集']}).tags.form.includes('Skill'),true);
const cached={cached:true,claims:[['kind','Agent Skill','结构缓存'],['form','Skill','结构缓存'],['form','单项 Skill','结构缓存'],['agent','给 Agent 用','结构缓存']]};
assert.deepEqual(forms('A collection of Agent Skills',cached),['Skill','单项 Skill']);
assert.deepEqual(forms('A collection of Agent Skills',{cached:true,claims:[['form','Skill','结构缓存 · 核验目录 · 按 SKILL.md 推测']]}),['Skill']);
for(const portrait of [describe('This repository does not provide agent skills',cached),
  infer({desc:'A Codex skill.'},cached,Date.now(),{form:[]}),
  describe('Not an Agent Skill',{skillTree:{count:2,root:true}})]){
  assert.deepEqual(portrait.tags.form,[]);assert.ok(!portrait.tags.kind.includes('Agent Skill'));
  assert.ok(!portrait.tags.agent.includes('给 Agent 用'));
}
assert.throws(()=>lens.save('fixture/blank',{form:['单项 Skill','Skill 合集']},lens.revision),/不能同时/);
console.log(`PASS Skill: eight real bundled projects, distinct search results, ${controls.length} negative controls, format, host, unsupported and ambiguous evidence`);

const x={id:'fixture/blank',repoId:32,desc:'Text reports'};
const path='/git/trees/HEAD?recursive=1', calls=[];
const meta={id:x.repoId,full_name:x.id,private:false,visibility:'public',description:x.desc};
const item=(path,other={})=>({path,type:'blob',mode:'100644',size:98,sha:'7'.repeat(40),url:'https://blocked.invalid/file',...other});
const tree=[item('skills/alpha/SKILL.md'),item('skills/alpha/SKILL.md'),item('.claude/skills/private-path/SKILL.md'),
  item('docs/skills/demo/SKILL.md'),item('tests/fixtures/skills/demo/SKILL.md'),item('skills/../../SKILL.md'),
  item('skills/sample/SKILL.md'),item('.git/skills/other/SKILL.md'),item('images/photo/SKILL.md'),item('skills/a\\b/SKILL.md'),
  item('skills/alias/SKILL.md',{mode:'120000'}),item('skills/empty/SKILL.md',{size:0}),item('skills/dir/SKILL.md',{type:'tree'}),
  item('skills/bad/SKILL.md.bak'),item('nested/skill.md'),item('skills/sample/SKILL.md\n')];
let reply=()=>Response.json({tree,truncated:false});
let identity=meta;
const root='https://api.github.com/repos/'+x.id, releases='/releases?per_page=30';
globalThis.fetch=async()=>{throw Error('Guest transport must not be used');};
globalThis.xgitAccount={epoch:()=>1,githubFetch:async(url,opts)=>{
  assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.method,'GET');
  assert.ok(url.startsWith(root));const sub=url.slice(root.length);calls.push(sub);
  if(!sub)return Response.json(identity);
  if(sub===path)return reply();
  if(sub==='/readme')return new Response('# Markdown\nMinimal description.',{headers:{'content-type':'text/markdown'}});
  if(sub===releases)return Response.json([]);
  assert.fail('Unexpected API path: '+sub);
}};
const queue=window.xgitEnrich.create({storage,lens,allowed:id=>id===x.id,place:()=>'发现'});
assert.equal(queue.preview([x],{includeTree:true}).requests,3,'no extra batch request');
assert.equal(queue.preview([x],{includeTree:true,single:true}).requests,4);
await queue.inspect(x);assert.deepEqual(calls.splice(0),['','/readme',releases]);
queue.setCache(true);
const info=await queue.inspect(x,{includeTree:true});
assert.deepEqual(calls.splice(0),['','/readme',path,releases]);
assert.deepEqual(info.skillTree,{count:2,truncated:false,root:true,clients:['Claude Code']});
assert.ok(!JSON.stringify(info).includes('private-path'));
assert.deepEqual(lens.describe(x).tags.form,['Skill','Skill 合集']);
assert.equal(lens.describe(x).sources.form.Skill.status,'规则推测');
const blob=storage.getItem(window.xgitEnrich.key);
assert.ok(blob && !/private-path|Claude Code|SKILL\.md|Minimal description|blocked.invalid|Text reports/.test(blob));
const lens2=window.xgitLens.create({storage});
window.xgitEnrich.create({storage,lens:lens2,allowed:()=>true});
assert.ok(lens2.matches(x,{agent:['给 Agent 用'],form:['Skill'],client:['Claude Code']}));
assert.equal(lens2.describe(x).sources.form.Skill.status,'规则推测');
assert.deepEqual(lens2.describe(x).tags.form,['Skill','Skill 合集']);
for(const [payload,expected] of [
  [{tree:[item('SKILL.md')],truncated:false},['Skill','单项 Skill']],
  [{tree:[item('SKILL.md')],truncated:true},['Skill']],
  [{tree:[],truncated:false},[]],
  [{tree:[item('SKILL.md')],truncated:'false'},[]],
  [{tree:[item('SKILL.md')],private:true,truncated:false},[]],
  [{tree:[item('SKILL.md',{visibility:'private'})],truncated:false},[]],
  [{tree:[item('SKILL.md')],full_name:'wrong/name',truncated:false},[]]
]){
  reply=()=>Response.json(payload);
  await queue.inspect(x,{includeTree:true});assert.deepEqual(lens.describe(x).tags.form,expected,JSON.stringify(payload));
  assert.deepEqual(calls.splice(0),['','/readme',path,releases]);
}
identity={...meta,private:true};await assert.rejects(queue.inspect(x,{includeTree:true}),/公开仓库/);
assert.deepEqual(calls.splice(0),['']);identity=meta;
for (const status of [401,403]) {
  reply=()=>new Response(null,{status});
  const partial=await window.xgitProbe.inspect(x.id,{includeTree:true});
  assert.ok(!partial.skillTree && !partial.releases);assert.deepEqual(calls.splice(0),['','/readme',path]);
}
const ctrl=new AbortController();
reply=()=>{ctrl.abort();return Response.json({tree,truncated:false});};
await assert.rejects(queue.inspect(x,{includeTree:true,signal:ctrl.signal}),{name:'AbortError'});
assert.deepEqual(calls.splice(0),['','/readme',path]);assert.ok(!lens.proof(x.id,x).skillTree);
reply=()=>new Response(null,{status:429});
const denied=await queue.inspect(x,{includeTree:true});assert.ok(!denied.skillTree && denied.warnings.some(line=>line.includes('访问受限')));
assert.deepEqual(calls,['','/readme',path]);assert.equal(queue.state().limited,true);
console.log('PASS Skill tree: explicit opt-in, signed reads, regular files, path exclusions, truncation, privacy, cache reload, abort, no guest retry after 401/403/429');
