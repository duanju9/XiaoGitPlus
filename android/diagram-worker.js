import {renderMermaidSVG} from 'beautiful-mermaid';

// Run layout outside the WebView UI thread. This worker's CSP denies network access.
self.onmessage=async ({data:source})=>{
  try{
    if(source.length>6000 || source.split('\n').length>96 ||
      !/^(?:(?:flowchart|graph)\s+(?:TD|TB|BT|LR|RL)|sequenceDiagram|stateDiagram(?:-v2)?|classDiagram|erDiagram)\b/i.test(source)||
      /(?:^|[;\n])\s*(?:click|style|classDef|linkStyle|callback|links?|href)\b|%%\s*\{|javascript:|url\s*\(|<\s*\/?[a-z][^>]*>|@import/i.test(source))throw Error();
    const svg=await renderMermaidSVG(source,{
      bg:'#ffffff',fg:'#192945',line:'#8296b4',accent:'#36589c',muted:'#465977',
      surface:'#eff5ff',border:'#8da8d6',font:'system-ui',padding:16,nodeSpacing:16,layerSpacing:28,
      interactive:false
    });
    if(svg.length>400000||!svg.includes('<text'))throw Error();
    self.postMessage(svg.replace(/@import[^;\n]*?url\([^\n]*?\);/gi,''));
  }catch{self.postMessage(null);}
};
