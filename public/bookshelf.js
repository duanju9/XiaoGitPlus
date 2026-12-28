// Manual, device-only copies. The index stays small even when the shelf is full.
(() => {
  'use strict';
  const DB = 'xgit-bookshelf', MAX = 20 * 1024 * 1024;
  let generation = 0, dialog, reading, filter, policy = {};
  function configure(options) { policy=options || {}; }
  const visible = repo => typeof repo==='string' && !policy.stopped?.() && (!policy.allowed || policy.allowed(repo));
  const canWrite = () => !policy.readOnly && !policy.stopped?.();
  class Notice extends Error {}
  const request = r => new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

  // Only await IDB requests inside a transaction. A save, including its quota
  // check, is one atomic change; a failed replacement never drops the old body.
  async function access(write, run, erase = false) {
    if (write && !erase && !canWrite()) throw new Notice('本机存储暂时只读，未写入。');
    const stamp = generation;
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('books', {keyPath: 'id'});
      opening.result.createObjectStore('texts');
    };
    const db = await request(opening);
    try {
      if (stamp !== generation || (write && !erase && !canWrite())) throw Error();
      const tx = db.transaction(['books', 'texts'], write ? 'readwrite' : 'readonly');
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      try {
        const result = await run(tx.objectStore('books'), tx.objectStore('texts'));
        await done;
        return result;
      } catch (error) {
        try { tx.abort(); } catch { /* already finished */ }
        await done.catch(() => {});
        throw error;
      }
    } finally { db.close(); }
  }
  async function clear() {
    generation++;
    clearTimeout(reading?.timer);
    reading?.follow?.stop(false);
    reading = filter = null;
    if (dialog?.open) dialog.close();
    dialog?.replaceChildren();
    if ('indexedDB' in window) await access(true, (books, texts) => {
      books.clear();
      texts.clear();
    }, true);
  }

  const used = items => items.reduce((n, item) => n + item.bytes, 0);
  const saved = item => new Date(item.savedAt).toLocaleString('zh-CN', {hour12: false});
  async function save(target, source, prior, overview, active) {
    const text = source?.text;
    if (typeof text !== 'string' || !text.trim() || text.includes('\0') ||
        /^\s*(?:<!doctype|<html\b|404:|bad gateway|not found\s*$|version https:\/\/git-lfs|\{\s*"(?:message|error|download_url)"\s*:)/i.test(text)) {
      throw new Notice('未读到有效的文档原文。');
    }
    const bytes = new Blob([text]).size;
    // readmeDocument caps previews at 210,000 bytes (a UTF-8 BOM can be
    // stripped by the decoder). Markdown displays at most 200,000 characters.
    if (source.truncated || text.length > 200000 || bytes > 600000 || (overview && bytes >= 210000 - 3)) {
      throw new Notice('文档过长或未读全，不能保存离线副本。');
    }
    if (/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:gh[pousr]_|github_pat_|sk-)[\w-]{24,}/.test(text)) {
      throw new Notice('原文疑似含有密钥，不保存到书架。');
    }
    const digest=await window.xgitResume?.digest(text);
    if (!active()) throw new Notice('已取消保存。');
    return access(true, async (books, texts) => {
      const all = await request(books.getAll());
      const old = all.find(item => item.id === target.id);
      if (old?.savedAt !== prior?.savedAt) throw new Notice('副本已变更，请重新打开文档。');
      if (used(all) - (old?.bytes || 0) + bytes > MAX || (!old && all.length >= 500)) {
        throw new Notice('书架已满（最多 20 MB、500 篇），请先删除一些副本。');
      }
      const unchanged = old && text === await request(texts.get(old.id));
      if (!active()) throw new Notice('已取消保存。');
      if (old?.sha && !unchanged) throw new Notice('同一提交返回的正文有变化，未替换。');
      const item = {...target, bytes, savedAt: Math.max(Date.now(),(old?.savedAt || 0)+1), progress: unchanged ? old.progress : 0,
        ...(digest?{digest}:{}),progressAt:unchanged ? old.progressAt || old.savedAt : 0};
      books.put(item);
      texts.put(text, item.id);
      return item;
    });
  }

  function el(tag, cls, ...content) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...content);
    return node;
  }
  function button(label, action, cls) {
    const node = el('button', cls, label);
    node.type = 'button';
    node.onclick = action;
    return node;
  }
  const hint = text => el('div', 'xb-hint', text);
  const location = item => [item.path,item.ref==='HEAD'?'默认分支 · HEAD':item.ref,
    item.sha!==item.ref && item.sha].filter(Boolean).join(' · ');

  // Reader inputs are already public-only. Keep the validated repository path,
  // not HTML, a download URL, API response, credentials or translated DOM.
  function controls(repo, path, ref, source, overview = false, sha, signal) {
    const research = window.xgitResearch;
    if (!visible(repo) || (sha!==undefined && (!/^[a-f\d]{40}$/.test(sha) || ref==='HEAD'))) return;
    if (overview ? !research?.isReadmePath?.(path) :
        !/\.(?:mdx?|markdown)$/i.test(path) || !research?.selectable?.(path)) return;
    const stamp = generation;
    // Keep the original HEAD/legacy key. A known commit gets its own copy so
    // even a force-pushed branch cannot overwrite an earlier saved snapshot.
    const identity = [repo.toLowerCase(),ref,path];
    if (sha && sha!==ref) identity.push(sha);
    const target = {id: JSON.stringify(identity), repo, path, ref, ...(sha?{sha}:{})};
    const info = el('span', 'xr-note');
    info.setAttribute('role', 'status');
    const btn = button('保存离线', submit, 'xr-btn xr-soft');
    const active=()=>!signal?.aborted && stamp===generation && canWrite() && visible(repo);
    let prior;
    function ready(item) {
      if (stamp!==generation) return;
      if (!canWrite()) { info.textContent='本机存储暂时只读';return; }
      prior = item;
      btn.disabled = false;
      btn.textContent = item ? '联网更新' : '保存离线';
      info.textContent = item ? `离线副本 · ${saved(item)} 保存` : '仅存本机原文，不含图片';
    }
    async function submit() {
      if (btn.disabled || !btn.isConnected || !active()) return;
      btn.disabled = true;
      info.textContent = prior ? '正在更新离线副本…' : '正在保存…';
      try {
        // An explicit update bypasses the short-lived README cache and fetches
        // only this exact file, anonymously, through the public reader API.
        const doc = prior ? await research.file(repo, path, sha || ref, signal) : source;
        if (!active()) return;
        const item = await save(target, doc, prior, overview && !prior, active);
        if (stamp === generation) ready(item);
      } catch (error) {
        if (stamp !== generation) return;
        const reason = error instanceof Notice ? error.message : prior ? '更新失败，请检查网络或存储空间。' : '保存失败，请检查本机存储空间。';
        info.textContent = reason + (prior ? '原副本未改动。' : '');
        btn.disabled = false;
      }
    }
    btn.disabled = true;
    access(false, books => request(books.get(target.id))).then(ready, () => {
      info.textContent = '本机存储不可用';
    });
    return el('div', 'xb-save', btn, info);
  }

  function checkpoint() {
    if (!reading?.timer) return;
    const {item, progress, progressAt, warning} = reading;
    clearTimeout(reading.timer);
    reading.timer = null;
    if (!canWrite() || !visible(item.repo)) return;
    access(true, async books => {
      const current = await request(books.get(item.id));
      if (current?.savedAt === item.savedAt && !(current.progressAt>progressAt)) books.put({...current, progress, progressAt});
    }).catch(() => { warning.textContent = '暂时无法保存阅读进度'; });
  }
  window.addEventListener('pagehide', checkpoint);
  document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });

  function layout(label, back) {
    reading?.follow?.stop();
    checkpoint();
    reading = null;
    const title = el('strong', 'xb-title', label);
    title.id = 'xb-title';
    const bar = el('div', 'xb-bar', title, button('关闭', () => dialog.close()));
    if (back) bar.prepend(button('‹ 书架', list));
    const scroll = el('div', 'xb-scroll', hint('正在读取…'));
    scroll.tabIndex = 0;
    dialog.replaceChildren(bar, scroll);
    if (dialog.open) bar.querySelector('button').focus({preventScroll: true});
    return scroll;
  }
  async function read(id) {
    const scroll = layout('离线副本', true);
    try {
      const [item, text] = await access(false, (books, texts) =>
        Promise.all([request(books.get(id)), request(texts.get(id))]));
      if (!dialog.open || !scroll.isConnected) return;
      if (!item || !visible(item.repo) || typeof text !== 'string') throw Error();
      const {repo, path, ref} = item;
      const copy = el('div', 'xb-copy');
      try {
        if (window.xgitMarkdown) copy.innerHTML = window.xgitMarkdown(text, {repo, path, ref:item.sha || ref, images: false});
      } catch { /* A renderer failure must not make a saved text unreadable. */ }
      if (!copy.textContent.trim()) copy.replaceChildren(el('div', 'xb-plain', text));
      // Leave safe HTTPS links to the host's user-initiated external navigation.
      for (const a of copy.querySelectorAll('a')) a.dataset.xrExternal = '';
      const warning = hint('');
      warning.setAttribute('role', 'status');
      scroll.replaceChildren(el('strong', '', repo), hint(location(item)),
        hint(`${saved(item)} 保存 · 非实时内容 · 链接需联网`), warning, copy);
      scroll.scrollTop = item.progress * (scroll.scrollHeight - scroll.clientHeight);
      const session = reading = {item, warning, progress: item.progress, placed:scroll.scrollTop};
      session.follow=window.xgitResume?.attach({scroll,copy,doc:item,source:{text},offline:true,
        active:()=>reading===session && visible(repo),place:y=>{session.placed=y;}});
      scroll.onscroll = () => {
        const distance = scroll.scrollHeight - scroll.clientHeight;
        if (session !== reading || distance <= 0) return;
        // Never turn an automatic online restore into an exportable shelf mark.
        if (scroll.scrollTop===session.placed) return;
        session.placed=scroll.scrollTop;
        session.progressAt=session.follow?.changedAt() || Date.now();
        session.progress = Math.min(1, Math.max(0, scroll.scrollTop / distance));
        session.timer ||= setTimeout(checkpoint, 350);
      };
    } catch { scroll.replaceChildren(hint('未能读取本机副本，请返回书架重试。')); }
  }

  function card(item) {
    const title = el('strong', '', item.repo);
    const ratio=window.xgitResume?.progress(item) ?? item.progress;
    const progress = ratio ? ` · 已读 ${Math.round(ratio * 100)}%` : '';
    const view = button('', () => read(item.id), 'xb-read');
    view.replaceChildren(title, el('span', '', location(item)), hint(`${saved(item)} 保存${progress}`));
    const row = el('div', 'xb-item');
    const remove = button('删除', confirm, 'xb-delete');
    row.append(view, remove);
    function confirm() {
      const cancel = button('取消', () => { row.replaceChildren(view, remove); remove.focus(); });
      const accept = button('确认删除', async () => {
        accept.disabled = cancel.disabled = true;
        try {
          await access(true, async (books, texts) => {
            const current = await request(books.get(item.id));
            if (current?.savedAt !== item.savedAt) return;
            books.delete(item.id);
            texts.delete(item.id);
          });
          if (row.isConnected && dialog.open) list();
        } catch {
          question.textContent = '删除失败，请重试。';
          accept.disabled = cancel.disabled = false;
        }
      }, 'xb-delete');
      const question = hint('删除此副本和离线进度？单独开启的教程续读记录仍会保留。');
      row.replaceChildren(el('div', 'xb-question', el('strong', '', item.repo), hint(location(item)), question,
        el('div', 'xb-actions', cancel, accept)));
      cancel.focus();
    }
    return row;
  }
  async function list() {
    const scroll = layout('离线书架');
    try {
      const all = await catalog();
      if (!scroll.isConnected || !dialog.open) return;
      const items = filter ? all.filter(r=>r.repo.toLowerCase()===filter.repo.toLowerCase() &&
        (r.ref===filter.ref || (filter.sha && (r.sha===filter.sha || r.ref===filter.sha)))) : all;
      scroll.replaceChildren();
      if (filter) {
        scroll.append(el('strong','',filter.repo),hint(`同一引用或提交的本机副本 · ${location({...filter,path:''})}`),
          button('查看全部副本',()=>{filter=null;list();}));
      }
      if (!items.length) {
        scroll.append(el('strong', '', filter?'还没有这个版本的离线副本':'还没有离线副本'),
          hint('在项目 README 或 Markdown 文档中点「保存离线」，就能在这里阅读原文。'));
        return;
      }
      const size = used(all) / 1024;
      const label = size < 1024 ? `${Math.ceil(size)} KB` : `${(size / 1024).toFixed(1)} MB`;
      scroll.append(hint(`本机 ${items.length} 篇 · 全部 ${label} / 20 MB · 不自动更新`),
        ...items.sort((a, b) => b.savedAt - a.savedAt).map(card));
    } catch { scroll.replaceChildren(hint('无法读取书架，请检查本机存储是否可用。')); }
  }
  function open(id,versionFilter) {
    filter=versionFilter || null;
    if (!dialog) {
      dialog = el('dialog');
      dialog.id = 'bookshelf-dialog';
      dialog.setAttribute('aria-labelledby', 'xb-title');
      for (const type of ['click', 'keydown', 'touchstart', 'touchmove', 'touchend', 'wheel']) {
        dialog.addEventListener(type, e => e.stopPropagation());
      }
      dialog.onclose = () => {
        if (dialog.open) return;
        reading?.follow?.stop();
        checkpoint();
        reading = null;
        dialog.replaceChildren();
      };
      document.body.append(dialog);
    }
    if (typeof id === 'string') read(id); else list();
    if (!dialog.open) dialog.showModal();
  }
  function openRef(repo, {ref,sha} = {}) {
    if (!visible(repo) || (!ref && !sha)) return;
    open(null,{repo,ref:ref || sha,sha});
  }
  const catalog = async () => (await access(false, books => request(books.getAll()))).filter(r=>visible(r?.repo));
  // Old shelves have only a fraction. Compare the actual original, not the
  // current branch name, the display title, or a GitHub download URL.
  async function localMark(id,text) {
    if (!('indexedDB' in window)) return;
    return access(false,async (books,texts)=>{
      const item=await request(books.get(id));
      if (!item || !visible(item.repo) || !(item.progress || item.progressAt)) return;
      if (await request(texts.get(id))===text) return {progress:item.progress,at:item.progressAt || item.savedAt};
    });
  }
  async function forgetProgress(id) {
    if (!('indexedDB' in window)) return;
    await access(true,async books=>{
      const rows=id ? [await request(books.get(id))] : await request(books.getAll());
      for(const item of rows) if(item && (item.progress || item.progressAt)) books.put({...item,progress:0,progressAt:0});
    });
  }
  // A mark carries only a digest of the exact ID + original and a fraction.
  // A moving branch such as HEAD must not transfer progress to a revised file.
  async function fingerprints(exportOnly) {
    const stamp=generation, rows=(await catalog()).filter(r=>!exportOnly || r.progress>0), result=[];
    const changed=()=>{throw new Notice('书架已变化，请重新生成或预览。');};
    for(let start=0;start<rows.length;start+=6) {
      if(generation!==stamp)changed();
      const group=rows.slice(start,start+6);
      const copies=await access(false,(books,texts)=>Promise.all(group.map(r=>Promise.all([request(books.get(r.id)),request(texts.get(r.id))]))));
      for(const [i,[book,text]] of copies.entries()) {
        if(!book || group[i].savedAt!==book.savedAt || typeof text!=='string' || generation!==stamp)changed();
        const data=new TextEncoder().encode(JSON.stringify([book.id,text]));
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
        const digest=Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
        result.push({digest,book});
      }
    }
    if(generation!==stamp)changed();
    return result;
  }
  async function exportMarks() {
    const rows=(await fingerprints(true)).map(({digest,book})=>[digest,book.progress]);
    if(!rows.length)throw new Notice('没有可迁移的阅读进度。');
    return JSON.stringify(rows);
  }
  async function previewMarks(raw) {
    const invalid=()=>{throw new Notice('阅读进度格式不支持，未写入。');};
    if(typeof raw!=='string' || raw.length>60000)invalid();
    let items;
    try { items=JSON.parse(raw); } catch { invalid(); }
    if(!Array.isArray(items) || !items.length || items.length>500)invalid();
    const marks=new Map(),stamp=generation;
    for(const pair of items) {
      if(!Array.isArray(pair) || pair.length!==2 || typeof pair[0]!=='string' || !/^[0-9a-f]{64}$/.test(pair[0]) ||
          marks.has(pair[0]) || !Number.isFinite(pair[1]) || pair[1]<=0 || pair[1]>1)invalid();
      marks.set(...pair);
    }
    const matches=(await fingerprints(false)).filter(x=>marks.has(x.digest));
    const changes=matches.filter(x=>x.book.progress<marks.get(x.digest));
    const summary=`同一文档 ${matches.length} 篇，进度前移 ${changes.length} 篇；未匹配 ${items.length-matches.length} 篇。\n`+
      changes.slice(0,8).map(({book,digest})=>`${book.repo} · ${location(book)}：${Math.round(book.progress*100)}% → ${Math.round(marks.get(digest)*100)}%`).join('\n');
    const commit=active=>access(true,async books=>{
      let count=0;
      for(const {book,digest} of changes) {
        const current=await request(books.get(book.id));
        if(!active() || generation!==stamp || !current || current.savedAt!==book.savedAt || current.progress!==book.progress)
          throw new Notice('进度或文档已变化，请重新预览。');
        books.put({...current,progress:marks.get(digest),progressAt:Date.now()});count++;
      }
      return count;
    });
    return {count:changes.length,summary,commit};
  }
  window.xgitBookshelf = Object.freeze({configure, open, openRef, clear, controls, catalog, localMark, forgetProgress, exportMarks, previewMarks});
})();
