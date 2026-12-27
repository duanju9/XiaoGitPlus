// Also loaded into the isolated, read-only GitHub view. No network, credentials,
// storage or bridge here: only the host can collect a batch and supply plain text.
(() => {
  'use strict';
  if (Object.prototype.hasOwnProperty.call(window,'xgitImmersive') && window.xgitImmersive?.pull instanceof Function) return;
  const blocks='p,h1,h2,h3,h4,h5,h6,li,th,td,summary,dt,dd';
  const excluded='pre,code,kbd,samp,script,style,svg,textarea,form,input,select,button,[contenteditable],.notranslate,[translate=no],[aria-hidden=true],.highlight,.xbi-zh,.xbi-en';
  const terms=new Map(Object.entries({
    'about':'简介','overview':'概览','description':'说明','introduction':'简介','features':'功能特点',
    'installation':'安装','install':'安装','quick start':'快速开始','quickstart':'快速开始','getting started':'入门指南',
    'documentation':'文档','usage':'使用方法','configuration':'配置','development':'开发','architecture':'架构',
    'requirements':'环境要求','prerequisites':'准备工作','dependencies':'依赖项','building':'构建','examples':'示例',
    'contributing':'参与贡献','contributors':'贡献者','license':'许可证','changelog':'更新日志','troubleshooting':'故障排查',
    'support':'支持','table of contents':'目录','security':'安全','community':'社区','testing':'测试','downloads':'下载',
    'bug fixes':'问题修复','breaking changes':'不兼容变更','important':'重要','note':'注意','warning':'警告','faq':'常见问题'
  }));
  const css=document.createElement('style');
  css.textContent=`.xbi-zh{display:block!important;white-space:normal;word-break:normal;overflow-wrap:anywhere;line-height:1.72;letter-spacing:normal;text-transform:none;font-style:normal}
    [data-xbi=both] .xbi-zh{margin:.36em 0 .55em;padding:0 .15em 0 .68em;border-inline-start:3px solid #d4295355;color:inherit}
    [data-xbi=both] .xbi-en{opacity:.8}
    [data-xbi=zh] .xbi-en,[data-xbi=original] .xbi-zh,[data-xbi=both] .xbi-links{display:none!important}
    .xbi-links{display:block;font-size:.83em;font-weight:400;line-height:1.7}
    .xbi-links a{margin-inline-end:.8em;text-decoration:underline}
    .xbi-zh code{white-space:pre-wrap;overflow-wrap:anywhere}`;
  document.head.append(css);
  const memory=new Map(),done=new WeakSet();
  let root, remote=false, active=[], failed=false, mode='original';
  function choose(value){
    mode=['both','zh'].includes(value)?value:'original';
    if(!root)return;
    const anchor=[...root.querySelectorAll('.xbi-zh')].find(n=>{const b=n.parentElement.getBoundingClientRect();return b.top>=0&&b.top<innerHeight;})?.parentElement;
    const y=anchor?.getBoundingClientRect().top;
    root.dataset.xbi=mode;
    if(anchor){const dy=anchor.getBoundingClientRect().top-y;if(remote)window.scrollBy(0,dy);else root.scrollTop+=dy;}
  }
  function original(value){remote=true;root=document.documentElement;choose(value);}
  function parts(node){
    // Tight Markdown lists can have a nested list immediately after their text.
    const result=[];
    for(const n of node.childNodes){
      if(n.nodeType===1&&n.matches('ol,ul,table,pre,blockquote,p,div,details,.xbi-zh'))break;
      result.push(n);
    }
    return result;
  }
  function collect(node){
    if(done.has(node)||node.closest(remote?excluded:excluded.replace('button,',''))||node.querySelector('input,button,textarea,select,iframe,video'))return;
    const nodes=parts(node),protectedText=[];
    const protect=(value,code=false)=>'['+(9000+protectedText.push({value,code}))+']';
    function text(n){
      if(n.nodeType===3)return n.data;
      if(n.nodeType!==1)return '';
      if(n.matches('code,kbd,samp'))return ' '+protect(n.textContent,true)+' ';
      if(n.matches(excluded)||n.matches('img,picture,.anchor'))return ' ';
      return n.tagName==='BR'?' ':Array.from(n.childNodes,text).join('');
    }
    let value=nodes.map(text).join('').replace(/\s+/g,' ').trim();
    if(node.matches('h1,h2,h3,h4,h5,h6')&&node.querySelectorAll('a').length>1&&/badge|license|npm version|build status|PRs welcome/i.test(value))return;
    if(!value||value.length>30000||/\p{Script=Han}|[\u3040-\u30ff\uac00-\ud7af]/u.test(value)||!/[a-z]{2}/i.test(value))return;
    if(/^(?:https?:\/\/\S+|[\w.-]+\/[\w.-]+|(?:\$ |# )?(?:npm|pnpm|yarn|pip3?|git|sudo|curl|wget|docker|brew|apt|cargo|npx) .*)$/i.test(value))return;
    const term=terms.get(value.toLowerCase().replace(/[:.]$/,''));
    if(!term&&!/\b[a-z]{2,}\b.*\b[a-z]{2,}\b/i.test(value))return;
    value=value.replace(/https?:\/\/[^\s<>]+|\b(?:React|Flutter|Kubernetes|PyTorch|Node\.js)\b/g,v=>protect(v));
    const chunks=[];
    while(value.length>560){
      const start=value.slice(0,560);let pos=Math.max(start.lastIndexOf('. '),start.lastIndexOf('! '),start.lastIndexOf('? '));
      if(pos<200)pos=start.lastIndexOf(' ');
      if(pos<1)return;
      chunks.push(value.slice(0,pos+1).trim());value=value.slice(pos+1).trim();
    }
    if(value)chunks.push(value);
    return {node,nodes,term,chunks,protectedText};
  }
  function render({node,nodes,protectedText},translated){
    if(!node.isConnected||done.has(node)||!nodes.length||nodes.some(n=>n.parentNode!==node))return;
    done.add(node);
    if(!/[\u3400-\u9fff]/.test(translated))return;
    const en=document.createElement('span'),zh=document.createElement('span');
    en.className='xbi-en';zh.className='xbi-zh';zh.lang='zh-CN';zh.dir='ltr';
    const seen=new Set();
    for(const part of translated.split(/(\[\s*9\d{3}\s*\])/g)){
      if(!/^\[\s*9\d{3}\s*\]$/.test(part)){zh.append(part);continue;}
      const i=Number(part.replace(/\D/g,''))-9001;
      if(i<0||i>=protectedText.length||seen.has(i))return;
      seen.add(i);
      const token=protectedText[i];
      if(token.code){const code=document.createElement('code');code.textContent=token.value;zh.append(code);}
      else zh.append(token.value);
    }
    // Never replace an instruction with an incomplete or corrupted command.
    if(seen.size!==protectedText.length)return;
    const after=nodes[nodes.length-1].nextSibling;
    en.append(...nodes);node.insertBefore(en,after);node.insertBefore(zh,after);
    const links=document.createElement('span');links.className='xbi-links';
    for(const link of en.querySelectorAll('a[href]')){
      if(!link.textContent.trim()||link.closest('.anchor')||!/^https:\/\//i.test(link.href))continue;
      const a=document.createElement('a');a.href=link.href;a.textContent=link.textContent;a.rel='noreferrer noopener';
      if(!remote)a.target='_blank';links.append(a);
    }
    if(links.childElementCount)zh.append(links);
    if(en.querySelector('img,picture'))en.classList.add('xbi-with-image');
  }
  // Keep illustrations visible even when the surrounding paragraph has a translation.
  css.textContent+='[data-xbi=zh] .xbi-en.xbi-with-image{display:inline!important}';
  function candidates(){
    if(!root?.isConnected||mode==='original'||failed||document.hidden)return [];
    const query=remote?`.markdown-body :is(${blocks}),[itemprop="about"],.BorderGrid-cell p.f4,.js-issue-title,[data-testid="issue-title"],.release-header h2,.Box-row h3 a.Link--primary,article.Box-row p`
      :`.xr-copy .xg-md :is(${blocks}),.xr-copy .xr-plain,.xr-summary,.xr-translatable`;
    const visible=[],next=[];
    for(const n of root.querySelectorAll(query)){
      if(done.has(n))continue;
      const b=n.getBoundingClientRect();if(!b.height||!b.width||b.top>innerHeight+460||b.bottom< -100)continue;
      const data=collect(n);if(!data){done.add(n);continue;}
      (b.bottom>0&&b.top<innerHeight?visible:next).push(data);
    }
    return visible.concat(next);
  }
  function pull(){
    if(active.length)return {texts:[]};
    const batch=new Set();
    for(const item of candidates()){
      const {term,chunks}=item;
      if(term||chunks.every(x=>memory.has(x))){render(item,term||chunks.map(x=>memory.get(x)).join(''));continue;}
      for(const chunk of chunks)if(!memory.has(chunk)&&batch.size<6)batch.add(chunk);
    }
    active=[...batch];return {texts:active};
  }
  function accept(values){
    const pending=active;active=[];
    if(!pending.length)return;
    if(!Array.isArray(values)||values.length!==pending.length||values.some(v=>typeof v!=='string'||!v.trim()||v.length>4096)){failed=true;return;}
    for(let i=0;i<pending.length;i++){
      memory.set(pending[i],values[i].trim());
      if(memory.size>480)memory.delete(memory.keys().next().value);
    }
    for(const item of candidates())if(item.chunks.every(x=>memory.has(x)))render(item,item.chunks.map(x=>memory.get(x)).join(''));
  }
  function retry(){failed=false;}
  let reader,watch,observer,timer,running=false;
  function schedule(){clearTimeout(timer);timer=setTimeout(run,65);}
  async function run(){
    if(running||!reader||!root?.isConnected||!root.closest('dialog[open]')||mode==='original')return;
    const {texts}=pull();
    if(!texts.length){reader.status(failed?'error':'idle');return;}
    running=true;reader.status('busy');
    const request=reader;
    try{const result=await request.translate(texts);if(request===reader)accept(result.translations);else active=[];}
    catch{if(request===reader)accept(null);else active=[];}
    finally{running=false;schedule();}
  }
  function mount(container,options){
    watch?.disconnect();observer?.disconnect();clearTimeout(timer);
    root?.removeEventListener('scroll',schedule);root?.removeEventListener('toggle',schedule,true);
    root=container;reader=options;retry();if(!root)return;
    choose(options.mode);
    watch=new MutationObserver(schedule);watch.observe(root,{childList:true,subtree:true});
    if(window.ResizeObserver){observer=new ResizeObserver(schedule);observer.observe(root.firstElementChild);}
    root.addEventListener('scroll',schedule,{passive:true});root.addEventListener('toggle',schedule,true);schedule();
  }
  document.addEventListener('visibilitychange',()=>{if(reader&&!document.hidden)schedule();});
  Object.defineProperty(window,'xgitImmersive',{value:Object.freeze({original,pull,accept,retry,mount,
    change(value){choose(value);retry();schedule();},resume(){retry();schedule();}})});
})();
