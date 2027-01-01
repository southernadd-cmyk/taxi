/* Install the exact staged Pages release through the Hub cache contract.
 * A same-origin Hub protocol fixture tests genuinely disconnected play and
 * close/reopen. Tests never inject a journey or substitute the game rules. */
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../_site'),manifest=JSON.parse(fs.readFileSync(path.join(root,'offline-manifest.json')));
const scope='/taxi/',profile='1'.repeat(32),other='2'.repeat(32),saveKey='switch-hub-save-v1:'+profile+':taxi:switchcity-game3',otherKey='switch-hub-save-v1:'+other+':taxi:switchcity-game3';
const fixture=`<!doctype html><html><body style="margin:0"><button id="launch">Launch</button><div id="holder"></div><script>
window.settings=JSON.parse(localStorage.getItem('narbe-scan-settings')||'null')||{autoScan:false,scanInterval:1000,parking:'off',waitForSpeech:true,spaceBrake:false,inputSensitivity:50};
window.voiceCalls=[];window.SwitchHubSpeech={version:1,speak(w,t,done){voiceCalls.push(t);setTimeout(done,0);return true;},cancel(){}};
window.launch=(version,offline=true,entry='index.html')=>{const frame=document.createElement('iframe');frame.id='game';frame.title='Switch Cab';frame.style='width:100%;height:95vh;border:0';frame.sandbox='allow-scripts allow-same-origin allow-pointer-lock';frame.src='${scope}'+entry+'?hubProfile=${profile}'+(offline?'&hubOffline=1&hubOfflineVersion='+version:'');document.getElementById('holder').replaceChildren(frame);};
addEventListener('message',e=>{const frame=document.querySelector('#game');if(e.origin!==location.origin||e.source!==frame?.contentWindow)return;const type=e.data?.type;
 if(type==='narbe-scan-settings-request')frame.contentWindow.postMessage({type:'narbe-scan-settings-changed',settings},location.origin);
 if(type==='narbe-voice-settings-request')frame.contentWindow.postMessage({type:'narbe-voice-settings-changed',settings:JSON.parse(localStorage.getItem('narbe-voice-settings'))},location.origin);
 if(e.data?.action==='focusBackButton'){frame.remove();document.getElementById('launch').focus();}});
</script></body></html>`;
const fixtureWorker="self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('test-taxi-hub-shell');await c.add('/switch/');await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.match('/switch/'))})";
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.txt':'text/plain','.ttf':'font/ttf','.bin':'application/octet-stream','.woff2':'font/woff2','.md':'text/plain'},hits=[];
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');hits.push(u.pathname);const send=(code,type,body)=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);};
 if(u.pathname==='/switch/')return send(200,'text/html',fixture);if(u.pathname==='/switch/worker.js')return send(200,'text/javascript',fixtureWorker);
 if(u.pathname===scope+'network-only.txt')return send(200,'text/plain','live network');if(!u.pathname.startsWith(scope))return send(404,'text/plain','Not found');
 const file=path.resolve(root,decodeURIComponent(u.pathname.slice(scope.length)||'index.html'));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return send(404,'text/plain','Not found');
 return send(200,types[path.extname(file)]||'application/octet-stream',fs.readFileSync(file));});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function playProfile(browser,origin,auto){
 const context=await browser.newContext({viewport:{width:1024,height:768},reducedMotion:'reduce'});
 let page=await context.newPage(),errors=[];function observe(p){p.on('pageerror',e=>errors.push(e.message));}observe(page);
 await context.addInitScript(({auto,scope})=>{if(!location.pathname.startsWith(scope))return;
 // A reproducible new shift, never inject a save.
 let seed=123456;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const cloud={name:'Cloud',lang:'en-GB',localService:false},local={name:'Device',lang:'en-GB',localService:true};window.__spoken=[];
 Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:function(text){this.text=text;}});
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>auto?[cloud,local]:[cloud],cancel(){},addEventListener(){},removeEventListener(){},speak(u){window.__spoken.push({voice:u.voice?.name||'default',text:u.text});setTimeout(()=>u.onend?.(),0);}}});
 },{auto,scope});
 await page.goto(origin+'/switch/');await page.evaluate(({auto,otherKey,profile})=>{settings.autoScan=auto;localStorage.setItem('narbe-scan-settings',JSON.stringify(settings));localStorage.setItem('narbe-voice-settings',JSON.stringify({ttsEnabled:true,voiceName:'Cloud',voiceIndex:0}));localStorage.setItem(otherKey,'{"sentinel":"other profile"}');localStorage.setItem('switchcity-game3','{"sentinel":"standalone"}');localStorage.setItem('switch-hub-save-v1:'+profile+':taxi:switchcity-settings',JSON.stringify({gfx:0,motion:true,speed:2,sfx:false,music:false,engine:false,nav:0,wait:0}));},{auto,otherKey,profile});
 const installed=await page.evaluate(async scope=>{const base=new URL(scope,location.origin),digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
 const m=await(await fetch(new URL('offline-manifest.json',base),{cache:'no-store'})).json();if(await digest(new TextEncoder().encode(JSON.stringify(m.files)))!==m.version)throw Error('Invalid manifest digest');
 const cacheName='switch-hub-offline-v1:'+m.gameId+':'+m.version,cache=await caches.open(cacheName);
 let next=0;await Promise.all(Array.from({length:6},async()=>{while(next<m.files.length){const f=m.files[next++],u=new URL(f.path,base),r=await fetch(u,{cache:'no-store'}),bytes=await r.clone().arrayBuffer();if(!r.ok||bytes.byteLength!==f.bytes||await digest(bytes)!==f.sha256)throw Error('Wrong '+f.path);await cache.put(u.href,r);}}));
 const game=await(await cache.match(new URL('hub.config.json',base))).json();await(await caches.open('switch-hub-offline-meta-v1')).put(new URL('offline-installed.json',base).href,new Response(JSON.stringify({...m,cacheName,game:{...game,path:base.pathname}}),{headers:{'Content-Type':'application/json'}}));
 const reg=await navigator.serviceWorker.register(new URL('offline-worker.js',base).href,{scope:base.pathname});const end=Date.now()+15000;while(!reg.active||reg.active.state!=='activated'){if(Date.now()>end)throw Error('Worker did not activate');await new Promise(r=>setTimeout(r,100));}
 await navigator.serviceWorker.register('/switch/worker.js',{scope:'/switch/'});await navigator.serviceWorker.ready;return {version:m.version,files:m.files.length,scope:reg.scope};},scope);
 assert.deepEqual(installed,{version:manifest.version,files:manifest.files.length,scope:origin+scope});
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),saveKey);assert.equal(await raw(),null,'install did not create a journey');

 const cityCache='switchcab-city-model-v1:/taxi/assets/city/modular_city_environment.glb';
 assert.equal(await page.evaluate(k=>caches.has(k),cityCache),false,'no city cache before first play');
 const beforeHits=hits.length;
 await context.setOffline(true);
 async function launch(entry='index.html',version=manifest.version){await page.evaluate(({entry,version})=>launch(version,true,entry),{entry,version});await page.frameLocator('#game').locator('#menuList button').first().waitFor({timeout:90000});const f=page.frames().find(f=>f.url().includes(scope));await f.locator('#menuTitle').click();await f.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/taxi/offline-worker.js'));return f;}
 async function choose(f,id){
  await f.waitForFunction(id=>Scan.items.some(x=>x.id===id),id,{timeout:30000});
  if(auto)await f.waitForFunction(id=>Scan.items[Scan.index]?.id===id,id,{timeout:45000});
  else for(let i=0;!(await f.evaluate(id=>Scan.items[Scan.index]?.id===id,id));i++){
   assert.ok(i<25,'Cannot scan '+id);await page.keyboard.press('Space',{delay:25});await pause(180);
  }
  await page.keyboard.press('Enter',{delay:25});await pause(250);
 }
 async function junction(f){await f.waitForFunction(()=>mode==='play'&&!car.moving&&Scan.items.some(x=>x.id==='pause'),null,{timeout:45000});}
 let f=await launch();
 assert.equal(await f.locator('#noGL').isVisible(),false);
 const cityCount=await f.evaluate(()=>ASSETS.buildings.length);assert(cityCount>0);
 assert.match(await f.locator('#menuSub').innerText(),/Offline/i);
 assert.equal(await f.evaluate(()=>fetch('network-only.txt').then(r=>r.status)),503);
 const modelDigest=f=>f.evaluate(async cityCache=>{const cache=await caches.open(cityCache),r=await cache.match(new URL(CITY_MODEL_PATH,document.baseURI).href);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('')},cityCache);
 const digest=await modelDigest(f);
 assert.equal(digest,manifest.files.find(x=>x.path.endsWith('/modular_city_environment.glb')).sha256);
 await choose(f,'relaxed');await choose(f,await f.evaluate(()=>Scan.items.find(x=>x.id.startsWith('lv')).id));await junction(f);
 let state=JSON.parse(await raw());assert(state.shift);assert.equal(state.shift.delivered,0);
 for(let i=0;i<40&&state.shift.delivered===0;i++){
  const choice=await f.evaluate(()=>Scan.items.find(x=>x.id.startsWith('pick'))?.id&&!shift.onboard.length?Scan.items.find(x=>x.id.startsWith('pick')).id:Scan.items.find(x=>x.id.startsWith('dir')&&x.gps)?.id);
  assert(choice,'need passenger or GPS direction');await choose(f,choice);
  await f.waitForFunction(()=>!car.moving&&(Scan.items.some(x=>x.id==='pause')||Scan.items.some(x=>x.id==='no')),null,{timeout:45000});
  if(await f.evaluate(()=>Scan.items.some(x=>x.id==='no')))await choose(f,'no');
  await junction(f);state=JSON.parse(await raw());
 }
 assert(state.shift.delivered>=1,'complete actual fare');assert(state.turnNo>0);assert(state.shift.earned>0);
 await choose(f,'pause');await f.locator('#menuTitle').filter({hasText:'Paused'}).waitFor();await choose(f,'help');
 await f.locator('#offlineHelpNotice').waitFor();assert.match(await f.locator('#offlineHelpNotice').innerText(),/help|offline/i);
 assert.equal(await page.evaluate(()=>voiceCalls.length),0);
 assert.deepEqual(await f.evaluate(()=>[...new Set(window.__spoken.map(x=>x.voice))]),auto?['Device']:[]);
 await choose(f,'exit');await page.locator('#game').waitFor({state:'detached'});
 const saved=await raw();assert.equal(JSON.parse(saved).shift.delivered,state.shift.delivered);
 // Corrupt only the independently derived reusable model cache; the verified
 // installed snapshot remains intact and must repair the model disconnected.
 await page.evaluate(async name=>{const c=await caches.open(name),key=(await c.keys())[0];await c.put(key,new Response(new Uint8Array([0,1,2]),{headers:{'X-SwitchCab-Model':'0af5ecf41599c17a175335ab8a0ffadee9072bece550fb1455ffa97cc90ab966'}}));},cityCache);
 const cdp=await context.newCDPSession(page);await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');await cdp.detach();await page.close();page=await context.newPage();observe(page);await page.goto(origin+'/switch/',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/switch/worker.js'));
 f=await launch('');assert.equal(await f.evaluate(()=>ASSETS.buildings.length),cityCount);assert.equal(await modelDigest(f),digest,'offline cache repaired from exact pinned model');
 await choose(f,'continue');await junction(f);assert.equal(await f.evaluate(()=>shift.delivered),state.shift.delivered);assert.equal(await f.evaluate(()=>turnNo),state.turnNo);assert.deepEqual(await f.evaluate(()=>({x:car.x,y:car.y,d:car.d})),JSON.parse(saved).car);
 await choose(f,'pause');await choose(f,'exit');await page.locator('#game').waitFor({state:'detached'});
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),otherKey),'{"sentinel":"other profile"}');assert.equal(await page.evaluate(()=>localStorage.getItem('switchcity-game3')),'{"sentinel":"standalone"}');assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('narbe-voice-settings')).voiceName),'Cloud');assert(!hits.slice(beforeHits).some(p=>p.startsWith(scope)&&p!==scope+'offline-worker.js'));assert.deepEqual(errors,[]);console.log(auto?'one switch':'two switches', 'completed fare',state.shift.earned,'turns',state.turnNo,'meshes',cityCount,'offline save/reopen/return + model repair');await context.close();
}
(async()=>{let browser;try{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({args:['--no-sandbox','--disable-background-timer-throttling','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.TAXI_CHROMIUM_EXECUTABLE?{executablePath:process.env.TAXI_CHROMIUM_EXECUTABLE}:{})});for(const auto of [false,true])await playProfile(browser,origin,auto);}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
