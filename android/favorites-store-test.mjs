// No DOM, account or network. Run from the repository root with Node 22+.
import assert from 'node:assert/strict';
import '../public/favorites.js';
const {key, createStore} = globalThis.xgitFavorites;
const original = ['Org/One', 'org/two', 'org/three'];
const projects = original.map((id, i) => ({id, title: `Tool ${i}`, desc: `类型 ${i}`, zh: `说明 ${i}`}));
const legacy = JSON.stringify({save: original, comments: {'Org/One': ['旧留言']}});
const values = new Map([['xgit', legacy]]);
let full = false;
const storage = {
  getItem: k => values.get(k) ?? null,
  removeItem:k=>values.delete(k),
  setItem(k, v) { if (full) throw Error('quota'); values.set(k, v); },
};
let store = createStore(storage);
const ids = (filters, source = projects) => store.filter(source, filters).map(p => p.id);
assert.deepEqual(ids({group:'none'}), original);
assert.equal(values.has(key), false);
assert.throws(()=>store.organize([original[0]],[],['撤销'],store.info(original[0]),()=>false),/未能收藏/);
assert.equal(values.has(key),false);assert.equal(store.groups.length,0);
for (const s of ['  ', '\u200b', 'x'.repeat(33), '全部收藏', ' 未分组 ']) assert.throws(() => store.saveGroup(s));
const a = store.saveGroup('  Dev   Tools '), b = store.saveGroup(' <分类>&"🐱 ');
assert.equal(store.groups[0].name, 'Dev Tools');
assert.throws(() => store.saveGroup('ＤＥＶ tools'));
assert.throws(() => store.saveGroup('dev tools', b));
store.assign(original.slice(0, 2), a, true);
store.assign(original.slice(0, 2), a, true);
store.save('org/ONE', {groups:[a,b], note:'  私人 <note>  ', status:'later'});
store.saveGroup('工具', a);
assert.deepEqual(ids({group:a}), original.slice(0, 2));
assert.deepEqual(ids({group:'none'}), ['org/three']);
assert.deepEqual(ids({group:b, query:'ONE 私人', status:'later'}), ['Org/One']);
assert.deepEqual(ids({query:'类型 1', status:'none'}), ['org/two']);
assert.deepEqual(ids({query:'说明 2'}), ['org/three']);
assert.deepEqual(ids({query:'私人'}, projects.slice(1)), []);
store = createStore(storage);
assert.deepEqual(ids({query:'私人'}), ['Org/One']);
store.assign(original, a, false);
assert.deepEqual(store.info('Org/One'), {groups:[b], note:'私人 <note>', status:'later'});
store.assign(original, b, true);
store.removeGroup(b);
assert.deepEqual(ids({group:'none'}), original);
assert.equal(store.info('org/one').note, '私人 <note>');
const snapshot = values.get(key);
assert.throws(()=>store.organize([original[0]],[a],['撤销'],store.info(original[0]),()=>false),/未能收藏/);
assert.equal(values.get(key),snapshot);assert.equal(store.groups.length,1);
for (const item of [{groups:[b]}, {status:'bad'}, {note:'x'.repeat(501)}]) {
  assert.throws(() => store.save(original[0], {...store.info(original[0]), ...item}));
}
assert.throws(() => store.assign([...original, '__proto__'], a, true));
full = true;
let toggled=false;
assert.throws(()=>store.organize([original[1]],[],['失败'],store.info(original[1]),()=>toggled=true),/未保存/);
assert.equal(toggled,false);
assert.throws(() => store.assign(original, a, true), /未保存/);
assert.deepEqual(ids({group:'none'}), original);
assert.equal(values.get(key), snapshot);
full = false;
const other = createStore(storage);
other.assign(original, a, true);
assert.throws(() => store.removeGroup(a), /另一页面/);
store.reload();
assert.deepEqual(ids({group:a}), original);
store.save(original[0], {groups:[], note:'', status:''});
assert.ok(!('org/one' in JSON.parse(values.get(key)).items));
for (const bad of ['{', '{"v":2}', '{"v":1,"groups":[],"items":{"bad":null}}']) {
  values.set(key, bad); store.reload();
  assert.ok(store.error); assert.throws(() => store.saveGroup('安全'));
  assert.equal(values.get(key), bad);
  assert.deepEqual(ids({}), original);
}
assert.equal(values.get('xgit'), legacy);
console.log('PASS: original order, local-only groups, notes, status, search, batch, re-save, validation, concurrent edits, quota and corrupt storage');
