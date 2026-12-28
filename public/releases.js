// Public release metadata only. No account, sync, project state or download URLs in storage.
(() => {
  'use strict';
  const key = 'xgit.releases.v1', appRepo = 'duanju9/XiaoGitPlus';
  const maxRepos = 20, pageSize = 30, maxHistory = 300, maxBytes = 2_000_000;
  const minute = 60_000, hour = 60 * minute;
  class ReleaseError extends Error {}

  function repoId(repo) {
    if (typeof repo !== 'string' || !/^[a-z\d][\w-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(repo)) {
      throw Error('仓库名无效，请使用 owner/repo');
    }
    return repo.toLowerCase();
  }
  const newest = (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id;
  const validEntry = ({id, tag, name, publishedAt}) =>
    Number.isSafeInteger(id) && id > 0 && typeof tag === 'string' && tag.length > 0 && tag.length <= 255 &&
    !/^\.{1,2}$|[\x00-\x1f\x7f\ud800-\udfff]/u.test(tag) && // Safe to encode as a URL segment.
    typeof name === 'string' && name.length <= 160 && typeof publishedAt === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(publishedAt) && Number.isFinite(Date.parse(publishedAt));

  function decode(raw) {
    if (raw === null) return [];
    if (typeof raw !== 'string' || raw.length > 1_000_000) throw Error();
    const data = JSON.parse(raw), repos = new Set();
    if (data.v !== 1 || !Array.isArray(data.repos) || data.repos.length > maxRepos) throw Error();
    let total = 0;
    return data.repos.map(({repo, checkedAt, entries}) => {
      const slug = repoId(repo), ids = new Set();
      if (repos.has(slug) || !Number.isSafeInteger(checkedAt) || checkedAt < 0 || checkedAt > 8.64e15 ||
          !Array.isArray(entries) || entries.length > pageSize || (total += entries.length) > maxHistory) throw Error();
      repos.add(slug);
      return {repo, checkedAt, entries: entries.map(entry => {
        if (!validEntry(entry) || ids.has(entry.id) || typeof entry.read !== 'boolean') throw Error();
        const {id, tag, name, publishedAt, read} = entry;
        ids.add(id);
        return {id, tag, name, publishedAt, read};
      }).sort(newest)};
    });
  }

  // Keep a high-water mark (the newest entry) for every nonempty subscription.
  // Evict older read history first, without mutating the last committed snapshot.
  function trimHistory(rows) {
    const spare = maxHistory - rows.filter(r => r.entries.length).length;
    const older = rows.flatMap(r => r.entries.slice(1));
    if (older.length <= spare) return rows;
    older.sort((a, b) => Number(a.read) - Number(b.read) || newest(a, b));
    const dropped = new Set(older.slice(spare));
    return rows.map(r => ({...r, entries: r.entries.filter(e => !dropped.has(e))}));
  }

  function version(tag) {
    if (typeof tag !== 'string' || !/^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(tag)) return null;
    const parts = tag.slice(1).split('.').map(Number);
    return parts.every(Number.isSafeInteger) ? parts : null;
  }
  const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  function androidRelease(releases) {
    let best = null;
    for (const {tag_name: tag, assets, body} of releases) {
      const parts = version(tag);
      if (!parts || !Array.isArray(assets) || (best && compare(parts, best.parts) <= 0)) continue;
      const name = `XiaoGit-${tag.slice(1)}.apk`;
      const apk = assets.filter(a => a?.name === name);
      if (apk.length !== 1 || apk[0].state !== 'uploaded' ||
          apk[0].browser_download_url !== `https://github.com/${appRepo}/releases/download/${tag}/${name}`) continue;
      best = {parts, tag, body: typeof body === 'string' ? body.slice(0, 4096) : ''};
    }
    return best;
  }

  async function readPage(response, official) {
    if (Number(response.headers.get('Content-Length')) > maxBytes) throw new ReleaseError('版本列表过大');
    const reader = response.body?.getReader();
    if (!reader) throw new ReleaseError('无法读取版本列表');
    const decoder = new TextDecoder('utf-8', {fatal: true});
    let text = '', bytes = 0;
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        reader.cancel().catch(() => {});
        throw new ReleaseError('版本列表过大');
      }
      text += decoder.decode(value, {stream: true});
    }
    const rows = JSON.parse(text + decoder.decode());
    if (!Array.isArray(rows) || rows.length > pageSize) throw new ReleaseError('版本列表格式异常');
    const releases = rows.filter(r => r?.draft === false && r.prerelease === false);
    const entries = new Map();
    let invalid = rows.some(r => typeof r?.draft !== 'boolean' || typeof r?.prerelease !== 'boolean');
    for (const {id, tag_name: tag, name, published_at: publishedAt} of releases) {
      const entry = {id, tag, name: typeof name === 'string' ? name.slice(0, 160) : '', publishedAt};
      if (!validEntry(entry)) invalid = true;
      else if (!entries.has(id)) entries.set(id, entry);
    }
    // Cache only the two projections, never the full payload or arbitrary asset URLs.
    return {entries: invalid ? null : [...entries.values()], app: official ? androidRelease(releases) : null};
  }

  function rateReset(headers, time) {
    const after = headers.get('Retry-After');
    const retry = /^\d+$/.test(after) ? time + Number(after) * 1000 : Date.parse(after) || 0;
    const reset = Number(headers.get('X-RateLimit-Reset')) * 1000 || 0;
    return Math.min(time + hour, Math.max(time + minute, retry, reset));
  }

  function create(storage, {fetch = globalThis.fetch, now = Date.now} = {}) {
    let raw, rows = [], error = '', stopped = false;
    try {
      raw = storage.getItem(key);
      rows = decode(raw);
    } catch {
      error = '本机订阅数据无法读取，已暂停写入以保护原数据';
    }
    const active = () => { if (stopped) throw Error('版本检查已停止'); };
    function writable() {
      active();
      if (error) throw Error(error);
    }
    function commit(next) {
      writable();
      const encoded = JSON.stringify({v: 1, repos: next});
      try {
        if (storage.getItem(key) !== raw) error = '另一页面已修改订阅，请重新打开后再试';
        else storage.setItem(key, encoded);
      } catch { throw Error('订阅更改未保存，请检查本机存储空间或权限'); }
      if (error) throw Error(error);
      raw = encoded;
      rows = next;
    }

    // Only share requests and rate limits within the current GitHub session.
    const cache = new Map(), pending = new Map(), controllers = new Set();
    let attempts = [], pauseUntil = 0;
    function resetTransport() {
      for (const controller of controllers) controller.abort();
      controllers.clear(); cache.clear(); pending.clear();
      attempts = []; pauseUntil = 0;
    }
    window.addEventListener?.('xgit-account-changed', resetTransport);
    async function request(repo, controller) {
      const timer = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await (globalThis.xgitAccount?.githubFetch || fetch)(`https://api.github.com/repos/${repo}/releases?per_page=${pageSize}`, {
          method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store',
          referrerPolicy: 'no-referrer', signal: controller.signal, headers: {Accept: 'application/vnd.github+json'}
        });
        if (controller.signal.aborted) throw Error();
        if (response.redirected) throw new ReleaseError('仓库地址已变更');
        if (response.status === 403 || response.status === 429 || response.headers.get('X-RateLimit-Remaining') === '0') {
          pauseUntil = Math.max(pauseUntil, rateReset(response.headers, now()));
        }
        if (response.status === 304) return null;
        if (!response.ok) {
          const {status} = response;
          throw Object.assign(new ReleaseError(status === 404 ? '未找到公开仓库' : 'GitHub 暂时无法提供版本列表'), {status});
        }
        const page = await readPage(response, repo === appRepo);
        if (controller.signal.aborted) throw Error();
        return {...page, at: now()};
      } catch (e) {
        active();
        if (controller.signal.aborted) throw Error('版本检查已取消或超时');
        controller.abort();
        if ([401, 403, 409, 429].includes(e?.status)) {
          const reason = globalThis.xgitAccount?.readError?.(e.status) || 'GitHub 访问受限，请稍后重试';
          throw Object.assign(new ReleaseError(reason), {status:e.status});
        }
        if (e instanceof ReleaseError) throw e;
        throw Error('无法读取 GitHub 版本列表，请检查网络后重试');
      } finally { clearTimeout(timer); }
    }
    async function load(repo) {
      active();
      const slug = repoId(repo), time = now(), last = cache.get(slug);
      if (last?.promise) return last.promise;
      if (time < last?.until && !last.failed) return last.page;
      attempts = attempts.filter(t => t > time - hour);
      if (time < pauseUntil || time < last?.until || attempts.length >= 40) throw Error('检查过于频繁，请稍后重试');
      if (controllers.size >= 4) throw Error('同时检查的项目过多，请稍后重试');
      for (const [id, record] of cache) if (record.until < time - hour) cache.delete(id);
      attempts.push(time);
      const state = {controller: new AbortController()};
      controllers.add(state.controller);
      cache.set(slug, state);
      state.promise = request(slug === appRepo.toLowerCase() ? appRepo : repo, state.controller);
      try {
        state.page = await state.promise;
        state.until = now() + minute;
        return state.page;
      } catch (e) {
        state.failed = (last?.failed || 0) + 1;
        state.until = now() + Math.min(5 * minute, 15_000 * 2 ** (state.failed - 1));
        throw e;
      } finally {
        controllers.delete(state.controller);
        delete state.controller;
        delete state.promise;
      }
    }

    const find = slug => rows.find(r => r.repo.toLowerCase() === slug);
    function list() {
      return rows.map(r => ({...r, entries: r.entries.map(e => ({...e})), unread: r.entries.filter(e => !e.read).length}));
    }
    async function refresh(repo, subscribe) {
      writable();
      const slug = repoId(repo), previous = find(slug);
      if (subscribe && previous) return false;
      if (!subscribe && !previous) throw Error('尚未订阅此仓库');
      if (!previous && rows.length >= maxRepos) throw Error(`最多订阅 ${maxRepos} 个仓库`);
      if (previous && now() >= previous.checkedAt && now() - previous.checkedAt < minute) return 0;
      if (pending.has(slug)) {
        await pending.get(slug);
        return subscribe ? false : 0;
      }
      const operation = load(previous?.repo || repo).then(page => {
        writable();
        if (pending.get(slug) !== operation) throw Error('订阅已取消');
        if (!page && !subscribe) return 0;
        if (!page?.entries) throw Error('未能获取有效版本列表');
        if (subscribe && rows.length >= maxRepos) throw Error(`最多订阅 ${maxRepos} 个仓库`);
        // Re-read after awaiting: the user may have marked entries read in the meantime.
        const current = find(slug), head = current?.entries[0];
        const entries = new Map(current?.entries.map(e => [e.id, e]));
        const added = new Set();
        for (const entry of page.entries) {
          const known = entries.get(entry.id);
          const read = known ? known.read : subscribe || !!(head && newest(entry, head) > 0);
          if (!known && !read) added.add(entry.id);
          entries.set(entry.id, {...entry, read});
        }
        const updated = {repo: current?.repo || repo, checkedAt: page.at,
          entries: [...entries.values()].sort(newest).slice(0, pageSize)};
        commit(trimHistory(subscribe ? [...rows, updated] : rows.map(r => r === current ? updated : r)));
        return subscribe ? true : find(slug).entries.filter(e => added.has(e.id)).length;
      });
      pending.set(slug, operation);
      try { return await operation; }
      finally { if (pending.get(slug) === operation) pending.delete(slug); }
    }
    function unsubscribe(repo) {
      writable();
      const slug = repoId(repo), current = find(slug);
      if (!current && !pending.has(slug)) return false;
      if (current) commit(rows.filter(r => r !== current));
      pending.delete(slug);
      if (slug !== appRepo.toLowerCase()) cache.get(slug)?.controller?.abort();
      cache.delete(slug);
      return true;
    }
    function cancel(repo) {
      const slug=repoId(repo);
      pending.delete(slug);
      // A simultaneous Android update check may share this transport.
      if(slug!==appRepo.toLowerCase()) {
        cache.get(slug)?.controller?.abort();
        cache.delete(slug);
      }
    }
    function markRead(repo, id) {
      writable();
      const current = find(repoId(repo));
      const matches = e => !e.read && (id === undefined || id === e.id || id === String(e.id));
      if (!current?.entries.some(matches)) return false;
      const entries = current.entries.map(e => matches(e) ? {...e, read: true} : e);
      commit(rows.map(r => r === current ? {...r, entries} : r));
      return true;
    }
    async function checkApp(currentVersion) {
      const current = typeof currentVersion === 'string' && version(currentVersion.startsWith('v') ? currentVersion : 'v' + currentVersion);
      if (!current) throw Error('当前应用版本无效');
      const epoch = globalThis.xgitAccount?.epoch?.();
      const page = await load(appRepo);
      active();
      if (epoch !== globalThis.xgitAccount?.epoch?.()) throw Error('账号已切换，版本检查已停止');
      if (!page) throw Error('未能获取应用版本');
      if (!page.app) return null;
      const {tag, body, parts} = page.app;
      return {version: tag.slice(1), tag, body, newer: compare(parts, current) > 0};
    }
    function stop() {
      stopped = true;
      window.removeEventListener?.('xgit-account-changed', resetTransport);
      resetTransport();
    }
    return Object.freeze({list, subscribe: repo => refresh(repo, true), unsubscribe, markRead, cancel,
      check: repo => refresh(repo, false), checkApp, stop, get error() { return error; }});
  }
  window.xgitReleases = Object.freeze({key, create, decode});
})();
