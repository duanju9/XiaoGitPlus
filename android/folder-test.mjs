// node android/folder-test.mjs — local DOM and storage only, no browser or bridge.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM} = createRequire(new URL('../.android-build/tests/package.json', import.meta.url))('jsdom');
const source = readFileSync(new URL('../public/favorites.js', import.meta.url), 'utf8');
const plain = value => JSON.parse(JSON.stringify(value));
const ids = Array.from({length:64}, (_, i) => `team/book-${i}`);
const projects = ids.map((id, i) => Object.freeze({id, title:i < 51 ? '精选' : '其他'}));
const hiddenId = 'secret/hidden', name = '<img src=x> & "原型"', goal = '私密目标 </small><img src=x>';

for (const enabled of [true, false]) {
  const {window:w} = new JSDOM('<section id="favoriteTools"></section><div id="feed"></div><div id="end"></div>',
    {runScripts:'outside-only', url:'https://local.invalid/'});
  const errors = [], calls = [], hidden = new Set(), goals = new Map();
  w.addEventListener('error', e => errors.push(e.message));
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  w.eval(source);
  const {key, createStore, createView} = w.xgitFavorites;
  const el = s => w.document.querySelector(s);
  const tap = s => { const b = el(s); assert.ok(b && !b.disabled, `missing or disabled ${s}`); b.click(); };
  const action = verb => tap(`[data-fav=${verb}]`);
  const enter = value => { el('#favName').value = value; el('#favName').dispatchEvent(new w.Event('input')); };
  const submit = () => tap('#favoritePanel [data-submit]');
  let quota = false, writes = 0;
  const storage = {
    getItem:k => w.localStorage.getItem(k),
    setItem(k, value) {
      if (quota) throw Error('quota');
      writes++;
      w.localStorage.setItem(k, value);
    },
  };
  const snapshot = () => storage.getItem(key);
  const info = id => plain(createStore(storage).info(id));
  const seed = createStore(storage);
  let a, b, c;
  if (enabled) {
    a = seed.saveGroup(name); b = seed.saveGroup('资料'); c = seed.saveGroup('工具');
    seed.assign([...ids.slice(0,55), hiddenId], a, true);
    seed.save(ids[0], {groups:[a], note:'<img src=x>', status:'using'});
    seed.save(ids[1], {groups:[a,b], note:'私人标记', status:''});
    goals.set(a, goal);
  }
  const before = snapshot();
  const atlas = {active:false, clearFilters() { this.active = false; },
    filter(host, rows) { return this.active ? rows.filter(x => x.id !== ids[2]) : rows; }};
  const view = createView({storage, atlas, stopped:()=>false, icon:()=>'', toast:()=>{},
    esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),
    getProjects:()=>projects.filter(x => !hidden.has(x.id)),
    studio:enabled ? {open:input=>calls.push(plain(input)), goal:id=>goals.get(id) || ''} : undefined,
    draw(rows) {
      if (view.selecting) view.selectionList(el('#feed'), rows);
      else el('#feed').innerHTML = rows.map(x => view.card(x.id)).join('');
      view.footer(el('#end'));
    }});
  const folders = () => plain(view.folderList());
  const position = () => plain(view.position());
  try {
    view.mount(el('#favoriteTools'));
    if (!enabled) {
      action('batch');
      assert.equal(el('[data-fav=studio],[data-fav=plans],[data-fav=combine]'), null);
      tap('[data-fav-check]'); action('organize'); enter('首组'); submit();
      assert.deepEqual(folders()[0].ids, [ids[0]]);
      action('batch'); tap('[data-fav-check]'); action('remove');
      assert.deepEqual(folders()[0].ids, []);
      action('batch'); tap('[data-fav-check]'); action('add');
      assert.deepEqual(folders()[0].ids, [ids[0]]);
      // A save-toast action also works off the favorites page. It must not
      // navigate, create empty folders on cancel, or need a mounted host.
      view.reset(); view.edit(ids[1]); enter('稍后查看'); tap('[data-create]'); tap('[data-cancel]');
      assert.equal(folders().length, 1);
      view.edit(ids[1]); enter('稍后查看'); submit();
      assert.equal(position(), null); assert.deepEqual(folders()[1].ids, [ids[1]]);
      continue;
    }
    assert.deepEqual(folders(), [{id:a,name,ids:ids.slice(0,55)}, {id:b,name:'资料',ids:[ids[1]]}, {id:c,name:'工具',ids:[]}]);
    const clone = view.folderList(); clone[0].ids.push(hiddenId); clone[0].name = 'changed';
    assert.equal(folders()[0].name, name); assert.ok(!folders()[0].ids.includes(hiddenId));
    action('studio'); assert.deepEqual(calls.pop(), {mode:'all', group:null, ids});
    tap(`[data-group=${a}]`);
    assert.ok(el('.fav-goal').textContent.includes(goal)); assert.equal(el('img'), null);
    atlas.active = true;
    el('#favQuery').value = '精选'; el('#favStatus').value = 'none';
    el('#favStatus').dispatchEvent(new w.Event('change'));
    const filtered = ids.slice(1,51).filter(id => id !== ids[2]);
    assert.equal(el('#favCount').textContent, `${filtered.length} 个项目`);
    action('batch'); assert.ok(el('[data-fav=combine]').disabled);
    tap('[data-fav-check]'); tap('.fav-pages button:last-child'); tap('[data-fav-check]');
    const savedPosition = position(), group = {id:a, name};
    assert.equal(savedPosition.projectPage, 1);
    action('studio'); assert.deepEqual(calls.pop(), {mode:'all', group, ids:ids.slice(0,55)});
    action('combine'); assert.deepEqual(calls.pop(), {mode:'batch', group, ids:[filtered[0],filtered[24]]});
    action('plans'); assert.deepEqual(calls.pop(), {mode:'library', group:null, ids:[]});
    goals.set(a, '最新目标'); view.refresh();
    assert.match(el('.fav-goal').textContent, /最新目标/);
    assert.deepEqual(position(), savedPosition);
    hidden.add(filtered[0]); action('combine');
    assert.deepEqual(calls.pop().ids, [filtered[24]]); assert.equal(folders()[1].ids.length, 0);
    hidden.clear(); action('all'); action('combine'); assert.deepEqual(calls.pop().ids, filtered);
    action('organize'); enter('取消草稿'); tap('[data-create]'); tap('[data-cancel]');
    assert.equal(snapshot(), before);
    action('organize'); tap(`.fav-checks [value=${b}]`); tap(`.fav-checks [value=${c}]`);
    enter('新建甲'); tap('[data-create]'); enter('新建乙');
    const n = writes;
    quota = true; submit(); assert.match(el('#favoritePanel [role=alert]').textContent, /未保存/);
    assert.equal(snapshot(), before); quota = false; submit();
    assert.equal(writes, n + 1); assert.equal(view.selecting, false);
    assert.deepEqual(folders().slice(2).map(g => g.ids), [filtered, filtered, filtered]);
    assert.equal(info(ids[1]).note, '私人标记'); assert.equal(info(ids[1]).groups.length, 5);
    action('reset'); tap('[data-group=none]'); action('studio');
    assert.deepEqual(calls.pop(), {mode:'all', group:null, ids:ids.slice(55)});
    view.edit(hiddenId); assert.ok(!view.editing);
    view.edit(ids[55]); tap('.fav-checks input'); enter('手记');
    el('#favNote').value = '我的笔记'; el('#favEditStatus').value = 'later';
    const original = snapshot(); hidden.add(ids[55]); submit();
    assert.ok(view.editing); assert.equal(snapshot(), original); hidden.clear(); submit();
    assert.equal(info(ids[55]).groups.length, 2); assert.equal(info(ids[55]).status, 'later');
    action('manage'); tap('[data-rename="0"]'); enter('新名 <img src=x>'); submit();
    assert.equal(el('img'), null); tap(`[data-switch=${a}]`); action('studio');
    assert.deepEqual(calls.pop().group, {id:a, name:'新名 <img src=x>'});
    assert.equal(folders()[0].name, '新名 <img src=x>');
    assert.equal(w.localStorage.length, 1); assert.doesNotMatch(snapshot(), /最新目标|私密目标/);
    assert.ok(!w.document.body.textContent.includes(hiddenId));
  } finally {
    w.close();
    assert.deepEqual(errors, []);
  }
}
console.log('PASS: full / selected / ungrouped scopes, goal refresh, cross-page selection, visibility, safe text, atomic multi-folder edits and legacy controls');
