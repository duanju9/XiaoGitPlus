// Offline, evidence-based project portraits. Only public card and proof fields are read.
(() => {
  'use strict';

  const axis = (label, list) => Object.freeze({label, options: Object.freeze(list.split('|'))});
  const defs = Object.freeze({
    // Existing option positions are persistent cache IDs. Append, never reorder.
    kind: axis('项目类型', '编程语言|底座|框架|库与组件|平台系统|大工具|小工具|插件扩展|AI 模型|数据资源|模板成品|知识教程|硬件固件|其他|Agent Skill|MCP 服务|AI Agent|提示词与规则|自动化工作流'),
    field: axis('应用领域', '人工智能|编程|效率|设计|音视频|游戏|硬件|办公|教育|网络|数据|系统|安全|趣味|生活|阅读'),
    use: axis('用途', '下载就用|打开就用|部署使用|集成使用|改造使用|学习研究|获取资源|寻找灵感'),
    audience: axis('适用人群', '普通用户|办公人员|学生与教师|程序员|AI 爱好者|内容创作者|设计师|音视频工作者|服务器与 NAS 玩家|硬件玩家|独立开发者|企业与团队'),
    platform: axis('目标平台', 'Android|iOS|Windows|macOS|Linux|浏览器|服务器|NAS|树莓派|单片机'),
    run: axis('运行方式', '原生应用|网页应用|Docker|命令行|浏览器插件|API 服务|本地离线'),
    entry: axis('使用门槛', '开箱即用|需要配置|需要部署|面向开发者'),
    cost: axis('成本与条件', '免费|无需注册|无需密钥|完全离线|需要服务器|需要显卡|按量付费|付费增强'),
    stage: axis('成熟度', '萌芽|实验|开发中|成长|成熟|维护|长期沉寂|已归档'),
    theme: axis('价值专题', '开源平替|效率神器|冷门宝藏|黑科技|一人开发|隐私优先|老设备复活|自建服务|AI 改造|一键部署'),
    remix: axis('改造难度', '直接换皮|简单改造|模块扩展|深度定制|底层研发'),
    agent: axis('Agent 用途', '给 Agent 用|开发 Agent|Agent 本体|运行与管理|学习与索引'),
    form: axis('AI 形态', 'Skill|单项 Skill|Skill 合集|Skill 索引|Skill 管理|MCP 服务端|MCP 客户端|MCP SDK|Agent 工具|Agent 插件|子代理|Hooks|提示词|指令规则|工作流|框架与 SDK|记忆与检索|评测与观测|执行沙箱'),
    client: axis('适配助手', 'Claude Code|Codex|Cursor|GitHub Copilot|Gemini CLI|OpenCode|OpenClaw|Windsurf|Cline|Claude Desktop')
  });

  // Exact repository identities only. These are editorial type judgements, not
  // promises about binaries, price, current status, permissions or compatibility.
  const editorial = new Map([
    ['rust-lang/rust', '编程语言', 'Rust 语言及其编译器'],
    ['golang/go', '编程语言', 'Go 语言实现'],
    ['python/cpython', '编程语言', 'Python 语言参考实现'],
    ['microsoft/typescript', '编程语言', 'TypeScript 语言与编译器'],
    ['torvalds/linux', '底座', '操作系统内核'],
    ['nodejs/node', '底座', 'JavaScript 运行时'],
    ['redis/redis', '底座', '数据存储引擎'],
    ['sqlite/sqlite', '底座', '嵌入式数据库引擎'],
    ['postgres/postgres', '底座', '关系数据库引擎'],
    ['vuejs/core', '框架', 'Vue 前端框架核心'],
    ['angular/angular', '框架', 'Angular 应用框架'],
    ['flutter/flutter', '框架', '跨端应用开发框架'],
    ['facebook/react', '库与组件', '构建用户界面的组件库'],
    ['huggingface/lerobot', '库与组件', '可集成的机器人学习库'],
    ['huggingface/transformers', '库与组件', '模型训练与推理库，并非单个模型'],
    ['prismarinejs/mineflayer', '库与组件', '游戏机器人编程接口'],
    ['commaai/openpilot', '底座', '面向机器人的操作系统'],
    ['godotengine/godot', '底座', '游戏运行与创作引擎'],
    ['kubernetes/kubernetes', '平台系统', '容器集群编排系统'],
    ['home-assistant/core', '平台系统', '家居设备与自动化集成系统'],
    ['lobehub/lobehub', '平台系统', '智能体、会话与团队协作平台'],
    ['immich-app/immich', '平台系统', '含客户端、图库管理与备份服务'],
    ['mintplex-labs/anything-llm', '平台系统', '知识库、模型与智能体工作区'],
    ['penpot/penpot', '平台系统', '产品设计与团队协作平台'],
    ['microsoft/vscode', '大工具', '编辑、调试和扩展开发环境'],
    ['blender/blender', '大工具', '建模、动画与渲染套件'],
    ['freecad/freecad', '大工具', '多工作台的参数化设计工具'],
    ['comfy-org/comfyui', '大工具', '节点编辑、推理与工作流编排工具'],
    ['lllyasviel/fooocus', '大工具', '图像生成、修补和增强工作台'],
    ['microsoft/powertoys', '大工具', '多模块桌面实用工具集'],
    ['codeeditapp/codeedit', '大工具', '多功能代码编辑环境'],
    ['jgraph/drawio', '大工具', '多图形类别的完整图表编辑器'],
    ['localsend/localsend', '小工具', '专注于设备间文件传输'],
    ['microsoft/markitdown', '小工具', '集中解决文档转 Markdown'],
    ['burntsushi/ripgrep', '小工具', '单一代码搜索任务'],
    ['yt-dlp/yt-dlp', '小工具', '以媒体下载为核心任务'],
    ['sunshinestream/sunshine', '小工具', '专注于游戏串流服务'],
    ['airwindows/airwindows', '插件扩展', '音频效果器插件集合'],
    ['basedhardware/omi', '硬件固件', '可穿戴设备与配套软硬件'],
    ['karpathy/llm.c', '知识教程', '展示大模型训练实现，非模型权重'],
    ['openttd/openttd', '模板成品', '可玩的模拟经营游戏成品']
  ].map(([id, kind, why]) => [id, [kind, why]]));

  // Bound work before any normalization, including on malformed imported cards.
  const list = (value, limit) => Array.isArray(value) ? value.slice(0, limit) : [];
  const clean = (value, limit) => typeof value !== 'string' ? '' : value.slice(0, limit)
    .normalize('NFKC').slice(0, limit).toLowerCase().replace(/[\r\n]+/g, ';')
    .replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/https?:\/\/[^\s;)]+|<[^<>]{0,300}>/g, ' ')
    .replace(/[`*]/g, '').replace(/[_‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();

  // Negation belongs to a clause, not a whole description. Keep explicit
  // absence (e.g. “无需注册”) available as a positive claim in its own right.
  function excluded(text, start, end) {
    const before = text.slice(Math.max(0, start - 55), start)
      .split(/[。;.!?,:|]|但是?|不过|而是|仅支持|(?:无需|不用|不需要)(?:登录|注册|联网|密钥|配置)|\b(?:but|instead|however)\b/).pop();
    const after = text.slice(end, end + 40);
    return /\b(?:no|without) (?:login|registration|account|sign[ -]?(?:in|up)) (?:or|and) $/.test(before) ||
      /(?:不|免|无|没有|并非|无需|不必|不用|不要求) ?$/.test(before) ||
      /(?:不支持|不再|不提供|不含|不兼容|不能|无法|不可|不需(?:要)?|无需|不依赖|并非|不是|并不|尚未|暂未|暂不|未实现|未提供|未发布|未上传|没有|计划支持|将来支持|待支持|仅限于未来|不允许|别用|不适用|非)(?:[a-z0-9 +./-]{0,26}|[\u3400-\u9fff]{0,5})$/.test(before) ||
      /\b(?:no(?:t| longer)?|never|without|cannot|can['’]t|doesn['’]t|don['’]t|unsupported|except|unlike|planned|coming soon|todo)\b(?! (?:key|account|login|registration|internet|gpu|server)\b)[^;,.!?]{0,35}$/.test(before) ||
      /^ ?(?:版)?(?:尚未|暂不|不支持|不兼容|不可用|未适配|计划中|即将推出|待开发|未发布|未提供|尚无)|^ ?(?:(?:is|are|support|version) ){0,2}(?:not (?:yet )?(?:supported|available|compatible|implemented|required)|unsupported|only planned|coming soon)\b/.test(after);
  }

  // Each rule scans one compact index. Reasons contain the matched vocabulary,
  // not a copy of a README line, a URL, an asset name or a user-provided query.
  function index(rows) {
    let text = '';
    const sources = [];
    for (const [label, value] of rows) if (value) {
      text += value + ';';
      sources.push([label, text.length]);
    }
    return (pattern, hint) => {
      if (!text) return '';
      let offset = 0;
      for (let tries = 0; tries < 12; tries++) {
        const match = pattern.exec(text.slice(offset));
        if (!match) break;
        const start = offset + match.index;
        offset = start + match[0].length;
        if (excluded(text, start, offset)) continue;
        const source = sources.find(([, end]) => start + Number(match[0].startsWith(';')) < end)[0];
        return source + '：' + (hint || `“${match[0].trim().slice(0, 32)}”`);
      }
      return '';
    };
  }

  // Markdown is data, never HTML. Keep a small outline and identify direct
  // statements separately from quoted examples, code, links and roadmaps.
  function documentParts(value) {
    const lines = typeof value === 'string' ? value.slice(0, 32000).split(/\r?\n/, 800) : [];
    const headings = [], intro = [], install = [], body = [];
    let fence = '', section = '', skip = false;
    for (const raw of lines) {
      const line = raw.slice(0, 700).trim();
      if (/^(```|~~~)/.test(line)) {
        if (!fence || line.startsWith(fence)) fence = fence ? '' : line.slice(0,3);
        continue;
      }
      if (fence || !line || /^>|^!\[|^<!--/.test(line)) continue;
      const s = clean(line, 700);
      if (/^#{1,6} /.test(s)) {
        section = s.replace(/^#+ /,'');
        skip = /^(?:比较|竞品|相关项目|参考资料|未来|计划|示例数据|路线图|alternatives|roadmap|comparison|related projects|references|todo|planned features)\b/i.test(section) || /^(?:比较|竞品|相关项目|参考资料|未来|计划|示例数据|路线图)/.test(section);
        if (!skip && headings.length < 32) headings.push(section.slice(0,96));
      }
      if (skip || /(?:即将|以后|计划|将会|敬请期待|示例文本|\b(?:todo|planned|eventually|future release|coming soon|example text|competitors?)\b)/.test(s)) continue;
      if (intro.length < 5 && !/^##/.test(s)) intro.push(s);
      if (/安装|部署|使用方法|前置条件|依赖|费用|价格|条件|要求|\b(?:installation|install|usage|pricing|requirements|dependencies|getting started)\b/.test(section)) install.push(s);
      else body.push(s);
    }
    const preview = intro.join(';').slice(0,600);
    const rows = [['README 标题', headings[0]], ['README 开头',preview],
      ['README 安装与条件',install.join(';').slice(0,4200)], ['README',body.join(';').slice(0,11200)]];
    // Count each line once for language/length estimates; headings and intro
    // are repeated in the search index only to attach more specific sources.
    return {headings, rows, preview, text:rows.slice(2).map(r=>r[1]).filter(Boolean).join(';')};
  }

  function evidence(x, proof) {
    const summary = [
      ['核验简介', clean(proof.desc, 1000)], ['项目简介', clean(x.desc, 1000)],
      ['中文简介', clean(x.zh, 800)], ['标题', clean(x.title, 180)]
    ];
    const topics = [['核验主题', proof.topics], ['项目主题', x.topics]].map(([label, items]) =>
      [label, list(items, 32).map(v => clean(v, 64)).filter(Boolean).join(';')]);
    const document = documentParts(proof.readme), readme = document.text;
    const lead = ['README 开头', document.preview];
    // Translation, repository name and topics are not evidence of a price,
    // prerequisite, installation method or documentation language.
    const direct = [...summary.slice(0,2), ...document.rows];
    const name = typeof x.id === 'string' && /^[a-z\d][a-z\d-]{0,38}\/[\w.-]{1,100}$/i.test(x.id) ? x.id.toLowerCase() : '';
    const words = name && clean(x.id.split('/')[1].replace(/([a-z\d])([A-Z])/g,'$1 $2').replace(/[-_.]+/g,' '),160);
    // Type is about this repository, not something it uses, hosts or targets.
    const subject = ([source, text]) => [source, text
      .replace(/\b(?:based on|powered by|built (?:on|with)|written in|using|for|supports?|compatible with|integrates? with|(?:comes )?with (?:an? )?(?:tutorial|guide|example|extension|optional|plugin)) [^;,.!?]*/g, ';')
      .replace(/(?:附带?|配有|提供|含有)(?:完整|入门|使用|安装|开发|示例)?(?:教程|指南|例子|示例代码)/g, '')
      .replace(/(?:使用|采用|基于|依赖|适配|支持|兼容)[^;。，,]{1,28}?(?:框架|组件库|编程语言|插件|操作系统|数据库|引擎|模型|平台)(?:编写|开发|构建)?的?/g, '')];
    const agentRows = [...summary, lead].map(([label, text]) => [label, text
      .replace(/\[[^\]]{0,120}\]\([^)]{0,320}\)/g,';')
      .replace(/\b(?:user|real[ -]estate|travel|insurance|sales|ssh|monitoring|football|game)[ -]agents?\b/g,'unrelated')
      .replace(/(?:\b(?:built|written|created|generated|powered) (?:with|using|by)|(?:由|使用|用(?!的|于|来)) ?[^;。,]{1,30}?(?:生成|编写|写的|开发的|构建))[^;。,]*/g,';')]);
    return {
      name, readme, headings: document.headings, summary: index(summary), topics: index(topics),
      identity:index(agentRows),
      artifact:index(agentRows.map(([label,text])=>[label,text
        .replace(/\b(?:uses?|integrates? with|based on|supports?|supporting|compatible with|connects? to|works? with|for|using) [^;,.!?]*/g,';')
        .replace(/(?:兼容|支持|使用|基于|接入|连接|依赖) ?(?:外部|第三方|任意|已有)? ?(?:mcp[ -]?(?:servers?|clients?|服务端|服务器|客户端)|(?:agent[ -]?)?skills?\b|智能体技能)/g,';') ])),
      direct:index(direct),
      verified: index([subject(summary[0])]), subject: index(summary.map(subject)),
      main: index([...summary, ...topics, lead]),
      full: index([...summary, ...document.rows, ...topics]),
      intro: index([subject(lead)]), repo: index([['仓库名',name.split('/')[1]],['仓库名',words]])
    };
  }

  const browserPlugin = /浏览器(?:扩展|插件)|(?:chrome|firefox|edge|safari) ?(?:插件|扩展)|\b(?:browser|chrome|firefox|edge|safari)[ -](?:extension|add-?on|plug-?in)\b|\bwebextension\b/;
  const template = /模板(?:项目|仓库|成品)?(?!引擎|库|生成器)|脚手架|样板工程|开源成品|成品源码|\b(?:boilerplate|starter[ -](?:kit|project|template)|(?:app|website|project|blog|repository|site|portfolio)[ -]template|scaffold)\b/;
  const life = /生活|人生|租房|租赁|通勤|求职|省钱|理财|衣食住行|个人成长|日常经验|居家|买房|\b(?:life[ -](?:lessons|skills|hacks?|advice|tips?)|daily life|personal finance|frugal living|renting|housing)\b/;
  const readingList = /书单|书目|读书|书籍|电子书|阅读(?:清单|列表|笔记|指南)|\b(?:reading[ -]list|book[ -]list|books?|e-?books?)\b/;
  const guide = /指南|攻略|知识库笔记|\b(?:guide|guides)\b/;
  const kinds = [
    ['知识教程', /教程|(?:入门|知识|学习|避坑|求职|部署|安装|开发|新手|编程|租房)指南|生活经验|经验(?:分享|总结|手册)|生存手册|教学|教材|学习路线|速查表|学习笔记|读书笔记|课程笔记|示例代码|课程资料|知识手册|\b(?:tutorials?|textbook|handbook|cookbook|roadmap|cheat[ -]?sheet|crash course|sample code|learning resources|step-by-step guide|life lessons|how-to guide|study notes|field guide|guides? to)\b/],
    ['数据资源', /推荐书目|书单|阅读清单|资源(?:导航|索引|汇总|目录|大全|推荐)|网址导航|链接(?:集合|清单|汇总)|工具清单|知识清单|\b(?:reading[ -]list|book[ -]list|resource directory|list of (?:links|books|resources)|curated (?:links|resources))\b/],
    ['数据资源', /数据集(?!管理|处理|查看|工具)|语料库|素材包|图标集|资源(?:清单|合集|列表)|精选(?:列表|合集|资源)|\b(?:datasets?|corpus|icon[ -](?:set|pack)|curated (?:list|collection)|collection of (?:links|resources)|awesome-list)\b(?! (?:manager|viewer|tool))/],
    ['模板成品', template],
    ['插件扩展', browserPlugin],
    ['插件扩展', /插件(?!管理|系统|机制|开发|框架|化)|扩展程序|油猴脚本|\b(?:plug-?in|add-?on|userscript|(?:vscode|vs code|visual studio code|editor)[ -]extension)\b(?! (?:manager|system|framework|api|development))/],
    ['库与组件', /(?:组件|工具|算法|函数|开发|接口|软件|客户端|标准|图表|依赖|运行时)库|(?:一个|代码|封装的|的)库|可复用组件|开发包|\b(?:library|sdk|bindings?|wrapper|ui components?|component[ -](?:kit|library)|client library)\b(?! (?:manager|of (?:books|music)))/],
    ['框架', /(?:开发|应用|测试|前端|后端|训练|轻量级|服务|跨平台)?框架(?!编写|开发的|教程)|\bframework\b/],
    ['编程语言', /(?:编程|程序设计|脚本)语言(?!的|学习|工具|插件|教程|服务|支持)|\b(?:programming|scripting)[ -]language\b(?! (?:server|tutorial|tools?|support|extension))/],
    ['硬件固件', /固件(?!下载|管理|更新)|开源硬件|电路板|原理图|硬件设计|掌上(?:电脑| ?linux)|\b(?:firmware|open[ -]hardware|pcb|circuit board|handheld linux|hardware design)\b/],
    ['平台系统', /(?:管理|协作|开发|运维|监控|编排|社交|办公|调度|服务|知识库|自动化|一体化|多用户|企业级|设计)(?:平台|系统)|多租户|自托管平台|\b(?<!cross[- ])(?<!multi[- ])(?:platform|management system|erp|crm|cms|multi-tenant)\b(?![- ](?:independent|agnostic))/],
    ['大工具', /完整(?:的)?(?:工具链|套件)|一站式|一体化|多功能|工具套件|工具集|工作台|集成开发环境|代码编辑器|视频编辑器|\b(?:suite|all-in-one|multi-?purpose|full-featured|collection of utilities|ide|workbench|(?:video|image|code|audio) editor)\b/],
    ['小工具', /小工具|实用工具|轻量(?:级)?工具|单一功能|转换器|播放器|下载器|翻译器|计算器|取色器|剪贴板|截图|重命名|压缩工具|文件传输|\b(?:utility|converter|downloader|renamer|calculator|clipboard|file[ -]sharing|color[ -]picker|screenshot|player|command[ -]line tool|cli tool)\b/],
    ['底座', /操作系统(?:内核)?|数据库(?:引擎|内核|系统)?(?!工具|管理|客户端|连接|驱动)|(?:语言|容器|脚本|应用)运行时|(?:渲染|游戏|推理|搜索|存储|浏览器|模板)引擎|编译器|基础设施|\b(?:operating[ -]system|(?:linux|os) kernel|(?:database|game|rendering|inference|storage|template)[ -]engine|runtime|compiler|database|infrastructure)\b(?! (?:client|gui|tool|driver|manager|viewer|browser))/],
    ['AI 模型', /(?:预训练|基础|大语言|大规模语言|扩散|多模态|生成式|视觉|语音识别|ai ?)模型(?!的|训练|工具|应用|部署|服务|推理|管理)|(?:发布|开源|提供)(?:了)?(?:大模型|模型权重)|\b(?:pre-?trained|large[ -]language|foundation|diffusion|vision|multimodal|open[ -]weight|ai)[ -]models?\b(?! (?:training|serving|tool|inference|runner|gui|manager|api|client))|\b(?:model weights|pretrained checkpoints?)\b/],
    ['小工具', /工具(?!包|链|平台|库|集)|(?:桌面|手机|安卓|原生)应用|助手|客户端|\b(?:tool|cli|applet|(?:desktop|mobile|android|ios|windows|linux|macos|native) app(?:lication)?)\b/],
    ['模板成品', /(?:独立|开源|模拟经营)游戏|\b(?:simulation game|open[ -]source game)\b/],
    ['其他', /艺术项目|个人档案|组织介绍|\b(?:profile readme|art project|community profile)\b/]
  ];

  function classify(e, add, primary) {
    const known = editorial.get(e.name);
    if (known) return add('kind', known[0], '本地编辑判断：' + known[1]);
    if (primary) return add('kind', ...primary);
    const awesome = e.repo(/^awesome[-.]/);
    for (const match of [e.verified, e.subject, e.summary, e.intro, e.topics, e.repo]) {
      if (match===e.repo && awesome) return add('kind', '数据资源', awesome + '（推测为资源集）');
      for (const [kind, re] of kinds) {
        const why = match(re);
        if (!why) continue;
        const scope = kind === '大工具' ? '，多功能工作区或套件' : kind === '小工具' ? '，推测以单项任务为主' : '';
        return add('kind', kind, why + scope);
      }
    }
    const weak = e.main(guide) || e.repo(guide);
    if (weak && e.headings.length>=3 && e.intro(guide))
      return add('kind','知识教程','README 标题与多个章节：推测为知识指南');
    if (weak) return add('kind','知识教程',`${weak}（仅为指南线索，弱推测）`);
  }

  // Delivery format, consumer and compatible host are independent. A CLI can
  // ship an optional skill; a tutorial ABOUT a skill isn't a skill at all.
  const clients = [
    ['Claude Code','claude[ -]?code'],['Codex','(?:openai[ -])?codex(?:[ -]cli)?'],
    ['Cursor','cursor(?:[ -]ide)?'],['GitHub Copilot','github[ -]copilot'],
    ['Gemini CLI','gemini[ -]cli'],['OpenCode','open[ -]?code'],['OpenClaw','open[ -]?claw'],
    ['Windsurf','windsurf'],['Cline','cline'],['Claude Desktop','claude[ -]desktop']
  ];
  const agentHost = '(?:'+clients.map(([,word])=>word).join('|')+')';
  const marker = new RegExp('\\b'+agentHost+'\\b|\\b(?:skills?|agents?|agentic|sub-?agents?|mcp|prompts?|n8n|dify|model context protocol|llms?|ai|(?:claude|gemini|copilot-instructions)\\.md)\\b|\\.cursorrules\\b|智能体|子代理|提示[词语]|技能包|大模型');
  const hostMention = new RegExp('\\b'+agentHost+'\\b');
  const skillTarget = new RegExp('(?:\\bagents?\\b|智能体|'+hostMention.source+'|\\bclaude\\b)[ -]?(?:(?:使用|调用|用|专用)?的 ?)?(?:skills?\\b|技能)');
  const skillFor = new RegExp('(?:\\bskills?\\b|技能)(?:[ -]?(?:合集|包|集|pack|collection))?[ -]?(?:for|适用于?|适配|面向) ?(?:ai |coding )?(?:agents?\\b|智能体|'+agentHost+'\\b)');
  const relatedHost = clients.map(([name,word])=>{
    const target='\\b'+word+'\\b';
    const join='(?: ?(?:, ?(?:and |or )?|、|/|&|和|与|及|或|and|or) ?)';
    return [name,
      new RegExp('(?:\\b(?:for|supports?|on|compatible with|works? with|install (?:in|into)|targeting) |适配|支持|适用于?|兼容|面向|供|给|用于|专为) ?(?:'+agentHost+join+'){0,6}'+target+'|'+target+'[ -]?(?:的 ?)?(?:skills?\\b|hooks?\\b|rules?\\b|plugins?\\b|sub-?agents?\\b|extensions?\\b|技能|插件|专用|规则|适配|可用|子代理|钩子)'),
      new RegExp(target+' ?(?:暂不支持|不支持|不兼容|未适配|(?:support )?(?:is )?(?:unsupported|not (?:yet )?(?:supported|available)))|(?:不兼容|不支持|不适用|未适配|不适配|尚未支持|\\b(?:not (?:for|compatible with)|no support for|does not support) ) ?'+target),
      new RegExp(target+'[ -](?:skills?|rules?|plugins?|hooks?|sub-?agents?)\\b')];
  });

  const skillCollections = new Set(['anthropics/skills','openai/skills','vercel-labs/agent-skills']);
  function agentTraits(e, proof, add, deny, skillBlocked, cachedTree) {
    const tree = proof.skillTree, count = Number.isSafeInteger(tree?.count) && tree.count>0 && tree.count<=12000 ? tree.count : 0;
    const byTree = count ? `核验目录：${tree.truncated?'至少 ':''}${count} 份 SKILL.md，按文件名推测` : '';
    const known = skillCollections.has(e.name) ? '本地编辑判断：已知的 Agent Skills 合集' : '';
    const {identity, artifact, repo, topics} = e;
    if (!byTree && !known && !identity(marker) && !topics(marker) && !repo(marker) && !/\bskill\.md\b/.test(e.readme)) return;
    let primary;
    const type = (kind, why) => { if (why && !primary) primary=[kind,why]; };
    const form = (v, why) => add('form',v,why);
    const role = (v, why) => add('agent',v,why);
    const about = /\b(?:agents?|agentic|sub-?agents?|mcp|model context protocol|claude[ -]code|codex cli|openclaw)\b|智能体|子代理/;
    const named = re => topics(re,'匹配专用主题，推测') || repo(re,'匹配专用名称，推测');
    const skills = artifact(skillTarget,'明确描述面向智能体的技能') || identity(skillFor,'供智能体使用的技能');
    const skillName = !identity(/\b(?:supports?|compatible with|integrates? with) (?:[\w-]+ ){0,3}skills?\b|(?:支持|兼容|适配|接入).{0,14}(?:skills?|技能)/) &&
      named(/\b(?:claude(?:[ -]code)?|codex|agent|openclaw|cursor|opencode|gemini[ -]cli)[ -]skills?\b/);
    const specific = skills || skillName || known || byTree;
    const learning = identity(/(?:how to (?:build|create|write|make)|tutorials?|guide to|learn to (?:build|create)|course on|specification for|skills? specification)\b|教程|如何(?:编写|开发|创建)|(?:技能|skills?) ?(?:规范|开发指南)|入门课程/,'技能或智能体的教程、规范') ||
      repo(/\b(?:tutorial|course|cookbook|guide)\b/,'教程类仓库名，推测');
    const directory = identity(/\b(?:curated (?:list|links?|directory)|(?:list|directory|index|catalog(?:ue)?) of|awesome[ -](?:list|collection)|links to|registry of|(?:mcp servers?|skills?)[ -](?:list|index|directory))\b|资源导航|导航站|链接(?:合集|清单)|(?:技能|skills?|mcp ?服务(?:器|端)?) ?(?:清单|索引|目录导航|导航|推荐列表|收录)|精选列表/,'目录、索引或外部链接清单') ||
      repo(/^awesome[-. ]/,'Awesome 索引，推测');
    const manager = identity(/\b(?:skills?(?:\.md)?[ -](?:manager|installer|validator|linter|generator|builder|creator|marketplace|registry|hub|cli|management)|(?:manage|managing|install and manage|discover and install|validate|create and manage|(?:tool|cli|app) (?:to install|for installing)) (?:your )?(?:agent |claude(?: code)? )?skills)\b|(?:技能|skills?) ?(?:包)?(?:管理器|管理工具|安装器|生成器|校验器|市场|商店)|管理(?:和安装)?(?:智能体| ?agent ?)?(?:技能|skills?)/,'管理、制作或分发技能的工具') ||
      named(/\bskills?[ -](?:manager|installer|hub|marketplace|registry|creator)\b/);
    const context = specific || identity(about) || topics(about) || identity(/\bskill\.md\b/) || repo(/\b(?:agent[ -](?:skills?|tools?|sdk|framework)|mcp[ -](?:sdk|server|client))\b/);
    function hosts() {
      for (const [name,match,unsupported,re] of relatedHost) {
        const why = (count && list(tree.clients,10).includes(name) && byTree) || identity(match,`标明面向 ${name}`) ||
          (e.readme && e.direct(match,`有 ${name} 适配线索，推测`)) || named(re);
        add('client',name,why);
        deny('client',name,e.direct(unsupported,`资料明确不支持 ${name}`));
      }
    }
    if (context && (learning || (directory && !manager))) {
      const why=learning || directory;
      role('学习与索引',why);
      if (!learning && specific) form('Skill 索引',why);
      type(learning?'知识教程':'数据资源',why);
      // An index can also ship its own skills. Only a checked directory
      // (not an advertised number of links) can override the default.
      if (!count) { if (directory && specific) hosts(); return primary; }
    }
    if (manager && (context || identity(hostMention))) {
      form('Skill 管理',manager);role('运行与管理',manager);type('小工具',manager);
    }
    const installed = e.direct(/(?:^|;| )(?:\.[\w-]+\/)?skills\/[\w.-]{1,90}\/skill\.md\b|(?:includes?|contains?|provides?|ships? with) (?:an? |the )?(?:root )?skill\.md\b|\b(?:an?|one|single) skill\.md file for\b|(?:含有|附带|包含|提供|内置)(?:了|一份)? ?skill\.md\b|(?:\.claude|\.agents|\.codex)\/skills\/[\w.-]{1,90}\//,'说明中有技能文件或安装路径线索，推测');
    const skill = !skillBlocked && (byTree || (!manager && (skills || installed || known || skillName)));
    const skillOnly = skill && !identity(/\b(?:ships? with|bundled? with|supports?|includes?|optionally|optional|integrates? with|(?:cli|server|app|plugin) with)\b[^;]{0,24}\bskills?\b|(?:另附|附带|自带|支持|内置|随附|可选|同时提供)[^;]{0,12}(?:技能|skills?\b)/);
    if (skill) {
      form('Skill',skill);
      // A cached directory decision already includes a subtype if known.
      // Do not invent a count after reopening a truncated result.
      const bundle = count || cachedTree ? count>=2 && byTree : known || identity(/\b(?:collection of|set of|bundle of|pack of|library of|multiple|several|\d{2,}|[2-9]) (?:[\w-]+ ){0,5}skills\b|\bskills?[ -](?:collection|bundle|pack|library)\b|(?:技能|skills?) ?(?:包合集|合集|集合|套装|集|组合|库)|(?:多项|多个|一组|一套|多种)[^;]{0,16}(?:技能|skills?\b)/,'有多项技能的说明');
      const single = count || cachedTree ? count===1 && !tree.truncated && byTree : identity(/\b(?:an?|one|single|standalone) (?:[\w-]+ ){0,5}skill\b(?![ -](?:pack|bundle|collection|manager))|\b(?:agent|claude code|codex) skill(?: for |:|(?=;))|(?:单个|单项|一个|一项|一款)[^;]{0,14}(?:技能|skill\b)/,'单项技能的描述，推测');
      if (bundle) form('Skill 合集',bundle);
      else if (single) form('单项 Skill',single);
      if (skillOnly && (skills || known || skillName || ((installed || tree?.root) && !e.subject(/\b(?:cli|framework|app|sdk|library|platform|server|plugin|editor)\b|应用|平台|框架|插件|工具|客户端/)))) type('Agent Skill',skill);
    }
    const mcpSdk = identity(/\b(?:mcp|model context protocol)[ -](?:sdk|framework|library|developer kit)\b|\b(?:sdk|framework) for (?:building )?mcp\b|mcp ?(?:开发包|开发框架|工具包)/,'MCP 开发工具包') || named(/\bmcp[ -]sdk\b/);
    const mcpManager = identity(/\b(?:mcp[ -]servers? (?:manager|installer|management|registry|dashboard)|(?:managing|manage) mcp servers)\b|mcp ?(?:服务器|服务端)?管理/,'MCP 服务管理工具');
    if (mcpManager) {role('运行与管理',mcpManager);type('小工具',mcpManager);}
    const server = !mcpSdk && !mcpManager && (artifact(/\b(?:mcp|model context protocol)(?: \(mcp\))?[ -]?servers?\b|\bmcp ?(?:服务端|服务器|服务(?!器?开发))/,'以 MCP 服务端提供能力') || named(/\bmcp[ -]servers?\b/));
    const client = !mcpSdk && (artifact(/\b(?:mcp|model context protocol)[ -]?clients?\b|\bmcp ?客户端/,'MCP 客户端') || named(/\bmcp[ -]client\b/));
    form('MCP SDK',mcpSdk);form('MCP 服务端',server);form('MCP 客户端',client);
    if (client) role('运行与管理',client);
    type('库与组件',mcpSdk);type('MCP 服务',server);type('小工具',client);

    const toolkit = artifact(/\b(?:(?:multi[ -]?)?(?:ai |llm |coding )?agents?|agentic)[ -](?:development[ -])?(?:framework|sdk|toolkit|development kit)\b|(?:智能体|\bagents?\b) ?(?:开发|编排)?(?:框架|开发包|工具包|sdk)|(?:开发|构建|编排)(?:多|ai ?)?(?:智能体|agents?)的?(?:框架|开发包)/,'智能体开发框架或 SDK') ||
      identity(/\b(?:framework|sdk|library|toolkit) (?:for|to) (?:building|build|creating|create|developing|develop|orchestrating) (?:[\w-]+ ){0,3}agents?\b|(?:构建|开发|编排) ?(?:多|ai ?)?(?:智能体|agents?\b) ?的? ?(?:开发)?(?:框架|sdk|工具包)/,'用于构建智能体的开发工具') || named(/\bagents?[ -](?:framework|sdk)\b/);
    const building = identity(/\b(?:build|building|create|creating|develop|developing|orchestrate) (?:[\w-]+ ){0,3}(?:ai |llm |autonomous |coding )agents?\b|(?:构建|创建|开发|编排) ?(?:自己的|自定义|多|ai ?){0,2}(?:智能体|agents?\b)/,'用于构建或编排智能体');
    form('框架与 SDK',toolkit);
    role('开发 Agent',toolkit || building || mcpSdk);
    if (toolkit) type(identity(/\bsdk\b|开发包/)?'库与组件':'框架',toolkit);
    const workspace = !toolkit && identity(/\b(?:multi[ -]?|coding[ -]|ai[ -])agents?[ -](?:workbench|workspace|ide)\b|\b(?:workbench|workspace|ide) for (?:multiple |parallel )?(?:coding |ai )agents\b|(?:多|编程|编码) ?(?:智能体|agents?\b) ?(?:协作|桌面)?工作台|\borchestrate agents in (?:separate |parallel )?workspaces\b/,'用于管理多个编程智能体的工作台');
    if (!primary && workspace) type('大工具',workspace);
    const operating = workspace || identity(/(?:运行|部署|托管|管理|监控) ?(?:和管理|多个|多|ai ?|开源)?(?:智能体| ?agents?\b)|(?:智能体|agent) ?(?:管理|运行|托管)?平台|\b(?:run|host|manage|deploy|monitor) (?:your |multiple )?(?:ai |llm |coding )?agents\b|\b(?:agent[ -](?:ops|runtime|platform|orchestrator)|agentops)\b/,'运行、部署或管理智能体');
    role('运行与管理',operating);
    const target = identity(/(?:给|供|为|面向|专为|适用于|用于) ?(?:ai ?|编程|编码|代码|大模型|各类)?(?:智能体|agents?\b) ?(?:调用|使用|用|执行|操作|设计|打造|准备|集成|的|而建)|\b(?:tools?|tools? kit|utilities|browser|cli|api|connector|automation|search|interface|built|designed|made|optimized|tooling) (?:specifically )?for (?:[\w-]+ ){0,2}agents?\b|\b(?:agents?[ -](?:tools?|friendly|first)|agentic tools?)\b|(?:智能体|agent) ?(?:可调用|专用|工具)/,'明确供智能体调用或使用') || named(/(?<!user[ -])\bagent[ -](?:tools?|friendly)\b/);
    const rule = artifact(/\b(?:cursor[ -]rules?|agent (?:instructions|rules))\b|(?:智能体|agent|cursor|claude code) ?(?:指令集|规则集?|行为规则)/,'助手指令或规则集') ||
      artifact(/(?:^|;|templates? for |collection of |示例|模板|规则) ?(?:#+ )?(?:(?:agents|claude|gemini|copilot-instructions)\.md|\.cursorrules)\b(?=$|;|[ -](?:examples?|templates?|files?|collection|rules?|for|参考|模板|范例)| ?(?:参考|模板|范例|示例))/,'助手指令文件或模板') || named(/\b(?:cursor[ -]rules|agent[ -]instructions)\b/);
    const prompt = artifact(/(?:提示词|提示语)(?:模板|合集|集合|清单|库|大全|集)|系统提示词(?!生成)|\b(?:system prompts?|prompt[ -](?:templates?|library|collection|pack)|(?:collection|library|set) of (?:[\w-]+ ){0,3}prompts?)\b/,'提示词或提示词模板') ||
      identity(/\bprompts? for (?:ai )?agents?\b|(?:智能体|agent) ?(?:专用|用的|的)?提示词(?!生成)/,'面向智能体的提示词');
    const workflow = identity(/(?:n8n|dify|ai|智能体|agentic|agents?) ?(?:自动化)?工作流(?!引擎|平台|管理)|\b(?:n8n|dify|ai|agents?|agentic)[ -]workflows?\b(?! (?:engine|platform|builder|orchestration))|\bworkflow templates? for (?:n8n|dify)\b/,'AI 或自动化工作流');
    form('指令规则',rule);form('提示词',prompt);form('工作流',workflow);
    type('提示词与规则',rule || prompt);type('自动化工作流',workflow);
    const integrations = [
      ['子代理', /\bsub[ -]?agents?\b|子(?:代理|智能体)/],
      ['Hooks', /\bhooks?\b|钩子/],
      ['Agent 插件', /\b(?:plugins?|extensions?|add-?ons?)\b|插件|扩展包/]
    ];
    const agentContext = identity(about) || identity(hostMention) || named(/\b(?:claude[ -]code|openclaw)[ -](?:hooks?|plugins?|subagents?)\b/);
    let extension;
    const extensionContext = identity(hostMention) || identity(/\b(?:agentic|sub-?agents?|agents?)\b|智能体|子代理/) ||
      named(/\b(?:claude[ -]code|openclaw)[ -](?:hooks?|plugins?|subagents?)\b/);
    if (extensionContext) for (const [value, re] of integrations) {
      const why = artifact(re,'助手扩展形态：'+value);
      if (why) {form(value,why);extension ||= why;}
    }
    type('插件扩展',extension);
    if (!primary && !building && !skill && target) {
      form('Agent 工具',target);type('小工具',target);
    }
    const infrastructure = [
      ['记忆与检索', /\b(?:memory (?:layer|system|store|provider|for)|long[ -]term memory|agent[ -]memory|retrieval for)\b|(?:智能体|agent) ?(?:长期)?记忆|长期记忆(?:库|层|系统)/],
      ['评测与观测', /\b(?:evals?|evaluat(?:e|ion|ing)|observability|benchmarks?|tracing)\b|评(?:测|估)|可观测|链路追踪/],
      ['执行沙箱', /\bsandbox(?:es|ed)?\b|执行沙箱|隔离执行/]
    ];
    let component;
    if (context) for (const [value, re] of infrastructure) {
      const why=identity(re,'智能体配套：'+value);
      if (why) {form(value,why);component ||= why;role(value==='评测与观测'?'开发 Agent':'运行与管理',why);}
    }
    if (!primary && !component && !building && !operating && !target) {
      const body = artifact(/\b(?:ai|autonomous|llm|coding|code|software engineering|browser|personal|research|desktop|computer[ -]use|voice)[ -](?:ai )?agent\b(?![ -](?:tools?|framework|library|agent|platform|benchmark|sdk|runtime|workflow|memory|templates?|examples?))|(?:自主|自治|编码|编程|代码|桌面|研究|个人|通用|浏览器|语音|ai ?)(?:智能体|agent\b)(?!开发|框架|平台|工具|评测|模板)/,'作为智能体执行任务') || topics(/(?:^|;)(?:coding-agent|autonomous-agent)(?=;)/,'智能体成品主题，推测');
      type('AI Agent',body);
    }
    if (!primary && (component || operating)) type('平台系统',identity(/\bplatform\b|平台|系统/,'智能体配套平台'));
    const forAgent=skill || server || extension || rule || (!manager && target) || (prompt && agentContext);
    if (forAgent) role('给 Agent 用',forAgent);
    if (primary || context || agentContext) hosts();
    return primary;
  }

  const fields = [
    ['人工智能', /人工智能|智能体|大模型|语言模型|机器学习|深度学习|神经网络|语音识别|图像生成|生成图像|推理引擎|\b(?:ai|llms?|rag|ml|machine[ -]learning|neural[ -]network|deep[ -]learning|stable[ -]diffusion|chatgpt|openai|transformers|pytorch|tensorflow|language models?|agentic|speech[ -]recognition)\b/],
    ['编程', /编程|开发者|开发工具|程序员|代码|编译器|调试|\b(?:programming|developer|coding|code|ide|debugger|sdk|compiler|devtools)\b/],
    ['效率', /效率|自动化|批量|一键|快捷|待办|翻译|笔记|剪贴板|文件传输|\b(?:productivity|automation|batch|workflow|to-?do|notes?|clipboard|translation|file[ -](?:sharing|transfer)|task[ -]management)\b/],
    ['设计', /设计|建模|图形|绘图|绘画|渲染|原型|流程图|插画|\b(?:design|ux|ui|3d|cad|diagram|graphics|drawing|modeling|rendering|prototyping)\b/],
    ['音视频', /音频|音视频|视频|音效|音乐|剪辑|转码|字幕|播客|串流|\b(?:audio|music|videos?|podcast|streaming|subtitles?|ffmpeg|media player)\b/],
    ['游戏', /游戏|\b(?:games?|gaming|gamedev|minecraft|esports)\b/],
    ['硬件', /硬件|机械臂|电路|固件|树莓派|单片机|嵌入式|\b(?:hardware|firmware|pcb|microcontroller|embedded|robotics|wearable|arduino|raspberry[ -]pi|esp32)\b/],
    ['办公', /办公|文档处理|表格|演示文稿|幻灯片|会议|协作|财务|\b(?:office|excel|powerpoint|spreadsheet|presentations?|pdf|meeting|collaboration)\b/],
    ['教育', /教育|学生|教师|教学|教程|教材|课程|\b(?:education|teaching|tutorials?|classroom|textbook|e-learning)\b/],
    ['网络', /网络(?!模型|训练)|代理服务器|网关|路由器|局域网|\b(?:networking|network|vpn|proxy|dns|router|firewall|gateway|http)\b/],
    ['数据', /数据(?:库|集|处理|分析|可视化|挖掘|科学|管道|管理)|统计分析|\b(?:data[ -](?:science|analytics|visualization|processing|analysis)|database|datasets?|sql|analytics)\b/],
    ['系统', /操作系统|内核|系统管理|运维|文件系统|虚拟机|\b(?:operating[ -]system|kernel|devops|filesystem|virtualization|sysadmin)\b/],
    ['安全', /隐私|加密|安全|防火墙|密码管理|\b(?:security|privacy|encryption|password manager|firewall|cybersecurity)\b/],
    ['趣味', /趣味|娱乐|玩具|整活|宠物|\b(?:fun|toys?|entertainment|memes?|virtual pet)\b/],
    ['生活', life], ['阅读', readingList]
  ];

  function domains(x, e, kind, add) {
    const category = x.cat === 'AI' ? '人工智能' : x.cat;
    if (defs.field.options.includes(category)) add('field', category, '项目卡原分类：' + category);
    for (const [label, re] of fields) add('field', label, e.main(re));
    const implicit = {'编程语言':'编程', '框架':'编程', '库与组件':'编程', 'AI 模型':'人工智能', '硬件固件':'硬件', '知识教程':'教育'}[kind];
    if (implicit && !(reading(kind) && tagsForReading(e))) add('field', implicit, '由项目类型“' + kind + '”推测');
  }
  const tagsForReading = e => e.main(life) || e.main(readingList) || e.main(guide);

  const systems = [
    ['Android', /安卓|\bandroid\b|\bapk\b/],
    ['iOS', /苹果手机|\b(?:ios|ipados|iphone|ipad)\b/],
    ['Windows', /微软视窗|\b(?:windows(?: ?(?:10|11))?|win(?:32|64|10|11))\b/],
    ['macOS', /苹果电脑|\b(?:macos|mac os(?: x)?|os x|mac)\b(?! address)/],
    ['Linux', /\b(?:linux|ubuntu|debian|fedora|archlinux)\b/]
  ];
  const unsupported = systems.map(([,re]) => {
    const target = '(?:' + re.source + ')';
    return new RegExp('(?:不支持|不适用|不兼容|未适配|不提供|not (?:available|supported) (?:on|for)|no support for|does not support) ?'+target+'|'+target+' ?(?:版)?(?:暂不支持|不支持|未适配|不可用|(?:is )?(?:not supported|unsupported|not available))');
  });
  const packages = [
    ['Android', 'APK', /\.apk$/], ['iOS', 'IPA', /\.ipa$/],
    ['Windows', 'EXE / MSI', /\.(?:exe|msi|msix)$/], ['macOS', 'DMG', /\.dmg$/],
    ['Linux', 'Linux 安装包', /\.(?:deb|rpm|appimage|flatpak)$/]
  ];
  const devType = kind => ['编程语言', '框架', '库与组件'].includes(kind);
  const reading = kind => ['知识教程', '数据资源'].includes(kind);
  const oneClick = /一键(?:式)?(?:安装并)?部署|\bone[ -]click (?:deploy(?:ment)?|hosting)\b/;
  const host = /自托管|自建(?:服务|网盘|平台|网站|服务器)|自行部署|私有化部署|部署到(?:自己的)?服务器|\b(?:self[ -]?host(?:able|ed|ing)?|host (?:it |on )?your own|on[ -]premise[s]?)\b/;
  const local = /(?:本地|本机|端侧)(?:离线|运行|推理|模型|大模型|部署|优先| ?ai\b)|离线(?!文档|教程|安装包|下载器)|\b(?:offline|on[ -]device|local[ -](?:first|ai|llms?|inference|models?)|runs? locally)\b/;

  function execution(e, proof, kind, tags, add, deny, signals) {
    // “Docker 教程” describes its subject, not the tutorial's runtime.
    if (reading(kind)) return;
    const {main, full, summary, topics, direct} = e;
    const assets = list(proof.assets, 80).filter(a => typeof a === 'string' && a.length < 220 &&
      !/[\\/<>\s]|(?:debug|symbols|sources?|tests?)[-.]/i.test(a)).map(a => a.toLowerCase());
    for (const [os, label, extension] of packages) if (assets.some(a => extension.test(a))) {
      const why = '核验正式版附件含 ' + label;
      signals['installer'+os]=why;
      add('platform', os, why);
      add('use', '下载就用', why + '，安装条件需复核');
      if (!devType(kind)) add('run', '原生应用', why + '（推测）');
    }
    // If a description names a particular OS, don't widen it with tangential
    // topics (e.g. an iOS topic on an editor described as macOS-only).
    const osClaims = systems.map(([os, re]) => [os, summary(re)]);
    const explicitOS = osClaims.some(([, why]) => why);
    for (const [i, [os, why]] of osClaims.entries()) {
      const claim = why || (!explicitOS && topics(systems[i][1]));
      if (claim) add('platform', os, claim);
      deny('platform', os, direct(unsupported[i]));
    }
    if (e.readme) {
      const supported = index([['README', e.readme.split(/[;.。]/).filter(line => /支持(?:平台|系统)?|适用于|可运行于|运行在|\b(?:supports?|runs? on|available (?:on|for)|supported platforms?|platforms?|installation on)\b/.test(line)).slice(0, 15).map(line => line.slice(0, 180)).join(';')]]);
      for (const [os, re] of systems) add('platform', os, supported(re));
    }
    const os = tags.platform[0];
    add('platform', 'NAS', full(/群晖|威联通|\b(?:nas|synology|qnap|truenas|unraid)\b/));
    add('platform', '树莓派', full(/树莓派|\b(?:raspberry[ -]?pi|raspi|rpi)\b/));
    add('platform', '单片机', full(/单片机|微控制器|\b(?:mcu|microcontrollers?|arduino|esp(?:32|8266)|stm32|rp2040)\b/));
    const extension = main(browserPlugin) || topics(/\b(?:chrome-extension|firefox-addon|web-extension|userscript)\b/);
    const web = main(/网页(?:应用|版|端|工具)|浏览器(?:中|里|内)(?:直接)?(?:运行|打开|使用|访问|做)|在线(?:工具|应用|使用|编辑器)|一个网页|\b(?:web[ -]?(?:app(?:lication)?|ui|interface|client|based)|in[ -]browser|runs? in (?:the |your )?browser|progressive web app|pwa)\b/);
    const docker = full(/\bdocker[ -](?:compose|run|pull|image|container|deployment|install)\b|\b(?:via|using|with|deploy on) docker\b|(?:支持|使用|提供|通过|一键|可用) ?docker\b|\bdocker ?(?:镜像|部署|运行|安装|方式|容器化)/) ||
      (!devType(kind) && topics(/(?:^|;)docker(?=;)/, 'Docker 主题，运行方式待核对'));
    const hosted = full(host);
    const command = main(/命令行|终端(?:工具|程序|应用)|\b(?:cli|command[ -]line|terminal[ -](?:app|tool)|tui)\b/) || full(/\b(?:cli usage|command[ -]line interface)\b/);
    const api = full(/(?:提供|启动|运行|部署) ?(?:rest(?:ful)? ?)?api\b|\bapi ?(?:服务|后端|网关)|\b(?:(?:rest(?:ful)?|http|graphql|web)[ -]api|api[ -](?:service|server|gateway|backend|endpoint)|exposes? an? api)\b(?! (?:client|wrapper|library|sdk))/);
    const server = hosted || api || main(/(?<!mcp )(?<!mcp)服务端|服务器端|后端服务|\b(?:server[ -]side|backend service|web server|server application)\b/);
    add('platform', '浏览器', extension || web);
    add('platform', '服务器', server);
    add('run', '浏览器插件', extension);
    add('run', '网页应用', web);
    add('run', 'Docker', docker);
    add('run', '命令行', command);
    add('run', 'API 服务', api);
    add('run', '本地离线', full(local));
    const app = main(/原生(?:应用|客户端|软件|程序)|桌面(?:应用|程序|客户端|软件)|手机应用|安装包|\b(?:native|desktop|mobile|android|ios|macos|windows)[ -](?:app(?:lication)?s?|client|program)|\bapk\b/);
    if (!devType(kind) && !extension) add('run', '原生应用', app || (os && !web && !command && ['小工具','大工具'].includes(kind) && `推测：${os} 上的${kind}`));
    // A platform or a source-only native app isn't evidence of an installer.
    const download = direct(/下载(?:后)?(?:即用|就用|安装|即可使用)|直接安装|即装即用|(?:提供|下载|发布|获取|含有|包含)(?:了|可用|正式|最新版|安卓|桌面|客户端|预编译| ?apk ?){0,3} ?(?:安装包|apk\b)|安装包下载|绿色免安装|绿色版|\b(?:portable app|prebuilt binaries|download (?:the )?(?:installer|apk)|ready-to-run|install directly|installer (?:available|provided)|apk (?:available|download))\b/);
    add('use', '下载就用', download);
    if (download && /\bapk\b|安卓安装包/.test(download)) {
      signals.installerAndroid=download; add('platform','Android',download);
    }
    deny('use','下载就用',direct(/(?:必须|需要?|仅能|只能)(?:自己|自行|手动|从源码)?编译|仅(?:有|提供)?源码|(?:暂无|不提供|尚未发布|没有|未提供|已移除|不再发布) ?(?:安卓|可用|预编译|官方|二进制|任何)? ?(?:安装包|apk|客户端)|(?:安装包|apk) ?(?:未提供|未发布|不可用|暂缺)|\b(?:source(?: code)?[ -]only|must (?:build|compile) (?:it |this )?from source|(?:no|without) (?:an? |any )?(?:prebuilt binaries|installer|binary releases?|apk)|(?:installer|apk) (?:is )?not available)\b/));
    const online = full(/打开即用|打开就用|在线(?:体验|试用|使用|工具)|浏览器(?:中|里|内)?(?:直接)?(?:打开|访问|使用)|无需安装|\b(?:try (?:it )?online|no install(?:ation)? (?:needed|required)|online demo|use online)\b/);
    add('use', '打开就用', online || (web && !server && !docker && '推测：' + web + '，需确认有可用实例'));
    const deploy = hosted || docker || full(oneClick) || server || full(/需要部署|本地部署|部署使用|\bdeploy to (?:vercel|netlify|heroku|kubernetes)\b/);
    if (deploy) {
      add('use', '部署使用', deploy);
      add('entry', '需要部署', deploy + '（部署路径）');
    }
    add('entry', '需要配置', full(/需要?配置|需要?填写|配置文件|需要?(?:提供|申请|设置)? ?(?:api ?(?:key|密钥)|密钥)|环境变量|\b(?:requires? (?:a |an )?(?:configuration|config file|api[ -]key)|(?:configuration|api[ -]key) (?:is )?required|set (?:the |your )?api[ -]key|environment variables?)\b/));
    add('entry', '开箱即用', full(/开箱即用|即装即用|下载即用|无需配置|零配置|免配置|\b(?:works out of the box|zero[ -]config|no configuration (?:required|needed))\b/) || online);
  }

  // Price and prerequisites must be explicitly stated. Open source, an SPDX
  // license, a local client, Docker or CUDA support alone cannot establish them.
  function conditions(e, kind, add, deny) {
    if (reading(kind)) return;
    const full = e.direct;
    const paid = full(/仅(?:限)?付费|必须付费|付费才能|需要付费|收费软件|并非免费|不是免费|不免费|不再免费|非免费|\b(?:paid only|paid (?:app|software)|not free|no longer free|requires? (?:a )?paid subscription)\b/);
    const free = full(/(?<!限时|试用|首月|部分|临时|个人|学生|教育|商业|注册|获取|提供|赠送|申请|下载|用户)免费(?! ?(?:试用|体验|额度|套餐|版|时长|配额|账号|服务器|密钥|模型|资源|赠送|下载|注册|领取|api|课程|服务|空间|软件基金会|流量|用户|计划|[0-9]))|不收费|零费用|\b(?<![-])free(?: of charge| to use| forever| for (?:everyone|all)|[ -]and[ -]open[ -]?source| (?:utility|app|tool))\b(?! (?:only|for (?:personal|non-commercial)|during|trial))|\bat no cost\b/);
    add('cost','免费',free || full(/(?:^|(?<=[;.!])) ?free(?=[;.!])|\b(?:is|completely|totally) free(?=[;.!])/));
    deny('cost','免费',paid);
    const registration = full(/(?:必须|需要?|要求)(?:先)?(?:登录|注册|创建账号)|\b(?:(?:login|registration|sign[ -]?up|account) (?:is )?required|requires? (?:an? )?(?:login|account|registration|sign[ -]?up))\b/);
    deny('cost','无需注册',registration);
    add('cost', '无需注册', full(/(?:免|无需|不需要|不用|不必|无须)(?:任何|用户|先)?(?:登录|登陆|注册|账号|账户)|\b(?:(?:no|without) (?:an? )?(?:account|registration|login|sign[ -]?(?:up|in))|(?:registration|login|account) (?:is )?not (?:needed|required))\b/));
    const needsKey = full(/(?:必须|需要?|要求)(?:提供|申请|填入|设置|配置)? ?(?:api[ -]?)?(?:key\b|密钥)|\b(?:requires? (?:an? )?(?:api[ -])?key|(?:api[ -])?key (?:is )?required)\b/);
    deny('cost','无需密钥',needsKey);
    add('cost', '无需密钥', full(/(?:免|无需|不需要|不用|不必|无须)(?:申请|填写|提供|使用|配置|任何)? ?(?:api[ -]?)?(?:key\b|密钥)|\b(?:(?:no|without) (?:an? |any )?(?:api[ -])?keys?|(?:api[ -])?key (?:is )?not (?:required|needed))\b/));
    const network = full(/(?:必须|需要?)(?:全程)?(?:联网|连接网络)|\b(?:requires? (?:an? )?internet|internet (?:connection )?required|online only)\b/);
    deny('cost','完全离线',network);
    const offline = full(/(?:完全|全程|纯|全功能|彻底|100% ?)(?:本地)?离线|无需(?:连接网络|联网|网络)|断网可用|\b(?:fully|entirely|completely|100%)[ -]offline\b|\b(?:no internet(?: connection)? (?:needed|required)|without (?:an? )?internet connection|never connects to the internet)\b/);
    add('cost', '完全离线', offline);
    if (!network) add('run', '本地离线', offline);
    deny('cost','需要服务器',full(/(?:无需|不需要|不用)(?:自备)?服务器|\b(?:no server (?:required|needed)|server (?:is )?optional)\b/));
    deny('cost','需要显卡',full(/(?:无需|不需要|不用)(?:独立)?(?:显卡|gpu)|\b(?:no gpu (?:required|needed)|gpu (?:is )?optional)\b/));
    add('cost', '需要服务器', full(/(?:需要?|必须|要求)(?:自备|准备|提供|搭建|使用|租用|有|一台|自己的|远程|云端?){0,3} ?(?:服务器|vps\b)|\b(?:requires? (?:a |your own )?(?:dedicated |remote )?(?:server|vps)|(?:server|vps) (?:is )?required)\b/));
    add('cost', '需要显卡', full(/(?:需要?|必须|要求|至少)(?:配备|提供|使用|有|一张|独立|英伟达|nvidia| ?\d{1,3} ?g[b]? ?){0,3} ?(?:显卡|gpu\b|显存)|\b(?:requires? (?:an? )?(?:nvidia |dedicated |cuda )?gpu|gpu (?:is )?required|gpu[ -]only)\b/));
    add('cost', '按量付费', full(/按(?:调用|使用|用|流|数)?量(?:付费|计费|收费)|按(?:次|token|调用次数)(?:计费|收费|付费)|\b(?:pay[ -](?:as[ -]you[ -]go|per[ -](?:token|request|use|call))|usage[ -]based (?:billing|pricing))\b/));
    add('cost', '付费增强', full(/付费(?:升级|增强|版|功能|解锁|扩展)|订阅解锁|高级功能收费|\b(?:freemium|paid (?:upgrade|features?|tier|plan|add-on)|premium (?:plan|features?|subscription)|pro subscription)\b/));
  }

  function uses(e, kind, tags, add) {
    const isDev = devType(kind) || kind === '底座';
    const forKind = `由项目类型“${kind}”推测`;
    const sample = e.main(template);
    if (isDev || ['插件扩展','AI 模型','Agent Skill','MCP 服务','提示词与规则'].includes(kind)) add('use', '集成使用', forKind);
    if (isDev) add('entry', '面向开发者', forKind);
    if (kind === '知识教程' || kind === 'AI 模型') add('use', '学习研究', forKind);
    if (kind === '数据资源' || kind === 'AI 模型') add('use', '获取资源', forKind);
    if (kind === '数据资源' || kind === '模板成品') add('use', '寻找灵感', forKind);
    add('use', '改造使用', sample || e.main(/二次开发|自由定制|改造使用|可定制|\b(?:customizable|fork and modify|white[ -]label)\b/));
    if (!reading(kind)) add('use', '集成使用', e.main(/可集成|用于集成|(?:另附|附带?|提供|包含) ?(?:sdk|扩展接口|开发包)|\b(?:for integration|integrate into|embeddable|sdk|(?:includes?|provides?) (?:an? )?(?:api|library))\b/));
    add('use', '学习研究', e.main(/学习参考|研究用途|论文实现|教学|\b(?:research|educational|reference implementation)\b/));
    add('use', '寻找灵感', e.main(/灵感|创意参考|\binspiration\b/));
    const audience = [
      ['普通用户', /普通用户|个人用户|日常使用|\b(?:end users?|everyone|personal use)\b/],
      ['办公人员', /办公人员|上班族|\boffice workers?\b/],
      ['学生与教师', /学生|老师|教师|初学者|\b(?:students?|teachers?|beginners?)\b/],
      ['程序员', /程序员|开发者|\b(?:developers?|programmers?)\b/],
      ['AI 爱好者', /模型玩家|ai ?爱好者|\bai enthusiasts?\b/],
      ['内容创作者', /作者|博主|创作|视频制作|图像生成|生成图像|\b(?:creators?|bloggers?|content creation|image generation)\b/],
      ['设计师', /设计师|\bdesigners?\b/],
      ['音视频工作者', /剪辑师|录音师|音乐人|\b(?:video editors?|musicians?|audio producers?)\b/],
      ['服务器与 NAS 玩家', /运维|家庭服务器|\b(?:sysadmins?|homelab)\b/],
      ['硬件玩家', /硬件玩家|创客|\bmakers?\b/],
      ['独立开发者', /独立开发者|个人开发者|\b(?:indie (?:hackers?|developers?)|solopreneurs?)\b/],
      ['企业与团队', /团队|企业|协作|\b(?:teams?|enterprise|collaboration)\b/]
    ];
    for (const [label, re] of audience) add('audience', label, e.main(re));
    const roles = {'办公':'办公人员','教育':'学生与教师','编程':'程序员','人工智能':'AI 爱好者','设计':'设计师','音视频':'音视频工作者','硬件':'硬件玩家'};
    for (const field of tags.field) if (roles[field]) add('audience', roles[field], `按“${field}”领域推测`);
    if (tags.platform.some(p => p === '服务器' || p === 'NAS')) add('audience', '服务器与 NAS 玩家', '按服务端或 NAS 运行环境推测');
    if (!reading(kind) && tags.audience.includes('程序员')) add('entry', '面向开发者', '按面向程序员的用途推测');
    if (!isDev && tags.use.some(t => t === '下载就用' || t === '打开就用')) add('audience', '普通用户', '按直接安装或在线体验路径推测');
  }

  // Release dates, not string sort order or version prefixes, establish cadence.
  // Unknown timestamps do not count as evidence of either activity or inactivity.
  function lifecycle(e, proof, now, add) {
    if (proof.archived === true) return add('stage', '已归档', proof.cardArchive?'项目卡元数据：已标记归档':'核验仓库元数据：已标记归档');
    const day = 86400000;
    const date = value => {
      if (typeof value !== 'string' || value.length > 36 || !/^\d{4}-\d\d-\d\d(?:t\d\d:\d\d:\d\d(?:\.\d+)?(?:z|[+-]\d\d:\d\d))?$/i.test(value)) return 0;
      const t = Date.parse(value);
      return Number.isFinite(now) && t > 0 && t <= now ? t : 0;
    };
    const created = date(proof.created);
    const pushed = date(proof.pushed);
    const validPush = pushed >= created && pushed > 0;
    const releases = new Map();
    for (const v of list(proof.releases, 30)) {
      const at = date(v?.at), tag = clean(v?.tag, 72);
      if (at && at >= created && !/(?:alpha|beta|nightly|snapshot|preview|(?:^|[. -])rc\d*)/.test(tag)) {
        const key = tag || String(at);
        releases.set(key, Math.max(at, releases.get(key) || 0));
      }
    }
    const dates = [...new Set(releases.values())].sort((a, b) => b - a);
    const last = dates[0] || 0;
    const age = created ? Math.floor((now - created) / day) : -1;
    const idle = validPush ? Math.floor((now - Math.max(last, pushed)) / day) : -1;
    const active = validPush && now - pushed <= 180 * day;
    const recent = last && now - last <= 240 * day;
    const span = dates.length ? Math.floor((last - dates[dates.length - 1]) / day) : 0;
    const stable = [...releases.keys()].some(tag => /^v?[1-9]\d{0,3}\.\d{1,4}(?:\.\d{1,4})?$/.test(tag));
    const documented = /安装|快速开始|使用方法|使用说明|部署说明|入门指南|\b(?:installation|usage|quick[ -]?start|getting started|documentation|how to use)\b/.test(e.readme);
    const maintenance = e.full(/仅维护|维护模式|维护阶段|只(?:接受|修复)(?:安全|漏洞|错误)|停止开发|停止维护|不再维护|\b(?:maintenance[ -](?:mode|only)|no longer (?:actively )?maintained|security (?:updates|fixes) only|feature freeze)\b/);
    const trial = e.main(/实验性|实验阶段|概念验证|原型验证|内测阶段|\b(?:experimental|proof[ -]of[ -]concept|prototype|poc|public beta|alpha stage)\b/);
    const dev = e.main(/开发中|正在开发|积极开发|尚未完成|\b(?:under (?:active )?development|work[ -]in[ -]progress|wip|actively developed)\b/);
    if (idle >= 730) return add('stage', '长期沉寂', `核验最近推送与已知发布：至少 ${idle} 天未见活动（推测）`);
    if (maintenance) return add('stage', '维护', maintenance);
    if (trial) return add('stage', '实验', trial);
    if (dev) return add('stage', '开发中', dev);
    if (age >= 730 && active && recent && span >= 90 && dates.length >= 3 && stable && documented) {
      return add('stage', '成熟', `推测：建库 ${age} 天、半年内推送、有使用文档和稳定版，${dates.length} 次发布跨 ${span} 天`);
    }
    if (age >= 60 && active && recent && span >= 14 && dates.length >= 2) {
      return add('stage', '成长', `推测：建库 ${age} 天、半年内推送，${dates.length} 次正式发布跨 ${span} 天且近期有更新`);
    }
    if (age >= 0 && age <= 45 && active && Array.isArray(proof.releases) && !proof.releases.length) {
      return add('stage', '萌芽', `推测：建库仅 ${age} 天、有推送，核验未见正式版`);
    }
    if (active && age >= 0 && pushed > created && (documented || (last && recent))) {
      return add('stage', '开发中', `推测：建库后近期仍有推送，并有${documented ? '使用文档' : '近期正式发布'}`);
    }
  }

  function themes(e, x, proof, kind, tags, add) {
    const {main, full} = e;
    const open = main(/开源|\bopen[ -]?source\b/);
    const alternative = main(/开源平替|平替|开源替代|替代(?:品|方案|工具|软件|项目)|\balternative(?:s)? (?:to|for)\b|\breplacement for\b|\b[a-z][a-z0-9+.-]{1,28} (?:alternatives?|replacement)\b/);
    if (open && alternative) add('theme', '开源平替', `推测：${open}；${alternative}`);
    const direct = [
      ['效率神器', /效率神器|提升(?:工作|使用)?效率|批量(?:处理|操作|转换|重命名)|自动化工作流|\b(?:productivity|workflow automation|batch (?:processing|conversion|renaming))\b/],
      ['黑科技', /黑科技|实时(?:换脸|翻译|动作捕捉)|脑机接口|全息投影|\b(?:brain[ -]computer interface|real[ -]time (?:translation|motion capture)|bci)\b/],
      ['一人开发', /一人开发|一人维护|一个人开发|个人独立开发|由个人开发|单人开发|\b(?:solo[ -](?:developer|project)|one[ -](?:person|man)[ -]project|built by one (?:person|developer))\b/],
      ['隐私优先', /隐私优先|注重隐私|保护隐私|数据不出(?:设备|本地|端)|无追踪|\b(?:privacy[ -](?:first|focused|friendly|preserving|by design)|no tracking|no telemetry|data never leaves)\b/],
      ['老设备复活', /旧(?:电脑|手机|设备|硬件)|老(?:旧)?(?:设备|电脑|手机|机器|硬件)|低配(?:设备|机器|电脑|手机|可用)|低端设备|\b(?:low[ -]end|older|old|legacy) (?:devices?|hardware|phones?|computers?|pcs?)\b/],
      ['自建服务', host],
      ['AI 改造', /ai ?(?:改造|二次开发|辅助开发|重构)|(?:适合|可用|利用|通过|借助|使用) ?ai ?(?:进行)?(?:二次开发|改写|改造|修改|定制)|\b(?:ai[ -](?:ready template|assisted customization|assisted development)|customize with ai|vibe[ -]coding)\b/],
      ['一键部署', oneClick]
    ];
    for (const [label, re] of direct) {
      if (reading(kind) && ['自建服务','一键部署'].includes(label)) continue;
      const why = full(re);
      if (why) add('theme', label, '专题线索：' + why);
    }
    const stars = proof.stars ?? (x.starsUnknown ? null : x.stars);
    const usage = tags.use.length || (tags.run.length && /使用(?:方法|说明)|\b(?:usage|how to use|getting started)\b/.test(e.readme));
    if (Number.isSafeInteger(stars) && stars >= 0 && stars < 1000 &&
        tags.stage.some(s => s === '成长' || s === '成熟') && usage && e.readme.length > 160) {
      add('theme', '冷门宝藏', `主观推测：${stars} Star、近期持续发布，有文档与用途线索`);
    }
  }

  // Modification effort is a heuristic, never a code audit or a license grant.
  function modification(e, kind, add) {
    const hints = [
      ['直接换皮', /换皮|替换(?:图标|主题|品牌|配色|logo)|只需改(?:颜色|标题|样式)|\b(?:white[ -]label|rebrand|reskin|change the logo)\b/],
      ['模块扩展', /模块化|插件(?:体系|系统|接口|机制)|扩展接口|\b(?:modular|plugin (?:system|api|architecture)|extension api|extensible)\b/],
      ['简单改造', /改配置即可|修改配置即可|简单改造|\b(?:easy to customize|configuration only)\b/],
      ['深度定制', /深度定制|大规模重构|\bdeep customization\b/]
    ];
    for (const [label, re] of hints) {
      const why = e.full(re);
      if (why) return add('remix', label, '难度推测：' + why);
    }
    const byKind = {
      '底座':'底层研发', '编程语言':'底层研发', '硬件固件':'底层研发',
      '平台系统':'深度定制', '大工具':'深度定制', 'AI 模型':'深度定制',
      '框架':'模块扩展', '库与组件':'模块扩展', '插件扩展':'模块扩展'
    };
    if (byKind[kind]) add('remix', byKind[kind], `按“${kind}”结构推测，未审查代码`);
    else if (kind === '模板成品' && e.main(template)) add('remix', '简单改造', '按模板用途推测，未审查代码');
    else if (kind === '小工具' && e.main(/单文件|简易脚本|\b(?:single[ -]file|simple script)\b/)) add('remix', '简单改造', '按单文件或简易脚本描述推测');
  }

  // These observations have a fixed vocabulary so that an opt-in summary
  // need not retain any repository text. Never infer a licence grant.
  const observations = {
    commercial:/允许(?:用于)?商(?:业使用|业用途|用)|明确可商用|\b(?:commercial use (?:is )?(?:allowed|permitted)|permits? commercial use)\b/,
    restricted:/禁止商用|不得(?:用于)?商(?:业使用|业用途|用)|仅供个人使用|不可商用|\b(?:non[ -]commercial (?:use )?only|commercial use (?:is )?(?:prohibited|not allowed)|personal use only)\b/,
    zh:/中文(?:文档|说明|手册|版|指南|教程)|简体中文|繁体中文|\b(?:chinese (?:readme|docs?|documentation)|readme[.-]zh(?:-cn)?|docs? in chinese)\b/,
    en:/英文(?:文档|说明|手册|版|指南|教程)|\b(?:english (?:readme|docs?|documentation)|readme[.-]en|docs? in english)\b/,
    toc:/目录|章节导航|章节索引|\b(?:table of contents|chapter index|contents)\b/,
    chapters:/第[一二三四五六七八九十0-9]{1,4}章|\bchapter \d{1,3}\b/,
    ebook:/电子书|\b(?:epub|ebook|e-book)\b/,
    api:/接口文档|编程接口|\b(?:api|sdk|bindings?)\b/,
    examples:/使用示例|代码示例|示例代码|示例项目|\b(?:examples?|sample code|demo project)\b/,
    docs:/使用文档|开发文档|参考手册|快速上手|快速开始|使用说明|\b(?:documentation|quick[ -]?start|getting started|usage)\b/,
    dependencies:/前置条件|依赖项|系统要求|运行要求|\b(?:prerequisites|dependencies|requirements|requires (?:python|node|rust|go|java))\b/,
    build:/从源码(?:构建|编译)|构建步骤|编译步骤|\b(?:build(?:ing)? from source|compile from source)\b/,
    gpu:/支持 ?(?:显卡|gpu|cuda)|显卡加速|\b(?:gpu support|supports? (?:cuda|gpu)|gpu acceleration|cuda support)\b/,
    cpu:/仅需 ?cpu|纯 ?cpu|\bcpu[ -]only\b/,
    model:/本地(?:大)?模型|模型权重|预训练模型|\b(?:local (?:models?|llm)|model weights|pretrained models?)\b/,
    cloud:/依赖云端|需要云服务|调用远程|(?:需要|依赖)外部服务|\b(?:requires? (?:a )?cloud service|remote inference|cloud api|external service required)\b/
  };
  const signalKeys = Object.freeze([...Object.keys(observations), 'bodyZh','bodyEn','outline','readme',
    ...packages.map(([os])=>'installer'+os)]);
  function scan(e, proof) {
    const signals = proof.cached ? {...proof.cachedSignals} : {};
    for (const [key, re] of Object.entries(observations)) {
      const reason = e.direct(re);
      if (reason) signals[key] = reason;
    }
    if (e.readme) {
      signals.readme = 'README：已读取公开说明';
      if (e.headings.length >= 3) signals.outline = 'README：多个段落标题';
      const body = e.readme.slice(0,4000);
      if ((body.match(/[\u3400-\u9fff]/g)||[]).length >= 16) signals.bodyZh = 'README：按中文正文推测';
      if ((body.match(/\b[a-z]{3,}\b/g)||[]).length >= 22) signals.bodyEn = 'README：按英文正文推测';
    }
    return signals;
  }
  const statusOf = why => /推测|专题线索|编辑判断|项目卡原分类|仓库名|中文简介|主题|待核对|未审查/.test(why) ? '规则推测' : '资料明确';
  const describeSource = (source, now, checked) => ({source,
    at: checked && /README|核验|发布|缓存|附件/.test(source) ? checked : now,
    status:/这台设备上的修正/.test(source) ? '本机修正' : statusOf(source)});

  function details(e, proof, now, result) {
    const {tags, reasons, conflicts, denials, signals} = result;
    const kind = tags.kind[0], material = reading(kind), service = !material && (kind === '平台系统' || kind === 'AI 模型' ||
      tags.theme.includes('自建服务') || tags.field.includes('人工智能'));
    const developer = !material && (devType(kind) || kind === '底座');
    const weak = /弱推测/.test(reasons.kind[kind]);
    const heading = weak ? (tags.field.includes('生活') ? '可能是生活类指南' : '可能是知识指南') : kind;
    const shape = material ? '资料' : developer ? '开发' : service ? '平台与 AI' : kind === '硬件固件' ? '硬件' : kind ? '应用' : '未定';
    const facts = {};
    function fact(k, label, value, source, conflict) {
      facts[k] = {label, value:conflict ? '资料矛盾' : source ? value : '',
        ...describeSource(source || '',now,proof.checked)};
      if (conflict) { facts[k].status='资料矛盾'; facts[k].source=conflict.join(' / '); }
      else if (!source) facts[k].status='未说明';
    }
    const zh = signals.zh || signals.bodyZh, en = signals.en || signals.bodyEn;
    fact('language','资料语言',[zh&&'中文',en&&'英文'].filter(Boolean).join(' · '),[zh,en].filter(Boolean).join('；'));
    fact('contents','目录',signals.toc?'有目录线索':'有分章线索',signals.toc || signals.chapters || signals.outline);
    fact('reading','阅读入口',signals.ebook?'电子书线索':'README',signals.ebook || signals.readme);
    fact('api','接口','有接口或开发包线索',signals.api);
    fact('dependencies','依赖','有环境或依赖说明',signals.dependencies);
    fact('docs','文档示例',signals.examples?'有示例':'有使用说明',signals.examples || signals.docs || signals.zh || signals.en);
    fact('license','许可证',proof.license,proof.license && '核验元数据 · SPDX 标识；请核对许可原文，不能据此认定可商用。');
    fact('commercial','商用声明',signals.restricted?'资料声明限制商用':'资料声明允许商用，须核对条款',
      signals.restricted || signals.commercial, signals.commercial && signals.restricted && [signals.commercial,signals.restricted]);
    const pushed = typeof proof.pushed === 'string' && /^\d{4}-\d\d-\d\d(?:T|$)/.test(proof.pushed) && Date.parse(proof.pushed) <= now;
    fact('update','最近推送',pushed && proof.pushed.slice(0,10),pushed && (proof.fromCard?'项目卡公开元数据 · 推送不代表持续维护':'核验元数据 · 推送不代表持续维护'));
    const release = list(proof.releases,30).find(v=>typeof v?.at==='string' && Date.parse(v.at)<=now)?.at || proof.releaseAt;
    fact('release','正式版本',typeof release==='string' && release.slice(0,10),release && '核验发布记录 · 本页最近一次正式发布');
    function condition(id,label,k,v,yes,no,other) {
      const positive = reasons[k][v], negative = denials[k]?.[v];
      fact(id,label,positive ? yes : negative ? no : other?.[0],positive || negative || other?.[1],conflicts[k]?.[v]);
    }
    condition('installation','安装方式','use','下载就用','有直接安装线索','未提供直接安装或需编译',['有源码构建说明',signals.build]);
    condition('account','账号','cost','无需注册','无需注册','要求登录或注册');
    condition('price','费用','cost','免费','免费','需要付费', ['有付费条件',reasons.cost['按量付费'] || reasons.cost['付费增强']]);
    condition('offline','离线能力','cost','完全离线','完全离线','需要网络');
    condition('key','密钥','cost','无需密钥','无需密钥','需要密钥');
    condition('gpu','资源要求','cost','需要显卡','需要显卡','显卡非必需',signals.cpu ? ['纯 CPU 线索',signals.cpu] : ['支持显卡，是否必需未说明',signals.gpu]);
    condition('server','服务依赖','cost','需要服务器','需要服务器','无需服务器',['云端或远程服务',signals.cloud]);
    fact('model','模型','有模型或权重线索',signals.model);
    const priority = material ? ['kind','field','language','audience','contents','reading','update','use','stage'] :
      developer ? ['kind','field','audience','api','dependencies','docs','language','stage','update','license','use'] :
      ['kind','use','field','platform','run','entry','installation','price','account','offline','cost','release','stage'];
    if (service) priority.splice(3,0,'gpu','server','model','key');
    priority.splice(1,0,...['form','agent','client'].filter(k=>tags[k].length || conflicts[k] || denials[k]));
    const installers = tags.use.includes('下载就用') ? tags.platform.filter(os=>signals['installer'+os]) : [];
    return {shape,heading,weak,facts,priority,installers,outline:e.headings.slice(0,8)};
  }

  function infer(x, proof = {}, now = Date.now(), edits = {}) {
    x = x && typeof x === 'object' ? x : {};
    proof = proof && typeof proof === 'object' ? proof : {};
    proof = {...proof, created:proof.created ?? x.createdAt, pushed:proof.pushed ?? x.pushedAt,
      archived:proof.archived ?? x.archived, cardArchive:proof.archived==null, fromCard:!proof.pushed && !!x.pushedAt};
    const tags = {}, reasons = {}, applicable = {}, sources = {}, conflicts = {}, denials = {};
    for (const key of Object.keys(defs)) {
      tags[key] = [];
      reasons[key] = {};
      sources[key] = {};
    }
    // Apply explicit overrides before deriving related facets. An empty array
    // is intentional: the reader chose to leave this dimension undecided.
    for (const key of Object.keys(defs)) if (Object.hasOwn(edits, key)) {
      for (const option of edits[key]) {
        tags[key].push(option);
        reasons[key][option] = '你在这台设备上的修正';
      }
    }
    function add(key, option, reason) {
      if (!reason || Object.hasOwn(edits, key) || reasons[key][option] ||
          (['stage','remix','kind'].includes(key) && tags[key].length)) return;
      // A verified cached count outranks the weaker singular/plural in a card.
      if (key==='form' && (option==='单项 Skill' || option==='Skill 合集') &&
          (tags.form.includes('单项 Skill') || tags.form.includes('Skill 合集'))) return;
      tags[key].push(option);
      reasons[key][option] = reason;
    }
    function deny(key, option, reason) {
      if (reason && !Object.hasOwn(edits,key)) (denials[key] ??= {})[option] = reason;
    }
    if (Object.hasOwn(edits,'form') && tags.form.some(v=>v==='单项 Skill' || v==='Skill 合集') && !tags.form.includes('Skill')) {
      tags.form.push('Skill');reasons.form.Skill='你在这台设备上的修正';
    }
    const e = evidence(x, proof);
    const signals = scan(e,proof);
    // Summaries contain enum claims only. Newly observed contradictions must
    // still veto cached positives; no public signal overrides a local edit.
    const cached=proof.cached ? list(proof.claims,170) : [];
    const refused=e.direct(/\b(?:not (?:an? )?|(?:no|without|(?:do|does) not (?:include|provide|ship)|doesn't (?:include|provide|ship)) (?:any )?)(?:agent |claude (?:code )?|codex )?skills?\b|(?:不提供|不是|不含|不包含|没有|未提供) ?(?:agent ?|智能体)?(?:skills?\b|技能)/,'资料明确否认提供技能');
    if (refused) for (const value of ['Skill','单项 Skill','Skill 合集']) deny('form',value,refused);
    const skillBlocked=Object.hasOwn(edits,'form') ? !tags.form.includes('Skill') :
      !!refused || cached.some(c=>Array.isArray(c) && c[0]==='form' && c[1]==='Skill' && c[3]===true);
    const cachedSkill=cached.find(c=>Array.isArray(c) && c[0]==='form' && c[1]==='Skill' && !c[3] && typeof c[2]==='string');
    for (const claim of cached) {
      if (!Array.isArray(claim)) continue;
      const [k,v,source,negative] = claim;
      if (!Object.hasOwn(defs,k) || !defs[k].options.includes(v) || typeof source!=='string') continue;
      if (k === 'stage' && proof.archived === true && v !== '已归档') continue;
      if (skillBlocked && !negative && (v==='Agent Skill' || v==='Skill' || v==='单项 Skill' || v==='Skill 合集' ||
          (cachedSkill && v==='给 Agent 用'))) continue;
      (negative ? deny : add)(k,v,source);
    }
    const primary=agentTraits(e,proof,add,deny,skillBlocked,cachedSkill?.[2].includes('核验目录'));
    classify(e, add, primary);
    const kind = tags.kind[0];
    if (kind==='AI Agent') add('agent','Agent 本体','由项目类型“AI Agent”推测');
    if (kind==='Agent Skill' || tags.form.includes('Skill')) {
      add('form','Skill','由项目类型“Agent Skill”推测');
      add('agent','给 Agent 用','按技能形态推测');
    }
    if (tags.agent.length || tags.form.some(v=>v!=='工作流')) add('field','人工智能','按 Agent 用途或 AI 交付形态推测');
    domains(x, e, kind, add);
    execution(e, proof, kind, tags, add, deny, signals);
    conditions(e, kind, add, deny);
    for (const [k, claims] of Object.entries(denials)) for (const [v,reason] of Object.entries(claims)) {
      if (reasons[k][v]) {
        (conflicts[k] ??= {})[v] = [reasons[k][v], reason];
        tags[k] = tags[k].filter(t=>t!==v);
        delete reasons[k][v];
      }
    }
    uses(e, kind, tags, add);
    lifecycle(e, proof, now, add);
    themes(e, x, proof, kind, tags, add);
    if (!reading(kind)) modification(e, kind, add);
    for (const k of Object.keys(defs)) {
      applicable[k] = Object.hasOwn(edits,k) || !reading(kind) || !['platform','run','entry','cost','remix'].includes(k);
      if (!applicable[k]) { tags[k]=[]; reasons[k]={}; delete conflicts[k]; delete denials[k]; }
      for (const v of tags[k]) sources[k][v] = describeSource(reasons[k][v],now,proof.checked);
    }
    const result = {tags,reasons,applicable,sources,signals,conflicts,denials,asOf:now};
    return {...result,...details(e,proof,now,result)};
  }

  window.xgitAtlas = Object.freeze({defs, infer, signalKeys});
})();
