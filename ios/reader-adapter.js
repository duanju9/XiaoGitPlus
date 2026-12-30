// Classic scripts and Blob workers work without file:// module imports, custom
// web security preferences, an HTTP listener or a server holding credentials.
const loadScript = src => new Promise((resolve,reject)=>{
  const tag=document.createElement('script');
  const finish=fn=>{tag.remove();fn();};
  tag.onload=()=>finish(resolve);
  tag.onerror=()=>finish(()=>reject(Error('未找到本地资源')));
  tag.src=src;document.head.append(tag);
});
async function readAsset(name,signal){
  const layout=assetTable[name];
  if(!layout)throw Error('未知资源');
  const [index,size,count]=layout, bytes=new Uint8Array(size);
  let position=0;
  for(let i=0;i<count;i++){
    if(signal.aborted)throw Error('翻译已取消');
    const key=`part${index}_${i}`;
    try{
      await loadScript(`model/${key}.js`);
      const data=atob(window[key]);
      for(let j=0;j<data.length;j++)bytes[position++]=data.charCodeAt(j);
    }finally{delete window[key];}
  }
  if(position!==size)throw Error('翻译资源不完整');
  return bytes.buffer;
}
function localWorker(source){
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{return new Worker(url);}finally{setTimeout(()=>URL.revokeObjectURL(url),15000);}
}
async function translator(signal){
  const wasm=await readAsset('bergamot-translator-worker.wasm',signal);
  const w=localWorker(translationSource);
  w.postMessage(wasm,[wasm]);
  return w;
}
let endpoint='',secret='';
const activeStreams=new Map();
function clear(){
  for(const c of activeStreams.values())c.abort();
  endpoint=secret='';
}
function configure(base,value){
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error('请填写可信的 HTTPS 接口');
  if(endpoint!==base)clear();
  if(value){endpoint=base;secret=value;}
}
async function chat(base,body,signal=AbortSignal.timeout(JSON.parse(body).max_tokens>600 ? 300000 : 65000)){
  if(!secret||endpoint!==base)throw Error('请先为当前接口配置 API Key');
  return fetch(base+'/chat/completions',{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
    referrerPolicy:'no-referrer',signal,body,headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret}});
}
window.XGitBridge=Object.freeze({
  cancelChat(id){activeStreams.get(id)?.abort();},
  async request(id,action,base,body){
    if(action!=='chatStream')throw Error('无效的请求');
    const ctrl=new AbortController();activeStreams.set(id,ctrl);
    try{
      const r=await chat(base,body,ctrl.signal);
      if(!r.ok)return window.xgitStream.end(id,r.status);
      const reader=r.body.getReader();let total=0;
      while(!ctrl.signal.aborted){
        const {value,done}=await reader.read();if(done)break;
        total+=value.length;if(total>2097152)throw Error('回答过长');
        for(let k=0;k<value.length;k+=8192)window.xgitChunk(id,btoa(String.fromCharCode(...value.subarray(k,k+8192))));
      }
      window.xgitStream.end(id,200);
    }catch{window.xgitStream.end(id,0);}finally{activeStreams.delete(id);}
  }
});
const readTrend=period=>window.webkit.messageHandlers.trend.postMessage(period);
window.xgitMobile=Object.freeze({has:base=>!!secret&&endpoint===base,saved:()=>false,clear,configure,chat,
  stream:window.xgitStream.start,translate:texts=>window.xgitOffline.translate(texts),
  trending:(period='daily')=>github('/trending',new URLSearchParams({since:period}),readTrend)});
window.xiaogitStandalone=async (url,signal)=>{
  if(url==='/data.json')return curated;
  if(url==='/status')return {ready:false};
  const {pathname,searchParams}=new URL(url,'https://local.invalid/');
  return github(pathname,searchParams,readTrend,signal);
};
document.querySelector('.logo').addEventListener('click',event=>event.preventDefault());
document.addEventListener('input',e=>{
  if(e.target.matches('input[type="range"]'))e.target.nextElementSibling.value=e.target.value+'%';
});
