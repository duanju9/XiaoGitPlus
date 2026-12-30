// Run the actual account UI in isolation. No real credentials, storage or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
const source=readFileSync(new URL('../public/account.js',import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const ok=data=>({status:200,data}), login='test-reader', who=saved=>ok({login,saved});
let outside=0;
function page(bridge,desktop=false){
  const w=new JSDOM('<small id="githubChannel"></small><small data-github-retention></small><div id="xgit-reader"><span data-github-channel></span><small data-github-retention></small></div>',
    {runScripts:'outside-only',url:'https://unit.invalid/'}).window;
  const calls=[];
  Object.assign(w,{Response,Headers,TextDecoder,xgitDesktop:desktop,fetch:()=>{outside++;throw Error('unexpected network');}});
  if(bridge)w.xgitMobile={github:(action,params={})=>{
    calls.push([action,JSON.parse(JSON.stringify(params))]);return bridge(action,params);
  }};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.eval(source);
  const $=s=>w.document.querySelector(s);
  return {w,a:w.xgitAccount,$,calls,click:async s=>{$(s).click();await tick();},
    labels:text=>{for(const el of w.document.querySelectorAll('[data-github-retention]'))assert.equal(el.textContent,text);}};
}

// No silent opt-in on a normal login. The same-account preference must not
// fire account-change events (they discard editor state and lock Gist sync).
{
  let finish,checked=401,saved=false,changes=0;
  const {w,a,$,calls,click,labels}=page((action,p)=>{
    if(action==='current'||action==='logout'||action==='cancel')return ok({login:''});
    if(action==='token')return who(p.remember);
    if(action==='retain'){
      if(p.remember)return new Promise(resolve=>{finish=()=>resolve(who(saved=true));});
      return who(saved=false);
    }
    if(action==='api'&&p.method==='GET'&&p.path==='/repos/team/Book')return ok({full_name:'team/Book',private:false});
    if(action==='api'&&p.method==='POST')return {status:401};
    if(action==='recheck')return checked===200?who(saved):{status:checked};
    outside++;throw Error('Unexpected '+action);
  });
  await a.init();a.open();assert.equal($('#ghKeep').checked,false);assert.match($('#ghLogin').textContent,/系统回收/);
  await click('#usePat');$('#ghToken').value='in-memory-fixture-token';await click('#ghConnect');
  assert.equal(calls.at(-1)[1].remember,false);assert.equal(a.user().saved,false);
  const epoch=a.epoch();w.addEventListener('xgit-account-changed',()=>changes++);
  a.open();assert.equal($('#ghRetain').textContent,'在此设备保持登录');assert.match($('#ghState').textContent,/仅本次/);
  $('#ghRetain').click();$('#ghRetain').click();assert.ok($('#ghCheck').disabled);
  assert.deepEqual(calls.filter(([name])=>name==='retain'),[['retain',{as:login,remember:true}]]);
  await click('#ghDismiss');a.open();assert.ok($('#ghRetain').disabled);
  finish();await tick();assert.ok(a.user().saved);labels('已在此设备加密保存');
  assert.equal($('#ghRetain').textContent,'改为仅本次登录');assert.match($('#ghState').textContent,/重启应用后可恢复/);
  const count=calls.length,now=w.Date.now();w.Date.now=()=>now+12*3600000;
  w.dispatchEvent(new w.Event('xgit-foreground'));await tick();assert.equal(calls.length,count);assert.ok(a.user().saved);
  await click('#ghReconnect');assert.ok($('#ghKeep').checked);await click('#ghDismiss');

  await assert.rejects(a.request('/repos/team/Book/issues',{method:'POST',body:{title:'demo',body:'fixture'}}),e=>e.status===401);
  assert.match(a.channel(),/登录待核验/);assert.ok(a.user().saved);assert.equal(a.epoch(),epoch);
  assert.equal((await a.githubFetch('https://api.github.com/repos/team/Book')).status,401);
  a.open();await click('#ghCheck');assert.match($('#ghMsg').textContent,/可能已过期或被撤销/);
  assert.ok(a.user().saved);await click('#ghRetain');assert.equal(a.user().saved,false);
  assert.equal(a.user().login,login);assert.ok(a.needsCheck());assert.ok($('#ghRetain').disabled);
  assert.deepEqual(calls.at(-1),['retain',{as:login,remember:false}]);labels('仅本次 · 可在管理账号中开启保持登录');
  checked=200;await click('#ghCheck');assert.equal(a.needsCheck(),false);assert.equal($('#ghRetain').disabled,false);
  assert.equal(calls.filter(([,p])=>p.method==='POST').length,1);assert.equal(changes,0);assert.equal(a.epoch(),epoch);
  assert.equal(w.localStorage.length+w.sessionStorage.length,0);

  // An old reply must not bring back the account after explicit logout.
  $('#ghRetain').click();await click('#ghLogout');finish();await tick();assert.equal(a.user(),null);labels('');w.close();
}

// Wait for native startup before presenting sign-in. An unreadable key is not
// evidence of sign-out; recovery remains explicit and bound to the original user.
{
  let unlock=false,ready;
  const {w,a,$,calls,click,labels}=page(action=>{
    if(action==='current')return ready?{status:401}:new Promise(resolve=>{ready=resolve;});
    if(action==='recheck')return unlock?who(true):{status:423};
    outside++;throw Error('Unexpected '+action);
  });
  const opening=a.open(true,true);assert.deepEqual(calls,[['current',{}]]);assert.equal($('#ghLogin').open,false);
  ready({status:401});await opening;
  assert.ok(a.requiresApi());assert.equal(a.user(),null);assert.ok($('#ghRetain').hidden);labels('');
  await click('#ghCheck');assert.match($('#ghMsg').textContent,/解锁设备/);assert.ok($('#ghRetain').hidden);
  unlock=true;await click('#ghCheck');assert.deepEqual(calls.at(-1),['recheck',{as:''}]);
  assert.equal(a.user().login,login);assert.equal($('#ghRetain').hidden,false);labels('已在此设备加密保存');w.close();
}
{
  const {w,a}=page(()=>ok({login:'',saved:true}));
  await a.init();assert.ok(a.needsCheck());assert.equal(a.user(),null);
  await assert.rejects(a.githubFetch('https://api.github.com/repos/team/Book'),e=>e.status===401);w.close();
}
{
  let finish;
  const {w,a}=page(action=>action==='api'?new Promise(resolve=>{finish=resolve;}):who(true));
  await a.init();const stale=assert.rejects(a.request('/user/following'),e=>e.status===409);
  await a.recheck();finish({status:401});await stale;
  assert.equal(a.needsCheck(),false);assert.ok(a.user().saved);w.close();
}
{
  let reply;
  const {w,a,$,click}=page(action=>action==='current'?who(false):reply);
  await a.init();a.open();
  for(const [result,message] of [[{status:423},/密钥库/],[{status:507},/存储/],[{status:0},/核对/],
      [ok({login:'wrong',saved:true}),/核对/],[who('true'),/核对/],[{status:401},/重新授权/]]){
    reply=result;await click('#ghRetain');assert.match($('#ghMsg').textContent,message);
    assert.equal(a.user().login,login);assert.equal(a.user().saved,false);
  }
  assert.ok(a.needsCheck());w.close();
}
for(const desktop of [true,false]){
  const {w,a,$}=page(desktop?()=>who(false):null,desktop);
  await a.init();a.open();assert.equal($('#ghRetain'),null);assert.equal($('#ghKeep'),null);w.close();
}
assert.equal(outside,0);
console.log('PASS: explicit Android retention, 12h resume, in-place removal, locked startup, stale replies, 401 with no write replay or guest fallback');
