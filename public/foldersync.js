// Optional XGS1 extension. Never put these records in the v1 profile rows:
// older readers reject unknown row types but ignore extra top-level fields.
// A folder has a random sync ID. Local g... IDs (also used by saved plans)
// are bound to these IDs only inside this device's encrypted checkpoint.
(() => {
  'use strict';
  const check = ok => { if (!ok) throw Error('收藏夹同步数据异常，未覆盖本机或云端。'); };
  const token = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  const lower = id => id.toLowerCase();
  const live = r => r[3] !== null;
  const directory = map => [...map.values()].filter(r => token(r[0]) && live(r));
  const blank = () => ({map:new Map(), links:new Map()});
  function read(data, local = false) {
    if (data === undefined) return undefined;
    check(data?.v === 1 && Array.isArray(data.rows));
    const {validRepo, decode} = globalThis.xgitFavorites;
    const copy = blank(), bound = new Set();
    for (const row of data.rows) {
      check(Array.isArray(row) && row.length === 4);
      const [key,t,device,value] = row;
      check(typeof key === 'string' && !copy.map.has(key) && Number.isSafeInteger(t) && t > 0 && token(device));
      if (token(key)) {
        if (value !== null) {
          check(typeof value === 'string');
          try { decode(JSON.stringify({v:1,groups:[{id:'g1',name:value}],items:{}})); } catch { check(false); }
        }
      } else {
        check(token(key.slice(0,32)) && key[32] === ':' && validRepo(key.slice(33)) && key === lower(key));
        check(value === 1 || value === null);
      }
      copy.map.set(key,row);
    }
    check(directory(copy.map).length <= 100);
    for (const [key] of copy.map) if (!token(key)) check(copy.map.has(key.slice(0,32)));
    if (local) {
      check(Array.isArray(data.links));
      for (const pair of data.links) {
        check(Array.isArray(pair) && pair.length === 2);
        const [id,remote] = pair;
        check(typeof id === 'string' && /^g\d+$/.test(id) && !copy.links.has(id));
        check(token(remote) && !bound.has(remote) && copy.map.get(remote)?.[3] != null);
        bound.add(remote); copy.links.set(id,remote);
      }
      check(bound.size === directory(copy.map).length);
    }
    return copy;
  }
  function create({canonical,compare,merge,tick,uuid}) {
    const {fold,newGroup} = globalThis.xgitFavorites;
    const encode = (copy,local=false) => copy && ({v:1,rows:canonical(copy.map),...(local?{links:[...copy.links]}:{})});
    const put = (s,map,k,v) => map.set(k,[k,tick(s),s.device,v]);

    // Compare against the last state applied *on this device*, not the incoming
    // one. Absence on a phone which never received folders is not a deletion.
    function capture(s,base,org,saved,remote=new Map()) {
      const map = new Map(base?.map), links = new Map();
      const incoming = new Map(directory(remote).map(([id,,,name])=>[fold(name),id]));
      const active = new Set(), members = new Set();
      for (const {id,name} of org.groups) {
        const bound = base?.links.get(id);
        const match = !base && incoming.get(fold(name));
        const gid = bound || match || uuid();
        links.set(id,gid); active.add(gid);
        if (match) map.set(gid,remote.get(gid));
        else if (map.get(gid)?.[3] !== name) put(s,map,gid,name);
      }
      // Never scan dormant item keys for upload. Notes, status, aliases and
      // workbench material are intentionally not fields of the wire format.
      for (const id of saved) {
        const repo = lower(id);
        for (const local of org.items[repo]?.groups || []) {
          const key = links.get(local)+':'+repo;
          members.add(key);
          if (!base && remote.has(key)) map.set(key,remote.get(key));
          else if (!map.get(key)?.[3]) put(s,map,key,1);
        }
      }
      for (const [k,row] of map) if (live(row) && !(token(k)?active:members).has(k)) put(s,map,k,null);
      return {map,links};
    }

    function combine(s,local,remote,org,saved) {
      const map = new Map(remote); merge(map,local.map);
      const names = new Map(), aliases = new Map(), active = new Set(saved.map(lower));
      // Two phones may have created equivalent names while disconnected.
      // Fold exactly like the editor, retain one stable ID and union the edges.
      for (const row of directory(map).sort((a,b)=>compare(b,a)||(a[0]<b[0]?-1:1))) {
        const key = fold(row[3]), winner = names.get(key);
        if (!winner) names.set(key,row[0]);
        else { aliases.set(row[0],winner); put(s,map,row[0],null); }
      }
      if (names.size > 100) throw Error('合并后超过 100 个收藏夹，请先整理。未覆盖本机或云端。');
      // Another device may already have collapsed two independently created
      // folders. Carry across new offline assignments from the losing ID too.
      const retained = new Set([...local.links.values()].filter(id=>map.get(id)?.[3]));
      for (const g of org.groups) {
        const old=local.links.get(g.id), gid=names.get(fold(g.name));
        if (old && gid && !retained.has(old) && !retained.has(gid)) aliases.set(old,gid);
      }
      const members = new Map();
      for (const [k,row] of [...map]) {
        if (token(k) || !live(row)) continue;
        const id = k.slice(0,32), repo = k.slice(33), gid = aliases.get(id) || id;
        if (gid !== id || !map.get(gid)?.[3] || !active.has(repo)) put(s,map,k,null);
        if (!map.get(gid)?.[3] || !active.has(repo)) continue;
        if (gid !== id && !map.get(gid+':'+repo)?.[3]) put(s,map,gid+':'+repo,1);
        if (!members.has(repo)) members.set(repo,new Set());
        members.get(repo).add(gid);
      }
      const groups = [], links = new Map(), localIds = new Map();
      function bind(id,gid) {
        groups.push({id,name:map.get(gid)[3]}); links.set(id,gid); localIds.set(gid,id);
      }
      // Keep local order and identifiers, including on a remote rename. If
      // a duplicate was resolved elsewhere its original ID can be a tombstone.
      for (const g of org.groups) {
        const old = local.links.get(g.id);
        if (retained.has(old)) bind(g.id,old);
        else {
          const gid = aliases.get(old);
          if (gid && !retained.has(gid) && !localIds.has(gid)) bind(g.id,gid);
        }
      }
      for (const [gid,,,name] of directory(map).sort(compare)) {
        if (localIds.has(gid)) continue;
        const next = newGroup(name,groups);
        while (org.groups.some(g=>g.id===next.id) || links.has(next.id)) next.id='g'+(Number(next.id.slice(1))+1);
        bind(next.id,gid);
      }
      const items = {...org.items};
      for (const repo of new Set([...Object.keys(items),...members.keys()])) {
        const old = items[repo] || {groups:[],note:'',status:''};
        const wanted = active.has(repo) ? [...(members.get(repo)||[])].map(g=>localIds.get(g)) : old.groups.filter(g=>links.has(g));
        const keep = old.groups.filter(g=>wanted.includes(g));
        const ids = [...new Set([...keep,...wanted])];
        if (ids.length || old.note || old.status) items[repo]={...old,groups:ids};
        else delete items[repo];
      }
      return {copy:{map,links},organization:{v:1,groups,items},assigned:members.size};
    }
    function plan(s,base,snapshot,current,remote,merged) {
      // Even deleting the last folder in the editor writes an explicit empty
      // document. A missing storage key could be a partial restore. Never turn
      // that into a cloud-wide deletion; reuse known IDs for private goals.
      let org=snapshot.data, local;
      if (snapshot.raw===null && base?.links.size) {
        org={...org,groups:[...base.links].map(([id,gid])=>({id,name:base.map.get(gid)[3]}))};
        local=base;
      } else local=capture(s,base,org,current,remote);
      return {...combine(s,local,remote,org,merged),before:snapshot.raw};
    }
    return Object.freeze({read,encode,capture,combine,plan});
  }
  globalThis.xgitFolderSync = Object.freeze({create});
})();
