'use strict';
function external(s){
  if(typeof s!=='string'||s.length>4096||!s.startsWith('https://')||/[\s\\\p{Cc}\p{Cf}]/u.test(s))return;
  try{const u=new URL(s);if(u.hostname&&!u.username&&!u.password&&!u.port)return u;}catch{}
}
async function read(r,max){
  if(!r.ok||Number(r.headers.get('content-length'))>max){await r.body?.cancel();throw Error();}
  let n=0;const buffers=[];
  for await(const part of r.body){n+=part.length;if(n>max)throw Error();buffers.push(part);}
  return Buffer.concat(buffers).toString('utf8');
}
async function directory(repo,path,ref='HEAD'){
  if(typeof repo!=='string'||!/^[-a-zA-Z0-9]{1,39}\/(?!\.{1,2}$)[a-zA-Z0-9_.-]{1,100}$/.test(repo)||
    typeof ref!=='string'||!/^[\p{L}\p{M}\p{N}_+.-]{1,150}$/u.test(ref)||ref.startsWith('.')||ref.includes('..')||
    typeof path!=='string'||path.length>1600)throw Error();
  const parts=path?path.split('/'):[];
  if(parts.some(p=>!p.trim()||p==='.'||p==='..'||!/^[-\p{L}\p{N}\p{M}_ .@+()!~$,\[\]]{1,255}$/u.test(p)))throw Error();
  const url=`https://github.com/${repo}/tree/`+[ref,...parts].map(encodeURIComponent).join('/');
  const r=await fetch(url,{headers:{Accept:'text/html'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8500)});
  const html=await read(r,3*1024*1024);
  const match=html.match(/<script\b[^>]*data-target="react-app\.embeddedData"[^>]*>([\s\S]*?)<\/script>/i);
  const items=JSON.parse(match[1]).payload.codeViewTreeRoute.tree.items;
  return {items:items.slice(0,1500).map(({path,contentType})=>({path,contentType}))};
}
async function translate(texts){
  if(!Array.isArray(texts)||texts.length<1||texts.length>6||texts.some(t=>typeof t!=='string'||!t.trim()||t.length>1000))throw Error();
  const origin='http://127.0.0.1:5178';
  const r=await fetch(origin+'/translate',{method:'POST',body:JSON.stringify({texts}),headers:{Origin:origin,'Content-Type':'application/json'},
    credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20500)});
  return JSON.parse(await read(r,65536));
}
async function chat(base,token,body){
  const url=external(base);
  if(!url||url.search||url.hash||typeof token!=='string'||!/^[!-~]{1,4096}$/.test(token)||typeof body!=='string'||body.length>120000)throw Error();
  const input=JSON.parse(body);
  if(!Array.isArray(input.messages))throw Error();
  const r=await fetch(base+'/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(input.max_tokens>600 ? 300000 : 65000)});
  if(!r.ok){await r.body?.cancel();return {status:r.status,body:''};}
  return {status:r.status,body:await read(r,1048576)};
}
module.exports={external,directory,translate,chat};
