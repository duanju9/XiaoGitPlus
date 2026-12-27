'use strict';
const {app, BrowserWindow, Menu, clipboard, dialog, ipcMain, protocol, session, shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const {createGitHub}=require('./github.cjs');
const {directory,chat,translate,external}=require('./services.cjs');
const home='xiaogit://app/index.html';
app.setName('小Git书');
app.setPath('userData',path.join(app.getPath('appData'),'XiaoGitReader'));
app.setAppUserModelId('local.xiaogit.reader');
protocol.registerSchemesAsPrivileged([{scheme:'xiaogit',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
const headers={
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src https: data:; connect-src 'self' https://api.github.com https://raw.githubusercontent.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'",
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'
};
const formats={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json'};
let win;
const github=createGitHub({fetch,activate:async({code,copy,open})=>{
  let copied=false,opened=false;
  if(copy){try{clipboard.writeText(code);copied=true;}catch{}}
  if(open){try{await shell.openExternal('https://github.com/login/device');opened=true;}catch{}}
  return {copied,opened};
}});
async function boot(){
  const {github:publicApi}=await import('./github.mjs');
  const files=new Set(await fs.readdir(path.join(__dirname,'assets')));
  protocol.handle('xiaogit',async req=>{
    const u=new URL(req.url),file=u.pathname.slice(1),mime=formats[path.extname(file).slice(1)];
    if(req.method!=='GET'||u.host!=='app'||u.username||u.password||!mime||!files.has(file))return new Response(null,{status:403});
    return new Response(await fs.readFile(path.join(__dirname,'assets',file)),{headers:{...headers,'Content-Type':mime+';charset=utf-8'}});
  });
  const ses=session.defaultSession;
  ses.setPermissionRequestHandler((_contents,_permission,cb)=>cb(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.on('will-download',(e,item)=>{if(!item.getURL().startsWith('blob:xiaogit://app/'))e.preventDefault();});
  win=new BrowserWindow({width:1370,height:900,minWidth:850,minHeight:580,show:false,backgroundColor:'#ffffff',
    icon:path.join(__dirname,'icon.png'),title:'小Git书',autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,
      webSecurity:true,webviewTag:false,devTools:false,spellcheck:false,allowRunningInsecureContent:false}});
  const wc=win.webContents;
  async function openLink(address){
    const url=external(address);if(!url||win.isDestroyed())return;
    if(!['github.com','raw.githubusercontent.com','gist.github.com','github.blog'].includes(url.hostname)){
      const choice=await dialog.showMessageBox(win,{type:'question',message:'用浏览器打开外部链接？',detail:url.href,buttons:['取消','打开'],defaultId:0,cancelId:0});
      if(choice.response!==1)return;
    }
    try{await shell.openExternal(url.href);}catch{}
  }
  wc.setWindowOpenHandler(({url})=>{void openLink(url);return {action:'deny'};});
  wc.on('will-navigate',(e,url)=>{e.preventDefault();void openLink(url);});
  wc.on('will-attach-webview',e=>e.preventDefault());
  win.on('focus',()=>{if(wc.getURL()===home)wc.send('xgit:focus');});
  win.on('closed',()=>{github.clear();app.quit();});
  wc.on('render-process-gone',()=>{github.clear();app.quit();});
  ipcMain.handle('xgit:call',async(e,op,args)=>{
    if(e.sender!==wc||!e.senderFrame||e.senderFrame!==wc.mainFrame||e.senderFrame.url!==home)throw Error('来源不正确');
    try{
      if(!Array.isArray(args)||JSON.stringify(args).length>620000)throw Error();
      if(op==='github')return await github.handle(...args);
      if(op==='directory')return await directory(...args);
      if(op==='translate')return await translate(...args);
      if(op==='chat')return await chat(...args);
      if(op==='public'){
        const [route,query]=args;
        if(!['/trending','/search','/images'].includes(route)||typeof query!=='string'||query.length>2048)throw Error();
        return await publicApi(route,new URLSearchParams(query));
      }
    }catch{/* No transport errors with URLs or secrets returned to the page. */}
    if(op==='github')return {status:0};
    throw Error(op==='translate'?'本机翻译服务未启动':'请求失败，请检查网络或服务配置。');
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'小Git书',submenu:[{label:'手机同步',accelerator:'Ctrl+Shift+S',click:()=>wc.send('xgit:sync')},
      {label:'退出',role:'quit'}]},
    {label:'编辑',submenu:[{role:'undo',label:'撤销'},{role:'redo',label:'重做'},{type:'separator'},
      {role:'cut',label:'剪切'},{role:'copy',label:'复制'},{role:'paste',label:'粘贴'},{role:'selectAll',label:'全选'}]},
    {label:'视图',submenu:[{label:'放大',role:'zoomIn'},{label:'缩小',role:'zoomOut'},{label:'实际大小',role:'resetZoom'},{label:'全屏',role:'togglefullscreen'}]},
    {label:'帮助',submenu:[{label:'下载与版本说明',click:()=>openLink('https://github.com/duanju9/XiaoGitPlus/releases/latest')}]}]));
  win.once('ready-to-show',()=>win.show());
  await win.loadURL(home);
}
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win&&!win.isDestroyed()){win.restore();win.show();win.focus();}});
  app.whenReady().then(boot).catch(()=>{dialog.showErrorBox('小Git书启动失败','请完整解压 Windows 便携版，再打开 XiaoGit.exe。');app.quit();});
}
