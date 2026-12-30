// The assistant is a local router, not an autonomous actor. Only public card
// summaries and per-project flags enter its index; never conversation or notes.
(() => {
  'use strict';
  const lower=s=>s.normalize('NFKC').toLowerCase();
  const valid=id=>typeof id==='string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(id);
  const states={later:'待试用',trying:'试用中',using:'在用',parked:'已搁置'};
  const sensitive=/\b(?:gh[oprsu]_\w+|github_pat_\w+|sk-[\w-]{8,}|password|api[ _-]?key|secret|token|bearer|authorization)\b|密钥|口令|密码|[\p{Cc}\p{Cf}]/iu;
  const words=new Map(Object.entries({翻译:'translation',安卓:'android',音乐:'music',视频:'video',音频:'audio',图片:'image',本机:'local',离线:'offline',笔记:'notes',语音识别:'speech recognition',大模型:'llm',知识库:'knowledge base',数据库:'database',人工智能:'ai',文档:'docs',阅读:'reader'}));
  for(const word of [...words.values()])words.set(word,word);
  words.set('多智能体协作','multi-agent');
  // Consume compound phrases before single labels (AI 改造 is not the AI field).
  // A missing tag never establishes the opposite claim, e.g. a CPU-only build.
  const costs=[
    ['无需注册',/(?:无[需须]|不需要|不必|不用|免|不)(?:先|用户)?(?:注册|登[录陆]|账号|帐户|账户)|\b(?:(?:no|without)[ -]+(?:an? )?(?:registration|registering|sign(?:ing)?[ -]?(?:up|in)|log(?:ging)?[ -]?in|account)(?: (?:required|needed))?|(?:registration|login|account|sign[ -]?up)(?:[ -]free| (?:is )?not (?:required|needed)))\b/g],
    ['完全离线',/(?:无[需须]|不需要|不必|不用|免|不)(?:联网|连接网络|网络)|断网可用|完全离线|\b(?:(?:no|without) (?:an? )?(?:internet|network)(?: connection)?(?: (?:required|needed))?|(?:fully|completely|entirely)[ -]offline)\b/g],
    ['免费',/(?:无[需须]|不需要|不必|不用|免|不)(?:付费|花钱)|不收费|免费|\b(?:(?<!-)free(?: of charge)?|at no cost)\b/g],
    ['无需密钥',/(?:无[需须]|免|不用|不需要)(?:提供|填写|申请)?\s*(?:api\s*)?密钥|\b(?:no|without) (?:an? )?(?:api[ -])?keys?(?: required)?\b/g]
  ];
  const negative=/不|非|没有|无(?!障碍)|禁止|拒绝|排除|别[用要选来]|避免|除了|去掉|未[归收安]|(?:^|\s)[!-]\s*\S|\b(?:no|never|not|non|without|except|exclude|excluding|avoid|neither|nor)\b|n['’]t\b/;
  const phrases=[
    ['theme','AI 改造',/(?:利用|使用|借助|通过|让|用)?\s*(?:\bai\b|人工智能)\s*(?:来|辅助|进行)?\s*(?:改造|改装|改写|修改|二次开发|定制)|\b(?:ai[- ](?:assisted[- ])?(?:remix(?:ing)?|customi[sz]ation|modifications?|adaptation)|(?:modify|remix|customi[sz]e|adapt|tweak|rework|improve|modifying|remixing|customi[sz]ing) (?:with|using|via) ai)\b/g],
    ['theme','老设备复活',/(?:老旧?|旧|低配(?:置)?)(?:电脑|机器|笔记本|设备|硬件|主机)(?:复活)?|\b(?:old(?:er)?|legacy|low[- ](?:end|spec|power(?:ed)?)) (?:computers?|laptops?|pcs?|hardware|machines?|devices?)\b/g],
    ['theme','开源平替',/(?:开源)?(?:平替|替代(?:品|方案|软件)?)|\b(?:alternatives?|replacements?|substitutes?)\b/g],
    ['theme','自建服务',/自托管|\bself[- ]hosted\b/g],
    ['theme','隐私优先',/注重隐私|\bprivacy[- ](?:first|focused)\b/g],
    ['kind','模板成品',/模板成品|成品|项目模板|现成项目|\b(?:ready[- ]made|off[- ]the[- ]shelf|finished|templates?|prebuilt|starter kits?)\b/g],
    ['platform','Android',/安卓(?:手机)?|\bandroid\b/g],['platform','iOS',/苹果手机|\b(?:ios|iphone)\b/g],
    ['platform','macOS',/\bmac(?:os| os)?\b/g],['platform','树莓派',/\braspberry pi\b/g],
    ['run','浏览器插件',/浏览器扩展|\bbrowser (?:add[- ]ons?|plugins?|extensions?)\b/g],
    ['kind','小工具',/(?:实用)?小工具|实用工具|\b(?:utilities|utility|widgets?|(?:small|handy|practical|lightweight)\s+tools?)\b/g],
    ['kind','AI 模型',/(?:\bai\b|人工智能)\s*(?:模型|models?\b)/g],
    ['kind','框架',/\bframeworks?\b/g],['kind','库与组件',/\b(?:libraries|library|components?)\b/g],
    ['kind','知识教程',/\btutorials?\b/g],['kind','插件扩展',/\b(?:plugins?|extensions?)\b/g],
    ['audience','AI 爱好者',/\bai\s*(?:爱好者|enthusiasts?\b)/g],
    ['audience','学生与教师',/学生与教师|学生|老师|教师|\b(?:students?|teachers?)\b/g],
    ['audience','程序员',/程序员|\b(?:developers?|programmers?)\b/g],
    ['use','下载就用',/(?:可|能)?直接安装|下载(?:即用|安装|就用)|\b(?:direct(?:ly)?\s+install(?:able|ed)?|install(?:able|ed)?\s+directly|download and (?:use|run|install)|ready[- ]to[- ]install)\b/g],
    ['use','打开就用',/打开即用|\bopen and use\b/g],
    ['run','本地离线',/本地离线|本地(?!化)|本机运行|离线|\b(?:local(?:ly)?|offline|on[- ]device)\b/g],
    ['run','网页应用',/网页版|\bweb apps?\b/g],['run','命令行',/\b(?:cli|command[- ]line)\b/g],
    ['cost','需要显卡',/需要\s*gpu\b|\brequires? (?:a )?gpu\b/g],
    ['entry','开箱即用',/\b(?:out[- ]of[- ]the[- ]box|ready[- ]to[- ]use)\b/g],
    ['stage','已归档',/\barchived\b/g],['stage','成熟',/\bmature\b/g],
    ['remix','简单改造',/简单修改|\beasy to (?:modify|customi[sz]e)\b/g],
    ['field','人工智能',/\b(?:ai|artificial intelligence)\b/g]
  ];
  const docs=/中文(?:文档|说明书?|指南|教程)|\b(?:chinese(?:[- ]language)? (?:documentation|docs?|readme)|(?:docs?|documentation) in chinese|readme[._-]zh(?:[-_]cn)?)\b/;
  const docsRequest=new RegExp(`(最好|优先|尽量|希望|\\bpreferably|\\bideally)?\\s*(?:必须有|能有|带有|提供|有|\\bwith|\\bmust have)?\\s*(?:${docs.source})\\s*(优先|preferred\\b)?`);
  function mentionsDocs(c){
    const summary=lower([c?.title,c?.desc,c?.topics].filter(Boolean).join(';'));
    return summary.split(/[;,。!?]/).some(s=>docs.test(s)&&
      !/(?:无|没|缺|不|未|计划).{0,6}中文|中文文档(?:未|待|暂|缺)|\b(?:no|without|missing|not yet) (?:any )?chinese|\b(?:docs?|documentation) (?:are |is )?(?:not|missing|planned|coming soon)/.test(s));
  }
  const adobe=/\b(?:photoshop|lightroom|illustrator|premiere(?: pro)?|after effects|acrobat|indesign|creative cloud|dreamweaver)\b/;
  // Only this complete, fixed expression can use a slash as “or”. Do not
  // relax URL, repo or outbound-query validation for arbitrary input.
  const normalizeNeed=s=>s.replace(/^ *mcp +(servers?|clients?|服务端|服务器|客户端) *[/／] *(?:mcp *)?(servers?|clients?|服务端|服务器|客户端) *$/i,'mcp $1 或 mcp $2');
  const agentKinds=['Agent Skill','MCP 服务','AI Agent','提示词与规则','自动化工作流'];
  const agentWord=String.raw`(?:(?<!user[ -])\b(?:(?:ai|llm|coding)[ -]?)?agents?\b(?!\.\w)|(?:\bai\s*)?智能体)`;
  const clientNames=new Map([['Codex','(?:openai[ -])?codex(?:[ -]cli)?'],['Cursor','cursor(?:[ -]ide)?'],
    ['OpenCode','open-?code'],['OpenClaw','open[ -]?claw']]);
  function agentTerms(rest,defs,add){
    // Take compounds before the ordinary CLI, plugin, framework, server and
    // AI rules. Unsupported vocabulary remains a local keyword on old builds.
    const take=(key,value,re)=>{
      if(!defs[key]?.options.includes(value))return false;
      let hit=false;
      rest=rest.replace(re,()=>{add(key,value);hit=true;return ' ';});
      return hit;
    };
    let client=false;
    for(const name of defs.client?.options||[]){
      const word=clientNames.get(name)||lower(name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ','[ -]?');
      const re=new RegExp(String.raw`(?:给|供|专?为|适配|适用(?:于)?|兼容|面向)?\s*\b${word}\b(?:\s*(?:专用|使用|调用|用)(?=的|\s|$)|-(?=(?:skills?|plugins?|rules?|hooks?)\b))?`,'g');
      if(take('client',name,re))client=true;
    }
    const context=client||new RegExp(agentWord).test(rest);
    const purpose=(value,pattern)=>take('agent',value,new RegExp(pattern,'g'));
    purpose('给 Agent 用',String.raw`(?:给|供|让|面向|适合|适用于|专?为|\bfor\s+)\s*${agentWord}(?:\s*(?:使用|调用|用))?|${agentWord}\s*(?:专用|可调用|(?:能|可以)用)`);
    purpose('开发 Agent',String.raw`(?:开发|构建|搭建|创建|\b(?:build(?:ing)?|develop(?:ing)?|creat(?:e|ing))\s+)\s*${agentWord}|${agentWord}[ -]*(?:开发|\bdevelopment\b)`);
    purpose('Agent 本体',String.raw`${agentWord}\s*(?:本体|本身|自身)|\bstandalone[ -]+${agentWord}`);
    // Skill is the shared tag for actual skills, not a synonym for the
    // single primary kind. Adding it alongside a subtype would broaden OR.
    const everyday=/(?:生活|游戏|职业|社交|生存|\b(?:life|games?|gaming|soft|social|job|rpg)\b)[ -]*(?:技能|\bskills?\b)|\bskill[ -]trees?\b/.test(rest);
    if(!everyday){
      // Unqualified 技能 stays literal. Only a specific artifact name, away
      // from ordinary life/game contexts, implies the Agent ecosystem.
      const ordinary=/生活|游戏|职业|职场|求职|社交|生存|角色|英雄|战斗|技能树|\b(?:life|games?|gaming|soft|social|job|rpg)\b/.test(rest);
      const chinese=context||/\bai\s*技能/.test(rest)?'|技能':ordinary?'':String.raw`|技能(?=\s*(?:合集|集合|套装|包|索引|目录|导航|清单|管理|安装器))`;
      const skill=String.raw`(?:(?:${agentWord}|\bai\b)[ -]*(?:的\s*)?)?(?:\bskills?(?:\.md)?\b(?!\.\w)${chinese})`;
      for(const [value,modifier] of [
        ['Skill 索引',/索引|目录|导航|清单|列表|\b(?:awesome(?:[ -]list)?|lists?|index(?:es)?|director(?:y|ies)|catalog(?:ue)?s?)\b/],
        ['Skill 管理',/包?管理(?:器|工具)?|安装器|生成器|校验器|市场|商店|\b(?:managers?|management|installers?|manage|managing|generators?|validators?|marketplace|registry)\b/],
        ['Skill 合集',/合集|集合|套装|\b(?:collections?|bundles?|packs?|sets?|library)\b/],
        ['单项 Skill',/单项|单个|单一|独立|\b(?:single|individual)\b/]
      ]){
        // A trailing 库 can mean a collection; the 库 in 知识库 Skills is a keyword.
        const suffix=value==='Skill 合集'?'|包合集|包|库':'';
        take('form',value,new RegExp(String.raw`(?:${modifier.source})[ -]*(?:of\s+)?${skill}|${skill}[ -]*(?:的\s*)?(?:${modifier.source}${suffix})`,'g'));
      }
      take('form','Skill',new RegExp(skill,'g'));
    }
    purpose('运行与管理',String.raw`(?:运行与管理|运行|管理|部署|\b(?:run|host|manage|deploy|monitor)\s+)\s*${agentWord}|(?:${agentWord}[ -]*)?运行与管理|${agentWord}[ -]*(?:管理|运行时|\b(?:management|runtimes?)\b)`);
    purpose('学习与索引',String.raw`(?:${agentWord}[ -]*)?学习与索引|学习\s*${agentWord}|${agentWord}[ -]*(?:教程|索引|\btutorials?\b)`);
    for(const [value,type] of [['MCP 服务端',/服务端|服务器|\bservers?\b/],['MCP 客户端',/客户端|\bclients?\b/],['MCP SDK',/开发包|开发框架|工具包|\b(?:sdks?|frameworks?|library)\b/]])
      take('form',value,new RegExp(String.raw`\b(?:mcp|model context protocol)\b[ -]*(?:${type.source})`,'g'));
    take('kind','MCP 服务',/\b(?:mcp|model context protocol)\b(?:\s*服务)?/g);
    take('kind','提示词与规则',/提示词与规则|\bprompts? and rules?\b/g);
    const form=(value,re)=>take('form',value,new RegExp(String.raw`(?:(?:${agentWord}|\bai\b)[ -]*(?:的\s*)?)?(?:${re.source})`,'g'));
    take('form','Agent 工具',new RegExp(String.raw`${agentWord}[ -]*(?:的\s*)?(?:工具(?!包)|\btools?\b)`,'g'));
    form('子代理',/子代理|子智能体|\bsub[ -]?agents?\b/);
    form('提示词',/(?:系统)?提示词(?:模板|合集|集合|库)?|\b(?:system )?prompts?(?:[ -](?:templates?|collection|library))?\b/);
    form('指令规则',/指令规则|\b(?:agents|claude|gemini)\.md\b|\bcopilot-instructions\.md\b|\.cursorrules\b/);
    form('框架与 SDK',/框架\s*与\s*\bsdk\b/);
    form('记忆与检索',/记忆与检索/);
    form('评测与观测',/评测与观测/);
    form('执行沙箱',/执行沙箱/);
    if(context){
      form('Agent 插件',/(?<!浏览器)插件(?:扩展)?|(?<!browser )\b(?:plugins?|extensions?)\b/);
      form('指令规则',/规则|指令|\b(?:rules?|instructions?)\b/);
      form('框架与 SDK',/框架|开发包|工具包|\b(?:frameworks?|sdks?|toolkits?)\b/);
      form('记忆与检索',/记忆|检索|\b(?:memory|retrieval|rag)\b/);
      form('评测与观测',/评测|观测|\b(?:evals?|evaluation|observability)\b/);
      form('执行沙箱',/沙箱|\bsandbox(?:es)?\b/);
    }
    if(!/\b(?:git|react|web|pre-commit|github[ -]actions?)[ -]hooks?\b/.test(rest))form('Hooks',context?/\bhooks?\b|钩子/:/\bhooks\b/);
    if(!/\bgithub[ -]actions?\b/.test(rest)){
      take('kind','自动化工作流',/自动化工作流/g);
      form('工作流',/工作流|\bworkflows?\b/);
    }
    take('kind','AI Agent',/\bai[ -]?agents?\b|(?:\bai\s*)?智能体/g);
    return rest;
  }
  function intent(text,search,defs){
    const parts=[];
    let rest=normalizeNeed(lower(text)).replace(/\s+/g,' ');
    function add(key,value,prefer=false){
      if(!parts.some(c=>c.key===key&&c.value===value))parts.push({key,value,prefer});
    }
    function take(key,value,re){rest=rest.replace(re,()=>{add(key,value);return ' ';});}
    for(const [value,re] of costs)take('cost',value,re);
    if(negative.test(rest))return null;
    rest=rest.replace(docsRequest,(_,before,after)=>{add('docs','中文文档',!!(before||after));return ' ';});
    // Teamwork is a capability, not one particular repository type. Frameworks,
    // desktop workbenches and agent runtimes can all provide it.
    take('keyword','多智能体协作',/(?:(?:多(?:个)?|并行|协作|协同)\s*(?:ai\s*)?(?:编码|编程)?\s*(?:智能体|代理|agents?\b)(?:\s*(?:相互)?(?:协作|协同|合作|团队|编排|并行|工作台|并行开发))*|(?:智能体|agents?\b)\s*(?:协作|协同|团队|编排|工作台|并行)|\b(?:multi|multiple|parallel|collaborative)[ -]*(?:ai[ -]+|coding[ -]+)?agents?\b(?:[ -]+(?:collaboration|orchestration|workspaces?|workbench|teams?))?|\bagents?[ -]+(?:teams?|orchestration|workbench|workspaces?|collaboration)\b)/g);
    if(defs.form||defs.agent||defs.client)rest=agentTerms(rest,defs,add);
    for(const rule of phrases)take(...rule);
    // Also accept exact vocabulary from the current classifier, longest first.
    const labels=Object.entries(defs).flatMap(([key,d])=>d.options.map(value=>[key,value]));
    for(const [key,value] of labels.sort((a,b)=>b[1].length-a[1].length)){
      if(['agent','form','client'].includes(key)||key==='kind'&&agentKinds.includes(value))continue;
      const word=lower(value);if(!rest.includes(word))continue;
      const pattern=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const exact=/^[a-z]+$/.test(word)?`\\b${pattern}\\b`:word==='数据'?'数据(?!库)':pattern;
      take(key,value,new RegExp(exact,'g'));
    }
    if(parts.some(c=>c.value==='开源平替'))rest=rest.replace(/(?:收费|付费|商业)(?:软件|应用|产品)|\b(?:paid|proprietary|commercial)\b|['’]s\b/g,' ');
    if(parts.some(c=>c.key==='form'||c.key==='client'||c.key==='agent'))rest=rest.replace(/(?:找|搜|推荐)(?:一?点儿?|些)(?=\s|$)/g,' ');
    rest=rest.replace(/给我|为我|推荐|帮忙|想找|实用|上运行|在(?=\s)|(?<=\s)上|可在|上的|可用|并且|同时|且|\.(?=\s*$)/g,' ')
      .replace(/\b(?:open[- ]source|i['’]m looking for|i would like|find|show|suggest|recommend|please|give|i|want|me|my|some|an?|the|that|which|can|be|is|are|and|or|on|with|for|in|to|of|from|suitable|useful|handy|practical|small|tools?|apps?|applications?|software|products?|projects?|run(?:s|ning)?|works?)\b/g,' ');
    // The original alias engine keeps every remaining term mandatory.
    for(const term of search(rest).terms)add('keyword',term);
    return parts;
  }
  const el=(tag,cls,...children)=>{const node=document.createElement(tag);node.className=cls;node.append(...children);return node;};
  const row=(...kids)=>el('div','xg-actions',...kids);
  const muted=text=>el('small','',text);
  const label=text=>el('strong','',text);
  function create({snapshot,search,run,stopped,allowed,lens,extend,aliases=()=>[],localHint}) {
    let dialog;
    function close() {
      const old=dialog;dialog=null;
      if(old?.open)old.close();
      old?.remove();
    }
    function open() {
      if(stopped())return;
      close();
      const view=dialog=el('dialog','xg2');view.id='xgit-assistant';
      view.setAttribute('aria-label','开源助手');
      const data=snapshot(), known=new Map(), selected=new Map();
      const focused=()=>dialog===view && view.open && view.isConnected && !stopped();
      const get=id=>{
        if(!valid(id) || !allowed(id))return;
        const key=lower(id);
        if(!known.has(key))known.set(key,{id,notes:0});
        return known.get(key);
      };
      for(const card of data.cards){const p=get(card.id);if(p)p.card=card;}
      for(const id of data.saved){const p=get(id);if(p)p.saved=true;}
      for(const id of data.reports){const p=get(id);if(p)p.study=true;}
      for(const {id,status} of data.trials){const p=get(id);if(p)p.trial=status;}
      for(const id of data.notes){const p=get(id);if(p)p.notes++;}
      for(const {repo,unread} of data.subs){const p=get(repo);if(p){p.tracked=true;p.unread=unread;}}
      function button(text,action,fn,primary=false){
        const b=el('button',primary?'primary':'',text);b.type='button';b.dataset.assist=action;
        b.onclick=()=>{if(focused()&&view.contains(b))fn();};return b;
      }
      function go(kind,value){if(!focused())return;close();run(kind,value);}
      const link=(text,kind,value,primary)=>button(text,kind,()=>go(kind,value),primary);
      const input=el('input','');input.type='search';input.placeholder='需求或仓库链接';
      input.maxLength=4096;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','本机找项目');
      const body=el('div','xg-body'), result=el('div',''), basket=el('div',''), status=el('div','');
      status.setAttribute('role','status');
      const reset=button('概览','home',()=>{input.value='';home();});
      view.append(el('div','xg-head',label('开源助手'),row(reset,button('关闭','close',close))),body);
      const form=el('div','xga-find',input,button('查找','find',lookup,true));
      form.setAttribute('role','search');
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();lookup();}};
      input.oninput=()=>{status.textContent='';};
      body.append(form,muted('默认只查本机。查找不调用模型，不会安装或订阅项目。'),basket,status,result);
      for(const type of ['input','submit','click','keydown','wheel','touchstart','touchmove','touchend'])view.addEventListener(type,e=>e.stopPropagation());
      view.onclose=()=>{if(dialog===view)close();};
      document.body.append(view);home();view.showModal();reset.focus({preventScroll:true});
      function clearResult(){result.replaceChildren();body.scrollTop=0;status.textContent='';}
      function compare(){
        basket.replaceChildren();
        if(selected.size){
          const options=row();
          for(const [key,id] of selected)options.append(button(id+' ×','remove',()=>{selected.delete(key);compare();}));
          if(selected.size>1)options.append(link(`进入对比提问 · ${selected.size}`,'compare',[...selected.values()],true));
          basket.append(muted('临时对比 · 退出助手即清空，进入问答后仍需手动发送。'),options);
        }
        for(const b of view.querySelectorAll('[data-assist=pick]')){
          const picked=selected.has(b.dataset.key);
          b.textContent=picked?'取消对比':'+ 对比';b.setAttribute('aria-pressed',String(picked));
          b.disabled=!picked && selected.size>=4;
        }
      }
      function pick(p){
        const key=lower(p.id);
        const b=button('+ 对比','pick',()=>{
          if(selected.has(key))selected.delete(key);else if(selected.size<4)selected.set(key,p.id);
          compare();
        });b.dataset.key=key;return b;
      }
      function flags(p){return [p.saved&&'已收藏',p.study&&'有研究卡',states[p.trial],p.tracked&&(p.unread?`${p.unread} 条未读`:'已订阅'),p.notes&&`${p.notes} 篇笔记`].filter(Boolean).join(' · ');}
      function tags(p){return p.tags??=lens.describe(p.card.project||p.card).tags;}
      function portrait(p){return link('查看分类与关系','portrait',p.id);}
      function card(p,why,parts=[],back=lookup){
        const box=el('div','xg-card',muted(why),label(p.id));
        if(p.card?.starText)box.append(muted('GitHub Stars：'+p.card.starText));
        const actions=row(button('查看下一步','project',()=>project(p,back)),pick(p));
        if(lens&&p.card){
          const all=tags(p), matched=parts.filter(c=>all[c.key]?.includes(c.value)).map(c=>c.value);
          const highlights=['kind','agent','form','client','platform','field','use','run','theme','cost','stage'].flatMap(k=>all[k]||[]);
          const specific=all.form?.some(v=>v==='单项 Skill' || v==='Skill 合集');
          const values=[...new Set([...matched,...highlights])].filter(v=>
            !(specific && (v==='Skill' || v==='Agent Skill')) && !(v==='Agent Skill' && all.form?.includes('Skill'))).slice(0,6);
          if(values.length)box.append(muted('分类线索 · '+values.join(' · ')));
          actions.append(portrait(p));
        }
        if(p.card?.desc)box.append(el('div','xga-desc',p.card.desc));
        if(flags(p))box.append(muted(flags(p)));
        box.append(actions);return box;
      }
      function project(p,back=lookup){
        clearResult();
        const id=p.id, meta=el('div','xg-card',label(id));
        if(p.card?.starText)meta.append(muted('GitHub Stars：'+p.card.starText));
        if(p.card?.desc)meta.append(el('p','',p.card.desc));
        meta.append(muted(flags(p)||'暂无本机记录'),row(link('阅读仓库 ↗','read',id),pick(p)));
        if(p.card)meta.lastChild.prepend(link('项目详情','detail',id));
        if(lens&&p.card)meta.lastChild.append(portrait(p));
        if(input.value)result.append(button('‹ 查找结果','back',back));
        result.append(meta);
        const next=p.unread?'brief':p.trial==='trying'||p.trial==='later'?'trial':p.trial==='using'&&!p.tracked?'subscribe':
          !p.study&&!p.trial?'study':p.study&&!p.trial?'trial':'notes';
        const steps=[['study',p.study?'查看研究卡':'项目研究','查用途、部署、维护与许可。AI 分析另行确认。'],
          ...(window.xgitCreator ? [['creator','找同类 · 写稿','按同一用途找对照，整理技术差异、图文与口播。']] : []),
          ['versions','分支与维护版','保留当前仓库，按需要核对分支和其他人的改动。'],
          ['trial',p.trial?'继续试用':'试用计划','核对平台和环境，记录结果，不执行脚本。'],
          p.tracked?['brief','打开订阅周报','查看本机更新记录与版本差异。']:['subscribe','准备订阅','仅预填仓库名，点订阅才会查询正式版。'],
          ['notes','项目知识库','检索已有材料或记录试用心得。']];
        const actions=el('div','xga-steps');
        for(const [kind,name,why] of steps)actions.append(el('div','',link(name,kind,id,kind===next),muted(why)));
        result.append(label('建议下一步 · '+steps.find(s=>s[0]===next)[1]),actions,
          row(link('去提问（手动发送）','ask',id)),muted('离开助手后，再从发现或收藏进入即可查看最新进度。'));
        compare();
      }
      function home(){
        clearResult();
        if(lens)result.append(muted('试试：给 Codex 用的技能合集、免费免注册的安卓小工具，或旧电脑上的本地 AI。'));
        const backlog=data.trials.filter(t=>['later','trying'].includes(t.status)).map(t=>get(t.id)).filter(Boolean);
        const unread=data.subs.reduce((n,s)=>n+s.unread,0);
        const stats=el('div','xga-stats',link(`待跟进 ${backlog.length}`,'trials'),link(`未读 ${unread}`,'inbox'),link(`笔记 ${data.notes.length}`,'notes'));
        result.append(stats);
        const pending=el('div','xga-next');
        if(unread)pending.append(link('本周有哪些更新？','brief'));
        for(const p of backlog.slice(0,3))pending.append(button(`${states[p.trial]} · ${p.id}`,'resume',()=>project(p)));
        const unfinished=data.reports.map(get).find(p=>p&&!p.trial);
        if(unfinished)pending.append(button(`看过研究卡 · ${unfinished.id}`,'resume',()=>project(unfinished)));
        if(pending.childElementCount)result.append(label('接着做'),pending);
        const shortcuts=row(link('研究记录','reports'),link('订阅周报','brief'),link('离线阅读','shelf'));
        result.append(shortcuts,label('从这里开始'));
        const seeds=[...new Set([...data.saved.slice(0,2),...data.daily].map(get).filter(Boolean))].slice(0,4);
        for(const p of seeds)result.append(card(p,p.saved?'来自你的收藏':'来自今日精选'));
        if(!seeds.length)result.append(el('p','muted','输入需求或公开仓库名，例如“安卓翻译工具”或 owner/repo。'));
        compare();
      }
      function lookup(){
        clearResult();const text=input.value.trim();if(!text)return home();
        // Allow the public requirement “无需密钥” locally. Never relax the
        // sensitive-data check on a term about to be sent to a server.
        const safeText=lens?lower(text).replace(costs.find(([k])=>k==='无需密钥')[1],' '):text;
        if(sensitive.test(safeText)){status.textContent='请勿输入密钥、口令或其他敏感内容。';return;}
        const parsed=window.xgitFinder?.parse(text);
        if(parsed?.kind==='invalid'){status.textContent='请使用 GitHub 公开仓库主页或合法子页。'+parsed.message;return;}
        if(parsed?.author){
          if(localHint?.(text) || localHint?.(parsed.text))return matches(text,[]);
          status.textContent='尚未联网。确认后将按 GitHub 账号查询公开项目。';
          result.append(el('div','xg-card',label('@'+parsed.author),row(link('按作者联网查询','search',text))));return;
        }
        if(parsed?.kind==='multiple' || parsed?.type || parsed?.kind==='repo' && parsed.href!=='https://github.com/'+parsed.id){
          const items=(parsed.items||[parsed]).filter(x=>allowed(x.id));
          input.value='';
          status.textContent=items.length?'尚未联网。请选择要核对的仓库或指定路径。':'请检查名称或屏蔽设置。';
          for(const x of items)result.append(el('div','xg-card',label(x.id),muted(x.href),row(link('联网核对原链接','search',x.href))));
          return;
        }
        const url=/^https:\/\/github\.com\//i.test(text);
        const id=parsed?.kind==='repo'?parsed.id:url?text.replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/i,''):text;
        if(valid(id)){
          const p=get(id);if(!p){status.textContent='无法打开该仓库，请检查名称或屏蔽设置。';return;}
          // Direct input is not a search results page.
          input.value='';project(p);return;
        }
        if(url||/[:/\\@]/.test(lens?.defs.form?normalizeNeed(text):text)){status.textContent='请使用 owner/repo 或不含参数的 GitHub 公开仓库主页。';return;}
        if(text.length>120){status.textContent='搜索需求请控制在 120 字以内。';return;}
        if(localHint?.(text))return matches(text,[]);
        const plan=window.xgitFinder?.intent?.(text);
        // Only an unambiguous list of alternatives bypasses the normal AND
        // parser. Never turn a negative requirement into a positive match.
        if(plan?.comparison && plan.names.length>1 && /^[a-z0-9_.-]+(?:\s*(?:不如|优于|vs\.?|、|,|和|或|[<>])\s*[a-z0-9_.-]+)+$/i.test(lower(text))){
          const choices=[...known.values()].filter(p=>plan.names.includes(lower(p.id.split('/')[1])));
          status.textContent=`本机按仓库原名找到 ${choices.length} 个项目 · 请核对作者，可加入对比`;
          for(const p of choices)result.append(card(p,'仓库原名完整匹配'));
          compare();return;
        }
        const parts=lens?intent(text,search,lens.defs):[];
        if(!parts){status.textContent='未能可靠理解否定条件，未执行筛选。请改用“免费”“无需注册”“完全离线”等明确条件。';return;}
        matches(text,parts);
      }
      function matches(text,parts){
        const hint=localHint?.(text);
        if(hint){
          const p=hint.id && get(hint.id);
          status.textContent='含本机别名，仅在本机查找。';
          if(p){
            result.append(card(p,'你确认的本机别名'));
            if(!p.card)result.append(muted('本机暂无项目资料。'),row(link('仅联网核对 '+p.id,'search',p.id)));
          }else result.append(muted('请单独输入完整别名，或到设置核对绑定。'));
          compare();return;
        }
        const filters={}, required=[], keywords=[], hits=[];
        const docsPart=parts.find(c=>c.key==='docs');
        for(const {key,value} of parts){
          if(key==='keyword')keywords.push(value);
          else if(key==='cost')required.push(value);
          else if(key!=='docs')(filters[key]??=[]).push(value);
        }
        const classified=Object.keys(filters).length>0;
        const {terms,rank}=search(parts.length?keywords.join(' '):text);
        for(const p of known.values()){
          const c=p.card;
          if(classified&&(!c||!lens.matches(c.project||c,filters)))continue;
          if(required.length&&(!c||!required.every(v=>tags(p).cost?.includes(v))))continue;
          const summary=lower([p.id,c?.desc,c?.title,c?.lang,c?.topics,c?.translation,flags(p),...aliases(p.id)].filter(Boolean).join(' '));
          const docsHint=docsPart&&mentionsDocs(c);
          if(docsPart&&!docsPart.prefer&&!docsHint)continue;
          const index=keywords.includes('adobe')&&adobe.test(summary)?summary+' adobe':summary;
          const exact=aliases(p.id).some(a=>lower(a)===lower(text));
          const name=lower(p.id.split('/')[1]);
          const score=exact ? Number.MAX_SAFE_INTEGER : parts.length&&!keywords.length?1:
            rank(index,false)*(keywords.includes(name) || name===lower(text) ? 100 : 1);
          if(score)hits.push({score,p,docsHint});
        }
        hits.sort((a,b)=>Number(!!b.docsHint)-Number(!!a.docsHint)||b.score-a.score||Number(!!b.p.saved)-Number(!!a.p.saved));
        if(parts.length){
          const chips=row();chips.setAttribute('role','group');chips.setAttribute('aria-label','已识别条件');
          for(const part of parts){
            const {key,value,prefer}=part;
            const name=key==='keyword'?'关键词':key==='docs'?(prefer?'优先':'简介线索'):lens.defs[key].label;
            const caption=`${name} · ${value==='adobe'?'Adobe 系列':value}`;
            const chip=button(caption+' ×','condition',()=>{
              const active=parts.filter(c=>c!==part);
              input.value=active.map(c=>(c.prefer?'优先':'')+c.value).join(' ');
              if(!active.length)return home();
              clearResult();matches(input.value,active);
            });
            chip.setAttribute('aria-label','移除条件：'+caption);chips.append(chip);
          }
          result.append(chips,muted('同维度任选，成本和关键词需全部满足。分类仅供参考，缺少线索不作肯定。'));
          if(docsPart)result.append(muted('中文文档仅看项目简介中的明确线索'+(docsPart.prefer?'，只影响排序。':'，未核验内容。')));
          if(!hits.length)result.append(muted('本机没有同时匹配的项目，尚未联网。可点 × 移除条件再试。'));
        }
        // Unknown terms remain mandatory locally, never prefilled for export.
        const ai=window.xgitHorizon?.agentQueries?.(filters)[0];
        const query=[...new Set([...(filters.platform||[]).map(lower),ai,...terms.map(t=>words.get(t))].filter(Boolean))].join(' ');
        status.textContent=`本机匹配 ${hits.length} 个项目 · ${parts.length?'按以下条件':'关键词与常用别名'}`;
        const remote=el('details','xg-card',el('summary','','到 GitHub 搜索更多'),muted('只在确认后将下面的公开搜索词发送到 GitHub。'));
        const field=el('input','');field.type='text';field.maxLength=120;field.value=query.slice(0,120);field.placeholder='请填写公开关键词';field.setAttribute('aria-label','联网搜索词');
        const error=el('small','');remote.append(field,row(button('确认联网搜索','remote',()=>{
          const q=field.value.trim();if(!q||sensitive.test(q)||/[:/\\@]/.test(q))return void(error.textContent='请使用普通公开关键词。');
          go('search',q);
        })),error);
        const actions=row(link('在知识库中找','library',text));
        if(extend) actions.append(button('按需求找更多','extend',()=>{close();extend(parts.length?parts:text);},true));
        result.append(actions,remote);
        let offset=0;
        function back(){input.value=text;clearResult();matches(text,parts);}
        function more(){
          for(const {p,docsHint} of hits.slice(offset,offset+8)){
            const why=docsPart?(docsHint?'有中文文档线索':'未见中文文档线索'):p.card?'项目资料或状态匹配':'仓库名或状态匹配';
            result.append(card(p,why,parts,lens?back:lookup));
          }
          offset+=8;
          if(offset<hits.length){const b=button('更多匹配','more',()=>{b.remove();more();});result.append(b);}
          compare();
        }
        more();
      }
    }
    return {open,close};
  }
  window.xgitAssistant=Object.freeze({create,intent,normalizeNeed});
})();
