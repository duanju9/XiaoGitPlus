// Public discovery pools and opt-in, local ranking. A search plan is deliberately
// separate from its (much smaller) outbound request. No portrait is put on a card.
(() => {
  'use strict';
  const key = 'xgit.horizon.v1', pageSize = 24, day = 86400000;
  const fold = s => s.normalize('NFKC').toLowerCase();
  const validId = s => typeof s === 'string' && /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(s) && !/\.git$/i.test(s);
  const isPublic = x => validId(x?.id) && (x.private === undefined || x.private === false) &&
    (x.visibility === undefined || x.visibility === 'public') && !x.disabled;
  const smallRepo = x => Number.isSafeInteger(x.stars) && x.stars >= 0 && x.stars < 100;
  const repoNumber = x => Number.isSafeInteger(x.repoId) && x.repoId > 0 ? x.repoId : null;
  function unique(items) {
    const names = new Set(), numbers = new Set();
    return items.filter(x => {
      if (!isPublic(x)) return false;
      const id = x.id.toLowerCase(), n = repoNumber(x);
      const duplicate = names.has(id) || (n && numbers.has(n));
      names.add(id); if (n) numbers.add(n);
      return !duplicate;
    });
  }
  const since = (days, now) => new Date(now - days * day).toISOString().slice(0, 10);
  function pools(now, focus) {
    // Even the focus pool uses a public, fixed query. Its topic affinity is local.
    const out = [
      {id:'new7', label:'近 7 天新建', query:'created:>=' + since(7, now), sort:'updated'},
      {id:'new30', label:'近 30 天新建', query:'created:>=' + since(30, now), sort:'updated'},
      {id:'niche', label:'小众活跃', query:'stars:<100 pushed:>=' + since(30, now), sort:'updated'},
      {id:'cross', label:'跨领域探索', query:'pushed:>=' + since(7, now), sort:'best'}
    ];
    if (focus) out.push({id:'focus', label:'兴趣主题', query:'pushed:>=' + since(30, now), sort:'best'});
    return out;
  }
  function poolMatch(x, id, now = Date.now()) {
    if (!isPublic(x) || x.archived) return false;
    const created = id === 'new7' || id === 'new30';
    if (!created && !['niche','focus','cross'].includes(id)) return false;
    if (id === 'niche' && !smallRepo(x)) return false;
    const s = created ? x.createdAt : x.pushedAt;
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{1,3})?Z)?$/.test(s)) return false;
    const t = Date.parse(s), days = id === 'new7' || id === 'cross' ? 7 : 30;
    return t <= now && t >= now - days * day && new Date(t).toISOString().startsWith(s.slice(0,10));
  }

  const node = (tag, css, ...kids) => {
    const n = document.createElement(tag); n.className = css; n.append(...kids); return n;
  };
  const box = (css, ...kids) => node('div', css, ...kids);
  const row = (...kids) => box('xg-actions', ...kids);
  const note = text => node('small', '', text);
  const bold = text => node('strong', '', text);
  const button = (action, text, click, css = '') => {
    const b = node('button', css, text); b.type = 'button'; b.dataset.horizon = action;
    b.onclick = e => { e.stopPropagation(); if (b.isConnected && !b.disabled) click(); };
    return b;
  };
  function isolate(n) {
    for (const type of ['input','change','submit','click','keydown','wheel','touchstart','touchmove','touchend'])
      n.addEventListener(type, e => e.stopPropagation());
  }
  function select(label, choices, value) {
    const n = node('select', ''); n.setAttribute('aria-label', label);
    for (const [id, caption] of choices) {
      const option = node('option', '', caption); option.value = String(id); n.append(option);
    }
    n.value = String(value);
    return n;
  }

  // The suggestion dictionary is a one-way allow list. Never prefill a search
  // from unmatched words, history, translations, aliases, votes or user notes.
  const seeds = new Map(Object.entries({
    Android:'android', iOS:'ios', Windows:'windows', macOS:'macos', Linux:'linux', 浏览器:'web app',
    服务器:'server', NAS:'nas', 树莓派:'raspberry pi', 单片机:'microcontroller',
    小工具:'utility', 大工具:'editor', 编程语言:'programming language', 框架:'framework', 库与组件:'library',
    平台系统:'platform', 模板成品:'template', 插件扩展:'extension', 知识教程:'tutorial', 数据资源:'dataset',
    硬件固件:'firmware', 'AI 模型':'ai model', 底座:'runtime',
    人工智能:'ai', 效率:'productivity', 编程:'programming', 数据:'data', 安全:'security', 教育:'education',
    设计:'design', 游戏:'game', 硬件:'hardware', 办公:'office', 音视频:'media', 网络:'networking',
    生活:'life', 阅读:'reader', 系统:'system', 趣味:'fun',
    命令行:'cli', 网页应用:'web app', 原生应用:'native app', Docker:'docker', 本地离线:'local',
    下载就用:'installer', 开箱即用:'ready to use', 开源平替:'alternative', 自建服务:'self hosted',
    隐私优先:'privacy', 一键部署:'one click deploy', 老设备复活:'low end', 'AI 改造':'vibe coding',
    免费:'free', 无需注册:'no login', 完全离线:'offline', 翻译:'translation', 语音识别:'speech recognition',
    图片:'image', 视频:'video', 音乐:'music', 知识库:'knowledge base', 笔记:'notes', 大模型:'llm',
    多智能体协作:'multi-agent',
    adobe:'adobe', photoshop:'photoshop', illustrator:'illustrator', acrobat:'acrobat'
  }));
  // Public spelling, GitHub topic, and (when different) the term to use
  // beside a client. Slugs and combinations come only from these tables.
  const clientTopics = new Map(Object.entries({
    'Claude Code':'claude-code', Codex:'codex', Cursor:'cursor', 'GitHub Copilot':'github-copilot',
    'Gemini CLI':'gemini-cli', OpenCode:'opencode', OpenClaw:'openclaw', Windsurf:'windsurf',
    Cline:'cline', 'Claude Desktop':'claude-desktop'
  }));
  const agentSeeds = new Map(Object.entries({
    'Agent Skill':['agent skills','agent-skills','skills'], 'MCP 服务':['mcp server','mcp-server'],
    'AI Agent':['ai agent','ai-agent'], 提示词与规则:['ai prompts','prompt-engineering','prompts'],
    自动化工作流:['workflow automation','workflow-automation'],
    '给 Agent 用':['agent tools','agent-tools','tools'], '开发 Agent':['agent framework','agent-framework'],
    'Agent 本体':['ai agents','ai-agents'], 运行与管理:['agent runtime','agent-runtime'], 学习与索引:['awesome agents','awesome-agents'],
    Skill:['agent skills','agent-skills','skills'], '单项 Skill':['agent skill','agent-skills','skill'],
    'Skill 合集':['agent skills collection','agent-skills','skills collection'],
    'Skill 索引':['awesome agent skills','awesome-agent-skills','awesome skills'],
    'Skill 管理':['agent skills manager','skill-manager','skills manager'],
    'MCP 服务端':['mcp server','mcp-server'], 'MCP 客户端':['mcp client','mcp-client'], 'MCP SDK':['mcp sdk','mcp-sdk'],
    'Agent 工具':['agent tools','agent-tools','tools'], 'Agent 插件':['agent plugins','agent-plugins','plugins'],
    子代理:['subagents','subagents'], Hooks:['agent hooks','agent-hooks','hooks'],
    提示词:['ai prompts','prompts','prompts'], 指令规则:['agents.md','agents-md','rules'],
    工作流:['agent workflow','agentic-workflow','workflow'], '框架与 SDK':['agent framework','agent-framework'],
    记忆与检索:['agent memory','agent-memory'], 评测与观测:['agent evaluation','agent-evaluation'], 执行沙箱:['agent sandbox','agent-sandbox']
  }));
  function agentQueries(filters) {
    const clients = (filters.client || []).map(v => clientTopics.get(v)).filter(Boolean);
    const seeds = ['form','kind','agent'].flatMap(k => filters[k] || []).map(v => agentSeeds.get(v)).filter(Boolean);
    const out = [];
    for (const slug of clients) {
      const name = slug.replaceAll('-',' ');
      if (!seeds.length) out.push(name);
      for (const [phrase,,short] of seeds.slice(0,2)) out.push(name+' '+(short || phrase));
      if (seeds.some(([,topic]) => topic === 'agent-skills')) out.push('topic:'+slug+'-skills');
      out.push('topic:'+slug);
    }
    for (const [phrase,topic] of seeds) out.push(phrase,'topic:'+topic);
    if (filters.agent?.includes('给 Agent 用')) out.push('topic:agent-skills','topic:mcp-server');
    return [...new Set(out)].slice(0,6);
  }
  const examples = ['给 Codex 用的技能合集','Claude Code 的 Skills','开发 Agent 的框架','安卓可直接安装且免费免注册的小工具','适合 AI 改造且优先中文文档的成品','旧电脑上的本地 AI','Adobe 软件开源替代品'];
  function suggestions(plan) {
    const has = s => plan.clauses.some(c => c.values.includes(s));
    const words = plan.keywords.map(k => seeds.get(k)).filter(Boolean);
    const filters = {};
    for (const c of plan.clauses) (filters[c.key] ??= []).push(...c.values);
    const all = agentQueries(filters);
    if (plan.keywords.includes('多智能体协作')) all.push('multi-agent','coding agents workspace','topic:agent-orchestration');
    if (all.length && words.length) all.unshift(all[0]+' '+words[0]);
    if (has('开源平替') && plan.keywords.includes('adobe')) all.push('adobe alternative', 'photoshop alternative', 'illustrator alternative');
    if (has('AI 改造')) all.push('vibe coding template', 'ai template', 'topic:vibe-coding');
    if (has('老设备复活') && has('人工智能')) all.push('local ai', 'llm cpu', 'topic:local-llm');
    if (has('Android') && has('下载就用')) all.push('android apk', 'topic:android-app', 'android utility');
    const by = axis => plan.clauses.filter(c => c.key === axis).flatMap(c => c.values.map(v => seeds.get(v)).filter(Boolean));
    const platform = by('platform'), hints = ['theme','field','kind','run','use','entry','cost'].flatMap(by);
    if (words.length || platform.length) all.push([platform[0], words[0] || hints[0]].filter(Boolean).join(' '));
    all.push(...words, ...platform, ...hints);
    return [...new Set(all.filter(Boolean))].slice(0, 6);
  }
  const sensitive = /(?:gh[oprsu]_|github_pat_|sk-[\w-]{6,}|\b(?:password|passphrase|api[ _-]?key|secret|token|bearer|authorization)\b|密钥|口令|密码|验证码|令牌|私钥|访问凭证|[\p{Cc}\p{Cf}\ud800-\udfff@/\\?&=%]|\b\d{10,}\b|[a-z\d_-]{32,}|\b\w+\.(?:com|org|net|io|cn)\b)/iu;
  function publicWords(input, blocked) {
    const q = input.normalize('NFKC').trim().replace(/ +/g, ' ');
    if (!q || q.length > 112 || sensitive.test(q) || blocked(q)) return '';
    // The transport appends archived:false. No arbitrary qualifiers, URLs,
    // user/repo selectors or hidden syntax are accepted through this field.
    const parts = q.split(' ');
    return parts.every(p => /^(?:[\p{L}\d][\p{L}\d_+.#-]{0,48}|topic:[a-z\d][a-z\d-]{0,49}|in:(?:name|description|readme)(?:,(?:name|description|readme)){0,2})$/iu.test(p)) &&
      parts.some(p => !/^in:/i.test(p)) ? q : '';
  }
  // Older/small builds may not provide the assistant parser. Keep the same
  // combinations usable, and retain unknown terms as *local* requirements.
  function simpleIntent(text, defs) {
    const out = [];
    let rest = fold(text);
    const take = (key, value, re, prefer = false) => {
      rest = rest.replace(re, () => { out.push({key,value,prefer}); return ' '; });
    };
    take('docs','中文文档', /(?:优先|最好有?|尽量有?)\s*中文(?:文档|说明)|中文文档优先/g, true);
    take('docs','中文文档', /中文(?:文档|说明)/g);
    take('theme','AI 改造', /(?:用|使用|通过)?\s*(?:ai|人工智能)\s*(?:来|辅助)?(?:改造|二次开发|定制)/g);
    take('theme','老设备复活', /(?:老旧?|旧|低配)(?:电脑|设备|机器|笔记本)(?:复活)?/g);
    take('theme','开源平替', /(?:开源)?(?:平替|替代(?:品|方案|软件)?)/g);
    take('cost','无需注册', /(?:无需|免|不用|不需要)(?:注册|登录|账号)/g);
    take('cost','免费', /免费|不收费|无需付费/g);
    take('use','下载就用', /(?:可|能)?直接安装|下载即用|下载就用/g);
    take('platform','Android', /安卓(?:手机)?|\bandroid\b/g);
    take('kind','模板成品', /模板成品|成品|现成项目/g);
    take('run','本地离线', /本地(?:离线)?|本机运行/g);
    take('field','人工智能', /\bai\b|人工智能/g);
    for (const [axis, d] of Object.entries(defs)) for (const v of d.options) {
      if (rest.includes(fold(v))) { out.push({key:axis,value:v}); rest = rest.replaceAll(fold(v),' '); }
    }
    if (/不|没有|拒绝|排除|禁止|避免|\b(?:no|not|without|except)\b/.test(rest)) return null;
    rest = rest.replace(/帮我|给我|找|适合|实用|可在|可以|上运行|上的|收费软件|软件|项目|开源|并且|同时|[的且用和]/g,' ');
    for (const value of rest.split(/[\s,，、。!?;]+/).filter(Boolean)) out.push({key:'keyword',value});
    return out;
  }
  function planFor(query, terms, lens, blocked) {
    const clauses = [], keywords = [], defs = lens?.defs || {}, unknown = lens?.unknown || '待核实', na = lens?.na || '不适用';
    const statuses = [unknown,na,lens?.conflict].filter(Boolean);
    const invalid = () => { throw Error('筛选条件无法可靠识别，请返回修改。未发起搜索。'); };
    function add(axis, values) {
      if (!Object.hasOwn(defs,axis) || !Array.isArray(values) || values.length > defs[axis].options.length + statuses.length) invalid();
      if (values.some(v => !defs[axis].options.includes(v) && !statuses.includes(v))) invalid();
      if (!values.length) return;
      // A newly entered requirement cannot broaden a filter set on the page.
      for (const group of axis === 'cost' ? values.map(v => [v]) : [[...new Set(values)]]) {
        if (!clauses.some(c => c.key === axis && c.values.length === group.length && c.values.every(v => group.includes(v))))
          clauses.push({key:axis, values:group});
      }
    }
    if (!query || typeof query !== 'object' || Array.isArray(query)) invalid();
    for (const [k, arr] of Object.entries(query)) add(k,arr);
    let parts = terms, docs = '';
    if (typeof terms === 'string') {
      const raw = terms.normalize('NFKC').trim();
      const text = (defs.form && window.xgitAssistant?.normalizeNeed ? window.xgitAssistant.normalizeNeed(raw) : raw).replace(/并且|同时|且/g,' ');
      if (text.length > 120 || sensitive.test(text.replace(/(?:无需|不用|免)(?:填写|使用|提供)?\s*(?:api\s*)?密钥/gi,'')) || /:/.test(text) || blocked(text))
        throw Error('请只填写简短的公开需求，不要输入链接、账号、密钥或私密内容。');
      const search = window.xgitKnowledge?.search, parse = window.xgitAssistant?.intent;
      parts = !text ? [] : parse && search ? parse(text, search, defs) : simpleIntent(text, defs);
    }
    if (!parts) throw Error('不能可靠理解否定条件，请改用“无需注册”“完全离线”等明确说法。');
    if (!Array.isArray(parts) || parts.length > 80) invalid();
    const axes = new Map();
    for (const part of parts) {
      const k = part?.key, v = part?.value;
      if (typeof v !== 'string' || !v || v.length > 120) invalid();
      if (k === 'docs' && v === '中文文档') docs = part.prefer && docs !== 'hard' ? 'soft' : 'hard';
      else if (k === 'keyword') {
        const word = fold(v).trim();
        if (sensitive.test(word) || /:/.test(word) || blocked(word)) invalid();
        if (word && !/^(?:并且|同时|且)$/.test(word) && !keywords.includes(word)) keywords.push(word);
      } else {
        if (!axes.has(k)) axes.set(k, []);
        axes.get(k).push(v);
      }
    }
    for (const [axis, values] of axes) add(axis, values);
    const plan = {clauses, keywords, docs};
    plan.suggestions = suggestions(plan);
    return plan;
  }

  const adobe = /\b(?:adobe|photoshop|lightroom|illustrator|premiere(?: pro)?|after effects|acrobat|indesign|creative cloud|dreamweaver)\b/;
  const docs = /中文(?:文档|说明书?|使用指南|教程)|\b(?:chinese(?:[ -]language)? (?:documentation|docs?|readme)|(?:docs?|documentation) in chinese|readme[._-]zh(?:[-_]cn)?)\b/;
  function publicText(x, proof) {
    // Translation and user-corrected labels are never evidence for doc language.
    return [x.title,x.desc,proof?.desc,...[x.topics,proof?.topics].flatMap(a => Array.isArray(a) ? a.slice(0,24) : []),proof?.readme]
      .filter(s => typeof s === 'string').map(s => fold(s.slice(0,16000))).join(';').slice(0,30000);
  }
  function docsHint(text, portrait) {
    const language = portrait?.facts?.language;
    if (language?.value?.includes('中文') && /README|文档/i.test(language.source || '')) return true;
    return text.split(/[;。!?\n]/).some(s => docs.test(s) &&
      !/(?:无|没|缺|不|未|计划|即将).{0,10}中文|中文文档.{0,6}(?:未|待|暂|缺|计划)|\b(?:no|without|missing|not yet|planned) (?:any )?chinese|\b(?:docs?|documentation) (?:are |is )?(?:not|missing|planned|coming soon)/.test(s));
  }
  function adobeTarget(text) {
    return text.split(/[;。!?\n]/).some(line => {
      const hit = adobe.exec(line);
      if (!hit) return false;
      const before = line.slice(Math.max(0,hit.index-70),hit.index), after = line.slice(hit.index+hit[0].length,hit.index+hit[0].length+65);
      if (/不(?:是|能|可)|并非|\b(?:not|never|no)\b/.test(before) || /^(?:\s+\w+){0,2}\s+(?:plugin|extension)\b/.test(after)) return false;
      return /(?:替代|平替)(?:品|软件|工具)?\s*$|\b(?:alternatives? (?:to|for)|replace(?:s|ment for)?)\s+(?:the\s+)?$/.test(before) ||
        /^(?:\s+(?:photoshop|illustrator|premiere|acrobat|pro|creative|cloud|software)){0,3}\s*(?:的|软件|开源|系列|产品|[ -])*(?:替代|平替|alternatives?\b|replacement\b)/.test(after);
    });
  }
  function conflict(portrait, k, v) {
    return !!portrait?.conflicts?.[k]?.[v] && !portrait.tags[k]?.includes(v);
  }
  function classify(x, plan, lens) {
    const ok = [], missing = [], failed = [], reasons = [];
    const info = lens?.describe?.(x) || {tags:{}}, proof = lens?.proof?.(x.id,x);
    const unknown = lens?.unknown || '待核实', na = lens?.na || '不适用', clash = lens?.conflict;
    const has = (k,v) => plan.clauses.some(c => c.key === k && c.values.length === 1 && c.values[0] === v);
    const platforms = plan.clauses.filter(c => c.key === 'platform' && c.values.some(v => info.tags.platform?.includes(v)));
    const text = plan.docs || plan.keywords.length ? publicText(x, proof) : '';
    for (const {key:k, values} of plan.clauses) {
      const tags = info.tags[k] || [], applicable = info.applicable?.[k] !== false;
      const special = values.some(v => v === unknown || v === na || v === clash);
      const label = special ? lens.defs[k].label + ' · ' + values.join(' / ') : values.join(' / ');
      let chosen = values.find(v => v === na ? !applicable : v === clash ? !!info.conflicts?.[k] :
        applicable && (v === unknown ? !tags.length && !info.conflicts?.[k] : tags.includes(v)));
      const hit = chosen && (!lens.matches || lens.matches(x, {[k]:values}, true));
      if (hit) {
        // Keep the platform and install path paired. The lens knows which
        // systems have installers even after the attachment names are gone.
        if (k === 'use' && chosen === '下载就用' && lens.matches && platforms.some(c =>
          !lens.matches(x, {platform:c.values, use:[chosen]}, true))) {
          chosen = values.find(v => v !== '下载就用' && tags.includes(v));
          if (!chosen) { missing.push('目标平台的安装路径'); continue; }
        }
        const reason = info.reasons?.[k]?.[chosen] || '';
        ok.push(chosen);
        if (reason) reasons.push(chosen + '：' + String(reason).slice(0,160));
      } else if (!applicable || special) failed.push(label);
      else if (values.some(v => conflict(info,k,v))) missing.push(label + '（资料矛盾）');
      else if (values.every(v => info.denials?.[k]?.[v])) failed.push(label + '（资料明确否定）');
      else if (!tags.length || k === 'cost' || k === 'use' || k === 'theme') missing.push(label);
      else failed.push(label);
    }
    const chinese = !!plan.docs && docsHint(text, info);
    if (plan.docs === 'hard') (chinese ? ok : missing).push('中文文档');
    for (const word of plan.keywords) {
      const family = word === 'adobe', label = family ? 'Adobe 系列' : word;
      const index = x.id.toLowerCase()+';'+text;
      const match = family ? (has('theme','开源平替') ? adobeTarget(text) : adobe.test(text)) :
        (window.xgitKnowledge?.search ? window.xgitKnowledge.search(word).rank(index,false) : index.includes(word));
      (match ? ok : missing).push(label);
    }
    return {x, ok, missing, failed, reasons, chinese, group:failed.length ? 'failed' : missing.length ? 'missing' : 'matched'};
  }

  // Class preferences are not topics. Only vocabulary IDs and choices are
  // persisted, never repository identities, inferred votes or rendered reasons.
  const axes = ['kind','field','platform','use','run','entry','theme','cost','agent','form','client'];
  const defaults = () => ({v:1, mode:'auto', explore:6, hints:true, votes:[]});
  const token = (k,v) => k + ':' + v;
  function ranking({lens,storage,readOnly,personal,stopped,profile,negative,toast,changed}, visible) {
    const defs = lens?.defs || {};
    const known = (k,v) => axes.includes(k) && defs[k]?.options.includes(v);
    const active = () => !stopped() && personal() === true && !!lens?.describe;
    const label = (k,v) => defs[k].label + ' · ' + v;
    let raw, config, signals, panel, detail, selected, project, exploration = new WeakMap();
    function decode(text) {
      if (text === null) return defaults();
      if (typeof text !== 'string' || text.length > 16000) throw Error();
      const data = JSON.parse(text);
      if (data?.v !== 1 || Object.keys(data).length !== 5 || !['auto','direct','off'].includes(data.mode) ||
          ![0,4,6].includes(data.explore) || typeof data.hints !== 'boolean' || !Array.isArray(data.votes) || data.votes.length > 100) throw Error();
      const seen = new Set();
      for (const item of data.votes) {
        if (!Array.isArray(item) || item.length !== 3 || !known(item[0],item[1]) || ![-1,0,1].includes(item[2])) throw Error();
        const id = token(item[0],item[1]); if (seen.has(id)) throw Error(); seen.add(id);
      }
      return data;
    }
    function prefs() {
      if (!active()) return null;
      if (config === undefined) {
        try { raw = storage.getItem(key); config = decode(raw); }
        catch { config = null; }
      }
      return config;
    }
    function labels(x) {
      const result = lens.describe(x), entries = [];
      for (const k of axes) {
        if (result.applicable?.[k] === false) continue;
        for (const v of result.tags[k] || []) {
          if (!known(k,v) || result.conflicts?.[k]?.[v] && !lens.manual?.(x.id)?.[k]?.includes(v)) continue;
          const why = String(result.reasons?.[k]?.[v] || '');
          if (/待核对|资料矛盾|仅供参考|仅凭|弱线索|弱推测/.test(why)) continue;
          entries.push([k,v]);
        }
      }
      return entries;
    }
    function model() {
      const p = prefs();
      if (!p || p.mode === 'off') return null;
      if (signals) return signals;
      const map = new Map(), owners = new Set();
      function entry(k,v) {
        const id = token(k,v);
        if (!map.has(id)) map.set(id, {k,v,pos:0,neg:0,choice:null,score:0});
        return map.get(id);
      }
      if (p.mode === 'auto') {
        const count = (items, sign) => {
          for (const x of unique(items.slice(0,160))) {
            // Hidden cards may provide an explicit negative signal only. Their
            // identity is never displayed, stored here, or used for a request.
            if (sign === 'pos' && !visible(x)) continue;
            owners.add(x.id.split('/')[0].toLowerCase());
            for (const [k,v] of labels(x)) entry(k,v)[sign]++;
          }
        };
        count(profile() || [], 'pos'); count(negative() || [], 'neg');
      }
      for (const [k,v,choice] of p.votes) entry(k,v).choice = choice;
      let positive = false, learned = false;
      for (const s of map.values()) {
        // Require repeated agreement; one incidental open/skip isn't a profile.
        const net = s.pos - s.neg;
        s.score = s.choice !== null ? s.choice * 54 : Math.abs(net) < 2 ? 0 : Math.sign(net) * Math.min(30,12 + 3 * Math.abs(net));
        if (s.score > 0) positive = true;
        if (s.score) learned = true;
      }
      return signals = {map, owners, positive, learned};
    }
    function score(x) {
      const m = model(), reasons = [];
      if (!m?.learned || !visible(x)) return {value:0,reasons};
      const matched = labels(x).map(([k,v]) => m.map.get(token(k,v))).filter(s => s?.score);
      matched.sort((a,b) => Math.abs(b.score)-Math.abs(a.score));
      let manual = 0, inferred = 0;
      const used = new Set();
      for (const s of matched) {
        // Multi-label axes cannot overwhelm every other preference.
        const bucket = s.k + Math.sign(s.score);
        if (used.has(bucket)) continue;
        used.add(bucket);
        if (s.choice !== null) manual += s.score;
        else inferred += s.score;
        if (reasons.length < 2) reasons.push((s.choice !== null ? (s.score > 0 ? '你选了多看' : '你选了少看') :
          s.score > 0 ? '本机偏好' : '减少同类') + ' · ' + s.v);
      }
      return {value:Math.max(-95, Math.min(95, manual + Math.max(-45, Math.min(45,inferred)))), reasons};
    }
    function adjust(x) { return score(x).value; }
    function hint(x) {
      if (!prefs()?.hints || !visible(x)) return '';
      const hints = score(x).reasons;
      if (exploration.has(x) && model() && prefs().explore) hints.unshift(exploration.get(x));
      return hints.slice(0,2).join('；');
    }
    function order(items) {
      const out = items.slice(), gap = prefs()?.explore, m = model();
      if (!gap || !m?.learned) return out;
      const seen = new Set(m.owners);
      for (const x of out) if (isPublic(x)) exploration.delete(x);
      for (let i = 0; i < out.length; i++) {
        if ((i + 1) % gap === 0) {
          let pick = -1, best = 0;
          for (let j = i; j < out.length && j <= i + 24; j++) {
            const x = out[j];
            if (!visible(x) || adjust(x) < 0) continue;
            const owner = x.id.split('/')[0].toLowerCase();
            const weight = Number(smallRepo(x)) * 2 + Number(!seen.has(owner));
            if (weight > best) { best = weight; pick = j; }
            if (best === 3) break;
          }
          if (pick !== -1) {
            const [chosen] = out.splice(pick,1); out.splice(i,0,chosen);
            exploration.set(chosen, smallRepo(chosen) ? '探索 · 不足 100 Star' : '探索 · 本批其他作者');
          }
        }
        if (isPublic(out[i])) seen.add(out[i].id.split('/')[0].toLowerCase());
      }
      return out;
    }
    function invalidate() {
      signals = undefined; exploration = new WeakMap();
      if (!active()) config = undefined;
      if (panel?.isConnected) paintSettings();
      if (detail?.isConnected) paintDetail();
    }
    function save(from, patch) {
      if (readOnly || !from || from !== prefs()) return;
      const next = {...from, ...patch};
      if (next.votes.length > 100) return toast('最多调整 100 项，请先撤销一些偏好');
      const text = JSON.stringify(next) === JSON.stringify(defaults()) ? null : JSON.stringify(next);
      if (text === raw) return;
      try {
        if (storage.getItem(key) !== raw) {
          config = undefined; invalidate(); return toast('另一页面已更改分类推荐，请核对后重试');
        }
        if (text === null) storage.removeItem(key); else storage.setItem(key,text);
      } catch { return toast('未保存，请检查设备存储空间或权限'); }
      raw = text; config = next; invalidate(); changed(); toast('已在本机保存，下批或刷新后生效');
    }
    function setVote(p, k,v,n) {
      if (!known(k,v) || p.votes.some(([a,b,value]) => k === a && v === b && n === value)) return;
      const votes = p.votes.filter(([a,b]) => a !== k || b !== v);
      if (n !== null) votes.push([k,v,n]);
      save(p, {votes});
    }
    function choices(p, name, entries) {
      const r = row();
      for (const [v, title] of entries) {
        const b = button(name, title, () => save(p,{[name]:v}));
        b.disabled = !!readOnly; b.setAttribute('aria-pressed', String(p[name] === v)); r.append(b);
      }
      return r;
    }
    const voteName = n => n > 0 ? '多看' : n < 0 ? '少看' : '不作依据';
    function editor(host, p, options, local) {
      if (!options.length || readOnly) return;
      const available = new Map(options.map(([k,v]) => [token(k,v),[k,v]]));
      const current = local ? selected : host.dataset.selected;
      const menu = select('分类推荐偏好', [...available].map(([id,[k,v]]) => [id,label(k,v)]), available.has(current) ? current : available.keys().next().value);
      const actions = row();
      function paint() {
        if (!available.has(menu.value)) return;
        if (local) selected = menu.value; else host.dataset.selected = menu.value;
        const [k,v] = available.get(menu.value), vote = p.votes.find(([a,b]) => k === a && v === b);
        actions.replaceChildren();
        for (const n of [1,-1,0]) {
          const b = button('vote',voteName(n),() => setVote(p,k,v,n));
          b.setAttribute('aria-pressed',String(vote?.[2] === n)); actions.append(b);
        }
        if (vote) actions.append(button('undo','撤销',() => setVote(p,k,v,null)));
      }
      menu.onchange = paint; paint(); host.append(menu,actions);
    }
    function paintDetail() {
      detail.replaceChildren(); detail.hidden = true;
      const p = prefs();
      if (!p || p.mode === 'off' || !visible(project)) return;
      const options = labels(project);
      if (!options.length) return;
      const why = hint(project);
      detail.hidden = false; detail.append(node('summary','', '调整分类推荐'));
      if (why) detail.append(note(why));
      editor(detail,p,options,true);
      detail.append(note('只影响本机推荐顺序。项目标签有误，可在「分类与关系」里修正。'));
    }
    function controls(host,x) {
      detail?.remove(); project = x; selected = null;
      detail = node('details','xg2 xgh xgh-votes'); isolate(detail); host.append(detail); paintDetail();
    }
    function paintSettings() {
      panel.replaceChildren(node('summary','', '主动发现 · 分类推荐'));
      panel.append(note('新项目按建库日期；小众活跃按近 30 天有推送且不足 100 Star。没看过不等于新建。'));
      if (!active()) return panel.append(note('个性化推荐已关闭或分类不可用。不会读取分类偏好。'));
      const p = prefs();
      if (!p) return panel.append(note('本机分类偏好损坏或不可读，已暂停使用和写入，未覆盖原记录。'));
      if (readOnly) panel.append(note('本机存储只读，无法修改。'));
      panel.append(note('只调整发现页的推荐顺序，不改变搜索和筛选结果。分类、反馈、推断只留本机，不传 GitHub 或模型。'),
        choices(p,'mode',[['auto','结合互动'],['direct','只用我选的'],['off','暂停分类推荐']]),
        choices(p,'hints',[[true,'显示推荐理由'],[false,'隐藏推荐理由']]));
      if (p.mode !== 'off') {
        const m = model();
        panel.append(bold('探索位置'), choices(p,'explore',[[0,'不调整'],[6,'每 6 项'],[4,'每 4 项']]),
          note('有偏好时，尝试在本批中穿插低星项目或其他作者，不加入筛选之外的项目。'),bold('明确选择'));
        editor(panel,p,axes.flatMap(k => (defs[k]?.options || []).map(v => [k,v])),false);
        for (const [k,v,n] of p.votes) {
          const r = row(note(label(k,v)+' · '+voteName(n)));
          if (!readOnly) {
            const undo = button('undo','撤销',() => setVote(p,k,v,null));
            undo.setAttribute('aria-label','撤销'+label(k,v)); r.append(undo);
          }
          panel.append(r);
        }
        if (p.mode === 'auto') {
          const trends = [...m.map.values()].filter(s => s.choice === null && s.score).sort((a,b) => Math.abs(b.score)-Math.abs(a.score));
          panel.append(bold('互动线索 · ' + trends.length),note('同类项目的收藏、点赞或深入阅读，减去不感兴趣，净差至少 2 个项目才计入。明确选择优先。'));
          if (!trends.length) panel.append(note('暂时没有足够依据，不按互动推断偏好。'));
          for (const {k,v,pos,neg,score} of trends) {
            const r = row(note(`${label(k,v)} · ${score > 0 ? '增加' : '减少'}（正向 ${pos}，负向 ${neg}）`));
            if (!readOnly) r.append(button('mute','不作依据',() => setVote(p,k,v,0)));
            panel.append(r);
          }
        }
      }
      if (readOnly) return;
      const reset = button('reset','重置分类推荐',() => {
        reset.replaceWith(note('清除分类偏好并恢复默认模式？不会删除原收藏、互动和分类修正。'),
          row(button('cancel-reset','取消',paintSettings),button('confirm-reset','确认重置',() => save(p,defaults()))));
      });
      if (raw !== null) panel.append(reset);
    }
    function settings(host) {
      if (panel?.parentNode !== host) {
        panel?.remove(); panel = node('details','xg2 xgh'); panel.id = 'horizonSettings'; isolate(panel); host.append(panel);
      }
      paintSettings();
    }
    window.addEventListener?.('storage', e => {
      if (stopped() || e.key !== key && e.key !== null) return;
      config = undefined; invalidate(); changed();
    });
    function clear() {
      storage.removeItem(key); raw = null; config = undefined; signals = undefined; exploration = new WeakMap();
      detail?.remove(); panel?.remove(); detail = panel = project = selected = null;
    }
    return {adjust,order,hint,showHints:() => prefs()?.hints !== false, controls,settings,invalidate,clear,
      focus:() => !!model()?.positive};
  }

  const sorts = [['best','相关度'],['updated','最近更新'],['stars','Star']];
  const searchLimit = 13000, probeLimit = 21000;
  const channel = () => globalThis.xgitAccount?.channel?.() || 'GitHub 公开访问 · 未登录';
  const extra = () => globalThis.xgitAccount?.user?.()?.login ? '（公开仓库身份校验请求另计）' : '';
  const limited = e => [401,403,409,429].includes(e?.status) || /\b(?:403|429)\b|限流|配额|访问受限|rate[ -]?limit/i.test(String(e?.message || e));
  // Refuse late results even if an older transport ignores AbortSignal.
  async function timed(task, signal, limit) {
    const inner = new AbortController(), abort = () => inner.abort();
    if (signal.aborted) throw Error('cancel');
    const interrupt = new Promise((_,reject) => inner.signal.addEventListener('abort', () => reject(Error('timeout')), {once:true}));
    const timer = setTimeout(abort,limit); signal.addEventListener('abort',abort,{once:true});
    // A synchronous failure from an adapter must also settle the abort race.
    try { return await Promise.race([new Promise(resolve => resolve(task(inner.signal))), interrupt]); }
    finally { clearTimeout(timer); signal.removeEventListener('abort',abort); abort(); }
  }
  function conditions(plan, lens) {
    const list = plan.clauses.map(c => lens.defs[c.key].label + '：' + c.values.join(' 或 '));
    for (const word of plan.keywords) list.push(word === 'adobe' ? 'Adobe 系列' : '关键词：'+word);
    if (plan.docs === 'hard') list.push('中文文档');
    return list.join('；') || '未选本机硬条件';
  }
  function searchDialog(options, visible, ranking) {
    const {api, lens, run, stopped, probe, accept, projects, changed, blocked} = options;
    const pending = new Map(), cooldown = new Map();
    let active, pauseUntil = 0;
    const canProbe = !!(probe?.inspect && lens?.remember);
    const planForInput = (query = {}, terms = '') => planFor(query, terms, lens, blocked);
    function close() {
      const c = active; active = null;
      if (!c) return;
      c.job?.abort();
      if (c.view.open) c.view.close();
      c.view.remove();
      if (c.dirty && !stopped()) { ranking.invalidate(); changed(); }
    }
    function clear() {
      if (active) active.dirty = false;
      close(); pending.clear(); cooldown.clear(); pauseUntil = 0;
    }
    window.addEventListener?.('xgit-account-changed', clear);
    function waitFor(path) {
      for (const [k,until] of cooldown) if (until <= Date.now()) cooldown.delete(k);
      const delay = Math.max(pauseUntil, cooldown.get(path) || 0) - Date.now();
      return delay > 0 ? '正在冷却，请在 ' + Math.ceil(delay/1000) + ' 秒后手动再试。' : '';
    }
    function request(path, controller) {
      const previous = pending.get(path);
      if (previous && !previous.controller.signal.aborted) return previous.promise;
      const promise = timed(signal => api(path,{signal}), controller.signal, searchLimit).finally(() => {
        if (pending.get(path)?.controller !== controller) return;
        pending.delete(path);
        if (cooldown.size >= 32) cooldown.delete(cooldown.keys().next().value);
        cooldown.set(path,Date.now()+1500);
      });
      pending.set(path,{promise,controller});
      return promise;
    }
    function extend(query = {}, terms = '') {
      if (stopped()) return;
      close();
      const view = node('dialog','xg2 xgh'); view.id = 'horizonSearch'; view.setAttribute('aria-label','去 GitHub 找更多');
      const epoch = globalThis.xgitAccount?.epoch?.();
      const c = active = {view}, live = () => c === active && view.open && view.isConnected && !stopped() && epoch === globalThis.xgitAccount?.epoch?.();
      const body = box('xg-body'), edit = box('xgh-edit'), results = box('xgh-results');
      const message = box('xgh-state'), consent = box('xgh-consent'), controls = box('xgh-tools'), groups = box('xgh-groups');
      message.setAttribute('role','status');
      view.append(box('xg-head',bold('去 GitHub 找更多'),button('close','关闭',close)),body);
      results.append(message,consent,controls,groups); results.hidden = true;
      body.append(edit,results); isolate(view);
      view.onclose = () => { if (active === c) close(); };
      document.body.append(view); view.showModal();

      const need = node('input',''), words = node('input','');
      for (const [field, label, max] of [[need,'本机解析需求',120],[words,'公开搜索词',112]]) {
        field.type = 'text'; field.maxLength = max; field.autocomplete = 'off'; field.spellcheck = false;
        field.setAttribute('aria-label',label);
      }
      need.value = typeof terms === 'string' ? terms : Array.isArray(terms) ? terms.map(t => (t?.prefer ? '优先' : '') + t?.value).join(' ') : '';
      need.placeholder = '例：旧电脑上的本地 AI'; words.placeholder = '填写公开词或 topic:主题';
      const scopeOptions = pools(Date.now(), false).slice(0,3);
      const scope = select('候选范围', [['','不限时间'], ...scopeOptions.map(p => [p.id,p.label])], '');
      const sort = select('候选排序',sorts,'best');
      const pages = select('搜索预算',[1,2,3,5].map(n => [n,`${n} 页 · ≤ ${n*pageSize} 项`]), 2);
      const checks = select('核验预算',[0,1,3,5].map(n => [n,n === 0 ? '不核验' : `${n} 仓 · ≤ ${n*3} 次`]), canProbe ? 3 : 0);
      checks.disabled = !canProbe;
      const sample = node('details','xgh-samples',node('summary','','用示例填入需求'));
      for (const title of examples) sample.append(button('example',title,() => {
        need.value = title; sample.open = false; parse(need.value);
      }));
      const find = button('parse','本机解析',() => parse(need.value));
      const local = box('xgh-plan'), presets = row(), preview = box('xgh-plan');
      const help = box('xgh-state'); help.setAttribute('role','status');
      const submit = button('search','确认联网找候选',start,'primary');
      const back = button('resume','回到上次结果',() => switchMode(true)); back.hidden = true;
      const opt = (text, input) => node('label','',text,input);
      const budget = node('details','xgh-budget',node('summary','','排序、范围与预算'),
        box('xgh-fields',opt('候选范围',scope),opt('候选排序',sort),opt('搜索预算',pages),opt('另行确认核验',checks)),
        note('新建按建库日期，活跃按最近推送。失败、取消也占一次预算。同页冷却 1.5 秒，遇限流至少暂停 60 秒。搜索最长 13 秒，核验每仓最长 21 秒。'));
      edit.append(bold('本机条件'),box('xgh-input',need,find),sample,local,opt('公开搜索词 · 可编辑',words),presets,
        budget,preview,note('仅下方确认后按预览搜索公开仓库。关键词只找候选，严格条件在本机逐项判断；不发送本机需求原文、个人记录或分类修正，不调用模型。'),help,row(submit,back));
      let plan, parsed, excluded, configKey = '', state;
      function switchMode(showResults) {
        results.hidden = !showResults; edit.hidden = showResults; back.hidden = !state; body.scrollTop = 0;
        if (showResults) render(); else previewRequest();
      }
      function answer(x, scopeInfo) {
        const match = classify(x,scopeInfo.plan,lens);
        if (scopeInfo.pool && !poolMatch(x,scopeInfo.pool.id,scopeInfo.now)) {
          const field = scopeInfo.pool.id === 'niche' ? 'pushedAt' : 'createdAt';
          const unknown = !x[field] || scopeInfo.pool.id === 'niche' && !Number.isSafeInteger(x.stars);
          (unknown ? match.missing : match.failed).push(scopeInfo.pool.label);
          match.group = match.failed.length ? 'failed' : 'missing';
        }
        return match;
      }
      function parse(value) {
        plan = null; parsed = need.value; excluded = false; local.replaceChildren(); presets.replaceChildren(); words.value = '';
        try {
          plan = planForInput(query,value);
          local.append(bold(conditions(plan,lens)));
          excluded = plan.clauses.some(c => c.key === 'stage' && c.values.length === 1 && c.values[0] === '已归档');
          if (plan.docs === 'soft') local.append(note('优先中文文档 · 仅在同组内排序，不作硬条件。'));
          if (plan.clauses.length || plan.keywords.length || plan.docs === 'hard') {
            const list = unique(projects().filter(visible)), slice = list.slice(0,300);
            const hits = slice.filter(x => classify(x,plan,lens).group === 'matched').length;
            local.append(note(`本机命中 ${hits} / 已载入 ${slice.length} 个公开项目${list.length > slice.length ? '（只计前 300 个）' : ''} · 尚未联网`));
          }
          words.value = plan.suggestions[0] || '';
          for (const word of plan.suggestions) presets.append(button('suggest',word,() => { words.value = word; previewRequest(); }));
        } catch (e) {
          plan = null; local.append(note(e.message));
        }
        previewRequest();
      }
      function draft() {
        if (!plan || excluded || !api || parsed !== need.value) return null;
        const q = publicWords(words.value, blocked), pool = scopeOptions.find(p => p.id === scope.value);
        if (!q && (words.value.trim() || !pool)) return null;
        const text = [q,pool?.query].filter(Boolean).join(' ');
        if (text.length > 160 || ![1,2,3,5].includes(+pages.value) || ![0,1,3,5].includes(+checks.value) || !sorts.some(([v]) => v === sort.value)) return null;
        return {text,pool,sort:sort.value,maxPages:+pages.value,maxChecks:canProbe ? +checks.value : 0};
      }
      function previewRequest() {
        const d = draft(); preview.replaceChildren(); configKey = JSON.stringify(d); submit.disabled = !d;
        help.textContent = !api ? '此版本不支持联网搜索。' : parsed !== need.value ? '需求已变更，请先点「本机解析」。' :
          !plan ? '请修改本机条件。' : excluded ? '扩搜会排除归档项目。请改用本机筛选或输入准确的仓库名。' :
          !d ? '请填写普通公开词或选择时间范围。勿粘贴链接、账号、令牌、私有信息或受限内容。' : '';
        if (d) preview.append(note(channel()+' · 每次只查一页'),node('code','',d.text+' archived:false'),
          note(`${sorts.find(([v]) => v === d.sort)[1]} · 每页 ${pageSize} 项 · 搜索 ≤ ${d.maxPages} 次 · ${d.maxChecks ? '核验另行确认，最多 '+d.maxChecks+' 仓 / '+3*d.maxChecks+' 次请求'+extra() : '不核验'}`));
      }
      need.oninput = () => {
        parsed = null; local.replaceChildren(note('请重新解析，本机条件不会自动更改。'));
        previewRequest();
      };
      need.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); parse(need.value); } };
      words.oninput = previewRequest;
      for (const s of [scope,sort,pages,checks]) s.onchange = previewRequest;
      function start() {
        if (!live() || c.job) return;
        const d = draft();
        if (!d || JSON.stringify(d) !== configKey) { previewRequest(); help.textContent = '请先核对新的搜索预览。'; return; }
        const wait = waitFor(pathFor(d,1)); if (wait) { help.textContent = wait; return; }
        state = {...d, plan, now:Date.now(), page:0, attempts:0, checks:0, requests:0, items:[],
          end:false, checked:new Set(), shown:{matched:8,missing:5,failed:4}, status:''};
        switchMode(true); void next();
      }
      function pathFor(s,page) { return `/search?page=${page}&sort=${s.sort}&q=${encodeURIComponent(s.text)}`; }
      function notice(text) {
        state.status = text; message.textContent = text;
      }
      function current(job) { return live() && c.job === job && !job.signal.aborted; }
      function begin(text) {
        const job = c.job = new AbortController(); notice(text); consent.replaceChildren();
        controls.replaceChildren(button('stop','停止',() => job.abort()));
        for (const b of groups.querySelectorAll('button')) b.disabled = true;
        return job;
      }
      function end(job) {
        if (!live() || c.job !== job) return;
        c.job = null;
        if (job.signal.aborted) notice('已停止，保留本次已取得的结果。');
        render();
      }
      function stopForQuota(reason) {
        pauseUntil = Math.max(pauseUntil,Date.now()+60000);
        notice((reason || 'GitHub 访问受限。')+' 已停止，至少冷却 60 秒。已取得的结果仍保留。');
      }
      async function next() {
        if (!live() || c.job || state.end || state.attempts >= state.maxPages) return;
        const s = state, page = s.page+1, path = pathFor(s,page);
        const wait = waitFor(path); if (wait) return notice(wait);
        const job = begin('正在联网查第 '+page+' 页…'); s.attempts++;
        try {
          const rows = await request(path,job);
          if (!current(job)) return;
          if (!Array.isArray(rows) || rows.length > pageSize) throw Error('invalid');
          const items = [];
          for (const x of unique(rows.filter(visible))) {
            if (!current(job)) return;
            const accepted = accept(x);
            if (visible(accepted)) items.push(accepted);
          }
          if (!current(job)) return;
          const before = s.items.length;
          s.items = unique([...s.items,...items]); s.page = page; s.end = rows.length === 0;
          s.short = rows.length < pageSize;
          const added = s.items.length - before;
          notice(added ? `第 ${page} 页新增 ${added} 个候选。` : s.items.length ? '本页没有新增可展示的候选。' : '当前没有可展示的候选。');
        } catch (e) {
          if (!current(job)) return;
          if (limited(e)) stopForQuota(e?.status && globalThis.xgitAccount?.readError?.(e.status,'search'));
          else notice('联网失败'+(/超时|timeout/i.test(e?.message || '') ? '（搜索超时）' : '')+'，未能取得此页。'+(s.items.length ? '保留上次结果。' : '不是没有匹配项。'));
        } finally { end(job); }
      }
      function previewProbe(items) {
        if (!live() || c.job || !canProbe) return;
        const list = unique(items.filter(x => visible(x) && !state.checked.has(x.id.toLowerCase()))).slice(0,state.maxChecks-state.checks);
        if (!list.length) return;
        const wait = waitFor(''); if (wait) return notice(wait);
        consent.replaceChildren(box('xgh-plan',bold(channel()+' · '+list.length+' 仓 / 最多 '+list.length*3+' 次请求'+extra()),
          note(list.map(x => x.id).join('、')),
          note('仅向 GitHub 请求这些公开仓库的元数据、README 与一页正式版线索。不下载附件。证据按本机分类缓存设置处理。'),
          row(button('verify','确认联网核验',() => verify(list),'primary'),button('skip','取消',() => consent.replaceChildren()))));
        consent.scrollIntoView?.({block:'nearest'});
      }
      async function verify(items) {
        if (!live() || c.job || !canProbe || !state.maxChecks) return;
        const wait = waitFor(''); if (wait) return notice(wait);
        const s = state, job = begin('正在核验公开资料…');
        let done = 0, errors = 0, partial = 0, rate = false, reason = '';
        try {
          for (const x of items) {
            const id = x.id, idKey = id.toLowerCase();
            if (!current(job) || rate || s.checks >= s.maxChecks) break;
            if (!visible(x) || s.checked.has(idKey)) continue;
            s.checks++; let count = 0;
            notice(`正在核验 ${id} · 本次 ${s.checks} / ${s.maxChecks} 仓`);
            try {
              const info = await timed(signal => probe.inspect(id, {
                signal, repoId:repoNumber(x), allowed:() => current(job) && visible(x),
                onRequest:() => {
                  if (!current(job) || !visible(x) || rate || count >= 3 || signal.aborted) return false;
                  count++; s.requests++; return true;
                },
                onQuota:q => {
                  if (!current(job) || signal.aborted || !(q?.limited || q?.remaining === 0)) return;
                  rate = true; reason = q.reason;
                  const now = Date.now(), reset = Number.isFinite(q.reset) ? Math.min(q.reset,now+day) : 0;
                  pauseUntil = Math.max(pauseUntil,now+60000,reset);
                }
              }),job.signal,probeLimit);
              if (!current(job)) return;
              if (!visible(x) || !info || typeof info !== 'object' || repoNumber(x) && info.repoId !== x.repoId) { errors++; continue; }
              if (info.warnings?.length) {
                partial++; if (info.warnings.some(limited)) rate = true;
              }
              lens.remember(id,info); c.dirty = true; s.checked.add(idKey); done++;
            } catch (e) {
              if (!current(job)) return;
              errors++; if (limited(e)) rate = true;
            }
          }
          if (!current(job)) return;
          if (rate) stopForQuota(reason);
          else notice(`核验完成 ${done} 仓${partial ? '，其中资料不全 '+partial+' 仓' : ''}${errors ? '，联网失败 '+errors+' 仓' : ''}。已按现有依据重新分组。`);
        } finally { end(job); }
      }
      function open(kind,x) {
        if (!live() || c.job || !visible(x)) return;
        close(); if (!stopped() && visible(x)) run(kind,x.id);
      }
      function card(match) {
        const {x,ok,missing,failed,chinese,reasons} = match;
        const el = box('xgh-project',bold(x.id)); el.dataset.repo = x.id;
        const summary = x.desc || x.title;
        if (typeof summary === 'string' && summary) el.append(node('p','',summary.slice(0,210)));
        if (Number.isFinite(x.fetchedAt) && x.fetchedAt > 0 && x.fetchedAt <= Date.now())
          el.append(note('候选资料获取于 '+new Date(x.fetchedAt).toLocaleString('zh-CN')));
        if (ok.length) el.append(note('已有线索：'+ok.join('、')));
        if (missing.length) el.append(note('仍需核对：'+missing.join('、')));
        if (failed.length) el.append(note('未匹配：'+failed.join('、')));
        if (state.plan.docs === 'soft') el.append(note(chinese ? '优先 · 有中文文档线索' : '尚未见中文文档线索，不影响硬条件'));
        const proof = lens?.proof?.(x.id,x);
        if (proof?.checked && Number.isFinite(proof.checked)) el.append(note('公开资料核验于 '+new Date(proof.checked).toLocaleString('zh-CN')));
        if (reasons.length) el.append(node('details','',node('summary','','匹配依据'), ...reasons.map(note)));
        const actions = row(button('detail','查看项目',() => open('detail',x)),button('read','阅读仓库',() => open('read',x)));
        if (state.checks < state.maxChecks && !state.checked.has(x.id.toLowerCase()))
          actions.append(button('check','核验资料',() => previewProbe([x])));
        el.append(actions);
        return el;
      }
      function render() {
        if (!state || !live() || c.job) return;
        const s = state, left = s.maxChecks-s.checks;
        const cards = s.items.filter(visible).map(x => answer(x,s));
        if (s.plan.docs === 'soft') cards.sort((a,b) => Number(b.chinese)-Number(a.chinese));
        const hard = s.pool || s.plan.clauses.length || s.plan.keywords.length || s.plan.docs === 'hard';
        const matched = cards.filter(m => m.group === 'matched'), missing = cards.filter(m => m.group === 'missing');
        const revise = button('edit','修改搜索',() => switchMode(false));
        const stats = `已载入 ${s.page} 页 · 去重后 ${cards.length} 个候选 · 搜索 ${s.attempts} / ${s.maxPages} 次` +
          (s.maxChecks ? ` · 核验 ${s.checks} / ${s.maxChecks} 仓${s.requests ? '（请求 '+s.requests+' 次）' : ''}` : ' · 未开启核验');
        controls.replaceChildren(note(stats),node('details','xgh-scope',node('summary','','搜索范围与条件'),
          node('code','',s.text+' archived:false'),note(conditions(s.plan,lens)+(s.plan.docs === 'soft' ? '；优先中文文档' : '')),
          note('每页最多 24 项，只覆盖当前批次。搜索结果可能来自缓存，符合条件是指有分类线索，并非安装、费用、许可或安全保证。')));
        const actions = row(revise);
        if (s.attempts < s.maxPages && !s.end) actions.append(button('next',s.page ? (s.short ? '尝试下一页' : '下一页') : '重试本页', next,'primary'));
        controls.append(actions);
        if (s.page && !matched.length && cards.length)
          controls.append(note(missing.length ? '资料不足：本批还不能确认全部条件。' : '本批未满足所选条件，可更换公开搜索词。'));
        if (s.end) controls.append(note('这一页没有返回更多候选，并不表示全站没有。'));
        else if (s.attempts >= s.maxPages) controls.append(note('已达到搜索预算，未自动继续。'));
        const unverified = missing.filter(m => !s.checked.has(m.x.id.toLowerCase())).slice(0,left);
        if (unverified.length) actions.append(button('check-missing','核验缺证据的 '+unverified.length+' 项',() => previewProbe(unverified.map(m => m.x))));
        if (s.maxChecks && !left) controls.append(note('已达到本次核验预算。'));
        groups.replaceChildren();
        if (!cards.length) return;
        for (const [key, title] of [['matched',hard ? '符合全部条件' : '公开词候选'],['missing','仍缺证据'],['failed','未满足条件']]) {
          const list = cards.filter(m => m.group === key);
          if (!list.length && !hard) continue;
          const block = node('details','xgh-group',node('summary','',title+' · '+list.length));
          block.dataset.group = key; block.open = key !== 'failed';
          const rows = box(''); block.append(rows); groups.append(block);
          function renderSlice() {
            rows.replaceChildren();
            for (const item of list.slice(0,s.shown[key])) if (visible(item.x)) rows.append(card(item));
            if (list.length > s.shown[key]) rows.append(button('more','展开更多（本机）',() => { s.shown[key] += 8; renderSlice(); }));
            if (!list.length) rows.append(note('本批暂无。'));
          }
          renderSlice();
        }
      }
      parse(terms);
    }
    return {extend,close,clear,plan:planForInput};
  }

  function create(opts = {}) {
    const noop = () => {};
    const o = {stopped:() => false, personal:() => false, allowed:() => true, blocked:() => false,
      projects:() => [], profile:() => [], negative:() => [], toast:noop, changed:noop, accept:x => x, run:noop, ...opts};
    const visible = x => !o.stopped() && isPublic(x) && o.allowed(x.id);
    const rank = ranking(o, visible), dialog = searchDialog(o, visible, rank);
    function poolOrder(items,id) {
      const rows = unique(items.filter(visible));
      if (id === 'focus' && rank.focus()) {
        const scores = rows.map(x => [x,rank.adjust(x)]);
        scores.sort((a,b) => b[1]-a[1]);
        return rank.order(scores.map(pair => pair[0]));
      }
      if (id !== 'cross') return rows;
      // Browsing a public cross-domain pool never requires a profile. Classify
      // from the public card only; rotate fields instead of amplifying popularity.
      const buckets = new Map(), out = [];
      for (const x of rows) {
        const tags = window.xgitAtlas?.infer?.(x)?.tags || o.lens?.describe?.(x)?.tags;
        const k = tags?.field?.[0] || tags?.kind?.[0] || x.lang || '';
        if (!buckets.has(k)) buckets.set(k,[]);
        buckets.get(k).push(x);
      }
      while (buckets.size) for (const [k, bucket] of buckets) {
        out.push(bucket.shift()); if (!bucket.length) buckets.delete(k);
      }
      return out;
    }
    return {pools:() => pools(Date.now(),rank.focus()),poolMatch,unique,poolOrder,
      extend:dialog.extend,close:dialog.close,plan:dialog.plan,match:(x,plan) => visible(x) ? classify(x,plan,o.lens) : null,
      adjust:rank.adjust,order:rank.order,hint:rank.hint,showHints:rank.showHints,
      settings:rank.settings,controls:rank.controls,invalidate:rank.invalidate,
      clear() { dialog.clear(); rank.clear(); }};
  }
  window.xgitHorizon = Object.freeze({create,key,agentQueries});
})();
