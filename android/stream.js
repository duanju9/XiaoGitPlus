// OpenAI-compatible SSE; never replay a paid request when a provider returns JSON or disconnects.
(() => {
  const pending=new Map();
  let next=0;
  const errors={400:'接口拒绝请求，可切换普通回答',401:'密钥无效或已过期',402:'模型余额不足',403:'无权使用该模型',404:'请检查 API 地址和模型名称',413:'回答过长，请缩小问题范围',422:'接口不支持当前参数，可切换普通回答',429:'请求过多或额度不足'};
  function start(base,body,onText,signal){
    return new Promise((resolve,reject)=>{
      const id=--next,decoder=new TextDecoder('utf-8',{fatal:true});
      let buffer='',text='',tokens=0,finish='',hasMessage=false,kind='',timer,frame=[];
      const stop=()=>close(Error('已停止生成'));
      function close(error){
        if(!pending.delete(id))return;
        clearTimeout(timer);signal.removeEventListener('abort',stop);
        try{window.XGitBridge.cancelChat(id);}catch{}
        if(!error&&!text.trim()&&!finish)error=Error('模型未返回正文，可切换普通回答');
        if(error)reject(Object.assign(error,{tokens,received:text.length}));
        else resolve({text,tokens,finish});
      }
      function refresh(){clearTimeout(timer);timer=setTimeout(()=>close(Error('等待回答超时，请稍后重试')),80000);}
      function consume(data){
        if(data.trim()==='[DONE]'){close();return;}
        const obj=JSON.parse(data);
        if(obj.error)throw Error('stream');
        if(Number.isSafeInteger(obj.usage?.total_tokens)&&obj.usage.total_tokens>0)tokens=obj.usage.total_tokens;
        const choice=obj.choices?.[0];if(!choice)return;
        // A separate usage frame may follow the final choice. Keep reading it
        // until [DONE] or clean EOF; never append text after a finish reason.
        if(choice.finish_reason==='content_filter'){
          finish='content_filter';text='';onText('');return;
        }
        if(finish)return;
        const value=choice.delta?.content ?? choice.message?.content;
        if(typeof value==='string'&&value){
          text+=value;if(text.length>100000)throw Error('size');
          onText(text);
        }
        if(choice.finish_reason)finish=choice.finish_reason;
        if(choice.message?.content)hasMessage=true;
      }
      function line(s){
        if(s.startsWith('data:'))frame.push(s.slice(5).trimStart());
        if(!s.trim()&&frame.length){const data=frame.join('\n');frame=[];if(data.trim())consume(data);}
      }
      function decode(bytes,last=false){
        buffer+=decoder.decode(bytes,{stream:!last});
        if(!kind&&buffer.trim())kind=buffer.trimStart()[0]==='{'?'json':'sse';
        if(kind==='json'){
          if(last)consume(buffer);
        }else{
          let at;
          while(pending.has(id)&&(at=buffer.indexOf('\n'))>=0){
            const s=buffer.slice(0,at).replace(/\r$/,'');buffer=buffer.slice(at+1);line(s);
          }
          if(last&&pending.has(id)){line(buffer);line('');}
        }
        if(last)close(finish||hasMessage?null:Error('回答中断，未加入追问'));
      }
      pending.set(id,{
        chunk(encoded){
          refresh();
          try{decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));}
          catch{close(Error('回答数据异常，未加入追问'));}
        },
        end(status){
          if(status!==200)return close(Error(errors[status]||'网络连接中断，请检查接口'));
          try{decode(undefined,true);}catch{close(Error('返回格式异常，可切换普通回答'));}
        }
      });
      if(signal.aborted)return stop();
      signal.addEventListener('abort',stop,{once:true});refresh();
      try{window.XGitBridge.request(id,'chatStream',base,body);}catch{close(Error('无法启动流式请求'));}
    });
  }
  window.xgitChunk=(id,encoded)=>pending.get(id)?.chunk(encoded);
  window.xgitStream=Object.freeze({start,end:(id,status)=>pending.get(id)?.end(status)});
})();
