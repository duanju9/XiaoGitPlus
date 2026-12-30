// A short-lived comparison, separate from favorites, picks and chat history.
// Search only sees the confirmed public term. The angle is never a search query.
(() => {
  'use strict';
  const modes={column:'仓库拆解',compare:'技术横评',skill:'Skill 拆解'};
  const key=id=>id.toLowerCase();
  const same=(a,b)=>key(a)===key(b);
  const epoch=()=>window.xgitAccount?.epoch?.();
  const sensitive=s=>window.xgitFinder.sensitive(s)||/\b(?:token|password|bearer|authorization|secret|api[ _-]?key)\b|口令|密钥|密码|验证码|[\p{Cc}\p{Cf}]/iu.test(s);
  const conflict=(a,b)=>a?.repoId && b?.repoId && a.repoId!==b.repoId;
  const duplicate=(a,b)=>same(a.id,b.id)||!!(a.repoId && a.repoId===b.repoId);
  const el=(tag,cls,...content)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    node.append(...content);return node;
  };
  const note=text=>el('small','',text), line=(...parts)=>el('div','xcr-line',...parts);
  const label=id=>{const b=el('bdi','xcr-id',id);b.dir='ltr';return b;};
  function field(name,placeholder,size,value=''){
    const input=el('input');input.type='text';input.autocomplete='off';input.spellcheck=false;
    input.autocapitalize='off';input.setAttribute('aria-label',name);input.placeholder=placeholder;
    input.maxLength=size;input.value=value;return input;
  }
  function enter(input,run){
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();run();}};
  }
  // Model text is untrusted even when it cites a real repository. Preserve
  // headings, tables and [n] in the Markdown file; disable HTML, images,
  // links and reference definitions. Append links only from actual sources.
  function article(ids,sources,answer){
    const body=answer.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\p{Cf}]/gu,'')
      .replaceAll('<','&lt;').replaceAll('](',']&#40;').replaceAll(']:',']&#58;');
    return `# ${ids[0]} · 创作草稿\n\n> AI 生成，未经实测。引用编号对应本次取材顺序；请核对每条结论再发布。\n\n${body}\n\n`+
      window.xgitColumn.sources(ids.map((id,i)=>({id,source:sources[i]})));
  }
  function create(opts){
    let active=null;
    const visible=x=>!!x && opts.check(x) && !conflict(x,opts.known(x.id)) && !sensitive(x.id);
    function close(){
      const s=active;if(!s)return;
      active=null;s.ctrl?.abort();
      if(s.view.open)s.view.close();s.view.remove();
    }
    function session(){
      close();
      const view=el('dialog','xg2'), heading=el('strong'), head=el('div','xg-head'),
        body=el('div','xg-body'), foot=el('div','xcr-foot'), message=el('div','xcr-message'), actions=line();
      view.id='xgit-creator';heading.id='creatorHeading';view.setAttribute('aria-labelledby',heading.id);
      message.setAttribute('role','status');foot.append(message,actions);
      const s=active={view,epoch:epoch(),ctrl:null};
      const live=()=>active===s && view.open && !opts.stopped() && s.epoch===epoch();
      const say=text=>{if(live())message.textContent=text;};
      function button(action,name,run,cls=''){
        const b=el('button',cls,name);b.type='button';b.dataset.xcr=action;
        b.onclick=()=>{if(live() && view.contains(b) && (!s.ctrl || ['stop','close'].includes(action)))run();};
        return b;
      }
      const cancel=button('close','关闭',close);
      const stop=button('stop','停止',()=>{
        const controller=s.ctrl;s.ctrl=null;controller?.abort();busy(false);say('已停止，未采用迟到的资料。');
      });
      stop.hidden=true;
      function busy(value){
        view.setAttribute('aria-busy',String(value));stop.hidden=!value;
        for(const n of view.querySelectorAll('.xg-body button,.xg-body input,.xcr-foot button')){
          if(value && !n.disabled){n.disabled=true;n.dataset.pending='';}
          if(!value && n.hasAttribute('data-pending')){n.disabled=false;delete n.dataset.pending;}
        }
      }
      function page(title,previous){
        heading.textContent=title;head.replaceChildren();
        if(previous)head.append(button('back','‹ 返回',previous,'xcr-back'));
        head.append(heading,stop,cancel);s.back=previous;
        body.replaceChildren();actions.replaceChildren();message.textContent='';body.scrollTop=0;
        heading.tabIndex=-1;heading.focus({preventScroll:true});
      }
      async function work(title,task,done){
        if(s.ctrl||!live())return;
        const ctl=s.ctrl=new AbortController(),current=()=>s.ctrl===ctl && live() && !ctl.signal.aborted;
        say(title);busy(true);
        try{
          const result=await task({signal:ctl.signal,epoch:s.epoch,allowed:id=>current()&&opts.allowed(id)},current);
          if(current()){busy(false);done(result);}
        }catch(e){
          if(current()){
            const code=e?.status||Number(String(e?.message).match(/\b(401|403|429)\b/)?.[1]);
            say(code===401?'请到管理账号检查登录。':code===429?'GitHub 达到请求限额，请稍后再试。':
              code===403?'GitHub 暂时拒绝读取，请检查权限或稍后重试。':code===409?'仓库或账号发生变化，请重新打开。':
              code===404?'找不到公开仓库，请核对完整名称。':'本次未完成，原选择保留。请检查网络或换个关键词。');
          }
        }finally{if(current()){s.ctrl=null;busy(false);}}
      }
      view.addEventListener('cancel',e=>{
        e.preventDefault();if(s.ctrl)stop.click();else if(s.back)s.back();else close();
      });
      view.onclose=()=>{if(active===s)close();};
      for(const event of ['click','input','keydown','submit','wheel','touchstart','touchend'])view.addEventListener(event,e=>e.stopPropagation());
      view.append(head,body,foot);document.body.append(view);view.showModal();
      function preview(id,text,previous,ask){
        page(ask?'素材初稿':'回答与出处',previous);
        const box=el('section','xcr-preview');box.id='creatorDraft';
        box.innerHTML=window.xgitMarkdown(text,{images:false,allowedLinks:new Set()});
        const raw=el('textarea');raw.readOnly=true;raw.spellcheck=false;raw.rows=8;raw.value=text;raw.setAttribute('aria-label','Markdown 原文');
        const details=el('details','xcr-raw',el('summary','','查看 Markdown 原文'),raw);
        body.append(note('复制和保存均含出处，为明文。请核实原文、试用结果和转载许可。'),box,details);
        actions.append(button('copy','复制',async()=>{
          try{await navigator.clipboard.writeText(text);say('已复制 Markdown 和出处。');}
          catch{if(live()&&raw.isConnected){details.open=true;raw.focus();raw.select();say('已选中原文，请长按复制。');}}
        }));
        if(opts.note)actions.append(button('note','存笔记',()=>{
          if(text.length>20000)return say('超过 20,000 字符，请复制后精简或导出完整 Markdown。');
          opts.note(id,(id+' · 创作草稿').slice(0,96),text);
        }));
        if(opts.saveFile){
          const save=button('export','导出 MD',async()=>{
            save.disabled=true;say('请在系统窗口选择保存位置。');
            try{const status=await opts.saveFile('XiaoGit-creator-'+Date.now()+'.md',text);if(save.isConnected)say(status||'已请求保存');}
            catch{if(save.isConnected)say('未确认保存，可重新选择位置或复制。');}
            finally{save.disabled=false;}
          });actions.append(save);
        }
        if(ask)actions.append(button('ask','AI 写稿 ›',ask,'primary'));
      }
      return {page,body,actions,button,say,work,preview,live};
    }
    function open(ids,sources=[]){
      if(opts.stopped() || !ids?.length || ids.length>4 || opts.busy())return;
      const rows=[],available=new Map();
      const get=id=>available.get(key(id))||opts.known(id)||{id};
      for(const [i,id] of ids.entries()){
        const x=get(id);if(!visible(x) || rows.some(y=>duplicate(x,y)))return opts.toast('请核对项目名称、重复项或屏蔽设置。');
        const source=sources[i];
        rows.push({...x,source:source?.id&&same(id,source.id)&&!conflict(x,source)?source:undefined});
      }
      const {page,body,actions,say,button,work,preview,live}=session();
      const rel=window.xgitRelations,column=window.xgitColumn,main=rows[0];
      let remote=[],focus='',searchText,angle='',mode='',at=0;
      let skillPath=main.source?.files?.find(f=>/(^|\/)SKILL\.md$/.test(f.path))?.path||'';
      const valid=()=>live() && rows.every(visible);
      const isTerm=q=>/^(?:topic:[a-z0-9][a-z0-9-]{1,49}|[\p{L}\d][\p{L}\d ._+#-]{1,75})$/u.test(q) &&
        !sensitive(q) && !opts.blocked(q) && !opts.localOnly(q);
      function toggle(x,reason){
        if(!visible(x))return say('项目状态有变化，无法加入。');
        const i=rows.findIndex(r=>duplicate(r,x));
        if(i===0)return say('主仓库已选，不需要重复加入。');
        if(i>0)rows.splice(i,1);
        else if(rows.length===4)return say('已选满 4 个项目，先移除一个对照。');
        else rows.push({...x,reason});
        find(body.scrollTop);
      }
      const sourceLine=()=>el('div','xcr-subject',el('span','xcr-kind','主仓'),label(main.id));
      const filters=()=>({describe:opts.lens?.describe,proof:opts.lens?.proof(main.id,main),allowed:opts.allowed});
      function find(y=0){
        page('找同类 · 写稿');
        const suggested=rel.suggest(main).filter(p=>isTerm(p.query));
        if(searchText==null)searchText=suggested[0]?.query||'';
        const base=el('section','xcr-topic',sourceLine());
        if(main.desc)base.append(el('div','xcr-desc',main.desc));
        if(!main.desc || !suggested.length)base.append(button('lookup','从 GitHub 补简介',()=>{
          work('正在核对主仓的公开资料…',ctx=>window.xgitFinder.lookup(main.id,main.repoId,ctx),x=>{
            if(!visible(x)||conflict(x,main))return say('主仓资料不符，未更新。');
            Object.assign(main,x);if(!searchText)searchText=undefined;find();say('已核对主仓简介，尚未联网搜同类。');
          });
        }));
        const input=field('公开用途关键词','如 pdf to markdown',76,searchText);
        input.oninput=()=>{searchText=input.value;};
        function search(){
          const q=searchText.trim();
          if(!isTerm(q))return say('请只填公开用途词或 topic:标签，不含网址、本机别名、密钥或其他搜索指令。');
          work('正在 GitHub 搜索同类…',ctx=>opts.api('/search?page=1&sort=best&q='+encodeURIComponent(q),ctx),hits=>{
            if(!isTerm(q) || !valid() || !Array.isArray(hits))return say('查询条件或可见范围有变，未使用本次结果。');
            focus=q;remote=[];available.clear();
            for(const x of hits.slice(0,24)){
              if(!visible(x)||x.fork||x.archived||duplicate(main,x)||remote.some(y=>duplicate(x,y)))continue;
              if(rows.some(y=>same(x.id,y.id)&&conflict(x,y)))continue;
              remote.push(x);available.set(key(x.id),x);
            }
            find();say(remote.length?`本次有 ${remote.length} 个 GitHub 结果可供核对，未自动勾选。`:'本次没有可用的新结果，可换个用途词。');
          });
        }
        enter(input,search);
        const chips=line();
        for(const p of suggested){
          if(p.query===searchText)continue;
          const chip=button('term',p.query,()=>{input.value=searchText=p.query;say(p.why+'。尚未发送。');},'xcr-chip');
          chip.title=p.why;chips.append(chip);
        }
        base.append(el('div','xcr-search',input,button('search','搜 GitHub',search,'primary')));
        if(chips.childNodes.length)base.append(chips);
        base.append(note('先在本机找。点搜索才把框内词发给 GitHub。'));
        const manual=field('手动添加对照仓库','owner/repo 或仓库主页',220);
        const add=()=>{
          const value=manual.value.trim(),parsed=window.xgitFinder.parse(value);
          if(parsed.kind!=='repo'||parsed.type||sensitive(value)||!/^((?:https:\/\/)?(?:www\.)?github\.com\/)?[\w-]+\/[\w.-]+\/?$/i.test(value))return say('请用 owner/repo 或仓库主页，默认按主分支取材。');
          const id=opts.parseRepo(value);
          if(!id || !visible(get(id)))return say('仓库不可用，请检查屏蔽设置。');
          if(rows.some(x=>duplicate(get(id),x)))return say('该项目已在本次选题中。');
          toggle(get(id),'手动指定 · 是否同类需核实');
        };
        enter(manual,add);
        body.append(base,el('details','xcr-manual',el('summary','','＋ 直接指定对照仓库'),el('div','xcr-search',manual,button('add','加入',add))));
        const selected=line();
        for(const row of rows.slice(1))selected.append(button('remove',row.id+' ×',()=>toggle(row),'xcr-chip'));
        if(selected.childNodes.length)body.append(selected);
        const local=opts.projects().filter(x=>visible(x)&&!available.has(key(x.id)));
        const ranked=rel.peers(main,{...filters(),projects:[...remote,...local],focus});
        const shown=[main];
        function item(x,reason,badge){
          if(!visible(x)||shown.some(y=>duplicate(y,x))||x.fork||x.archived)return;
          shown.push(x);
          const pick=rows.some(r=>duplicate(r,x));
          const b=button('pick',pick?'已选':'＋ 对照',()=>toggle(x,reason));
          b.setAttribute('aria-pressed',String(pick));b.setAttribute('aria-label',(pick?'移除 ':'加入对照 ')+x.id);
          const block=el('section','xcr-peer',el('div','xcr-pair',label(x.id),b));
          block.dataset.repo=x.id;
          block.append(el('div','xcr-reason',badge+' · '+reason));
          if(x.desc)block.append(el('div','xcr-desc',x.desc));
          return block;
        }
        const list=el('div','xcr-list');
        for(const r of ranked){
          const x=get(r.id), row=item(x,r.reason,(available.has(key(r.id))?'GitHub · ':'')+r.kind+' · '+r.level);
          if(row)list.append(row);
        }
        body.append(el('h3','',`相似线索 · ${list.childNodes.length}`),note('相似不一定能替代。选 1–3 个做对照，也能只讲主仓。'),list);
        if(!list.childNodes.length)list.append(el('p','xcr-empty','暂时没有足够线索。试搜具体用途，或直接指定对照。'));
        if(remote.length){
          const rest=el('details','xcr-manual');
          for(const x of remote){const row=item(x,'搜索命中，未确认能解决同一任务','待核对');if(row)rest.append(row);}
          if(rest.childNodes.length){rest.prepend(el('summary','',`其他 GitHub 命中 · ${rest.childNodes.length}`));body.append(rest);}
        }
        actions.append(note(`主仓 + ${rows.length-1} / 3 个对照`),button('next',rows.length>1?'对比与写稿 ›':'单仓写稿 ›',()=>{
          at=body.scrollTop;if(!mode)mode=rows.length>1?'compare':'column';compose();
        },'primary'));
        body.scrollTop=y;
      }
      const path=()=>mode==='skill'?skillPath.trim():'';
      const checkInputs=()=>{
        if(!valid()){say('仓库发生变化，请重新选择。');return false;}
        if(mode==='compare' && rows.length<2){say('横评至少需要两个仓库，请返回添加对照或改选「仓库拆解」。');return false;}
        if(angle && (sensitive(angle)||opts.blocked(angle)||opts.localOnly(angle))){say('角度请只写可公开内容，不含本机别名或敏感信息。');return false;}
        if(path() && (!/(^|\/)SKILL\.md$/.test(path()) || !window.xgitResearch.selectable(path()) || opts.blocked(path()) || sensitive(path()))){
          say('请填写主仓内的公开路径，结尾是 SKILL.md，不要填网址。');return false;
        }
        return true;
      };
      function collect(deep){
        if(!checkInputs())return;
        work('正在核对公开仓库与取材…',async(ctx,current)=>{
          const next=[];
          for(const x of rows){
            if(!current())break;
            say(`正在取材 ${next.length+1}/${rows.length} · ${x.id}`);
            const card=await window.xgitFinder.lookup(x.id,x.repoId,ctx);
            if(!current())break;
            if(!visible(card) || conflict(x,card) || next.some(r=>duplicate(card,r)))throw Error();
            const source=await window.xgitResearch.load(x.id,{signal:ctx.signal,anonymous:true,refresh:true,info:card,
              question:deep?'技术路线、入口、实现、架构与源码、部署、依赖关系':'用途、输入输出、部署和限制',deep,
              selected:deep && x===main && path()?[path()]:[]});
            if(!current())break;
            if([401,403,409,429].includes(source.status))throw Object.assign(Error(),{status:source.status});
            if(!source.id || !same(source.id,x.id))throw Error();
            next.push({...card,id:x.id,source:{...source,repoId:card.repoId},deep});
          }
          return next;
        },next=>{
          if(!valid()||next.length!==rows.length||!next.every(visible))return say('项目范围有变化，未替换原资料。');
          next.forEach((x,i)=>Object.assign(rows[i],x));compose();
          const n=next.filter(x=>x.source.readme||x.source.files.length).length;
          say(`读到 ${n}/${rows.length} 个项目的正文。${n<rows.length?'缺失处会标明，不猜实现。':''}未调用模型。`);
        });
      }
      function compose(){
        page('对比与写稿',()=>find(at));
        const tabs=line();tabs.className+=' xcr-tabs';
        for(const [k,text] of Object.entries(modes)){
          const b=button(k,text,()=>{mode=k;compose();});b.setAttribute('aria-pressed',String(mode===k));tabs.append(b);
        }
        body.append(tabs,el('h3','',mode==='column'?'一天吃透一个 GitHub 仓库':mode==='skill'?'一天吃透一个 Skill':'同一任务，不同技术路线'));
        const input=field('选题角度','选填：如扫描件转表格，哪一步会漏行？',96,angle);
        input.oninput=()=>{angle=input.value;};
        body.append(input,note('角度不用于联网搜索。仅在你发送问题时交给模型。'));
        if(mode==='skill'){
          const file=field('主仓 Skill 路径','如 skills/summarize/SKILL.md',200,skillPath);
          file.oninput=()=>{skillPath=file.value;};
          body.append(el('label','','主仓内的 Skill 路径（可选）',file),note('深度取材才读这个文件，不运行。未指定时只分析仓库层面的线索。'));
        }
        const evidence=el('div','xcr-sources');
        for(const [i,x] of rows.entries()){
          const s=x.source, paths=s?.files||[];
          const state=[s?.readme && 'README',paths.length && `${paths.length} 个文件`].filter(Boolean).join(' + ') || (x.desc?'仅简介':'暂无正文');
          const entry=el('div','',el('div','xcr-source',el('span','xcr-kind',i?'对照 '+i:'主仓'),label(x.id)),note(state+(x.lang?' · '+x.lang:'')+(x.fork?' · Fork':'')+(x.archived?' · 已归档':'')));
          if(s){
            const more=el('details','',el('summary','','查看取材与缺口'));
            if(s.readme)more.append(note(s.readmePath||'README'),el('pre','',s.readme));
            for(const f of paths)more.append(note(f.path),el('pre','',f.text));
            for(const problem of s.issues||[])more.append(note(problem));
            entry.append(more);
          }
          evidence.append(entry);
        }
        body.append(evidence,line(button('readme','取 README',()=>collect(false)),button('deep','深度取材',()=>collect(true))),
          note('可选：联网核对默认分支。深度还查目录、清单、文档与源码片段，可能消耗较多 GitHub 额度。重新取材会替换已读摘录。'),
          el('p','xcr-hint','整理素材只用现有资料，可直接导出。AI 写稿会先预填问题，需自行发送，可能计费。'));
        if(path()&&!main.source?.files?.some(f=>f.path===path()))body.append(note('指定的 Skill 正文尚未读到，不能据此介绍具体技能。'));
        actions.append(button('draft','整理素材',draft,'primary'),button('ask','AI 写稿 ›',ask));
      }
      function draft(){
        if(!checkInputs())return;
        if(path() && !main.source?.files?.some(f=>f.path===path()))return say('未读到指定的 Skill，请先深度取材或清空路径。');
        preview(main.id,column.brief(rows,{mode,angle:angle.trim(),skillPath:path()}),compose,ask);
      }
      function ask(){
        if(!checkInputs())return;
        const prompt=column.prompt(mode,angle.trim());
        const go=()=>{
          if(!valid()||opts.busy())return say('问答仍在处理或账号已变化，请稍后重试。');
          close();opts.prepare(rows,prompt,path(),mode==='compare'||rows.some(x=>x.deep));
        };
        if(!opts.hasDraft())return go();
        page('新建创作问答',compose);
        body.append(el('p','','已有未清空的问答、问题或选定文件。新建会替换本次问答，不会删除已保存的笔记。请先保存需要的内容。'),note('也可只复制下面的问题，回到原问答使用。'));
        const text=el('textarea');text.rows=10;text.readOnly=true;text.value=prompt;text.setAttribute('aria-label','创作问题');body.append(text);
        actions.append(button('replace','替换并预填，不发送',go,'primary'));
      }
      if(sources.length||rows.length>1){mode=rows.length>1?'compare':'column';compose();}else find();
    }
    return {open,close,preview(id,markdown){if(!opts.stopped()&&opts.allowed(id))session().preview(id,markdown);}};
  }
  window.xgitCreator=Object.freeze({create,article});
})();
