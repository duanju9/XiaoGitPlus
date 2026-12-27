// The assistant is a local router, not an autonomous actor. Only public card
// summaries and per-project flags enter its index; never conversation or notes.
(() => {
  'use strict';
  const lower=s=>s.normalize('NFKC').toLowerCase();
  const valid=id=>typeof id==='string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(id);
  const states={later:'待试用',trying:'试用中',using:'在用',parked:'已搁置'};
  const sensitive=/\b(?:gh[oprsu]_\w+|github_pat_\w+|sk-[\w-]{8,}|password|api[ _-]?key|secret|token|bearer|authorization)\b|密钥|口令|密码|[\p{Cc}\p{Cf}]/iu;
  const words=new Map(Object.entries({翻译:'translation',安卓:'android',音乐:'music',视频:'video',音频:'audio',图片:'image',本机:'local',离线:'offline',笔记:'notes',语音识别:'speech recognition',大模型:'llm',知识库:'knowledge base',数据库:'database',人工智能:'ai',文档:'docs',阅读:'reader'}));
  const el=(tag,cls,...children)=>{const node=document.createElement(tag);node.className=cls;node.append(...children);return node;};
  const row=(...kids)=>el('div','xg-actions',...kids);
  const muted=text=>el('small','',text);
  const label=text=>el('strong','',text);
  function create({snapshot,search,run,stopped,allowed}) {
    let dialog;
    function close() {
      const old=dialog;dialog=null;
      if(old?.open)old.close();
      old?.remove();
    }
    function open() {
      if(stopped())return;
      close();
      const view=dialog=el('dialog','xg2');view.id='xgit-assistant';
      view.setAttribute('aria-label','开源助手');
      const data=snapshot(), known=new Map(), selected=new Map();
      const focused=()=>dialog===view && view.open && view.isConnected && !stopped();
      const get=id=>{
        if(!valid(id) || !allowed(id))return;
        const key=lower(id);
        if(!known.has(key))known.set(key,{id,notes:0});
        return known.get(key);
      };
      for(const card of data.cards){const p=get(card.id);if(p)p.card=card;}
      for(const id of data.saved){const p=get(id);if(p)p.saved=true;}
      for(const id of data.reports){const p=get(id);if(p)p.study=true;}
      for(const {id,status} of data.trials){const p=get(id);if(p)p.trial=status;}
      for(const id of data.notes){const p=get(id);if(p)p.notes++;}
      for(const {repo,unread} of data.subs){const p=get(repo);if(p){p.tracked=true;p.unread=unread;}}
      function button(text,action,fn,primary=false){
        const b=el('button',primary?'primary':'',text);b.type='button';b.dataset.assist=action;
        b.onclick=()=>{if(focused()&&view.contains(b))fn();};return b;
      }
      function go(kind,value){if(!focused())return;close();run(kind,value);}
      const link=(text,kind,value,primary)=>button(text,kind,()=>go(kind,value),primary);
      const input=el('input','');input.type='search';input.placeholder='需求或仓库链接';
      input.maxLength=210;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','本机找项目');
      const body=el('div','xg-body'), result=el('div',''), basket=el('div',''), status=el('div','');
      status.setAttribute('role','status');
      const reset=button('概览','home',()=>{input.value='';home();});
      view.append(el('div','xg-head',label('开源助手'),row(reset,button('关闭','close',close))),body);
      const form=el('div','xga-find',input,button('查找','find',lookup,true));
      form.setAttribute('role','search');
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();lookup();}};
      input.oninput=()=>{status.textContent='';};
      body.append(form,muted('默认只查本机。查找不调用模型，不会安装或订阅项目。'),basket,status,result);
      for(const type of ['input','submit','click','keydown','wheel','touchstart','touchmove','touchend'])view.addEventListener(type,e=>e.stopPropagation());
      view.onclose=()=>{if(dialog===view)close();};
      document.body.append(view);home();view.showModal();reset.focus({preventScroll:true});
      function clearResult(){result.replaceChildren();body.scrollTop=0;status.textContent='';}
      function compare(){
        basket.replaceChildren();
        if(selected.size){
          const options=row();
          for(const [key,id] of selected)options.append(button(id+' ×','remove',()=>{selected.delete(key);compare();}));
          if(selected.size>1)options.append(link(`进入对比提问 · ${selected.size}`,'compare',[...selected.values()],true));
          basket.append(muted('临时对比 · 退出助手即清空，进入问答后仍需手动发送。'),options);
        }
        for(const b of view.querySelectorAll('[data-assist=pick]')){
          const picked=selected.has(b.dataset.key);
          b.textContent=picked?'取消对比':'+ 对比';b.setAttribute('aria-pressed',String(picked));
          b.disabled=!picked && selected.size>=4;
        }
      }
      function pick(p){
        const key=lower(p.id);
        const b=button('+ 对比','pick',()=>{
          if(selected.has(key))selected.delete(key);else if(selected.size<4)selected.set(key,p.id);
          compare();
        });b.dataset.key=key;return b;
      }
      function flags(p){return [p.saved&&'已收藏',p.study&&'有研究卡',states[p.trial],p.tracked&&(p.unread?`${p.unread} 条未读`:'已订阅'),p.notes&&`${p.notes} 篇笔记`].filter(Boolean).join(' · ');}
      function card(p,why){
        const box=el('div','xg-card',muted(why),label(p.id));
        if(p.card?.desc)box.append(el('div','xga-desc',p.card.desc));
        if(flags(p))box.append(muted(flags(p)));
        box.append(row(button('查看下一步','project',()=>project(p)),pick(p)));return box;
      }
      function project(p){
        clearResult();
        const id=p.id, meta=el('div','xg-card',label(id));
        if(p.card?.desc)meta.append(el('p','',p.card.desc));
        meta.append(muted(flags(p)||'暂无本机记录'),row(link('阅读仓库 ↗','read',id),pick(p)));
        if(p.card)meta.lastChild.prepend(link('项目详情','detail',id));
        if(input.value)result.append(button('‹ 查找结果','back',lookup));
        result.append(meta);
        const next=p.unread?'brief':p.trial==='trying'||p.trial==='later'?'trial':p.trial==='using'&&!p.tracked?'subscribe':
          !p.study&&!p.trial?'study':p.study&&!p.trial?'trial':'notes';
        const steps=[['study',p.study?'查看研究卡':'项目研究','查用途、部署、维护与许可。AI 分析另行确认。'],
          ['trial',p.trial?'继续试用':'试用计划','核对平台和环境，记录结果，不执行脚本。'],
          p.tracked?['brief','打开订阅周报','查看本机更新记录与版本差异。']:['subscribe','准备订阅','仅预填仓库名，点订阅才会查询正式版。'],
          ['notes','项目知识库','检索已有材料或记录试用心得。']];
        const actions=el('div','xga-steps');
        for(const [kind,name,why] of steps)actions.append(el('div','',link(name,kind,id,kind===next),muted(why)));
        result.append(label('建议下一步 · '+steps.find(s=>s[0]===next)[1]),actions,
          row(link('去提问（手动发送）','ask',id)),muted('离开助手后，再从发现或收藏进入即可查看最新进度。'));
        compare();
      }
      function home(){
        clearResult();
        const backlog=data.trials.filter(t=>['later','trying'].includes(t.status)).map(t=>get(t.id)).filter(Boolean);
        const unread=data.subs.reduce((n,s)=>n+s.unread,0);
        const stats=el('div','xga-stats',link(`待跟进 ${backlog.length}`,'trials'),link(`未读 ${unread}`,'inbox'),link(`笔记 ${data.notes.length}`,'notes'));
        result.append(stats);
        const pending=el('div','xga-next');
        if(unread)pending.append(link('本周有哪些更新？','brief'));
        for(const p of backlog.slice(0,3))pending.append(button(`${states[p.trial]} · ${p.id}`,'resume',()=>project(p)));
        const unfinished=data.reports.map(get).find(p=>p&&!p.trial);
        if(unfinished)pending.append(button(`看过研究卡 · ${unfinished.id}`,'resume',()=>project(unfinished)));
        if(pending.childElementCount)result.append(label('接着做'),pending);
        const shortcuts=row(link('研究记录','reports'),link('订阅周报','brief'),link('离线阅读','shelf'));
        result.append(shortcuts,label('从这里开始'));
        const seeds=[...new Set([...data.saved.slice(0,2),...data.daily].map(get).filter(Boolean))].slice(0,4);
        for(const p of seeds)result.append(card(p,p.saved?'来自你的收藏':'来自今日精选'));
        if(!seeds.length)result.append(el('p','muted','输入需求或公开仓库名，例如“安卓翻译工具”或 owner/repo。'));
        compare();
      }
      function lookup(){
        clearResult();const text=input.value.trim();if(!text)return home();
        if(sensitive.test(text)){status.textContent='请勿输入密钥、口令或其他敏感内容。';return;}
        const url=/^https:\/\/github\.com\//i.test(text);
        const id=url?text.replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/i,''):text;
        if(valid(id)){
          const p=get(id);if(!p){status.textContent='无法打开该仓库，请检查名称或屏蔽设置。';return;}
          // Direct input is not a search results page.
          input.value='';project(p);return;
        }
        if(url||/[:/\\@]/.test(text)){status.textContent='请使用 owner/repo 或不含参数的 GitHub 公开仓库主页。';return;}
        if(text.length>120){status.textContent='搜索需求请控制在 120 字以内。';return;}
        const {terms,rank}=search(text), hits=[];
        for(const p of known.values()){
          const c=p.card;
          const summary=lower([p.id,c?.desc,c?.title,c?.lang,c?.topics,flags(p)].filter(Boolean).join(' '));
          const score=rank(summary,false);if(score)hits.push({score,p});
        }
        hits.sort((a,b)=>b.score-a.score || Number(!!b.p.saved)-Number(!!a.p.saved));
        const query=[...new Set(terms.map(t=>words.get(t)||t))].join(' ')||text;
        status.textContent=`本机匹配 ${hits.length} 个项目 · 关键词与常用别名`;
        const remote=el('details','xg-card',el('summary','','到 GitHub 搜索更多'),muted('只在确认后将下面的公开搜索词发送到 GitHub。'));
        const field=el('input','');field.type='text';field.maxLength=120;field.value=query.slice(0,120);field.setAttribute('aria-label','联网搜索词');
        const error=el('small','');remote.append(field,row(button('确认联网搜索','remote',()=>{
          const q=field.value.trim();if(!q||sensitive.test(q)||/[:/\\@]/.test(q))return void(error.textContent='请使用普通公开关键词。');
          go('search',q);
        })),error);
        result.append(row(link('在知识库中找','library',text)),remote);
        let offset=0;
        function more(){
          for(const {p} of hits.slice(offset,offset+8))result.append(card(p,p.card?'项目资料或状态匹配':'仓库名或状态匹配'));
          offset+=8;
          if(offset<hits.length){const b=button('更多匹配','more',()=>{b.remove();more();});result.append(b);}
          compare();
        }
        more();
      }
    }
    return {open,close};
  }
  window.xgitAssistant=Object.freeze({create});
})();
