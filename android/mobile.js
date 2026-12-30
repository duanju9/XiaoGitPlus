import { github } from "./github.js";

const bridge = window.XGitBridge;
document.querySelector('.logo').addEventListener('click', event => event.preventDefault());
let sequence = 0;
const requests = new Map();
window.xgitReply = (id, status, encoded) => {
  if(id<0)return window.xgitStream?.end(id,status);
  const pending = requests.get(id);
  if (!pending) return;
  requests.delete(id);
  clearTimeout(pending.timer);
  pending.detach();
  if (status !== 200) {
    if (pending.action === 'trending') return pending.reject(Error(status===408 ? 'GitHub 热榜请求超时，请稍后刷新' : 'GitHub 热榜暂时不可用，请稍后刷新'));
    const errors = {401:"密钥无效或已过期", 402:"模型余额不足", 403:"无权使用该模型", 404:"请检查 API 地址和模型名称", 429:"请求过多或额度不足"};
    return pending.reject(Error(errors[status] || (status ? `接口返回 ${status}，请检查配置` : "连接失败，请检查网络与服务地址")));
  }
  const bytes = Uint8Array.from(atob(encoded), c=>c.charCodeAt(0));
  pending.resolve(new Response(bytes, {status}));
};
function call(action, base, body, signal) {
  return new Promise((resolve,reject) => {
    if(signal?.aborted)return reject(signal.reason || Error('已停止生成'));
    const id = ++sequence;
    const wait=action==='chat' && JSON.parse(body).max_tokens>600 ? 310000 :
      action === 'directory' || action === 'trending' ? 11500 : 80000;
    const abort=()=>stop(signal.reason || Error('已停止生成'));
    const detach=()=>signal?.removeEventListener('abort',abort);
    function stop(error){
      if(!requests.delete(id))return;
      clearTimeout(timer);detach();
      if(action==='chat')try{bridge.cancelChat?.(id);}catch{}
      reject(error);
    }
    const timer=setTimeout(()=>stop(Error('请求超时，请重试')),wait);
    requests.set(id, { resolve, reject, timer, action, detach });
    signal?.addEventListener('abort',abort,{once:true});
    try {
      if (action === "github") bridge.github(id, base, body);
      else bridge.request(id, action, base, body);
    }catch(error){stop(error);}
  });
}
const readTrendNative = period => call('trending',period,'').then(r=>r.text());
window.xgitMobile = Object.freeze({
  has: base => bridge.has(base),
  saved: () => bridge.saved(),
  clear: () => bridge.clear(),
  configure(base, key, save) {
    const error = bridge.configure(base, key, save);
    if (error) throw Error(error);
  },
  chat: (base, body, signal) => call("chat", base, body, signal),
  stream: bridge.cancelChat && window.xgitStream?.start,
  directory: (repo,path,ref) => call('directory',repo,JSON.stringify({path,ref})).then(r=>r.json()),
  trending: (period='daily') => github('/trending',new URLSearchParams({since:period}),readTrendNative),
  github: (action, params = {}) => call("github", action, JSON.stringify(params)).then(r=>r.json()),
  translate: texts => window.xgitOffline.translate(texts),
});
window.xiaogitStandalone = async (url, signal) => {
  if (url === "/data.json") return (await fetch(url)).json();
  if (url === "/status") return { ready: false };
  const {pathname, searchParams} = new URL(url, location.origin);
  return github(pathname, searchParams, readTrendNative, signal);
};
if (!AbortSignal.timeout) AbortSignal.timeout = ms => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
};
document.addEventListener("input", e => {
  if (e.target.matches('input[type="range"]')) e.target.nextElementSibling.value = e.target.value + "%";
});
window.xgitBack = () => {
  const zoom=document.querySelector('#xgZoom[open]');if(zoom){zoom.close();return true;}
  const picker=document.querySelector('#favoritePanel.fav-picker[open]');if(picker){picker.close();return true;}
  const local=[...document.querySelectorAll('dialog.xg2[open]')].pop();
  if(local){
    if(local.dispatchEvent(new Event('cancel',{cancelable:true})))local.close();
    return true;
  }
  const book=document.querySelector('#bookshelf-dialog[open]');if(book){book.close();return true;}
  if (window.xgitAccount?.back()) return true;
  if (window.xgitReader?.isOpen()) { window.xgitReader.back(); return true; }
  const open = [...document.querySelectorAll('dialog[open]')].reverse();
  if (open.length) {
    const modal = open[0];
    if (modal.id === 'notice' && !document.querySelector('#firstChoices').hidden) return false;
    modal.close(); return true;
  }
  if (window.xgitNavigationBack?.()) return true;
  const home = document.querySelector('aside [data-nav="发现"]');
  if (home && !home.classList.contains('active')) { home.click(); return true; }
  return false;
};
import("./app.js").catch(() => {
  document.getElementById("top").textContent = "加载失败，请更新 Android 系统 WebView 后重新打开。";
});
