// The public portrait and personal corrections have separate lifetimes. Do not
// attach either to the original cards: they may be serialized for backup or AI.
(() => {
  'use strict';
  const {defs, infer} = window.xgitAtlas;
  const key = 'xgit.lens.v1', unknown = '待核实', na = '不适用', conflict = '资料矛盾';
  const single = ['stage', 'remix', 'kind'];
  const valid = id => typeof id === 'string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(id);
  function validate(values) {
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('修正内容无效');
    for (const [k, arr] of Object.entries(values)) {
      if (!Object.hasOwn(defs, k) || !Array.isArray(arr) || arr.length > (single.includes(k) ? 1 : defs[k].options.length) ||
          new Set(arr).size !== arr.length || arr.some(v => !defs[k].options.includes(v))) throw Error('请重新选择分类');
      if (k==='form' && arr.includes('单项 Skill') && arr.includes('Skill 合集')) throw Error('单项 Skill 和 Skill 合集不能同时选择');
    }
  }
  function decode(raw) {
    const rows = new Map();
    if (raw === null) return rows;
    if (raw.length > 200000) throw Error();
    const info = JSON.parse(raw);
    if (info?.v !== 1 || Object.keys(info).length !== 2 || !Array.isArray(info.rows) || info.rows.length > 500) throw Error();
    for (const row of info.rows) {
      if (!Array.isArray(row) || row.length !== 2) throw Error();
      const [id, values] = row;
      if (!valid(id) || id.toLowerCase() !== id || rows.has(id)) throw Error();
      validate(values);
      if (!Object.keys(values).length) throw Error();
      rows.set(id, values);
    }
    return rows;
  }
  function fits(tags, filters, allCost = false, portrait) {
    for (const [k, arr] of Object.entries(filters)) {
      if (!Object.hasOwn(defs, k) || !Array.isArray(arr)) return false;
      if (!arr.length) continue;
      const applicable = portrait?.applicable[k] ?? (tags[k].length > 0 ||
        !['知识教程','数据资源'].includes(tags.kind?.[0]) || !['run','entry','platform','cost','remix'].includes(k));
      const clashes = !!portrait?.conflicts[k], ruledOut = !!portrait?.denials[k];
      const has = v => v === na ? !applicable : v === conflict ? clashes :
        v === unknown ? applicable && !clashes && !ruledOut && !tags[k].length : applicable && tags[k].includes(v);
      if (!(k === 'cost' && allCost ? arr.every(has) : arr.some(has))) return false;
    }
    // A binary on one platform is not an installer for every platform the
    // project supports. Preserve OR semantics if a different use also fits.
    if (portrait && filters.platform?.length && filters.use?.includes('下载就用') &&
        !filters.use.some(v=>v!=='下载就用' && tags.use.includes(v))) {
      if (portrait.installers.length) return filters.platform.some(p=>portrait.installers.includes(p));
      if (tags.platform.length>1 && portrait.sources.use['下载就用']?.status!=='本机修正') return false;
    }
    return true;
  }
  function create({storage, stopped = () => false, readOnly = false}) {
    const proofs = new Map();
    let summaries = new Map();
    let cache = new WeakMap(), edits, raw, warning;
    function reload() {
      cache = new WeakMap();
      warning = '';
      try { raw = storage.getItem(key); edits = decode(raw); }
      catch {
        edits = new Map();
        warning = '分类修正记录无法读取，暂时只显示自动判断。未改动原记录。';
      }
    }
    reload();
    const manual = id => edits.get(id.toLowerCase());
    function proof(id,x) {
      const k = id.toLowerCase();
      let info = proofs.get(k) || summaries.get(k);
      if (info?.expires && info.expires <= Date.now()) { summaries.delete(k); info=undefined; }
      if (info && x && ((x.repoId && info.repoId && x.repoId !== info.repoId) ||
          (info.cached && Date.parse(x.pushedAt) > Date.parse(info.pushed)))) return;
      return info;
    }
    function useSummaries(rows) {
      summaries = new Map(rows);
      cache = new WeakMap();
    }
    function describe(x) {
      const id = x.id.toLowerCase(), info = proof(id,x), overrides = edits.get(id);
      const hit = cache.get(x);
      // Search may enrich an existing object in place. Never reuse an old
      // classification if its public inputs, evidence or correction changed.
      if (hit && hit.info === info && hit.overrides === overrides && hit.desc === x.desc && hit.topics === x.topics &&
          hit.title === x.title && hit.zh === x.zh && hit.lang === x.lang && hit.stars === x.stars && hit.starsUnknown===x.starsUnknown && hit.cat === x.cat && hit.id === id &&
          hit.createdAt === x.createdAt && hit.pushedAt === x.pushedAt && hit.archived === x.archived)
        return hit.result;
      const result = infer(x, info, Date.now(), overrides);
      cache.set(x, {id, info, overrides, result, desc:x.desc, topics:x.topics, title:x.title, zh:x.zh, lang:x.lang, stars:x.stars, starsUnknown:x.starsUnknown, cat:x.cat,
        createdAt:x.createdAt, pushedAt:x.pushedAt, archived:x.archived});
      return result;
    }
    function remember(id, info) {
      if (stopped() || !valid(id)) return;
      const name = id.toLowerCase();
      proofs.delete(name);
      if (info) {
        if (proofs.size >= 16) proofs.delete(proofs.keys().next().value);
        proofs.set(name, info);
      }
      cache = new WeakMap();
    }
    function save(id, values, previous) {
      if (readOnly || stopped() || !valid(id)) throw Error('已停止写入');
      if (warning) throw Error(warning);
      validate(values);
      const next = new Map(edits), name = id.toLowerCase();
      if (Object.keys(values).length) next.set(name, values); else next.delete(name);
      const encoded = next.size ? JSON.stringify({v:1, rows:[...next]}) : null;
      if (next.size > 500 || encoded?.length > 200000) throw Error('分类修正最多 500 个项目且有容量限制，请先恢复其他项目的自动判断。');
      if (previous !== raw || raw !== storage.getItem(key)) {
        reload();
        throw Error('其他页面已改动分类，请关闭后重新打开。');
      }
      try { if (encoded) storage.setItem(key, encoded); else storage.removeItem(key); }
      catch { throw Error('保存失败，请检查本机存储空间。'); }
      edits = decode(encoded);
      raw = encoded;
      cache = new WeakMap();
    }
    function forget() { proofs.clear(); summaries.clear(); cache = new WeakMap(); }
    function clear(keepProofs=false) { if (!keepProofs) forget(); storage.removeItem(key); reload(); }
    return {defs, unknown, na, conflict, single, describe, manual, proof, remember, useSummaries, save, reload, clear, forget, readOnly,
      get revision() {return raw;}, get count() {return edits.size;}, get warning() {return warning;},
      matches(x, filters, allCost) {
        const result = describe(x);
        return fits(result.tags, filters, allCost, result);
      }};
  }
  window.xgitLens = Object.freeze({create, key, fits});
})();
