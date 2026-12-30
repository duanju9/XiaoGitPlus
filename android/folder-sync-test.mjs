import assert from 'node:assert/strict';
import '../public/favorites.js';
import '../public/foldersync.js';

// Two devices can use exactly the same local group IDs for different goals.
// No storage, account, crypto, clock or network is shared by the fake devices.
let seq=0;
const uuid=()=>(++seq).toString(16).padStart(32,'0');
const compare=(a,b)=>a[1]-b[1]||a[2].localeCompare(b[2]);
const merge=(to,from)=>{for(const [id,r] of from)if(!to.has(id)||compare(r,to.get(id))>0)to.set(id,r);};
const canonical=map=>[...map.values()].sort((a,b)=>a[0].localeCompare(b[0]));
const api=xgitFolderSync.create({canonical,compare,merge,uuid,tick:s=>++s.clock});
const device=()=>({device:uuid(),clock:10});
const item=(...groups)=>({groups,note:'private-local',status:'using'});
const group=(n,name)=>({id:'g'+n,name});
const make=(groups=[],items={})=>({v:1,groups,items});
const a=device(),b=device(),saved=['Org/Demo','Ext/Other'];
let org=make([group(1,'一起做'),group(2,'TOOLS'),group(3,'空组')],{
  'org/demo':item('g1','g2'),'ext/other':item('g1'),'gone/repo':item('g2')});
const wire=c=>api.read(JSON.parse(JSON.stringify(api.encode(c)))).map;
const restore=c=>api.read(JSON.parse(JSON.stringify(api.encode(c,true))),true);
function sync(s,base,org,remote=new Map(),ids=saved){
  for(const r of remote.values())s.clock=Math.max(s.clock,r[1]);
  const local=api.capture(s,base,org,ids,remote);
  const result=api.combine(s,local,remote,org,ids);
  assert.deepEqual(restore(result.copy),result.copy);
  xgitFavorites.decode(JSON.stringify(result.organization));
  return result;
}
const first=sync(a,null,org),payload=JSON.stringify(api.encode(first.copy));
assert.doesNotMatch(payload,/private-local|using|gone\/repo|"links"|"g1"/);
const original=wire(first.copy);
const incoming=make([group(1,'本机'),group(8,'Ｔｏｏｌｓ')],{'org/demo':item('g1'),'ext/other':item('g8')});
const second=sync(b,null,incoming,original);
assert.equal(second.organization.groups.length,4);
assert.equal(second.organization.groups[1].id,'g8');
assert.equal(second.organization.groups[1].name,'TOOLS');
assert.equal(second.organization.items['org/demo'].groups.length,3);
const united=sync(a,first.copy,org,wire(second.copy));
assert.ok(united.organization.items['ext/other'].groups.includes('g2'));
assert.deepEqual(united.organization.items['gone/repo'],item('g2'));
assert.equal(united.organization.groups[0].id,'g1');
assert.deepEqual(wire(united.copy),wire(second.copy));

// Concurrent edits on separate membership edges must not overwrite each other.
const L=structuredClone(united.organization),R=structuredClone(second.organization);
L.items['ext/other'].groups=['g1'];R.items['org/demo'].groups=['g8'];
const left=api.capture(a,united.copy,L,saved),right=api.capture(b,second.copy,R,saved);
const combined=sync(a,left,L,wire(right));
assert.deepEqual(combined.organization.items['ext/other'],item('g1'));
assert.deepEqual(combined.organization.items['org/demo'],item('g2'));
const other=sync(b,right,R,wire(left));assert.deepEqual(wire(combined.copy),wire(other.copy));

// Unsave doesn't publish dormant annotations. Re-adding explicitly can
// restore this phone's own dormant assignment without leaking other notes.
const removed=sync(a,combined.copy,combined.organization,wire(other.copy),['ext/other']);
assert.deepEqual(removed.organization.items['org/demo'],item('g2'));
assert.ok([...removed.copy.map].every(([k,v])=>!k.endsWith(':org/demo')||v[3]===null));
const back=sync(a,removed.copy,removed.organization);
assert.deepEqual(back.organization.items['org/demo'],item('g2'));

// Independent offline creation of the same normalized name converges.
const ca=device(),cb=device();
const A=make([group(1,'工具')],{'org/demo':item('g1')});
const B=make([group(1,'工具')],{'ext/other':item('g1')});
const xa=sync(ca,null,A),xb=sync(cb,null,B);
const joined=sync(ca,xa.copy,A,wire(xb.copy));
const accepted=sync(cb,xb.copy,B,wire(joined.copy));
for(const d of [joined,accepted]){
  assert.deepEqual(d.organization.groups,A.groups);
  for(const id of ['org/demo','ext/other'])assert.deepEqual(d.organization.items[id].groups,['g1']);
}
assert.deepEqual(wire(joined.copy),wire(accepted.copy));
const pending=structuredClone(A);pending.items['offline/late']=item('g1');
const delivered=sync(ca,xa.copy,pending,wire(accepted.copy),[...saved,'offline/late']);
assert.deepEqual(delivered.organization.items['offline/late'].groups,['g1']);
// A verified empty document really does mean the last folder was deleted.
const noFolders=api.plan(cb,accepted.copy,{raw:JSON.stringify(make()),data:make()},saved,wire(joined.copy),saved);
assert.equal(noFolders.organization.groups.length,0);
assert.equal(sync(ca,joined.copy,joined.organization,wire(noFolders.copy)).organization.groups.length,0);
const huge=make(Array.from({length:100},(_,i)=>group(i,'组'+i)));
assert.throws(()=>sync(device(),null,huge,original),/100/);
for(const key of ['bad',uuid()+':../x',uuid()+':__proto__',uuid()+':A/B'])
  assert.throws(()=>api.read({v:1,rows:[[key,2,uuid(),1]]}),/异常/);
for(const value of ['','全部收藏','\u202e','x'.repeat(33),42,{name:'secret'}])
  assert.throws(()=>api.read({v:1,rows:[[uuid(),2,uuid(),value]]}),/异常/);
assert.throws(()=>api.read({v:1,rows:[[uuid()+':aa/bb',2,uuid(),1]]}),/异常/);
assert.throws(()=>api.read({...api.encode(first.copy),links:[]},true),/异常/);

// Failure to commit the profile must restore the group document and the
// in-memory store without producing a new sync notification.
const initial=JSON.stringify(org);let raw=initial,calls=0;
const store=xgitFavorites.createStore({getItem:()=>raw,setItem:(_,s)=>raw=s},()=>calls++);
assert.throws(()=>store.applySync(initial,united.organization,()=>false),/未能收藏/);
assert.equal(raw,initial);assert.deepEqual(store.groups,org.groups);assert.equal(calls,0);
store.applySync(initial,united.organization,()=>true);assert.equal(calls,0);
assert.deepEqual(store.groups,united.organization.groups);
store.saveGroup('新名称','g1');assert.equal(calls,1);
assert.throws(()=>store.applySync(initial,united.organization,()=>true),/变化/);
console.log('PASS: encrypted folder projection, local ID binding, independent edges, dormant privacy, duplicate convergence, capacity, bad payloads, quota rollback, live store and race guards');
