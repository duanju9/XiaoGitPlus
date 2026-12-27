(() => {
  const modal = document.createElement('dialog');
  modal.id='ghLogin'; modal.setAttribute('aria-label','连接 GitHub 账号');
  document.body.append(modal);
  const $ = s => modal.querySelector(s);
  const messages = {
    0:'无法确认网络响应，请刷新核实后再操作', 400:'请求无效，请检查 Client ID 并启用 Device Flow',
    401:'请连接 GitHub 账号，或重新授权',403:'访问被拒绝，请检查授权范围和仓库权限',
    404:'未找到内容或无权访问',409:'账号或内容已变化，请刷新',413:'内容过大，请到 GitHub 阅读',
    422:'GitHub 未接受内容，请检查输入和仓库规则',429:'GitHub 请求已达限额，请稍后重试',507:'无法加密保存，请取消勾选后重试',
  };
  function error(status, message) { return Object.assign(Error(message || messages[status] || `GitHub 返回 ${status}`),{status}); }
  let profile=null, session='', revision=0, attempt=0, timer, started=false;
  const native = () => window.xgitMobile?.github;
  async function invoke(action, data) {
    const result = await native()(action,data);
    if (!(result.status>=200 && result.status<300)) throw error(result.status);
    return result.data;
  }
  function setProfile(p) {
    revision++; profile = p?.login ? { login:p.login,saved:!!p.saved,avatar_url:`https://github.com/${p.login}.png?size=80` } : null;
    document.querySelector('#ghHome')?.classList.toggle('signed-in',!!profile);
    window.dispatchEvent(new Event('xgit-account-changed'));
  }
  const repoPattern = /^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/;
  async function http(path, method='GET', body, token=session) {
    const stamp=revision;
    let data;
    if (native() && profile) {
      data = await invoke('api',{path,method,body,as:profile.login});
    } else {
      const headers={Accept:'application/vnd.github+json'};
      if (token) headers.Authorization = 'Bearer '+token;
      if (body) headers['Content-Type']='application/json';
      const r=await fetch('https://api.github.com'+path,{method,body:body?JSON.stringify(body):undefined,headers,
        credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)}).catch(()=>{throw error(0)});
      if(!r.ok) throw error(r.headers.get('X-RateLimit-Remaining')==='0'?429:r.status);
      data=r.status===204 ? true : await r.json();
    }
    if (stamp!==revision) throw error(409);
    return data;
  }
  async function request(path,{method='GET',body}={}) {
    if (path.includes('..') || path.includes('/./') || !/^\/[\w./-]+(?:\?[\w=&]+)?$/.test(path)) throw error(400);
    const stamp=revision, route=path.split('?')[0];
    const star=route.match(/^\/user\/starred\/([\w-]+\/[\w.-]+)$/);
    const match=route.match(/^\/repos\/([\w-]+\/[\w.-]+)(\/.*)?$/);
    const graphql=route==='/graphql' && method==='POST';
    const vars=body?.variables;
    if (graphql && (!/^query Reader(Discussions|Discussion|Replies)\b/.test(body.query.trim()) || /\b(mutation|subscription)\b/.test(body.query))) throw error(403);
    const repo = graphql ? `${vars.owner}/${vars.name}` : match?.[1] || star?.[1];
    if (repo && (!repoPattern.test(repo) || repo.endsWith('/.'))) throw error(400);
    if (!repo && !(method==='GET' && /^\/(user\/(starred|following)|users\/[\w-]+\/(received_events|events)\/public)$/.test(route))) throw error(403);
    if (!profile && (method!=='GET' || route.startsWith('/user/'))) throw error(401);
    if (match && method==='GET' && match[2] && !/^\/(readme|releases|git\/trees\/HEAD|issues(?:\/\d+(?:\/comments)?|\/comments\/\d+)?)$/.test(match[2])) throw error(403);
    if (repo && profile) {
      const meta=await http('/repos/'+repo);
      if(meta.private!==false || (meta.visibility && meta.visibility!=='public') || meta.full_name?.toLowerCase()!==repo.toLowerCase()) throw error(403,'只支持公开仓库');
      if (method==='GET' && match && !match[2]) return meta;
    }
    if (method!=='GET' && !graphql) {
      if (path!==route) throw error(403);
      if (star && ['PUT','DELETE'].includes(method)) body=undefined;
      else if (match && ((method==='POST' && /^\/issues(?:\/\d+\/comments)?$/.test(match[2])) ||
          (method==='PATCH' && /^\/issues\/(?:comments\/)?\d+$/.test(match[2])))) {
        if (method==='PATCH') {
          const prev=await http(route);
          if(prev.pull_request || prev.user?.login?.toLowerCase()!==profile.login.toLowerCase()) throw error(403,'只能编辑自己发表的 Issue 或评论');
        }
        body={body:String(body.body??''),...(!match[2].includes('comments')?{title:String(body.title||'').trim()}:{})};
      } else throw error(403);
    }
    if (revision!==stamp) throw error(409);
    const data=await http(path,method,body);
    if (graphql && data.data?.repository?.isPrivate) throw error(403);
    if (route==='/user/starred') {
      const items=data.filter(r=>r.private===false); items.hasNextPage=data.length===20; return items;
    }
    return data;
  }
  let clock, wake;
  function abort() { clearTimeout(timer); clearInterval(clock); wake=null; attempt++; }
  window.addEventListener('xgit-foreground',()=>wake?.());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake?.();});
  function dismiss() { abort(); modal.close(); modal.replaceChildren(); }
  function status(text) { if ($('#ghMsg')) $('#ghMsg').textContent=text; }
  function done(p) {setProfile(p);dismiss();window.xgitReader?.accountChanged();}
  async function login(device) {
    abort(); const seq=attempt, remember=!!$('#ghKeep')?.checked;
    const button=$('#ghConnect'); button.disabled=true;
    if($('#ghCode')) {$('#ghCode').hidden=true;$('#ghCode b').textContent='';$('#ghKeep').disabled=true;$('#ghClient').disabled=true;}
    function failed(message) {
      if(seq!==attempt)return;
      abort();
      if(device) {
        invoke('cancel').catch(()=>{});
        $('#ghCode').hidden=true;$('#ghCode b').textContent='';
        button.textContent='重新获取设备码';
      }
      if($('#ghKeep')) {$('#ghKeep').disabled=false;$('#ghClient').disabled=false;}
      button.hidden=false;button.disabled=false;status(message);
    }
    try {
      status('正在连接 GitHub…');
      if (!device) {
        const token=$('#ghToken').value.trim(); $('#ghToken').value='';
        if (!/^[A-Za-z0-9_.-]{12,512}$/.test(token)) throw error(401,'请填写 GitHub 个人访问令牌，不是登录密码');
        const result=native()?await invoke('token',{token,remember}):await http('/user','GET',undefined,token);
        if(seq!==attempt)return;
        if(!native()) session=token;
        return done(result);
      }
      const client=$('#ghClient').value.trim();
      const auth=await invoke('begin',modal.dataset.gist==='yes'?{client,gist:true,as:profile?.login||''}:{client});
      if(seq!==attempt)return;
      let delay=Math.max(5,auth.interval)*1000;
      const expiry=Date.now()+auth.expires_in*1000;
      const ticket=auth.ticket;
      let next=Date.now()+delay, polling=false, activating=false;
      button.hidden=true;
      $('#ghCode').hidden=false; $('#ghCode b').textContent=auth.user_code;
      $('#ghOptions').open=false;
      const tick=()=>{
        if(seq!==attempt)return;
        const remaining=Math.max(0,Math.ceil((expiry-Date.now())/1000));
        $('#ghTime').textContent=`有效期剩余 ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
        if(!remaining&&!polling)failed('设备码已过期。请重新获取，只使用最新的一组。');
      };
      async function activate(copy,open) {
        if(activating||seq!==attempt)return;
        activating=true;
        try {
          const r=await invoke('activate',{ticket,copy,open});
          if(seq!==attempt)return;
          status(copy&&!r.copied?'未能自动复制。请手动复制上方短码，再打开官网。':
            open&&!r.opened?'未能打开浏览器。请在浏览器中访问 https://github.com/login/device。':
            (r.copied?'已复制 8 位设备码。':'')+'在 GitHub 第一个格子粘贴，核对权限后授权，再切回这里。');
        }catch {if(seq===attempt)status('请手动复制上方短码，前往 github.com/login/device。');}
        finally{activating=false;}
      }
      $('#ghCopy').onclick=()=>activate(true,false);
      $('#ghVisit').onclick=()=>activate(false,true);
      $('#ghRenew').onclick=()=>{if(!polling&&!activating)login(true);};
      const poll=async()=>{
        if(seq!==attempt||polling)return;
        clearTimeout(timer);
        if(Date.now()>=expiry)return failed('设备码已过期，请重新获取。');
        if(Date.now()<next){timer=setTimeout(poll,next-Date.now());return;}
        polling=true;$('#ghRenew').disabled=true;
        try {
          const p=await invoke('poll',{remember,ticket});
          if(seq!==attempt)return;
          if(p.login)return done(p);
          if(p.error==='slow_down')delay+=5000;
          else if(p.error==='access_denied')return failed('你已取消 GitHub 授权。');
          else if(p.error!=='authorization_pending')return failed('设备码无效或已过期，请重新获取。');
        }catch(e){
          if(seq!==attempt)return;
          if(e.status!==0&&e.status!==429&&!(e.status>=500))return failed(e.message);
          delay=Math.min(60000,delay+5000);status('暂时无法确认授权，稍后自动重查，请勿重复授权。');
        }finally{polling=false;}
        if(seq!==attempt)return;
        $('#ghRenew').disabled=false;next=Date.now()+delay;timer=setTimeout(poll,delay);
      };
      wake=()=>{tick();poll();}; tick(); clock=setInterval(tick,1000);timer=setTimeout(poll,delay);
      status('正在复制设备码并打开 GitHub 官网…');
      await activate(true,true);
    } catch(e){failed(e.message);}
  }
  function open(quick=false,save=false,gist=false) {
    if(modal.open)return;
    const device=!!native();
    modal.dataset.gist=gist?'yes':'no';
    modal.innerHTML=`<div class="gh-top row"><strong>GitHub 账号</strong><button class="push pill" id="ghDismiss">关闭</button></div>
      <div class="gh-body">${profile&&!gist ? `<h3 id="ghName"></h3><p>${profile.saved?'已在设备上加密保存':'仅在本次运行有效'}。退出只会清除本机凭据。如需撤销授权，请前往 GitHub 设置。</p><button id="ghLogout" class="pill">退出并移除凭据</button><a href="https://github.com/settings/applications" target="_blank" rel="noopener noreferrer">管理 GitHub 授权 ↗</a>` : `
      <p>同步 GitHub Star、查看关注动态、在公开仓库发 Issue 和评论。本机收藏独立保存，不自动加星。凭据只发送至 GitHub，不提供给 AI。</p>
      ${device?`<div class="row"><button id="useDevice" class="pill">官网授权</button><button id="usePat" class="pill">个人令牌</button></div>
      <section id="ghDevice"><p>自动复制设备码并打开 GitHub 官网。在第一个格子粘贴短码，确认授权后切回小Git书。</p>
      <small>请求 public_repo（含公开仓库写权限）和 read:discussion。请核对应用及账号，勿向他人提供设备码。</small>
      <div id="ghCode" hidden><b></b><span id="ghTime"></span><div class="row wrap"><button id="ghCopy" class="pill">复制短码</button><button id="ghVisit" class="pill">打开官网</button><button id="ghRenew" class="pill">换新码</button></div></div>
      <details id="ghOptions"><summary>高级：使用自己的 OAuth 应用</summary><input id="ghClient" placeholder="选填 Client ID，留空使用内置应用" autocomplete="off" autocapitalize="off" spellcheck="false"><small>自定义应用需启用 Device Flow，不要填 Client Secret。</small></details></section>`:''}
      <section id="ghPat" ${device?'hidden':''}><p>仅在此处填 GitHub 访问令牌，勿填账号密码或 AI 密钥。按需授予最小权限：账号 Starring 读写、公开仓库 Issues 读写、Discussions 读取。细粒度令牌对他人仓库的操作可能受限。</p>
      <a href="https://github.com/settings/tokens?type=beta" target="_blank" rel="noopener noreferrer">在 GitHub 创建个人令牌 ↗</a>
      <input type="password" id="ghToken" placeholder="GitHub 访问令牌" autocomplete="off"></section>
      ${device?'<label><input id="ghKeep" type="checkbox"> 在 Android 密钥库保护下保存</label>':'<small>网页仅在本次页面使用，刷新后需要重连。</small>'}
      <button class="primary" id="ghConnect">${device?'一键登录 GitHub':'连接账号'}</button>`}<p role="status" id="ghMsg"></p></div>`;
    modal.showModal();
    if(window.xgitDesktop&&$('#ghKeep')){
      const label=$('#ghKeep').parentElement;label.style.display='none';
      label.insertAdjacentHTML('afterend','<small>Windows 仅在本次运行中保持登录，退出程序后请重新连接。</small>');
    }
    $('#ghDismiss').onclick=cancel;
    if(profile&&!gist){
      $('#ghName').textContent='@'+profile.login;
      $('#ghLogout').onclick=async()=>{try{await clear(); dismiss();window.xgitReader?.accountChanged();}catch(e){status(e.message);}};
    }else{
      if(gist){
        $('.gh-top strong').textContent='授权加密同步';
        $('#ghDevice small').textContent='额外请求 gist（允许读写账号下的所有 Gist）。小Git书只读写本账号专用的加密同步文件，另保留 public_repo 和 read:discussion 权限。请确认官网账号，勿分享短码。';
        $('#ghKeep').checked=!!profile?.saved;$('#ghConnect').textContent='前往 GitHub 授权';
        $('#usePat').hidden=true;$('#useDevice').hidden=true;
      }
      if(device) for(const choice of ['usePat','useDevice']) $('#'+choice).onclick=()=>{
        abort();invoke('cancel').catch(()=>{});const pat=choice==='usePat';
        $('#ghDevice').hidden=pat;$('#ghPat').hidden=!pat;$('#ghCode').hidden=true;
        $('#ghCode b').textContent='';$('#ghKeep').disabled=false;$('#ghClient').disabled=false;
        $('#ghToken').value='';$('#ghConnect').hidden=false;$('#ghConnect').textContent=pat?'连接账号':'一键登录 GitHub';$('#ghConnect').disabled=false;status('');
      };
      $('#ghConnect').onclick=()=>login($('#ghPat').hidden);
      if(device&&quick===true){$('#ghKeep').checked=!!save;login(true);}
    }
  }
  function cancel(){ if((!profile||modal.dataset.gist==='yes')&&native())invoke('cancel').catch(()=>{}); dismiss(); }
  modal.onclick=e=>{e.stopPropagation();if(e.target===modal)cancel();};
  modal.oncancel=e=>{e.preventDefault();cancel();};
  async function clear(){ abort();session='';if(native())await invoke('logout');setProfile(null); }
  async function init(){
    if(started)return;started=true;
    if(native())try{setProfile(await invoke('current'));}catch{setProfile(null);}
  }
  window.xgitAccount=Object.freeze({user:()=>profile,request,open,syncLogin:()=>open(false,false,true),clear,init,back(){if(!modal.open)return false;cancel();return true;}});
})();
