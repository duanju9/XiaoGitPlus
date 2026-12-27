// Manual, device-only copies. The index stays small even when the shelf is full.
(() => {
  'use strict';
  const DB = 'xgit-bookshelf', MAX = 20 * 1024 * 1024;
  let generation = 0, dialog, reading;
  class Notice extends Error {}
  const request = r => new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

  // Only await IDB requests inside a transaction. A save, including its quota
  // check, is one atomic change; a failed replacement never drops the old body.
  async function access(write, run) {
    const stamp = generation;
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('books', {keyPath: 'id'});
      opening.result.createObjectStore('texts');
    };
    const db = await request(opening);
    try {
      if (stamp !== generation) throw Error();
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
    reading = null;
    if (dialog?.open) dialog.close();
    dialog?.replaceChildren();
    if ('indexedDB' in window) await access(true, (books, texts) => {
      books.clear();
      texts.clear();
    });
  }

  const used = items => items.reduce((n, item) => n + item.bytes, 0);
  const saved = item => new Date(item.savedAt).toLocaleString('zh-CN', {hour12: false});
  function save(target, source, prior, overview) {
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
    return access(true, async (books, texts) => {
      const all = await request(books.getAll());
      const old = all.find(item => item.id === target.id);
      if (old?.savedAt !== prior?.savedAt) throw new Notice('副本已变更，请重新打开文档。');
      if (used(all) - (old?.bytes || 0) + bytes > MAX || (!old && all.length >= 500)) {
        throw new Notice('书架已满（最多 20 MB、500 篇），请先删除一些副本。');
      }
      const item = {...target, bytes, savedAt: Date.now(), progress: old?.progress || 0};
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
  const location = item => item.path + (item.ref === 'HEAD' ? '' : ' · ' + item.ref);

  // Reader inputs are already public-only. Keep the validated repository path,
  // not HTML, a download URL, API response, credentials or translated DOM.
  function controls(repo, path, ref, source, overview = false) {
    const research = window.xgitResearch;
    if (overview ? !research?.isReadmePath?.(path) :
        !/\.(?:mdx?|markdown)$/i.test(path) || !research?.selectable?.(path)) return;
    const stamp = generation;
    const target = {id: JSON.stringify([repo.toLowerCase(), ref, path]), repo, path, ref};
    const info = el('span', 'xr-note');
    info.setAttribute('role', 'status');
    const btn = button('保存离线', submit, 'xr-btn xr-soft');
    let prior;
    function ready(item) {
      prior = item;
      btn.disabled = false;
      btn.textContent = item ? '联网更新' : '保存离线';
      info.textContent = item ? `离线副本 · ${saved(item)} 保存` : '仅存本机原文，不含图片';
    }
    async function submit() {
      if (btn.disabled || !btn.isConnected || stamp !== generation) return;
      btn.disabled = true;
      info.textContent = prior ? '正在更新离线副本…' : '正在保存…';
      try {
        // An explicit update bypasses the short-lived README cache and fetches
        // only this exact file, anonymously, through the public reader API.
        const doc = prior ? await research.file(repo, path, ref) : source;
        if (stamp !== generation) return;
        const item = await save(target, doc, prior, overview && !prior);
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
    const {item, progress, warning} = reading;
    clearTimeout(reading.timer);
    reading.timer = null;
    access(true, async books => {
      const current = await request(books.get(item.id));
      if (current?.savedAt === item.savedAt) books.put({...current, progress});
    }).catch(() => { warning.textContent = '暂时无法保存阅读进度'; });
  }
  window.addEventListener('pagehide', checkpoint);
  document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });

  function layout(label, back) {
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
      if (!item || typeof text !== 'string') throw Error();
      const {repo, path, ref} = item;
      const copy = el('div', 'xb-copy');
      try {
        if (window.xgitMarkdown) copy.innerHTML = window.xgitMarkdown(text, {repo, path, ref, images: false});
      } catch { /* A renderer failure must not make a saved text unreadable. */ }
      if (!copy.textContent.trim()) copy.replaceChildren(el('div', 'xb-plain', text));
      // Leave safe HTTPS links to the host's user-initiated external navigation.
      for (const a of copy.querySelectorAll('a')) a.dataset.xrExternal = '';
      const warning = hint('');
      warning.setAttribute('role', 'status');
      scroll.replaceChildren(el('strong', '', repo), hint(location(item)),
        hint(`${saved(item)} 保存 · 非实时内容 · 链接需联网`), warning, copy);
      scroll.scrollTop = item.progress * (scroll.scrollHeight - scroll.clientHeight);
      const session = reading = {item, warning, progress: item.progress};
      scroll.onscroll = () => {
        const distance = scroll.scrollHeight - scroll.clientHeight;
        if (session !== reading || distance <= 0) return;
        session.progress = Math.min(1, Math.max(0, scroll.scrollTop / distance));
        session.timer ||= setTimeout(checkpoint, 350);
      };
    } catch { scroll.replaceChildren(hint('未能读取本机副本，请返回书架重试。')); }
  }

  function card(item) {
    const title = el('strong', '', item.repo);
    const progress = item.progress ? ` · 已读 ${Math.round(item.progress * 100)}%` : '';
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
      const question = hint('删除此副本和阅读进度？');
      row.replaceChildren(el('div', 'xb-question', el('strong', '', item.repo), hint(location(item)), question,
        el('div', 'xb-actions', cancel, accept)));
      cancel.focus();
    }
    return row;
  }
  async function list() {
    const scroll = layout('离线书架');
    try {
      const items = await access(false, books => request(books.getAll()));
      if (!scroll.isConnected || !dialog.open) return;
      if (!items.length) {
        scroll.replaceChildren(el('strong', '', '还没有离线副本'),
          hint('在项目 README 或 Markdown 文档中点「保存离线」，就能在这里阅读原文。'));
        return;
      }
      const size = used(items) / 1024;
      const label = size < 1024 ? `${Math.ceil(size)} KB` : `${(size / 1024).toFixed(1)} MB`;
      scroll.replaceChildren(hint(`本机 ${items.length} 篇 · ${label} / 20 MB · 不自动更新`),
        ...items.sort((a, b) => b.savedAt - a.savedAt).map(card));
    } catch { scroll.replaceChildren(hint('无法读取书架，请检查本机存储是否可用。')); }
  }
  function open(id) {
    if (!dialog) {
      dialog = el('dialog');
      dialog.id = 'bookshelf-dialog';
      dialog.setAttribute('aria-labelledby', 'xb-title');
      for (const type of ['click', 'keydown', 'touchstart', 'touchmove', 'touchend', 'wheel']) {
        dialog.addEventListener(type, e => e.stopPropagation());
      }
      dialog.onclose = () => {
        if (dialog.open) return;
        checkpoint();
        reading = null;
        dialog.replaceChildren();
      };
      document.body.append(dialog);
    }
    if (typeof id === 'string') read(id); else list();
    if (!dialog.open) dialog.showModal();
  }
  const catalog = () => access(false, books => request(books.getAll()));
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
      changes.slice(0,8).map(({book,digest})=>`${book.repo} · ${book.path}：${Math.round(book.progress*100)}% → ${Math.round(marks.get(digest)*100)}%`).join('\n');
    const commit=active=>access(true,async books=>{
      let count=0;
      for(const {book,digest} of changes) {
        const current=await request(books.get(book.id));
        if(!active() || generation!==stamp || !current || current.savedAt!==book.savedAt || current.progress!==book.progress)
          throw new Notice('进度或文档已变化，请重新预览。');
        books.put({...current,progress:marks.get(digest)});count++;
      }
      return count;
    });
    return {count:changes.length,summary,commit};
  }
  window.xgitBookshelf = Object.freeze({open, clear, controls, catalog, exportMarks, previewMarks});
})();
