(() => {
  const make=(tag,cls,label)=>{
    const el=document.createElement(tag);el.className=cls;
    if(label)el.textContent=label;
    return el;
  };
  const button=(label,action)=>{
    const b=make('button','',label);b.type='button';b.onclick=action;return b;
  };
  let queue=Promise.resolve();
  function layout(source){
    return new Promise((resolve,reject)=>{
      const worker=new Worker('/diagram-worker.js');
      const timer=setTimeout(()=>finish(null),9000);
      function finish(svg){
        clearTimeout(timer);worker.terminate();
        if(!svg||/@import|(?:href|src)\s*=|<\s*(?:script|foreignObject|image|iframe|a|animate|set)\b|\son\w+\s*=|url\(\s*(?!#)/i.test(svg))return reject(Error('图表不可用'));
        // Static image document only. No model-controlled SVG is inserted into the app DOM.
        resolve('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
      }
      worker.onmessage=e=>finish(e.data);worker.onerror=()=>finish(null);
      worker.postMessage(source);
    });
  }
  function enlarge(src){
    const dialog=make('dialog','');dialog.id='xgZoom';dialog.setAttribute('aria-label','放大查看图表');
    const tools=make('div','xg-tools'),area=make('div','xg-pan'),img=make('img','');
    let scale=1,base=0;
    const size=button('100%',()=>zoom(1));
    function zoom(value){
      const prev=scale, cx=area.clientWidth/2, cy=area.clientHeight/2;
      scale=Math.max(1,Math.min(6,value));
      img.style.width=base*scale+'px';size.textContent=Math.round(scale*100)+'%';
      area.scrollLeft=(area.scrollLeft+cx)*scale/prev-cx;area.scrollTop=(area.scrollTop+cy)*scale/prev-cy;
    }
    const close=button('关闭',()=>dialog.close());
    tools.append(make('b','','Mermaid'),button('−',()=>zoom(scale/1.4)),size,button('＋',()=>zoom(scale*1.4)),close);
    img.alt='放大图表';img.src=src;area.append(img);dialog.append(tools,area);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.addEventListener('click',e=>e.stopPropagation());
    document.body.append(dialog);dialog.showModal();
    const fit=()=>{base=Math.min(area.clientWidth,area.clientHeight*img.naturalWidth/img.naturalHeight);zoom(1);};
    if(img.complete)fit();else img.onload=fit;
    let pinch;
    const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
    area.addEventListener('touchstart',e=>{if(e.touches.length===2)pinch=distance(e.touches)/scale;});
    area.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinch){e.preventDefault();zoom(distance(e.touches)/pinch);}},{passive:false});
    img.ondblclick=()=>zoom(scale>1?1:2);
  }
  function card(pre,source){
    const box=make('section','xg-diagram'),bar=make('div','xg-tools'),body=make('div','xg-preview','正在绘图…');
    const select=code=>{
      pre.hidden=!code;body.hidden=code;
      preview.setAttribute('aria-pressed',String(!code));raw.setAttribute('aria-pressed',String(code));
    };
    const preview=button('预览',()=>select(false)),raw=button('代码',()=>select(true));
    const copy=button('复制',async()=>{
      try{await navigator.clipboard.writeText(source);copy.textContent='已复制';}
      catch{select(true);const range=document.createRange();range.selectNodeContents(pre);const s=getSelection();s.removeAllRanges();s.addRange(range);copy.textContent='已选中';}
      setTimeout(()=>copy.textContent='复制',1600);
    });
    const img=make('img','');img.alt='Mermaid 图解';
    const zoom=button('放大',()=>enlarge(img.src));zoom.disabled=true;
    bar.append(make('b','','Mermaid'),preview,raw,copy,zoom);box.append(bar,body,pre);select(false);
    function failed(){
      body.textContent='无法绘制此图，已保留代码。';select(true);preview.textContent='未绘制';preview.disabled=true;
    }
    queue=queue.then(async()=>{
      if(!box.isConnected)return;
      img.src=await layout(source);await img.decode();
      if(!box.isConnected)return;
      const scroller=box.closest('.lab-scroll');
      const track=scroller&&scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<80;
      zoom.disabled=false;img.onclick=zoom.onclick;body.replaceChildren(img);
      if(track&&box.closest('.xg-writing'))scroller.scrollTop=scroller.scrollHeight;
    }).catch(failed);
    return box;
  }
  const prior=new WeakMap();
  function paint(el,text,partial,allowedLinks){
    const stage=document.createElement('div');stage.innerHTML=window.xgitMarkdown(text,{diagrams:true,allowedLinks});
    const old=prior.get(el)||[],next=[];
    for(const pre of stage.querySelectorAll('pre[data-xg-diagram]')){
      if(pre.dataset.xgDiagram==='pending'){
        if(partial)pre.replaceWith(make('div','xg-drawing','正在生成图表…'));
        continue;
      }
      const source=pre.textContent.trim();
      if(!source||source.length>6000||next.length>=4)continue;
      const previous=old[next.length];
      const box=previous?.source===source?previous.box:card(pre.cloneNode(true),source);
      next.push({source,box});pre.replaceWith(box);
    }
    prior.set(el,next);el.replaceChildren(...stage.childNodes);
  }
  window.xgitDiagrams=Object.freeze({paint});
})();
