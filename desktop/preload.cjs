'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame&&location.href==='xiaogit://app/index.html'){
  const invoke=(op,...args)=>ipcRenderer.invoke('xgit:call',op,args);
  let endpoint='',secret='';
  contextBridge.exposeInMainWorld('xgitDesktop',{
    github:(act,params={})=>invoke('github',act,params),
    directory:(repo,path,ref)=>invoke('directory',repo,path,ref),
    translate:texts=>invoke('translate',texts),
    public:(route,query)=>invoke('public',route,query),
    has:base=>!!secret&&base===endpoint,
    clear(){endpoint='';secret='';},
    configure(base,key){
      try{
        const u=new URL(base);
        if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||u.port||base.length>1024)return '请填写 HTTPS 地址（默认 443 端口）';
      }catch{return '模型地址无效';}
      if(!key&&secret&&base!==endpoint)return '接口已变更，请重新填写对应的密钥';
      if(typeof key!=='string'||!/^[!-~]{0,4096}$/.test(key))return '密钥含有无效字符';
      endpoint=base;secret=key||secret;return '';
    },
    chat(base,body){if(!secret||endpoint!==base)throw Error('请先配置模型');return invoke('chat',base,secret,body);}
  });
  ipcRenderer.on('xgit:focus',()=>window.dispatchEvent(new Event('xgit-foreground')));
  ipcRenderer.on('xgit:sync',()=>window.dispatchEvent(new Event('xgit-open-sync')));
}
