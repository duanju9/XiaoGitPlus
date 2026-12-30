// Local, one-hop graph. No crawling: only the selected project's public proof,
// a few editorial pointers, and the cards already present on this device.
(() => {
  'use strict';
  const limit = 12;
  const routes = new Set(('apps collections enterprises explore features issues login marketplace new orgs ' +
    'organizations pricing pulls search settings sponsors topics trending users user-attachments').split(' '));
  function valid(id) {
    return typeof id === 'string' && id.length <= 140 &&
      /^(?![^/]*--)[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/(?!\.+$)[\w.-]{1,100}$/i.test(id) &&
      !/\.(?:git)?$/i.test(id) && !routes.has(id.split('/')[0].toLowerCase());
  }
  const publicCard = x => valid(x?.id) && x.private !== true && (!x.visibility || x.visibility === 'public');

  // These are navigation hints, not findings from a live inspection. When an
  // edge is useful in both directions, name both endpoints in the explanation.
  const editorial = [
    ['ollama/ollama', 'open-webui/open-webui', '配套', 'Open WebUI 可作聊天界面，连接 Ollama 的本地模型服务。'],
    ['Mintplex-Labs/anything-llm', 'ollama/ollama', '配套', 'AnythingLLM 可选用 Ollama 提供的本地模型。'],
    ['ggml-org/llama.cpp', 'ggml-org/ggml', '基于', 'llama.cpp 使用 ggml 张量库进行底层计算。'],
    ['huggingface/lerobot', 'pytorch/pytorch', '依赖', 'LeRobot 使用 PyTorch 训练机器人的控制策略。'],
    ['lllyasviel/Fooocus', 'Comfy-Org/ComfyUI', '平替', '两者都能用扩散模型生图；Fooocus 偏提示词，ComfyUI 偏节点编排。'],
    ['PrismarineJS/mineflayer', 'PrismarineJS/mineflayer-pathfinder', '插件', 'mineflayer-pathfinder 为 Mineflayer 机器人提供自动寻路。'],
    ['SunshineStream/Sunshine', 'moonlight-stream/moonlight-qt', '配套', 'Sunshine 在主机端串流，Moonlight Qt 在客户端接收。'],
    ['moonlight-stream/moonlight-qt', 'moonlight-stream/moonlight-android', '移动版', '同为 Moonlight 客户端，Qt 版面向桌面，Android 版可在手机上使用。'],
    ['opencv/opencv', 'nihui/opencv-mobile', '精简版', 'opencv-mobile 精简了 OpenCV 的模块和构建配置，适合移动端集成。'],
    ['vim/vim', 'neovim/neovim', '衍生', 'Neovim 从 Vim 分支发展而来，重构了编辑器并扩展了接口。'],
    ['immich-app/immich', 'photoprism/photoprism', '同类', 'Immich 与 PhotoPrism 都能自建相册、整理和浏览照片。'],
    ['microsoft/markitdown', 'docling-project/docling', '同类', '都能把 PDF 转成 Markdown。要回查表格位置，可对照 Docling 的结构化文档。'],
    ['microsoft/markitdown', 'opendatalab/MinerU', '同类', '都能把 PDF 转成 Markdown。遇到扫描页，可比较内置文本提取与 MinerU 的 OCR 流程。'],
  ];

  // @ stands for ONE validated repository link. Match the whole assertion,
  // not a keyword window: other subjects, negation, snippets and mere mentions
  // must not become edges. A version *of* X is not the same as a link *to* it.
  const claims = [
    ['依赖', /^(?:depends? on|requires?|dependenc(?:y|ies):|依赖(?:于|项)?|需要依赖):? @$/, '本项目依赖对方'],
    ['依赖', /^(?:required by @|@ 依赖本项目|@ depends on this project)$/, '对方依赖本项目'],
    ['基于', /^(?:based (?:on|upon)|built on(?: top of)?|基于):? @(?: (?:二次开发|开发|构建|改造)(?:而成)?)?$/, '本项目基于对方构建'],
    ['衍生', /^(?:(?:fork(?:ed)? (?:of|from)|derived from|派生自|衍生自|分叉自|fork ?自):? @|@ 的(?:衍生版|分支|派生版))$/, '本项目衍生自对方'],
    ['配套', /^(?:(?:works with|integrates with|companion (?:app )?(?:for|to)|配套(?:工具|项目|应用)?):? @|与 @ 配套(?:使用)?|@ 的配套(?:工具|应用|项目))$/, '两者可配套使用'],
    ['平替', /^(?:(?:(?:open[- ]source |lightweight )?(?:alternative to|replacement for)|可替代) @|@ 的(?:开源)?(?:替代品|平替|替代方案))$/, '本项目可作为对方的替代选择'],
    ['平替', /^(?:alternatives?|平替|开源平替|替代方案): @$/, 'README 列出对方作为替代选择'],
    ['同类', /^(?:similar to|同类项目:) @$/, '对方被列为同类项目'],
    ['插件', /^(?:(?:plugin|extension|add-on) for @|@ 的(?:插件|扩展))$/, '本项目是对方的插件'],
    ['插件', /^(?:(?:plugins?|extensions?|插件|扩展插件): @|@ 是本项目的插件)$/, '对方是本项目的插件'],
    ['精简版', /^(?:(?:lite|lightweight|minimal) (?:version|edition) of @|@ 的(?:精简|轻量)版(?:本)?)$/, '本项目是对方的精简版'],
    ['精简版', /^(?:lite (?:edition|version)|精简版|轻量版): @$/, '对方是本项目的精简版'],
    ['移动版', /^(?:(?:mobile|android|ios) (?:version|app|client|port) (?:of|for) @|@ 的(?:移动版|手机版|安卓(?:版|客户端)|移动客户端))$/, '本项目是对方的移动版或客户端'],
    ['移动版', /^(?:(?:mobile|android|ios) (?:version|app|client)|移动版|手机版|安卓客户端|移动客户端): @$/, '对方是本项目的移动版或客户端'],
  ];

  function statement(line, self) {
    // Match raw ASCII, without URL decoding or browser normalization of
    // credentials, ports, backslashes, encoded separators or dot segments.
    const link = /https:\/\/github\.com\/([\w-]{1,39}\/[\w.-]{1,104})\/?/i.exec(line);
    if (!link || /[@`~\p{Cc}\p{Cf}]/u.test(line)) return;
    let id = link[1], left = line.slice(0, link.index), right = line.slice(link.index + link[0].length);
    if (left.endsWith('](')) {
      const label = /\[([\w .+\-/\p{Script=Han}]{1,80})\]\($/u.exec(left);
      if (!label || !right.startsWith(')') || /badge|shield|install|example|\b(?:no|not|never)\b|不|否|非|示例|徽章/i.test(label[1])) return;
      if (label[1].includes('/') && label[1].toLowerCase() !== id.toLowerCase()) return;
      left = left.slice(0, label.index);
      right = right.slice(1);
    } else if (left.endsWith('<') && right.startsWith('>')) {
      left = left.slice(0, -1);
      right = right.slice(1);
    } else {
      if (right && !/^[ 。]/.test(right)) return;
      if (link[0].endsWith('.')) id = id.slice(0, -1);
    }
    id = id.replace(/\.git$/i, '');
    if (!valid(id) || /[a-z0-9]$/i.test(left) || /\b(?:not|never|no|without|unsupported)\b/i.test(left)) return;
    // Only discard formatting around a known subject or relationship label.
    let text = `${left} @ ${right}`.trim().toLowerCase().replace(/^(?:[-+*]|#{1,6}|\d+\.) +/, '')
      .replace(/^\*\*([^*]{1,48})\*\* /, '$1 ').replace(/[.。]$/, '').trim().replace(/ +/g, ' ');
    for (const name of [self, self.split('/')[1]]) {
      if (text.startsWith(name + ' ') && !/^(?:fork of|plugin for|alternative to) /.test(text)) {
        text = text.slice(name.length + 1); break;
      }
    }
    text = text.replace(/^(?:this (?:project|repo(?:sitory)?|library|app|tool|package)|this|we) /, '')
      .replace(/^(?:is |are )?(?:an? |the )?/, '')
      .replace(/^(?:本项目|本仓库|本工具|本软件|本应用|本库|我们) *(?:是(?:一个|一款)? *)?/, '')
      .replace(/ *[：:] */g, ': ');
    const match = claims.find(([, pattern]) => pattern.test(text));
    if (match) return {id, kind:match[0], reason:'README 明示：' + match[2] + '。'};
  }

  function readmeEdges(raw, self, add, skipContext) {
    if (typeof raw !== 'string') return;
    const lines = raw.slice(0, 96000).split(/\r?\n/);
    if (raw.length > 96000) lines.pop(); // Never validate a truncated URL.
    let fence = '', html = '', skipHeading = 0, skipParagraph = false, otherHeading = 0, otherParagraph = false;
    for (const line of lines) {
      if (html) { if (line.toLowerCase().includes(html)) html = ''; continue; }
      if (fence) {
        const end = line.trim();
        if (end.startsWith(fence) && /^(`+|~+)$/.test(end)) fence = '';
        continue;
      }
      const start = /^\s*(`{3,}|~{3,})/.exec(line);
      if (start) { fence = start[1]; continue; }
      const block = /<!--|<(pre|code|script|style|textarea)\b/i.exec(line);
      if (block) {
        const end = block[1] ? `</${block[1].toLowerCase()}>` : '-->';
        if (!line.toLowerCase().includes(end, block.index)) html = end;
        continue;
      }
      const heading = /^ {0,3}(#{1,6}) +/.exec(line);
      if (heading && (!skipHeading || heading[1].length <= skipHeading)) {
        skipHeading = /\b(?:examples?|samples?|install(?:ation)?|tutorial|unsupported|deprecated|faq)\b|示例|举例|安装|弃用|不支持/i.test(line) ? heading[1].length : 0;
      }
      if (skipContext && heading && (!otherHeading || heading[1].length <= otherHeading)) {
        otherHeading = skipContext.test(line) ? heading[1].length : 0;
      }
      if (heading || !line.trim()) skipParagraph = otherParagraph = false;
      if (skipHeading || line.length > 768 || /^(?: {4}| *\t)/.test(line)) continue;
      if (!/github\.com\//i.test(line)) {
        if (/\b(?:not|never|no longer|without|examples?|install(?:ation)?)\b|(?:示例|举例|安装|不再|并非|不是|无需)/i.test(line)) skipParagraph = true;
        if (skipContext?.test(line)) otherParagraph = true;
        continue;
      }
      if (skipParagraph) continue;
      const edge = statement(line.trim(), self);
      if (edge && add(edge.id, edge.kind, edge.reason, '来源明确', !!otherHeading || otherParagraph)) break;
    }
  }

  // Prefer common *tasks* over technology stacks, stars or generic categories.
  const tasks = [
    ['音乐播放', /\b(?:music|audio) player\b|音乐播放|音频播放/, 'music player'],
    ['视频播放', /\bvideo player\b|视频播放/, 'video player'],
    ['文件传输', /\bfile (?:sharing|transfer)\b|文件(?:传输|互传|分享)|互传文件/, 'file transfer'],
    ['照片管理', /\bphotos? (?:gallery|management)\b|相册管理|自建相册|私人相册/, 'photo management'],
    ['代码编辑', /\bcode edit(?:or|ing)\b|代码编辑/, 'code editor'],
    ['图像生成', /\b(?:text to image|image generation)\b|图像生成|生成图像|文生图/, 'image generation'],
    ['本地大模型推理', /\blocal (?:llm|language model)s? (?:runner|inference)\b|本地(?:运行|部署)大模型/, 'local llm inference'],
    ['语音转文字', /\b(?:speech to text|speech recognition)\b|语音(?:识别|转文字)/, 'speech recognition'],
    ['密码管理', /\bpassword manager\b|密码管理/, 'credential manager'],
    ['游戏开发', /\bgame engine\b|游戏引擎/, 'game engine'],
    ['游戏串流', /\bgame streaming\b|游戏串流/, 'game streaming'],
    ['笔记整理', /\b(?:note taking|notes app)\b|笔记(?:应用|工具|软件)/, 'note taking'],
  ];
  const common = new Set(('ai machine-learning deep-learning app apps api web mobile cli gui tool tools library ' +
    'android ios windows linux mac macos desktop cross-platform open-source opensource self-hosted selfhosted ' +
    'docker server client framework plugin extension frontend backend full-stack github hacktoberfest ' +
    'mobile-app web-app android-app react-native command-line open-source-project artificial-intelligence ' +
    'python javascript typescript nodejs html css java kotlin cpp rust golang go swift dart vue react flutter electron').split(' '));
  const list = a => Array.isArray(a) ? a.slice(0, 24) : [];
  function signals(card, proof) {
    const topics = new Set(), lang = typeof card.lang === 'string' ? card.lang.toLowerCase() : '';
    for (const t of [...list(card.topics), ...list(proof?.topics)]) {
      if (typeof t !== 'string' || !/^[a-z0-9][a-z0-9-]{1,49}$/i.test(t)) continue;
      const tag = t.toLowerCase();
      if (!common.has(tag) && tag !== lang) topics.add(tag);
    }
    const text = [card.title, card.desc, card.zh, proof?.desc, ...topics]
      .filter(s => typeof s === 'string').map(s => s.slice(0, 400)).join('\n').toLowerCase().replaceAll('-', ' ');
    return {topics, text};
  }

  function candidates(x, proof, projects, describe, eligible, add) {
    if (!Array.isArray(projects) || !projects.length) return;
    const from = signals(x, proof), focus = tasks.filter(([,re]) => re.test(from.text));
    if (!focus.length && !from.topics.size) return;
    const pool = [], seen = new Set();
    for (const card of projects.slice(0, 4096)) {
      if (!publicCard(card) || seen.has(card.id.toLowerCase())) continue;
      const other = signals(card), task = focus.find(([,re]) => re.test(other.text))?.[0];
      const shared = [...other.topics].filter(t => from.topics.has(t));
      if ((!task && shared.length < 2 && !shared[0]?.includes('-')) || !eligible(card.id)) continue;
      seen.add(card.id.toLowerCase());
      pool.push({card, task, shared, score:(task ? 5 : 0) + Math.min(shared.length, 4)});
    }
    if (!pool.length) return;
    // Bound expensive classification on mobile; do not infer a dependency,
    // compatibility or substitute from resemblance alone.
    const tags = card => typeof describe === 'function' ? describe(card)?.tags || {} : {};
    const base = tags(x), byScore = (a,b) => b.score - a.score;
    const shortlist = pool.sort(byScore).slice(0, 24);
    const ranked = [];
    for (const item of shortlist) {
      const {card, task, shared} = item, other = tags(card);
      const same = key => list(base[key]).some(v => v && v !== '其他' && list(other[key]).includes(v));
      const kind = same('kind'), field = same('field'), use = same('use');
      if (!task && shared.length < 2 && !(kind && field && use && shared[0].includes('-'))) continue;
      if (!kind && base.kind?.length && other.kind?.length &&
          [base.kind[0], other.kind[0]].some(k => ['知识教程','数据资源','插件扩展','库与组件','AI 模型','硬件固件'].includes(k))) continue;
      item.score += Number(kind) + Number(field) + Number(use) + Number(same('platform'));
      const topics = shared.slice(0,2).map(t => t.length > 24 ? t.slice(0,23) + '…' : t);
      const why = [task && '共同用途：' + task, topics.length && '共同主题：#' + topics.join('、#'), kind && field && '类型和领域相近'];
      item.reason = why.filter(Boolean).join('；');
      ranked.push(item);
    }
    for (const {card, reason} of ranked.sort(byScore).slice(0, 4)) {
      if (add(card.id, '同类', reason, '相似候选')) break;
    }
  }

  function find(x, {proof = {}, projects = [], describe, allowed = () => true} = {}) {
    if (!publicCard(x) || !allowed(x.id)) return [];
    const self = x.id.toLowerCase(), seen = new Set([self]), result = [];
    const eligible = id => valid(id) && !seen.has(id.toLowerCase()) && allowed(id);
    function add(id, kind, reason, level) {
      if (eligible(id)) {
        seen.add(id.toLowerCase());
        result.push({id, kind, reason, level});
      }
      return result.length >= limit;
    }
    add(proof?.parent, '衍生', 'GitHub 标注的上游父仓库；本项目由对方分叉而来。', '来源明确');
    readmeEdges(proof?.readme, self, add);
    if (result.length >= limit) return result;
    for (const [a,b,kind,reason] of editorial) {
      const id = self === a.toLowerCase() ? b : self === b.toLowerCase() ? a : null;
      if (id && add(id, kind, reason, '编辑线索')) return result;
    }
    candidates(x, proof, projects, describe, eligible, add);
    return result;
  }

  // Outbound suggestions have a closed vocabulary. A public description can
  // select a phrase, never supply arbitrary query text, owners or qualifiers.
  const aliases = new Map([
    ['file transfer', /\b(?:transfer|share|send) files\b|文件共享|分享文件|传输文件|隔空投送/],
    ['photo management', /\bphoto and video management\b|照片管理|照片备份|管理照片/],
    ['music player', /\bplay music\b|播放音乐/],
    ['image generation', /\b(?:generate images|stable diffusion)\b|生成图片/],
    ['game streaming', /\bgame stream\b/],
    ['local llm inference', /\brun (?:llms|language models) locally\b|本地大模型推理/],
  ]);
  const purposes = [
    ['文档转 Markdown', /\b(?:pdfs?|docx?|documents?|files?|html) (?:to|into) (?:markdown|md)\b|\b(?:pdf|docx?|html)2(?:md|markdown)\b|(?:文档|文件|表格|pdf|docx?) ?(?:批量)?(?:转(?:换)?(?:为|成)?|变成|导出为) ?(?:markdown|md)\b/, 'document to markdown'],
    ['文档解析', /\b(?:document|pdf) (?:pars(?:er|ing)|extraction|processing)\b|\bextract (?:text|data) from pdf|(?:文档|pdf) ?(?:解析|提取)|提取 ?pdf/, 'document parsing'],
    ['文字识别', /\b(?:ocr|optical character recognition|image to text)\b|文字识别|图片转文字/, 'ocr'],
    ['浏览器自动化', /\bbrowser automation\b|自动化操作浏览器|浏览器自动化/, 'browser automation'],
    ['多智能体协作', /\b(?:multi ?agent|agent (?:orchestration|collaboration|workbench)|(?:orchestrate|parallel|team of) (?:coding |ai )?agents)\b|(?:多(?:个)?(?:智能体|代理| *agent)|智能体(?:编排|协作))/, 'agent orchestration'],
    ['开发智能体', /\b(?:agents? (?:sdk|framework)|(?:build(?:ing)?|develop(?:ing)?) (?:ai |llm )?agents?)\b|(?:构建|开发) ?(?:ai ?agent|智能体)|(?:智能体|agent) ?(?:开发框架|框架|sdk)/, 'agent framework'],
    ['辅助编程', /\b(?:coding|code|programming) (?:agents?|assistant)\b|编程(?:助手|智能体| ?agent)|代码助手/, 'coding agent'],
    ['智能体技能管理', /\b(?:skills? manager|(?:install|manage|discover) (?:agent )?skills)\b|(?:管理|安装) ?(?:agent ?skills?|智能体技能)/, 'skill manager'],
    ['智能体技能', /\b(?:agents?|claude(?: code)?|codex|cursor|openclaw) ?skills?\b|\bskills? for (?:ai agents?|agents?|claude|codex|cursor|openclaw)\b|(?:智能体|agent|claude(?: code)?|codex|cursor|openclaw) ?(?:用的|的)? ?(?:技能|skills?\b)/, 'agent skills'],
    ['为助手提供 MCP 服务', /\bmcp servers?\b|mcp ?服务(?:器|端)?/, 'mcp server'],
    ['连接 MCP 服务', /\bmcp clients?\b|mcp ?客户端/, 'mcp client'],
    ['检索增强生成', /\b(?:rag|retrieval augmented generation)\b|检索增强生成/, 'retrieval augmented generation'],
    ['向量检索', /\bvector (?:search|retrieval)\b|向量(?:搜索|检索)/, 'vector search'],
    ['流程图绘制', /\b(?:diagramming|diagram editor|flowcharts?)\b|流程图|画图表/, 'diagram editor'],
    ['屏幕截图', /\b(?:screenshots?|screen capture)\b|截屏|截图/, 'screenshot'],
    ['远程桌面', /\bremote desktop\b|远程桌面/, 'remote desktop'],
    ['文件同步', /\bfile sync(?:hronization)?\b|文件同步|同步文件/, 'file sync'],
    ['视频下载', /\b(?:video downloader|download videos?)\b|下载视频|视频下载/, 'video downloader'],
    ['电子书阅读', /\be ?book reader\b|电子书阅读/, 'ebook reader'],
    ['待办事项', /\b(?:to ?do list|task manager)\b|待办事项|待办清单/, 'todo list'],
    ...tasks.map(([label,re,query]) => [label, new RegExp(`${re.source}|${aliases.get(query)?.source || `\\b${query}\\b`}`), query]),
    ...[
      ['clipboard manager','剪贴板管理'], ['window manager','窗口管理'], ['bookmark manager','书签管理'],
      ['file manager','文件管理'], ['download manager','下载管理'], ['screen recorder','屏幕录制'],
      ['network monitor','网络监控'], ['terminal emulator','终端模拟'], ['markdown editor','Markdown 编辑'],
      ['image compression','图片压缩'], ['image viewer','图片查看'], ['video editor','视频编辑'],
      ['rss reader','RSS 阅读'], ['email client','邮件客户端'], ['color picker','取色器'],
      ['code review','代码审查'], ['code search','代码搜索'], ['web scraper','网页抓取'],
      ['database backup','数据库备份'], ['url shortener','短链接'], ['json formatter','JSON 格式化'],
    ].map(([query,label]) => [label, new RegExp(`\\b${query}\\b|${label.toLowerCase().replace(' ',' ?')}`), query]),
  ];
  const agentTools = purposes.filter(([, , q]) => ['agent orchestration','agent framework','skill manager','agent skills'].includes(q));
  const formats = new Set(['agent skills','mcp client','mcp server']);
  const publicTopics = new Set([
    ...purposes.map(([, , query]) => query.replaceAll(' ', '-')),
    'audio-player','file-sharing','photo-gallery','photos-management','text-to-image','speech-to-text','password-manager',
    'pdf-to-markdown','document-processing','pdf-parser','markdown','pdf','image-to-text','multi-agent','stable-diffusion',
    'agent-collaboration','agent-sdk','claude-code-skill','claude-skills','codex-skills','rag','vector-database',
    'file-synchronization','p2p','backup','screenshots','flowchart','web-scraping','prototyping','robotics',
    'path-planning','driver-assistance-systems','animation','computer-graphics','rendering','cad','modeling',
  ]);
  const visible = x => x && !x.private && !x.hidden && !x.disabled && (!x.visibility || x.visibility === 'public');
  const listing = /\b(?:awesome list|curated list|list of|competitors?|alternatives|comparison table|benchmark suite)\b|竞品|竞争对手|同类(?:清单|项目列表)|(?:替代品|替代方案)(?:列表|合集)|资源索引/;
  function purposeText(value) {
    if (typeof value !== 'string') return '';
    return value.slice(0, 600).toLowerCase().replace(/https?:\/\/\S+|[^\s@]{1,64}@\S+|`[^`]*`/g, ' ')
      .replace(/[-_‐‑–—]+/g,' ').replace(/\s+/g,' ')
      .replace(/(?:\b(?:not|never|unsupported|planned|depends? on|based on|built (?:on|with)|supports?|uses?|integrates? with)\b|不支持|不是|不提供|并非|计划支持|依赖于?)[^;,.!?，。；]*/g,';');
  }
  function features(x, proof, local = false) {
    const topics = [...new Set([...list(x.topics), ...list(proof?.topics)]
      .filter(t => typeof t === 'string' && t.length <= 40).map(t => t.toLowerCase()).filter(t => publicTopics.has(t)))];
    const tags = topics.join('\n').replaceAll('-', ' ');
    const desc = purposeText(x.desc) + '\n' + purposeText(proof?.desc), title = local ? purposeText(x.title) : '';
    const text = [desc, tags, title].join('\n');
    const index = listing.test(text) || /\/awesome[-_.]/i.test(x.id) || list(x.topics).includes('awesome-list');
    const signal = ([, re]) => re.test(desc) ? '简介' : re.test(tags) ? '主题' : re.test(title) ? '标题' : '';
    // An orchestrator *of* coding agents isn't itself a coding agent. A skill
    // installer isn't a pack of skills just because it names its inputs.
    const artifact = agentTools.find(signal)?.[2];
    function match(use) {
      if ((artifact && use[2] === 'coding agent') || (artifact === 'skill manager' && use[2] === 'agent skills')) return '';
      return signal(use);
    }
    return {topics, text, index, match, artifact};
  }
  function suggest(card) {
    if (!publicCard(card) || !visible(card)) return [];
    const base = features(card);
    if (base.index) return [];
    const choices = [];
    for (const use of purposes) {
      const where = base.match(use);
      if (!where) continue;
      choices.push({query:use[2], why:`从公开${where}识别用途：${use[0]}`});
      if (use[2] === 'document to markdown' && /\bpdfs?\b/.test(base.text)) {
        choices.push({query:'pdf to markdown', why:'公开资料还提到 PDF，可缩小到一种输入格式'});
      }
    }
    for (const tag of base.topics) if (tag !== 'password-manager') choices.push({query:'topic:' + tag, why:'按公开主题 #' + tag + ' 查找'});
    return choices.slice(0, 3);
  }

  // Portrait corrections can refine local ordering, not generate a search or
  // a free-form explanation. Keep runnable software distinct from its parts.
  function layer(card, facts, describe) {
    const tags = typeof describe === 'function' ? describe(card)?.tags || {} : {};
    const kind = tags.kind?.[0], text = facts.text;
    if (list(tags.stage).includes('已归档') || list(tags.form).includes('Skill 索引')) return '跳过';
    if (['知识教程','数据资源'].includes(kind) || /\b(?:tutorial|textbook|dataset)\b|教程|数据集/.test(text)) return '教程资料';
    if (kind === 'Agent Skill' || list(tags.form).includes('Skill')) return '智能体技能';
    if (['库与组件','框架','底座'].includes(kind) || /\b(?:library|sdk|framework|bindings)\b|组件库|开发包|框架/.test(text)) return '开发组件';
    if (kind === '插件扩展' || /\b(?:plugin|extension)\b|插件|扩展程序/.test(text)) return '插件';
    if (kind === 'AI 模型' || kind === '硬件固件') return kind;
    if (kind === 'MCP 服务' || /\bmcp server\b|mcp ?服务/.test(text)) return '集成服务';
    if (facts.artifact === 'agent skills') return '智能体技能';
    if (list(tags.agent).includes('运行与管理') || /\b(?:workbench|workspace[s]?)\b|协作工作台/.test(text)) return '工作台';
    if (kind === 'AI Agent' || list(tags.agent).includes('Agent 本体')) return '智能体';
    if (['小工具','大工具','平台系统'].includes(kind) || /\b(?:app|application|cli|tool|player|editor|converter|manager)\b|工具|应用|客户端|播放器|转换器/.test(text)) return '应用工具';
    return '';
  }

  const peerContext = /\b(?:competitors?|alternatives|comparison|related projects|references|dependencies|roadmap)\b|竞品|竞争对手|对手列表|同类列表|横向对比|参考项目|依赖清单|路线图/i;
  const number = x => Number.isSafeInteger(x?.repoId) && x.repoId > 0 ? x.repoId : 0;
  function confirmed(focus) {
    const query = typeof focus === 'string' && focus.length <= 76 ? focus.trim().toLowerCase() : '';
    if (query.startsWith('topic:')) {
      const tag = query.slice(6);
      return publicTopics.has(tag) ? {tag, hit:f => f.topics.includes(tag)} : {};
    }
    if (!/^[a-z0-9\p{Script=Han} _-]+$/u.test(query)) return {};
    const phrase = query.replace(/[-_ ]+/g, ' ');
    const target = purposes.find(([,re,q]) => phrase === q || re.test(phrase));
    if (target) return {target, hit:f => f.match(target)};
    // A custom phrase can only yield an unverified lead. Require a whole,
    // specific phrase, not just one token or a language. Never echo it.
    if (/^[\p{Script=Han}]{4,20}$/u.test(phrase)) return {hit:f => f.text.includes(phrase)};
    if (/^[a-z]{3,18}(?: [a-z]{3,18}){1,2}$/.test(phrase) && !phrase.split(' ').some(t => common.has(t))) {
      return {hit:f => (' ' + f.text.replace(/[^a-z0-9]+/g,' ') + ' ').includes(' ' + phrase + ' ')};
    }
    return {};
  }
  function peers(card, {projects = [], describe, allowed = () => true, proof, focus = ''} = {}) {
    if (!publicCard(card) || !visible(card) || !allowed(card.id)) return [];
    const self = card.id.toLowerCase();
    if (!visible(proof) || (number(card) && number(proof) && number(card) !== number(proof)) ||
        (typeof proof.id === 'string' && proof.id.toLowerCase() !== self)) proof = null;
    const known = new Map(), excluded = new Set([self]), numbers = new Set([number(card), number(proof)]);
    const explicit = [], result = [];
    function exclude(id) { if (valid(id)) excluded.add(id.toLowerCase()); }
    exclude(card.parent); exclude(card.source); exclude(proof?.parent); exclude(proof?.source);
    function edge(id, kind, reason, level, otherContext) {
      if (otherContext || (kind !== '同类' && kind !== '平替') || /\/awesome[-_.]/i.test(id)) exclude(id);
      else explicit.push({id, kind, reason, level});
    }
    readmeEdges(proof?.readme, self, edge, peerContext);
    for (const [a,b,kind,reason] of editorial) {
      const id = self === a.toLowerCase() ? b : self === b.toLowerCase() ? a : null;
      if (id) edge(id, kind, reason, '编辑线索');
    }

    // A known negative overrides a seemingly valid README link. Resolve both
    // names and numeric identities before allowing unknown explicit targets.
    const rows = Array.isArray(projects) ? projects : [];
    for (const x of rows) {
      if (!valid(x?.id)) continue;
      const key = x.id.toLowerCase(), old = known.get(key);
      if (!visible(x) || x.archived || x.fork || x.parent || valid(x.source) || !allowed(x.id) ||
          (number(old) && number(x) && number(old) !== number(x))) excluded.add(key);
      if (!old || number(x)) known.set(key, x);
    }
    for (const x of rows) if (number(x) && valid(x.id) && excluded.has(x.id.toLowerCase())) numbers.add(number(x));
    numbers.delete(0);
    function eligible(id) {
      const key = id.toLowerCase();
      return !excluded.has(key) && !numbers.has(number(known.get(key))) && allowed(id);
    }
    function add(id, reason, level, kind) {
      const key = id.toLowerCase(), x = known.get(key);
      excluded.add(key);
      if (number(x)) numbers.add(number(x));
      result.push({id:x?.id || id, reason, level, kind});
    }
    let budget = 24;
    for (const {id, reason, level, kind} of explicit) {
      if (!eligible(id)) continue;
      const x = known.get(id.toLowerCase());
      if (x) {
        const facts = features(x, null, true);
        if (!budget || facts.index) { exclude(id); continue; }
        budget--;
        if (layer(x, facts, describe) === '跳过') { exclude(id); continue; }
      }
      const note = x ? '是否适合替换仍需核对。' : '目标仓库状态和适用性待核实。';
      add(id, reason + note, level === '编辑线索' ? level : 'README 明示', kind + '线索');
      if (result.length >= limit) return result;
    }

    const base = features(card, proof, true);
    if (base.index || !known.size) return result;
    // A confirmed search can narrow a task, or seed a sparse card. Returning
    // from GitHub is not evidence: require an independent hit on the candidate.
    const {tag, target, hit} = confirmed(focus);
    const priority = use => Number(use === target) - (formats.has(use[2]) ? 2 : 0);
    const uses = purposes.filter(base.match).sort((a,b) => priority(b) - priority(a));
    if (!uses.length && !hit && base.topics.length < 2) return result;
    const pool = new Map();
    for (const x of known.values()) {
      if (!eligible(x.id)) continue;
      const facts = features(x, null, true);
      if (facts.index) continue;
      const task = uses.find(facts.match);
      const shared = base.topics.filter(t => facts.topics.includes(t));
      const focused = hit?.(facts);
      if (!task && (uses.length || (!focused && shared.length < 2))) continue;
      const score = (task ? (formats.has(task[2]) ? 50 : 100) : 0) + (focused ? 8 : 0) + Math.min(shared.length, 4);
      const key = number(x) || x.id.toLowerCase();
      if (!pool.has(key) || pool.get(key).score < score) pool.set(key, {x, facts, task, shared, focused, score});
    }
    if (!pool.size) return result;
    const byScore = (a,b) => b.score - a.score;
    const from = layer(card, base, describe), shortlist = [...pool.values()].sort(byScore).slice(0, budget);
    for (const row of shortlist) {
      const {x, facts, task, shared, focused} = row, to = layer(x, facts, describe);
      if (to === '跳过') continue;
      const topics = shared.length ? '共同主题：#' + shared.slice(0,2).join('、#') : '';
      if (!task) {
        row.kind = focused ? '检索命中' : '主题相近'; row.level = '待核实';
        const hint = tag ? '主题 #' + tag : target ? '用途：' + target[0] : '完整用途短语';
        row.reason = (topics || '对方符合确认的' + hint) + '；尚不能判断是否解决同一问题。';
      } else if (formats.has(task[2]) && (!from || !to || from === to)) {
        row.kind = '同形态'; row.level = '待核实';
        row.reason = `本项目${base.match(task)}和对方${facts.match(task)}均提到${task[0]}；具体任务、适配助手与权限需另核对。`;
      } else {
        const different = from && to && from !== to && from !== '跳过';
        row.kind = different ? '不同层' : '同任务'; row.level = '用途线索';
        row.score += different ? -20 : from && from === to ? 4 : 0;
        const boundary = different ? `本项目偏${from}，对方偏${to}，不能直接视作平替` : '适用范围待核实';
        row.reason = [`共同用途：${task[0]}（本项目${base.match(task)}、对方${facts.match(task)}）`, topics, boundary].filter(Boolean).join('；') + '。';
      }
    }
    for (const {x, reason, level, kind} of shortlist.sort(byScore)) {
      if (reason && eligible(x.id)) add(x.id, reason, level, kind);
      if (result.length >= limit) break;
    }
    return result;
  }
  window.xgitRelations = Object.freeze({find, suggest, peers});
})();
