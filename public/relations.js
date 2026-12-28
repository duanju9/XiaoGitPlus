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

  function readmeEdges(raw, self, add) {
    if (typeof raw !== 'string') return;
    const lines = raw.slice(0, 96000).split(/\r?\n/);
    if (raw.length > 96000) lines.pop(); // Never validate a truncated URL.
    let fence = '', html = '', skipHeading = 0, skipParagraph = false;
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
      if (heading || !line.trim()) skipParagraph = false;
      if (skipHeading || line.length > 768 || /^(?: {4}| *\t)/.test(line)) continue;
      if (!/github\.com\//i.test(line)) {
        if (/\b(?:not|never|no longer|without|examples?|install(?:ation)?)\b|(?:示例|举例|安装|不再|并非|不是|无需)/i.test(line)) skipParagraph = true;
        continue;
      }
      if (skipParagraph) continue;
      const edge = statement(line.trim(), self);
      if (edge && add(edge.id, edge.kind, edge.reason, '来源明确')) break;
    }
  }

  // Prefer common *tasks* over technology stacks, stars or generic categories.
  const tasks = [
    ['音乐播放', /\b(?:music|audio) player\b|音乐播放|音频播放/],
    ['视频播放', /\bvideo player\b|视频播放/],
    ['文件传输', /\bfile (?:sharing|transfer)\b|文件(?:传输|互传|分享)|互传文件/],
    ['照片管理', /\bphotos? (?:gallery|management)\b|相册管理|自建相册|私人相册/],
    ['代码编辑', /\bcode edit(?:or|ing)\b|代码编辑/],
    ['图像生成', /\b(?:text to image|image generation)\b|图像生成|生成图像|文生图/],
    ['本地大模型推理', /\blocal (?:llm|language model)s? (?:runner|inference)\b|本地(?:运行|部署)大模型/],
    ['语音转文字', /\b(?:speech to text|speech recognition)\b|语音(?:识别|转文字)/],
    ['密码管理', /\bpassword manager\b|密码管理/],
    ['游戏开发', /\bgame engine\b|游戏引擎/],
    ['游戏串流', /\bgame streaming\b|游戏串流/],
    ['笔记整理', /\b(?:note taking|notes app)\b|笔记(?:应用|工具|软件)/],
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
  window.xgitRelations = Object.freeze({find});
})();
