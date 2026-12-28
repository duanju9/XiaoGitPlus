(() => {
  const md = window.markdownit({html:false,linkify:false,breaks:true});
  const repoMd = window.markdownit({html:true,linkify:false});
  const safe = (input,base) => {
    try {
      const u = new URL(input,base);
      if (u.protocol==='https:' && !u.username && !u.password) return u;
    } catch {}
  };
  // Use the Markdown parser for references, nested image badges and fenced examples.
  // Never fetch the sites or insert their HTML. A link is evidence of an entry, not of uptime.
  const titles={try:'在线试用',demo:'查看演示',site:'项目主页',docs:'使用文档',install:'安装指南',release:'版本发布',pkg:'依赖包',sample:'示例代码',video:'演示视频'};
  const order=Object.keys(titles);
  function entryType(u,label){
    const host=u.hostname,path=u.pathname.toLowerCase(),name=label.toLowerCase();
    if(/(^|\.)(youtu\.be|youtube\.com|bilibili\.com|vimeo\.com|asciinema\.org|loom\.com)$/.test(host)||/video|视频|录屏/.test(name))return 'video';
    if(/(^|\.)(npmjs\.com|pypi\.org|crates\.io|nuget\.org|pub\.dev|packagist\.org|rubygems\.org|pkg\.go\.dev|mvnrepository\.com)$/.test(host))return 'pkg';
    if(host==='github.com'&&/\/releases(?:\/|$)/.test(path))return 'release';
    if(/安装|部署|快速开始|入门|install|getting[ -]?started|quick[ -]?start|setup|deploy/.test(name)||/\/(install|getting-started|quickstart)([./]|$)/.test(path))return 'install';
    if(/documentation|\bdocs?\b|tutorial|guide|api reference|文档|教程|指南|手册/.test(name)||/^(docs?|wiki)\.|\.readthedocs\.io$/.test(host)||/\/(docs?|wiki)(\/|$)/.test(path))return 'docs';
    if(host==='github.com'||host==='raw.githubusercontent.com')return /demo|example|sample|示例/.test(name+' '+path)?'sample':null;
    if(/\.(?:md|rst|txt)$/.test(path))return 'docs';
    if(/在线(?:使用|试用|体验|运行|玩)|立即(?:使用|体验|试用)|试一试|网页版|体验地址|交互式演示|playground|sandbox|try (?:it|now|online|the )|launch app|open app|web app|interactive demo|live demo/.test(name)||/^(playground|try)\./.test(host)||/\/playground(?:\/|$)/.test(path))return 'try';
    if(/\bdemo\b|演示|体验/.test(name)||/^demo\./.test(host)||/\/demo(?:\/|$)/.test(path))return 'demo';
    if(/website|home ?page|official site|官网|主页|官方网站/.test(name))return 'site';
    if(/example|sample|示例/.test(name))return 'sample';
  }
  function entries(source,repo,path='',homepage='',ref='HEAD'){
    // Versioned readers pass the resolved commit, never an ambiguous slash ref.
    if(typeof repo!=='string'||!(/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo))||
        typeof ref!=='string'||(ref!=='HEAD'&&!/^[a-f\d]{40}$/i.test(ref))||typeof path!=='string'||
        (path&&path.split('/').some(v=>!v||/^\.{1,2}$|[\\?#%\p{Cc}\p{Cs}]/u.test(v))))return [];
    const root=`/${repo}/blob/${ref}/`;
    const found=new Map(),base=`https://github.com${root}${(path||'README.md').split('/').map(encodeURIComponent).join('/')}`;
    function add(raw,label,origin='README'){
      if(!raw||raw.length>350||/^(?:#|\/\/)|[\\\s\p{Cf}]/u.test(raw))return;
      const u=safe(raw,base);
      // The historical Linux port's releases URL in the upstream guide returns 404.
      if(repo.toLowerCase()==='airwindows/airwindows'&&u?.href.replace(/\/$/,'')==='https://github.com/ech2/airwindows-ports/releases')return;
      if(!u||u.port||!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(u.hostname)||
        /(?:^|\.)(localhost|local|internal|appassets\.androidplatform\.net|shields\.io|badgen\.net|githubassets\.com|star-history\.com|trendshift\.io|discord\.gg|discord\.com|t\.me|twitter\.com|x\.com|opencollective\.com|patreon\.com|bit\.ly|t\.co|tinyurl\.com)$/.test(u.hostname)||
        /\.(?:svg|gif|png|jpe?g|webp|zip|gz|apk|exe|dmg|msi|deb|rpm|7z|tar|aab)(?:$|\/)|\/(?:login|oauth|settings|authorize|sponsors?|signup|donate|actions|releases\/(?:latest\/)?download)(?:\/|$)/i.test(u.pathname))return;
      if(!/^https:\/\//i.test(raw)&&!u.pathname.startsWith(root))return;
      if([...u.searchParams.keys()].some(k=>/token|secret|password|auth|key|code|session|redirect|signature|^url$|^next$/i.test(k))||/token|secret|password|api_key/i.test(u.hash))return;
      for(const k of [...u.searchParams.keys()])if(/^utm_|^(?:fbclid|gclid)$/i.test(k))u.searchParams.delete(k);
      const clean=String(label).replace(/[\p{Cf}\p{Cc}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,60);
      const type=entryType(u,clean);
      if(!type||u.href.length>350)return;
      const previous=found.get(u.href);
      if(previous&&order.indexOf(previous.type)<=order.indexOf(type))return;
      found.set(u.href,{type,label:clean||titles[type],url:u.href,origin});
    }
    function html(text){
      for(const match of text.matchAll(/<a\s[^>]{0,700}?\bhref\s*=\s*(["'])([^"']{1,350})\1[^>]{0,400}>([\s\S]{0,600}?)<\/a\s*>/gi)){
        const label=match[3].replace(/<img\s[^>]{0,400}?\balt=["']([^"']*)["'][^>]*>/gi,'$1').replace(/<[^>]*>/g,'');
        add(match[2].replace(/&amp;/gi,'&'),label);
      }
    }
    // The author links to a separate distribution, not a browser demo or an Android build.
    if(repo.toLowerCase()==='airwindows/airwindows'&&/https?:\/\/(?:www\.)?airwindows\.com(?:[\s/>]|$)/i.test(source)){
      add('https://www.airwindows.com/','项目主页','plugins/LinuxVST/README.md');
      add('https://github.com/baconpaul/airwin2rack/releases/tag/DAWPlugin','Airwindows Consolidated 桌面整合版（另一个项目）','https://www.airwindows.com/');
    }
    if(/^https:\/\//i.test(homepage))add(homepage,'项目主页','GitHub');
    const tokens=repoMd.parse(String(source||'').slice(0,160000).replace(/<!--[\s\S]*?(?:-->|$)/g,''),{});
    for(const t of tokens){
      if(t.type==='html_block'||t.type==='inline'&&/<a\s/i.test(t.content))html(t.content);
      if(t.type!=='inline')continue;
      let url='',label='',before='';
      for(const c of t.children){
        if(c.type==='link_open'){url=c.attrGet('href');label='';}
        else if(c.type==='link_close'){
          add(url,/^https?:\/\/|^(?:here|link|这里|点击)$/i.test(label)?before.slice(-38):label);url='';before='';
        }else if(url)label+=c.content;
        else if(c.type==='text'){
          for(const m of c.content.matchAll(/https:\/\/[^\s<>"'`，。；）】]{1,350}/g))add(m[0].replace(/[.,;)]+$/,''),c.content.slice(Math.max(0,m.index-38),m.index));
          before=c.content;
        }else before='';
      }
    }
    const result=[],counts={};let size=0;
    for(const link of [...found.values()].sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type))){
      const n=JSON.stringify(link).length;
      if((counts[link.type]||0)>=2||size+n>1350)continue;
      result.push(link);counts[link.type]=(counts[link.type]||0)+1;size+=n;
      if(result.length===6)break;
    }
    return result;
  }
  function entryCard(links,repo=''){
    const box=document.createElement('section');box.className='xg-entries';
    const heading=document.createElement('strong');heading.textContent=repo?`${repo} · 项目入口`:'项目入口';box.append(heading);
    for(const link of links){
      const a=document.createElement('a');a.href=link.url;a.rel='noopener noreferrer';a.target='_blank';a.dataset.kind=link.type;
      const title=document.createElement('b');title.textContent=link.origin==='https://www.airwindows.com/'?'整合版发布页':titles[link.type];
      const host=document.createElement('span');host.textContent=new URL(link.url).hostname;
      a.append(title,host,document.createTextNode(' ›'));box.append(a);
    }
    const note=document.createElement('small');note.textContent=links.some(l=>l.origin==='https://www.airwindows.com/')?'作者官网指向的桌面整合版，不是安卓应用或在线试用。':'来自项目说明或 GitHub 主页设置，未验证可用性。';box.append(note);
    return box;
  }
  window.xgitEntries=Object.freeze({entries,entryCard});
  window.xgitMarkdown = (text, {repo,images=false,ref='HEAD',path='',diagrams=false,allowedLinks}={}) => {
    const source = String(text||'').slice(0,200000);
    const valid=typeof repo==='string' && /^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo) && typeof ref==='string' &&
      ref.split('/').every(v=>v&&!/^\.{1,2}$|[\\?#%\p{Cc}\p{Cf}\p{Cs}]/u.test(v)) && typeof path==='string' &&
      (!path || path.split('/').every(v=>v&&!/^\.{1,2}$|[\\?#%\p{Cc}\p{Cs}]/u.test(v)));
    const root=valid?`https://github.com/${repo}/blob/${encodeURIComponent(ref)}/`:undefined;
    const base=root && root+(path||'README.md').split('/').map(encodeURIComponent).join('/');
    // Relative Markdown may climb a directory, not the repo or revision. A
    // repository-root-relative link also belongs to this exact snapshot.
    function resolve(raw) {
      if(!raw)return;
      if(!root || /^https:\/\//i.test(raw))return safe(raw);
      if(/^(?:\/\/|[a-z][\w+.-]*:)|[\\\p{Cc}\p{Cf}]|%(?:2f|5c|25|00)/iu.test(raw))return;
      const u=raw.startsWith('/')?safe(raw.slice(1),root):safe(raw,base);
      if(u?.href.startsWith(root))return u;
    }
    const engine=images&&root?repoMd:md;
    const tokens=engine.parse(source,{});
    const html = engine.renderer.render(tokens,engine.options,{});
    const el = document.createElement('div');
    el.className='xg-md';
    const fragment = DOMPurify.sanitize(html, {
      RETURN_DOM_FRAGMENT:true, ALLOW_DATA_ATTR:false, ALLOW_ARIA_ATTR:false,
      ALLOWED_TAGS:['h1','h2','h3','h4','h5','h6','a','p','br','b','strong','i','em','s','del','hr','ul','ol','li','pre','code','kbd','blockquote','table','thead','tbody','tr','th','td','details','summary','sup','sub',...(images?['img']:[])],
      ALLOWED_ATTR:['href','src','alt','title','colspan','rowspan','start'],
    });
    for(const a of fragment.querySelectorAll('a')) {
      const u=resolve(a.getAttribute('href'));
      if(!u || (allowedLinks&&!allowedLinks.has(u.href))) {a.replaceWith(...a.childNodes);continue;}
      a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
    }
    for(const img of fragment.querySelectorAll('img')) {
      const u=resolve(img.getAttribute('src'));
      if(!u || !/(^|\.)(github\.com|githubusercontent\.com)$/.test(u.hostname)) {img.replaceWith(img.alt||'');continue;}
      if(globalThis.xgitAccount?.requiresApi?.() && (u.hostname==='raw.githubusercontent.com' || u.hostname==='api.github.com' ||
         u.hostname==='github.com' && /^\/[^/]+\/[^/]+\/(?:blob|raw)\//.test(u.pathname))){
        const label=img.alt || '在 GitHub 查看图片';
        const dest=u.hostname==='raw.githubusercontent.com'?u.href.replace(/^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\//,'https://github.com/$1/blob/'):
          u.href.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/raw\//,'https://github.com/$1/blob/');
        if(img.closest('a') || !dest.startsWith('https://github.com/') || allowedLinks && !allowedLinks.has(dest))img.replaceWith(label);
        else {const a=document.createElement('a');a.href=dest;a.textContent=label+' ↗';a.dataset.xrExternal='';a.target='_blank';a.rel='noopener noreferrer';img.replaceWith(a);}
        continue;
      }
      img.referrerPolicy='no-referrer'; img.loading='lazy';img.setAttribute('loading','lazy');
      img.src=u.href.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//,'https://raw.githubusercontent.com/$1/');
    }
    for(const table of fragment.querySelectorAll('table')) {
      const wrap=document.createElement('div');wrap.className='xg-table';table.replaceWith(wrap);wrap.append(table);
    }
    // Mark only real Markdown fences, after sanitizing. Never accept page-supplied marker attributes.
    if(diagrams && engine===md){
      const lines=source.split(/\r?\n/), blocks=tokens.filter(t=>t.type==='fence'||t.type==='code_block');
      fragment.querySelectorAll('pre').forEach((pre,i)=>{
        const token=blocks[i];
        if(token?.type!=='fence'||!/^mermaid(?:\s|$)/i.test(token.info.trim()))return;
        const [start,end]=token.map, last=lines[end-1]?.trim()||'';
        pre.dataset.xgDiagram=end>start+1&&last.startsWith(token.markup)?'ready':'pending';
      });
    }
    el.append(fragment);
    return el.outerHTML;
  };
})();
