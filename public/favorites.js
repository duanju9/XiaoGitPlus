// Organization stays separate from project cards and the profile. Only an
// explicitly enabled encrypted replica may carry folder names and membership.
(() => {
  'use strict';
  const key = 'xgit.favorites.v1';
  const statuses = {later: '稍后试', using: '在使用', parked: '已搁置'};
  const empty = Object.freeze({groups: Object.freeze([]), note: '', status: ''});
  const validRepo = id => typeof id === 'string' && /^[\w-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(id);
  const fold = value => value.normalize('NFKC').toLowerCase();
  const clean = name => name.trim().replace(/\s+/gu, ' ');
  const fresh = () => ({v: 1, groups: [], items: {}});

  function validateName(name, groups, except) {
    if (!name || !name.replace(/\p{Cf}/gu, '').trim()) throw Error('请输入分组名称');
    if (name.length > 32 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)) throw Error('名称限 32 个字符，请去掉控制符');
    if (['全部收藏', '未分组'].includes(fold(name)) ||
        groups.some(g => g.id !== except && fold(g.name) === fold(name))) throw Error('分组名称已存在');
  }
  function newGroup(value, groups) {
    const name = clean(value);
    validateName(name, groups);
    if (groups.length >= 100) throw Error('最多可建 100 个分组');
    let n = Date.now();
    while (groups.some(g => g.id === 'g' + n)) n++;
    return {id:'g' + n, name};
  }
  function validateItem(item, ids) {
    if (typeof item.note !== 'string' || item.note.length > 500) throw Error('备注限 500 个字符');
    if (item.status !== '' && !Object.hasOwn(statuses, item.status)) throw Error('请选择有效状态');
    if (!Array.isArray(item.groups) || item.groups.length > ids.size ||
        item.groups.some(id => !ids.has(id)) || new Set(item.groups).size !== item.groups.length) throw Error('分组已变化，请重新选择');
  }
  function decode(raw) {
    if (raw === null) return fresh();
    const data = JSON.parse(raw);
    if (data.v !== 1 || !Array.isArray(data.groups) || data.groups.length > 100 ||
        !data.items || typeof data.items !== 'object' || Array.isArray(data.items)) throw Error();
    const ids = new Set();
    for (const {id, name} of data.groups) {
      if (typeof id !== 'string' || !/^g\d+$/.test(id) || ids.has(id) || name !== clean(name)) throw Error();
      validateName(name, data.groups, id);
      ids.add(id);
    }
    for (const [repo, item] of Object.entries(data.items)) {
      if (!validRepo(repo) || repo !== repo.toLowerCase()) throw Error();
      validateItem(item, ids);
    }
    return data;
  }

  function createStore(storage, onOrganized) {
    let data, raw, error;
    function reload() {
      data = fresh();
      error = '';
      try {
        raw = storage.getItem(key);
        data = decode(raw);
      } catch {
        error = '本机整理数据无法读取，已暂停写入，原收藏不受影响。';
      }
    }
    reload();
    function commit(groups, items, saveProject, fromSync=false) {
      if (error) throw Error(error);
      if (storage.getItem(key) !== raw) throw Error('另一页面已修改整理数据，请重新打开后再编辑');
      const next = {v: 1, groups, items};
      const encoded = JSON.stringify(next);
      // Commit first and roll back on profile failure, including during sync.
      const changed = encoded !== raw && !(raw === null && !groups.length && !Object.keys(items).length);
      if (changed) try { storage.setItem(key, encoded); }
      catch { throw Error('未保存：请检查本机存储空间或权限后重试'); }
      if (saveProject) {
        try {
          if (!saveProject()) throw Error('未能收藏，请检查本机空间或重新打开后再试。');
        } catch (e) {
          if (changed) {
            try {
              if (storage.getItem(key) !== encoded) throw Error();
              if (raw === null) storage.removeItem(key); else storage.setItem(key, raw);
            } catch {
              reload();throw Error('收藏未完成。收藏夹数据有变化，请重新打开核对。');
            }
          }
          throw e;
        }
      }
      if (!changed) return;
      raw = encoded;
      data = next;
      if (!fromSync) onOrganized?.();
    }
    function snapshot() {
      if (error) throw Error(error);
      if (storage.getItem(key) !== raw) throw Error('收藏夹已变动，请重新打开后同步。');
      return {raw,data};
    }
    function applySync(before,next,publish) {
      if (before !== raw) throw Error('同步期间收藏夹有变化，请再同步一次。');
      decode(JSON.stringify(next));
      commit(next.groups,next.items,publish,true);
    }
    function group(id) {
      const found = data.groups.find(g => g.id === id);
      if (!found) throw Error('分组已不存在');
      return found;
    }
    function saveGroup(value, id = '') {
      if (!id) {
        const next = newGroup(value, data.groups);
        commit([...data.groups, next], data.items);
        return next.id;
      }
      const name = clean(value);
      validateName(name, data.groups, id);
      group(id);
      commit(data.groups.map(g => g.id === id ? {id, name} : g), data.items);
      return id;
    }
    function info(id) { return data.items[id.toLowerCase()] || empty; }
    function change(repos, update, groups = data.groups, saveProject) {
      const ids = new Set(groups.map(g => g.id));
      const items = {...data.items};
      for (const id of repos) {
        if (!validRepo(id)) throw Error('仓库名无效');
        const repo = id.toLowerCase();
        const item = update(info(repo));
        validateItem(item, ids);
        if (item.note || item.status || item.groups.length) items[repo] = item;
        else delete items[repo];
      }
      commit(groups, items, saveProject);
    }
    // Stage new folders and their memberships in the same write. Batch changes
    // are additive; only the single-item editor replaces annotations.
    function organize(repos, chosen, names = [], fields, saveProject) {
      const groups = [...data.groups], targets = [...chosen];
      for (const name of names) {
        const next = newGroup(name, groups);
        groups.push(next);
        targets.push(next.id);
      }
      if (!fields && !targets.length) throw Error('请勾选分组或输入新分组名');
      change(repos, item => fields
        ? {groups:targets, note:fields.note.trim(), status:fields.status}
        : {...item, groups:[...new Set([...item.groups, ...targets])]}, groups, saveProject);
    }
    function assign(repos, id, add) {
      group(id);
      if (add) return organize(repos, [id]);
      change(repos, item => ({...item, groups:item.groups.filter(g => g !== id)}));
    }
    function removeGroup(id) {
      group(id);
      change(Object.keys(data.items), item => ({...item, groups: item.groups.filter(g => g !== id)}), data.groups.filter(g => g.id !== id));
    }
    function save(id, {groups, note, status}) {
      organize([id], groups, [], {note, status});
    }
    // The caller supplies the current visible favorites in their original order. An
    // unsaved repository's annotations remain dormant until it is saved again.
    function filter(projects, {query = '', group = '', status = ''},aliases=()=>[]) {
      const words = fold(query).split(/\s+/u).filter(Boolean);
      const parsed=query && globalThis.xgitFinder?.parse(query);
      const ids=parsed?.kind==='repo' || parsed?.kind==='multiple' ? new Set((parsed.items||[parsed]).map(x=>fold(x.id))) : null;
      return projects.filter(x => {
        const item = info(x.id);
        if (group === 'none' ? item.groups.length : group && !item.groups.includes(group)) return false;
        if (status && (item.status || 'none') !== status) return false;
        if (!words.length) return true;
        if (ids) return ids.has(fold(x.id));
        const text = fold([x.id, x.title, x.desc, x.zh, item.note, ...aliases(x)].join(' '));
        return words.every(word => text.includes(word));
      });
    }
    return {reload, info, save, filter, saveGroup, removeGroup, assign, organize, snapshot, applySync,
      get groups() { return data.groups; }, get error() { return error; }};
  }

  const pageSize = 24;
  function createView({storage, getProjects, draw, esc, icon, toast, stopped, atlas, aliases, studio, onOrganized, folderMode}) {
    const store = createStore(storage,onOrganized);
    const panel = document.createElement('dialog');
    panel.id = 'favoritePanel';
    panel.setAttribute('aria-labelledby', 'favoriteTitle');
    document.body.append(panel);
    const selected = new Set();
    const statusOptions = Object.entries(statuses).map(([s, name]) => `<option value="${s}">${name}</option>`).join('');
    const folderHint = () => folderMode?.() ? '分组参与加密同步' : '仅在本机分组';
    const privacy = () => `${folderHint()}。状态与备注仅存本机，不参与云同步。分组、状态和备注不发给 AI。`;
    let host, results = [], projectPage = 0, batch = false, timer, stale = false;
    let filters = {};
    const active = () => host?.isConnected;
    const inPanel = selector => panel.querySelector(selector);
    const find = selector => host.querySelector(selector);
    const groupOptions = () => store.groups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
    // Never enumerate the annotation store for project IDs: it also contains
    // dormant data for unsaved, hidden and otherwise unavailable repositories.
    function folderList() {
      if (stopped()) return [];
      const folders = store.groups.map(({id, name}) => ({id, name, ids:[]}));
      const byId = new Map(folders.map(g => [g.id, g.ids]));
      for (const {id} of getProjects()) {
        for (const group of store.info(id).groups) byId.get(group).push(id);
      }
      return folders;
    }
    const currentGroup = () => store.groups.find(g => g.id === filters.group);
    const defaultName = () => store.groups.some(g=>g.name==='默认收藏夹') ? '未分组' : '默认收藏夹';
    function openStudio(mode) {
      if (!studio) return;
      if (mode === 'library') return studio.open({mode, group:null, ids:[]});
      const current = currentGroup();
      const group = current ? {id:current.id, name:current.name} : null;
      // Use a fresh visible scope, never a page, search result or stale selection.
      const scope = store.filter(getProjects(), {group:filters.group});
      const ids = scope.filter(x => mode !== 'batch' || selected.has(x.id)).map(x => x.id);
      if (mode === 'batch' && !ids.length) {
        refresh();
        return toast('请先勾选可见的收藏项目');
      }
      studio.open({mode, group, ids});
    }
    function updateStudio(size) {
      if (!studio) return;
      const group = currentGroup();
      const label = group ? '整组' : filters.group === 'none' ? '未分组' : '全部收藏';
      find('.fav-scope').textContent = `${label} ${size} 个 · 不限筛选和页码`;
      find('[data-fav=studio]').title = group ? `组合「${group.name}」的全部可见项目` : `组合${label}中的可见项目`;
      const goal = group && studio.goal?.(group.id)?.trim();
      find('.fav-goal').textContent = goal ? `目标：${goal}` : '';
    }
    function finishBatch() {
      batch = false;
      selected.clear();
      refresh();
    }
    function stillVisible(ids) {
      const visible = new Set(getProjects().map(x => x.id));
      return ids.every(id => visible.has(id));
    }
    function reset() {
      clearTimeout(timer);
      selected.clear();
      filters = {query:'', group:'', status:''};
      projectPage = 0;
      batch = false;
      host = null;
      results = [];
    }
    reset();
    function mount(target, restoreId) {
      host = target;
      host.classList.add('fav');
      host.innerHTML = `<div class="fav-search">
        <label>${icon('search')}<input id="favQuery" type="search" maxlength="4096" autocomplete="off" spellcheck="false" placeholder="仓库链接、别名或备注" aria-label="搜索本机收藏"></label>
        <select id="favStatus" aria-label="筛选收藏状态"><option value="">全部状态</option>${statusOptions}<option value="none">未设置</option></select>
        </div><div class="fav-groups" role="group" aria-label="按分组筛选"></div>
        ${studio ? `<div class="fav-studio">
          <button data-fav="studio" aria-haspopup="dialog">${icon('target')}<span><strong>目标组合工作台</strong>
          <small class="fav-scope"></small><small class="fav-goal" dir="auto"></small></span></button>
          <button data-fav="plans" aria-haspopup="dialog">方案库${icon('chevron-right')}</button>
        </div>` : ''}
        <div class="fav-toolbar"><span role="status" id="favCount"></span>
        <button data-fav="reset" hidden>清空筛选</button><button data-fav="manage" class="push" aria-haspopup="dialog">${icon('folder-plus')}管理分组</button>
        <button data-fav="batch">批量</button></div><div class="fav-batch" hidden></div>
        <small class="fav-local"></small>`;
      const query = find('#favQuery'), status = find('#favStatus');
      query.value = filters.query;
      status.value = filters.status;
      query.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (query.isConnected) applyFilter({query:query.value});
        }, 120);
      };
      status.onchange = () => applyFilter({status:status.value});
      host.onclick = event => {
        event.stopPropagation();
        const button = event.target.closest('button');
        if (!button || button.disabled || stopped()) return;
        const {fav, group} = button.dataset;
        if (fav === 'studio') return openStudio('all');
        if (fav === 'plans') return openStudio('library');
        if (button.closest('.fav-batch') && query.value !== filters.query) return applyFilter({});
        if (fav === 'combine') return openStudio('batch');
        if (fav === 'organize' && selected.size) return organize([...selected]);
        if (group !== undefined) applyFilter({group});
        if (fav === 'manage') manage();
        if (fav === 'reset') {
          status.value = query.value = '';
          atlas?.clearFilters();
          applyFilter({query:'', group:'', status:''});
        }
        if (fav === 'batch') {
          batch = !batch;
          selected.clear();
          refresh();
        }
        if (fav === 'all') {
          if (selected.size === results.length) selected.clear();
          else for (const x of results) selected.add(x.id);
          for (const cb of document.querySelectorAll('#feed [data-fav-check]')) cb.checked = selected.has(cb.value);
          updateSelected();
        }
        if (fav === 'add' || fav === 'remove') {
          const id = find('#favTarget').value;
          if (!id || !selected.size) return;
          if (!stillVisible([...selected])) {
            refresh();
            return toast('可见收藏已变化，请重新确认所选项目');
          }
          try {
            store.assign(selected, id, fav === 'add');
            toast(`已为 ${selected.size} 个项目${fav === 'add' ? '加入' : '移出'}分组`);
            finishBatch();
          } catch (e) { toast(e.message); }
        }
      };
      refresh(restoreId);
    }
    function applyFilter(change) {
      clearTimeout(timer);
      Object.assign(filters, {query:find('#favQuery').value}, change);
      selected.clear();
      projectPage = 0;
      refresh();
    }
    function refresh(restoreId) {
      if (!active()) return;
      const projects = getProjects();
      const counts = new Map([['', projects.length]]);
      for (const x of projects) {
        const {groups} = store.info(x.id);
        for (const id of groups.length ? groups : ['none']) counts.set(id, (counts.get(id) || 0) + 1);
      }
      const groups = [{id:'', name:'全部收藏'}, {id:'none', name:defaultName()}, ...store.groups];
      if (!groups.some(g => g.id === filters.group)) filters.group = '';
      const strip = find('.fav-groups');
      strip.innerHTML = groups.map(g => `<button data-group="${g.id}" aria-pressed="${g.id === filters.group}"><span>${esc(g.name)}</span> ${counts.get(g.id) || 0}</button>`).join('');
      const current = strip.querySelector('[aria-pressed=true]');
      if (current.offsetLeft < strip.scrollLeft || current.offsetLeft + current.offsetWidth > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = current.offsetLeft - 6;
      const scopeSize = counts.get(filters.group) || 0;
      updateStudio(scopeSize);
      results = store.filter(projects, filters, aliases);
      // Filter the entire shelf, before cutting pages or selecting in bulk.
      if (atlas) results = atlas.filter(host, results, ()=>applyFilter({}));
      if (restoreId) projectPage = Math.max(0, Math.floor(results.findIndex(x => x.id === restoreId) / pageSize));
      projectPage = Math.min(projectPage, Math.max(0, Math.ceil(results.length / pageSize) - 1));
      const count = results.length;
      find('#favCount').textContent = `${count} 个项目`;
      const filtered = filters.status || filters.query || atlas?.active;
      find('[data-fav=reset]').hidden = !filters.group && !filtered;
      let hint = '';
      if (batch) hint = '全选包含筛选结果的所有页，切换筛选会清空勾选。';
      else if (count && filtered && studio) hint = '只组合筛选结果？点「批量」再全选。';
      else if (count && (filters.group === 'none' || !store.groups.length)) hint = '点项目下的标签调整收藏夹，也可批量归类。';
      else if (!studio) hint = privacy();
      find('.fav-local').textContent = store.error || hint;
      find('[data-fav=manage]').disabled = !!store.error;
      const toggle = find('[data-fav=batch]');
      toggle.disabled = !batch && (!count || !!store.error);
      toggle.textContent = batch ? '退出批量' : '批量';
      toggle.setAttribute('aria-pressed', String(batch));
      const tools = find('.fav-batch');
      tools.hidden = !batch;
      if (batch) {
        const visible = new Set(results.map(x => x.id));
        for (const id of selected) if (!visible.has(id)) selected.delete(id);
        const target = find('#favTarget')?.value;
        tools.innerHTML = `<div class="row wrap"><button data-fav="all"></button><strong id="favSelected" role="status"></strong></div>
          <div class="row fav-batch-actions"><button data-fav="organize" aria-haspopup="dialog">${icon('folder-plus')}${store.groups.length ? '加入多组 / 新建' : '新建分组并加入'}</button>
          ${studio ? '<button data-fav="combine" aria-haspopup="dialog">组合所选</button>' : ''}</div>
          <div class="row fav-quick" ${store.groups.length ? '' : 'hidden'}><select id="favTarget" aria-label="目标分组">${groupOptions()}</select>
          <button data-fav="add">加入</button><button data-fav="remove">移出</button></div>`;
        if (store.groups.some(g => g.id === (target || filters.group))) find('#favTarget').value = target || filters.group;
        updateSelected();
      } else tools.replaceChildren();
      draw(results.slice(projectPage * pageSize, (projectPage + 1) * pageSize));
    }
    function updateSelected() {
      find('[data-fav=all]').textContent = selected.size && selected.size === results.length ? '取消全选' : '全选筛选结果';
      find('#favSelected').textContent = `已选 ${selected.size} / ${results.length}`;
      for (const b of host.querySelectorAll('[data-fav=organize],[data-fav=combine]')) b.disabled = !selected.size;
      for (const b of host.querySelectorAll('[data-fav=add],[data-fav=remove]')) b.disabled = !selected.size || !store.groups.length;
    }
    function selectionList(feed, rows) {
      feed.innerHTML = `<div class="fav-choices">${rows.map(x => `<label><input data-fav-check type="checkbox" value="${esc(x.id)}" ${selected.has(x.id) ? 'checked' : ''}>
        <span><b>${esc(x.id)}</b><small>${esc(x.title)}</small></span></label>`).join('')}</div>
        ${rows.length > 4 ? '<button class="fav-to-tools pill">↑ 返回批量操作</button>' : ''}`;
      const back = feed.querySelector('.fav-to-tools');
      if (back) back.onclick = e => {
        e.stopPropagation();
        find('.fav-batch').scrollIntoView({block:'center'});
        find('[data-fav=all]').focus({preventScroll:true});
      };
      for (const cb of feed.querySelectorAll('[data-fav-check]')) cb.onchange = () => {
        if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
        updateSelected();
      };
    }
    function footer(end) {
      end.replaceChildren();
      if (!results.length) {
        if (find('[data-fav=reset]').hidden) end.textContent = '还没有可见的收藏。打开项目详情，点书签即可收藏。';
        else {
          const emptyGroup = filters.group && !filters.query && !filters.status && !atlas?.active;
          const message = !emptyGroup ? '没有符合条件的项目' : filters.group === 'none'
            ? '暂无未分组的收藏' : '该组暂无可见项目。可回到全部收藏，点「批量」添加。';
          end.innerHTML = `${message}<button class="pill">${emptyGroup ? '查看全部收藏' : '清空筛选'}</button>`;
          end.querySelector('button').onclick = () => find('[data-fav=reset]').click();
        }
        return;
      }
      const pages = Math.ceil(results.length / pageSize);
      if (pages === 1) return;
      end.innerHTML = `<div class="fav-pages"><button class="pill" ${projectPage ? '' : 'disabled'}>上一页</button>${projectPage+1} / ${pages}<button class="pill" ${projectPage+1 < pages ? '' : 'disabled'}>下一页</button></div>`;
      end.querySelectorAll('button').forEach((button, i) => button.onclick = e => {
        e.stopPropagation();
        projectPage += i ? 1 : -1;
        refresh();
        host.scrollIntoView({block:'start'});
      });
    }
    function card(id) {
      const {groups, status, note} = store.info(id);
      const names = store.groups.filter(g => groups.includes(g.id)).map(g => g.name);
      return `<button data-act="editFavorite" class="fav-card" aria-label="整理收藏 ${esc(id)}">
        <span class="fav-tags"><span>${esc(names.join(' · ') || defaultName()+' · 点击归类')}</span>${status ? `<b data-state="${status}">${statuses[status]}</b>` : ''}${icon('pencil-line')}</span>
        ${note ? `<span class="fav-note" dir="auto">${esc(note)}</span>` : ''}</button>`;
    }

    function show(title, body, submit, commit, back) {
      panel.classList.remove('fav-picker');
      panel.innerHTML = `<div class="fav-head">${back ? '<button data-back>返回</button>' : ''}<strong id="favoriteTitle">${title}</strong><button class="push" data-cancel>关闭</button></div>
        <div class="fav-body">${body}</div><div class="fav-foot"><small role="alert"></small><button class="primary" data-submit>${submit}</button></div>`;
      panel.onclick = e => {
        e.stopPropagation();
        if (e.target.closest('[data-back]')) back();
        if (e.target.closest('[data-cancel]') || e.target===panel) panel.close();
        if (e.target.closest('[data-submit]')) attempt(commit);
      };
      if (!panel.open) panel.showModal();
    }
    function attempt(fn) {
      if (stopped()) return;
      try {
        if (stale) throw Error('整理数据已变更，请关闭后重新编辑');
        fn();
      } catch (e) { inPanel('[role=alert]').textContent = e.message; }
    }
    function groupField(submit) {
      inPanel('#favName').onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit.click(); }
      };
    }
    const nameInput = '<input id="favName" aria-label="分组名称" maxlength="32" placeholder="新分组名 · 限 32 字" enterkeyhint="done" autocomplete="off" spellcheck="false">';
    function manage(chosen, deleting = false) {
      if (deleting) {
        show('删除分组？', `<p>仅删除「${esc(chosen.name)}」分组，项目仍在全部收藏，备注、状态和其他分组不变。</p>`, '确认删除', () => {
          store.removeGroup(chosen.id);
          refresh();
          manage();
        }, manage);
        return;
      }
      const list = chosen ? '' : folderList().map((g, i) => `<div class="fav-group-row">
        <button data-switch="${g.id}" aria-current="${g.id === filters.group}" aria-label="查看分组 ${esc(g.name)}，${g.ids.length} 个项目"><span>${esc(g.name)}</span><small>${g.ids.length} 个</small></button>
        <button data-rename="${i}">改名</button><button data-delete="${i}">删除</button></div>`).join('');
      const tip = list ? '点组名切换分组。数量按可见收藏统计，不受搜索筛选影响。' : '新建后，点「批量」或项目下的标签归类。一个项目可以加入多个分组。';
      show(chosen ? '重命名分组' : '管理分组', `<label>${chosen ? '新名称' : '新建分组'}${nameInput}</label>
        ${chosen ? '' : `<small><strong role="status"></strong>${tip}</small>${list}<small>${privacy()}</small>`}`, chosen ? '保存名称' : '新建分组', () => {
        store.saveGroup(inPanel('#favName').value, chosen?.id);
        refresh();
        manage();
        inPanel('[role=status]').textContent = chosen ? '名称已更新。' : '分组已创建。';
      }, chosen ? manage : null);
      if (chosen) inPanel('#favName').value = chosen.name;
      for (const b of panel.querySelectorAll('[data-switch]')) b.onclick = () => attempt(() => {
        panel.close();
        applyFilter({group:b.dataset.switch});
      });
      for (const b of panel.querySelectorAll('[data-rename]')) b.onclick = () => manage(store.groups[b.dataset.rename]);
      for (const b of panel.querySelectorAll('[data-delete]')) b.onclick = () => manage(store.groups[b.dataset.delete], true);
      groupField(inPanel('[data-submit]'));
    }
    // One entry point for detail, card menu, exact search and version picker.
    // Opening the sheet and creating draft folders must not favorite anything.
    function choose(id, {saved, validate, toggle, changed}) {
      if (stopped() || panel.open) return false;
      if (store.error) {toast(store.error);return false;}
      const prior=store.info(id), pending=[];
      const plain=store.filter(getProjects(),{group:'none'}).length;
      const folders=folderList().map(g=>({...g,count:g.ids.length}));
      const row=(g,fresh=false)=>`<label class="fav-pick-row">
        <span class="fav-pick-icon">${icon(g.id==='none'?'bookmark':'folder')}</span>
        <span><b dir="auto">${esc(g.name)}</b><small>${fresh?'新建 · 待保存':`${g.count} 个项目${g.id==='none'?' · 未分组':''}`}</small></span>
        <input type="checkbox" value="${g.id}" ${fresh || (g.id==='none' ? !prior.groups.length : prior.groups.includes(g.id))?'checked':''}></label>`;
      function finish(msg){panel.close();changed();refresh();toast(msg);}
      show('收藏到',`<div class="fav-pick-repo"><bdi>${esc(id)}</bdi><small>${folderHint()} · 可多选</small></div>
        <button data-new-folder>${icon('folder-plus')}新建收藏夹</button>
        <div class="fav-new" hidden>${nameInput}<button data-create>新建并选中</button></div>
        <div class="fav-pick-list" role="group" aria-label="选择收藏夹">
          ${row({id:'none',name:defaultName(),count:plain})}${folders.map(g=>row(g)).join('')}
        </div>`, '完成',()=>{
        validate();
        if (input.value.trim()) stage();
        const selected=new Set([...checks.querySelectorAll('input:checked')].map(c=>c.value));
        const chosen=folders.filter(g=>selected.has(g.id));
        const names=pending.filter(g=>selected.has(g.id)).map(g=>g.name);
        if (!selected.size) throw Error('请至少选择一个收藏夹');
        store.organize([id],chosen.map(g=>g.id),names,prior,saved?null:toggle);
        const labels=[...chosen.map(g=>g.name),...names];
        finish((saved?'已保存到':'已收藏到')+(labels.length>1?` ${labels.length} 个收藏夹`:`「${labels[0] || defaultName()}」`));
      });
      panel.classList.add('fav-picker');
      const input=inPanel('#favName'),checks=inPanel('.fav-pick-list'),submit=inPanel('[data-submit]');
      const fallback=checks.querySelector('[value=none]'),editor=inPanel('.fav-new'),add=inPanel('[data-new-folder]');
      input.placeholder='收藏夹名称，最多 32 字';input.setAttribute('aria-label','新收藏夹名称');
      function update(){
        const n=checks.querySelectorAll('input:checked').length;
        submit.textContent=input.value.trim()?'新建并完成':`完成（${n}）`;
        submit.disabled=!n&&!input.value.trim();inPanel('[role=alert]').textContent='';
      }
      function stage(){
        const g=newGroup(input.value,[...store.groups,...pending]);
        if(g.name==='默认收藏夹')throw Error('请换一个收藏夹名称');
        pending.push(g);fallback.checked=false;input.value='';
        checks.insertAdjacentHTML('afterbegin',row(g,true));
        editor.hidden=true;add.hidden=false;inPanel('.fav-body').scrollTop=0;
        globalThis.lucide?.createIcons();update();
      }
      add.onclick=()=>{editor.hidden=false;add.hidden=true;input.focus();};
      inPanel('[data-create]').onclick=()=>attempt(stage);
      groupField(inPanel('[data-create]'));input.oninput=update;
      checks.onchange=e=>{
        if(e.target===fallback && fallback.checked){
          for(const c of checks.querySelectorAll('input'))if(c!==fallback)c.checked=false;
        }else if(e.target.checked)fallback.checked=false;
        update();
      };
      if(saved){
        const remove=document.createElement('button');remove.dataset.unsave='';remove.textContent='取消收藏';
        remove.onclick=()=>attempt(()=>{
          validate();
          if(!toggle())throw Error('未能取消收藏，请重新打开后再试。');
          finish('已取消收藏，原分组和备注已保留');
        });
        submit.before(remove);
      }
      globalThis.lucide?.createIcons();update();return true;
    }
    function edit(id) { organize([id], true); }
    function organize(ids, single = false) {
      if (stopped()) return;
      if (store.error) return toast(store.error);
      if (!stillVisible(ids)) {
        refresh();
        return toast('收藏已变化或项目不可见，请重新选择');
      }
      const {groups, status, note} = single ? store.info(ids[0]) : empty;
      const pending = [];
      const choice = (g, draft = false) => `<label><input type="checkbox" value="${g.id}" ${draft || groups.includes(g.id) ? 'checked' : ''}>
        <span>${esc(g.name)}</span>${draft ? '<em>新</em>' : ''}</label>`;
      const title = single ? '整理收藏' : `为 ${ids.length} 个项目分组`;
      const submit = single ? '保存整理' : '加入分组';
      show(title, `${single ? `<b class="fav-repo">${esc(ids[0])}</b>` : '<small>只添加分组，原分组、备注和状态不变。</small>'}
        <div class="fav-choice-title"><strong>选择分组 · 可多选</strong><small role="status"></small></div>
        <div class="fav-new">${nameInput}<button data-create>新建并选中</button></div>
        <div class="fav-checks" role="group" aria-label="选择分组">${store.groups.map(g => choice(g)).join('') || '<small>暂无分组，输入名称后可直接保存。</small>'}</div>
        ${single ? `<label>使用状态<select id="favEditStatus"><option value="">未设置</option>${statusOptions}</select></label>
          <label>私人备注<textarea id="favNote" maxlength="500" rows="2" spellcheck="false" autocomplete="off" placeholder="为什么收藏？下次想试什么？"></textarea></label>` : ''}
        <small>${privacy()}${single ? '取消收藏后保留，重新收藏时恢复。' : ''}</small>`, submit, () => {
        if (!stillVisible(ids)) throw Error('收藏已变化，请关闭后重新选择');
        if (input.value.trim()) stage();
        const checked = new Set(Array.from(panel.querySelectorAll('.fav-checks input:checked'), el => el.value));
        const chosen = store.groups.filter(g => checked.has(g.id)).map(g => g.id);
        const names = pending.filter(g => checked.has(g.id)).map(g => g.name);
        const fields = single ? {status:inPanel('#favEditStatus').value, note:inPanel('#favNote').value} : null;
        store.organize(ids, chosen, names, fields);
        panel.close();
        if (single) refresh(); else finishBatch();
        const n = chosen.length + names.length;
        toast(single ? (n ? `已保存到 ${n} 个分组` : '已保存到本机') : `已将 ${ids.length} 个项目加入 ${n} 个分组`);
      });
      if (single) {
        inPanel('#favEditStatus').value = status;
        inPanel('#favNote').value = note;
      }
      const input = inPanel('#favName'), checks = inPanel('.fav-checks');
      function update() {
        const count = checks.querySelectorAll('input:checked').length;
        const summary = count ? `已选 ${count} 组` : single ? '未分组' : '待选择';
        inPanel('.fav-choice-title small').textContent = pending.length ? `${summary} · 待保存` : summary;
        inPanel('[data-submit]').textContent = input.value.trim() ? (single ? '新建并保存' : '新建并加入') : submit;
        inPanel('[role=alert]').textContent = '';
      }
      function stage() {
        const draft = newGroup(input.value, [...store.groups, ...pending]);
        pending.push(draft);
        checks.querySelector('small')?.remove();
        checks.insertAdjacentHTML('afterbegin', choice(draft, true));
        checks.scrollTop = 0;
        input.value = '';
        update();
      }
      checks.onchange = input.oninput = update;
      inPanel('[data-create]').onclick = () => attempt(stage);
      groupField(inPanel('[data-create]'));
      update();
    }
    panel.onclose = () => {
      if (panel.open) return;
      panel.replaceChildren();
      if (stale) { stale = false; store.reload(); refresh(); }
    };
    window.addEventListener('storage', event => {
      if ((event.key !== key && event.key !== null) || stopped()) return;
      if (panel.open) stale = true;
      else { store.reload(); refresh(); }
    });
    window.addEventListener('xgit-account-changed',()=>{if(panel.open && panel.classList.contains('fav-picker'))panel.close();});
    const busy = () => panel.open || !!document.querySelector('#xgit-studio[open]');
    return {mount, reset, active, choose, edit, card, refresh, footer, selectionList, folderList,
      snapshot:store.snapshot,
      applySync(before,next,publish){
        if (busy()) throw Error('正在编辑收藏夹或方案，请关闭编辑页后重新同步。');
        store.applySync(before,next,publish);
      },
      position(){
        if(!active())return null;
        // A top-bar search can interrupt the 120 ms input debounce. Snapshot
        // the actual field, not stale results/selection from a different query.
        const query=find('#favQuery').value,pending=query!==filters.query;
        return {filters:{...filters,query},projectPage:pending?0:projectPage,batch,selected:pending?[]:[...selected]};
      },
      restorePosition(pos){
        if(!active())return;
        clearTimeout(timer);
        selected.clear();
        ({filters,projectPage,batch}=pos);
        find('#favQuery').value=filters.query;find('#favStatus').value=filters.status;
        const stillSaved=new Set(getProjects().map(x=>x.id));
        for(const id of pos.selected)if(stillSaved.has(id))selected.add(id);
        refresh();
      },
      get selecting() { return active() && batch; }, get editing() { return panel.open; },
      get busy() { return busy(); }};
  }
  globalThis.xgitFavorites = Object.freeze({key, validRepo, createStore, createView, decode, fold, newGroup});
})();
