// Explicit checks of public evidence. Only the GitHub transport is shared;
// no reader history, document cache, subscriptions or model transports.
(() => {
  'use strict';
  const validId = id => typeof id === 'string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(id);
  const same = (a, b) => validId(a) && a.toLowerCase() === b.toLowerCase();
  const visible = x => x && typeof x === 'object' && !Array.isArray(x) &&
    (x.private === undefined || x.private === false) && (x.visibility === undefined || x.visibility === 'public');
  const publicRepo = x => visible(x) && x.private === false && validId(x.full_name);
  const maxText = 210_000;
  const denied = status => [401, 403, 409, 429].includes(status);
  class Notice extends Error {}
  function invalid() { throw new Notice('返回的资料格式异常，未采纳。'); }
  function current({signal, deadline, allowed, id, denied, epoch}) {
    if (denied || signal?.aborted || epoch !== globalThis.xgitAccount?.epoch?.() || (allowed && !allowed(id)))
      throw Object.assign(Error('已取消核验。'), {name: 'AbortError'});
    if (Date.now() >= deadline) throw new Notice('核验已超时，请稍后重试。');
  }

  function timestamp(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return false;
    const time = Date.parse(value);
    return time <= Date.now() && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19);
  }
  function metadata(data, id) {
    if (!publicRepo(data) || !same(data.full_name, id) || data.disabled === true)
      throw new Notice('无法确认是指定的公开仓库，已停止核验。');
    const {description, language, topics, stargazers_count, created_at, pushed_at, archived, parent} = data;
    const proof = {}, license = data.license?.spdx_id;
    if (Number.isSafeInteger(data.id) && data.id > 0) proof.repoId = data.id;
    if (typeof description === 'string' && description.length <= 512)
      proof.desc = description.replace(/[\p{Cc}\p{Cf}\ud800-\udfff]/gu, ' ').trim();
    if (typeof language === 'string' && /^[\p{L}\d.+#() _'-]{1,64}$/u.test(language)) proof.lang = language.trim();
    if (Array.isArray(topics) && topics.length <= 20 && topics.every(t => typeof t === 'string' && /^[a-z\d][a-z\d-]{0,49}$/i.test(t)))
      proof.topics = topics;
    if (Number.isSafeInteger(stargazers_count) && stargazers_count >= 0) proof.stars = stargazers_count;
    if (typeof archived === 'boolean') proof.archived = archived;
    if (timestamp(created_at)) proof.created = created_at;
    if (timestamp(pushed_at)) proof.pushed = pushed_at;
    if (typeof license === 'string' && /^[a-z\d][a-z\d.+-]{0,59}$/i.test(license) && !/^(NOASSERTION|NONE|OTHER)$/i.test(license))
      proof.license = license;
    if (data.fork !== false && publicRepo(parent) && !same(parent.full_name, id)) proof.parent = parent.full_name;
    return proof;
  }

  // Keep the original public text for local inference, never an API envelope or a
  // download URL. Validate *all* bytes, including the end of a split UTF-8 sequence.
  function readme(data, id, raw) {
    let text = data;
    if (!raw) {
      if (!visible(data) || (data.full_name !== undefined && !same(data.full_name, id)) ||
          (data.type !== undefined && data.type !== 'file') || data.encoding !== 'base64' || typeof data.content !== 'string') invalid();
      const encoded = data.content.replace(/[\r\n]/g, '');
      if (encoded.length > Math.ceil(maxText / 3) * 4 || encoded.length % 4 || !/^[a-z\d+/]*={0,2}$/i.test(encoded)) invalid();
      const binary = atob(encoded);
      if (btoa(binary) !== encoded || (data.size !== undefined && data.size !== binary.length)) invalid();
      text = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
    }
    if (!text.trim()) throw new Notice('项目说明文件为空。');
    if (/[\x00-\x08\x0b-\x0c\x0e-\x1f]/.test(text) || /^\s*(?:<!doctype|<html\b|404:|bad gateway|not found\s*$|version https:\/\/git-lfs)/i.test(text) ||
        (raw && /^\s*\{\s*"/.test(text))) invalid();
    return {readme: text};
  }

  const label = s => typeof s === 'string' && s.length > 0 && s.length <= 255 && s.trim() === s &&
    !/^\.{1,2}$|[\p{Cc}\p{Cf}\ud800-\udfff<>:"\\|?*]/u.test(s);
  function releases(rows, id) {
    if (!Array.isArray(rows) || rows.length > 30) invalid();
    const tags = new Set(), versions = [], files = new Set();
    for (const row of rows) {
      if (!visible(row) || (row.full_name !== undefined && !same(row.full_name, id)) ||
          typeof row.draft !== 'boolean' || typeof row.prerelease !== 'boolean') invalid();
      if (row.draft || row.prerelease) continue;
      const {tag_name: tag, published_at: at, assets = []} = row;
      if (!label(tag) || /\s|\.\.|^\/|\/\/|\/$/.test(tag) || tags.has(tag) || !timestamp(at) || !Array.isArray(assets)) invalid();
      tags.add(tag);
      versions.push({tag, at});
      for (const asset of assets) {
        if (!visible(asset)) invalid();
        if (asset.state !== 'uploaded') continue;
        if (!label(asset.name) || asset.name.includes('/')) invalid();
        if (files.size < 128) files.add(asset.name);
      }
    }
    versions.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    return {releases: versions, assets: [...files]};
  }

  // Optional, single-repository check. Names are hints, not executable
  // material: never follow a blob URL or retain paths, SHAs or instructions.
  function skillTree(data, id) {
    if (!visible(data) || (data.full_name !== undefined && !same(data.full_name,id)) ||
        !Array.isArray(data.tree) || data.tree.length > 12000 ||
        typeof data.truncated !== 'boolean') invalid();
    const paths = new Set(), clients = new Set();
    const hosts = new Map([['.claude','Claude Code'],['.codex','Codex'],['.cursor','Cursor'],
      ['.gemini','Gemini CLI'],['.opencode','OpenCode'],['.windsurf','Windsurf'],['.cline','Cline']]);
    let root = false;
    for (const row of data.tree) {
      if (!visible(row)) invalid();
      if (row.type !== 'blob' || !['100644','100755'].includes(row.mode) ||
          !Number.isSafeInteger(row.size) || row.size <= 0 || typeof row.path !== 'string' ||
          row.path.length > 512 || !/(?:^|\/)SKILL\.md$/.test(row.path)) continue;
      const dirs = row.path.split('/').slice(0,-1);
      if (dirs.length > 12 || dirs.some(dir => !label(dir) ||
        /^(?:\.git|tests?|__tests__|fixtures?|__fixtures__|mocks?|testdata|docs?|examples?|samples?|templates?|demos?|dist|node_modules|vendor|third[_-]party)$/i.test(dir))) continue;
      if (dirs.length > 1 && !dirs.slice(0,-1).includes('skills')) continue;
      paths.add(row.path);
      if (dirs.length < 2 || dirs[0] === 'skills') root = true;
      const mapped = dirs[1] === 'skills' && hosts.get(dirs[0]);
      if (mapped) clients.add(mapped);
    }
    return {skillTree:{count:paths.size, truncated:data.truncated, root, clients:[...clients]}};
  }

  // Do not follow redirects, pagination, links in the document or URLs in JSON.
  async function request(run, path, limit, project) {
    current(run);
    const url = 'https://api.github.com/repos/' + run.id + path;
    const controller = new AbortController(), abort = () => controller.abort();
    const deadline = Math.min(Date.now() + 6500, run.deadline);
    const timer = setTimeout(abort, deadline - Date.now());
    run.signal?.addEventListener('abort', abort, {once: true});
    let reader;
    function active() {
      current(run);
      if (controller.signal.aborted || Date.now() >= deadline) throw new Notice('读取超时，请稍后重试。');
    }
    async function load() {
      run.denied = run.onRequest?.() === false;
      active();
      const response = await (globalThis.xgitAccount?.githubFetch || fetch)(url, {method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error',
        cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal, headers: {Accept: 'application/vnd.github+json'}});
      active();
      const {status, headers} = response;
      const number = name => /^\d{1,10}$/.test(headers.get(name)) ? Number(headers.get(name)) : null;
      const remaining = number('x-ratelimit-remaining'), retry = number('retry-after');
      const reason = denied(status) ? globalThis.xgitAccount?.readError?.(status) : '';
      if (denied(status) || remaining === 0 || headers.get('retry-after') != null) run.limited = true;
      if (remaining != null || run.limited) {
        const reset = retry != null ? Date.now() + retry * 1000 : number('x-ratelimit-reset') * 1000;
        run.onQuota?.({remaining, limited:run.limited, reset, reason});
      }
      if (response.redirected || (response.url && response.url !== url)) throw new Notice('返回地址与请求不符，未采纳。');
      if (status !== 200) {
        if (status === 404 && !path) throw new Notice('未找到公开仓库。');
        if (status === 404 && path === '/readme') throw new Notice('未找到项目说明文件。');
        if (run.limited) throw new Notice(reason || '访问受限，请稍后再试。');
        throw new Notice('暂时无法访问，请稍后再试。');
      }
      const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      const raw = path === '/readme' && ['text/plain', 'text/markdown', 'application/vnd.github.raw+json'].includes(type);
      if (!raw && type !== 'application/json' && type !== 'application/vnd.github+json') invalid();
      if (raw) limit = maxText;
      const length = headers.get('content-length');
      if (length != null && (!/^\d+$/.test(length) || Number(length) > limit)) throw new Notice('资料过大，未采纳。');
      reader = response.body?.getReader();
      if (!reader) invalid();
      const decoder = new TextDecoder('utf-8', {fatal: true});
      let text = '', bytes = 0;
      for (;;) {
        const {done, value} = await reader.read();
        active();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > limit) throw new Notice('资料过大，未采纳。');
        text += decoder.decode(value, {stream: true});
      }
      text += decoder.decode();
      return project(raw ? text : JSON.parse(text), run.id, raw);
    }
    try {
      // Bound even a suspended reader or transport that ignores AbortSignal.
      const interrupted = new Promise((_, reject) => controller.signal.addEventListener('abort', reject, {once: true}));
      const result = await Promise.race([load(), interrupted]);
      active();
      return result;
    } catch (e) {
      active();
      if (e instanceof Notice) throw e;
      if (denied(e?.status)) {
        const reason = globalThis.xgitAccount?.readError?.(e.status) || '访问受限，请稍后再试。';
        run.limited = true;
        run.onQuota?.({remaining:null, limited:true, reset:0, reason});
        throw new Notice(reason);
      }
      throw new Notice('未能读取有效资料，请检查网络后重试。');
    } finally {
      clearTimeout(timer);
      run.signal?.removeEventListener('abort', abort);
      abort();
      reader?.cancel().catch(() => {});
    }
  }

  async function inspect(id, {signal, allowed, onRequest, onQuota, repoId, includeReadme=true, includeReleases=true, includeTree=false} = {}) {
    const run = {id, signal, allowed, onRequest, onQuota, epoch: globalThis.xgitAccount?.epoch?.(), deadline: Date.now() + 20_000, limited: false};
    if (!validId(id)) throw new Notice('仓库名无效，请核对所属者和仓库名。');
    current(run);
    const proof = await request(run, '', 128_000, metadata), warnings = [];
    if (Number.isSafeInteger(repoId) && repoId > 0 && proof.repoId !== repoId)
      throw new Notice('仓库身份已变更或无法核对，未采用资料。');
    // A failed source is absent, not an empty list. A successful but empty
    // release page says nothing about older pages or unpublished builds.
    for (const [name, path, limit, project, include] of [
      ['项目说明', '/readme', 320_000, readme, includeReadme],
      ['技能文件目录', '/git/trees/HEAD?recursive=1', 2_000_000, skillTree, includeTree === true],
      ['版本列表', '/releases?per_page=30', 2_000_000, releases, includeReleases]
    ]) {
      current(run);
      if (!include || (typeof include === 'function' && !include(proof))) continue;
      if (run.limited) {
        warnings.push('访问受限，未继续核验。');
        break;
      }
      try { Object.assign(proof, await request(run, path, limit, project)); }
      catch (e) {
        current(run);
        warnings.push(name + '：' + (e instanceof Notice ? e.message : '读取失败。'));
        if (run.limited) break;
      }
    }
    current(run);
    if (proof.releases?.length === 0) warnings.push('最近一页未见正式版。');
    return {...proof, checked: Date.now(), warnings};
  }
  window.xgitProbe = Object.freeze({inspect});
})();
