import {github} from './github.js';
const pc=window.xgitDesktop;
document.querySelector('.logo').addEventListener('click',e=>e.preventDefault());
document.addEventListener('input',e=>{if(e.target.matches('input[type=range]'))e.target.nextElementSibling.value=e.target.value+'%';});
window.addEventListener('xgit-open-sync',()=>{if(!document.querySelector('dialog[open]'))document.querySelector('.pc-sync')?.click();});
window.xgitMobile=Object.freeze({
  github:pc.github,has:pc.has,saved:()=>false,clear:pc.clear,directory:pc.directory,translate:pc.translate,
  configure(base,key){const error=pc.configure(base,key);if(error)throw Error(error);},
  async chat(base,body){const result=await pc.chat(base,body);return new Response(result.body,{status:result.status});},
  trending:period=>pc.public('/trending','since='+period)
});
window.xiaogitStandalone=async (path,signal)=>{
  if(path==='/data.json')return (await fetch(path)).json();
  if(path==='/status')return {ready:false};
  const u=new URL(path,location.href);
  if(window.xgitAccount?.requiresApi?.())return github(u.pathname,u.searchParams,undefined,signal);
  return pc.public(u.pathname,u.search);
};
import('./app.js').catch(()=>{document.getElementById('top').textContent='小Git书未能启动，请完整解压便携版后重新打开。';});
