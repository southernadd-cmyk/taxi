'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cloud={name:'Cloud',lang:'en-GB',localService:false},device={name:'Device',lang:'en-GB',localService:true},other={name:'Other',lang:'fr-FR',localService:true};
const managerSource=fs.readFileSync('hub/voice-manager.js','utf8');
function shared({voices=[cloud,device],voiceName='Cloud',ttsEnabled=true,online=true}={}){
 const calls=[],saved=[],live={textContent:''},settings={ttsEnabled,voiceName,voiceIndex:0,rate:1,pitch:1,volume:1};
 const window={location:{search:'?hubOffline=1'},navigator:{onLine:online},document:{getElementById:id=>id==='offlineSpeechLive'?live:null},NarbePlatform:{speech:{getVoices:()=>voices,onVoicesChanged(){},cancel(){},speak(t,options){calls.push(['native',t,options.voice?.name]);return {started:Promise.resolve(true),finished:Promise.resolve({reason:'end',started:true}),cancel(){}};}},settings:{open:()=>({readCached:()=>settings,save:p=>{saved.push(p);return p;}})}}};
 window.parent={SwitchHubSpeech:{version:1,speak(){calls.push(['bridge']);return true;},cancel(){}}};
 vm.runInNewContext(managerSource,{window,console,setTimeout,clearTimeout});return {voice:window.NarbeVoiceManager,calls,saved,live};
}
test('downloaded shared voice: temporary device choice only, even if network connection is reported',async()=>{
 const r=shared();assert.match(r.voice.offlineNotice(),/device voice/);const t=r.voice.speak('Turn right');assert.equal((await t.finished).reason,'end');assert.deepEqual(r.calls,[['native','Turn right','Device']]);assert.equal(r.live.textContent,'Turn right');assert.equal(r.voice.getSettings().voiceName,'Cloud');assert.deepEqual(r.saved,[]);
});
test('shared voice: unavailable device releases tickets and Help without network speech or preference changes',async()=>{
 const r=shared({voices:[cloud],ttsEnabled:false});assert.match(r.voice.offlineNotice(),/unavailable/);const t=r.voice.speak('I need help',{force:true});assert.equal(await t.started,false);assert.equal((await t.finished).reason,'unavailable');assert.equal(r.live.textContent,'I need help');assert.deepEqual(r.calls,[]);assert.deepEqual(r.saved,[]);
 const local=shared({voices:[cloud,device,other],voiceName:'Other',ttsEnabled:false});assert.equal((await local.voice.speak('I need help',{force:true}).finished).reason,'end');assert.deepEqual(local.calls,[['native','I need help','Other']]);assert.equal(local.voice.getSettings().voiceName,'Other');
});
const standaloneSource=fs.readFileSync('js/input-scanning-voice.js','utf8').split('/* ======================= visual selection feedback')[0];
function standalone(voices){
 const data=new Map([['switchcity-voice',JSON.stringify({tts:false,voice:'Cloud'})]]),calls=[],live={textContent:''},help={hidden:true,textContent:''};let utterance,held;
 const synth={getVoices:()=>voices,cancel(){},speak(u){utterance=u;calls.push([u.text,u.voice?.name]);u.onstart?.();}};
 const window={location:{search:'?hubOffline=1'},navigator:{onLine:true},speechSynthesis:synth,document:{getElementById:id=>id==='offlineSpeechLive'?live:id==='offlineHelpNotice'?help:null},NarbeCommunicationSpeech:{help(){throw Error('offline Help must not start communication worker');}}};
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const r=new Function('window','localStorage','speechSynthesis','SpeechSynthesisUtterance','Scan',standaloneSource+'\nreturn {Voice,requestPauseHelp};')(window,storage,synth,function(text){this.text=text},{holdForSpeech(t){held=t;}});
 return {...r,data,calls,live,help,held:()=>held,utterance:()=>utterance};
}
test('standalone offline forced Help remains local, text visible and saved cloud selection untouched',async()=>{
 const r=standalone([cloud,device]);const ticket=r.requestPauseHelp();assert.equal(r.held(),ticket);assert.deepEqual(r.calls,[['I need help','Device']]);r.utterance().onend();assert.equal(await ticket.finished,'ended');assert.match(r.help.textContent,/I need help/);assert.equal(r.live.textContent,'I need help');r.Voice.cycle();assert.equal(JSON.parse(r.data.get('switchcity-voice')).voice,'Cloud');
});
test('standalone offline no local voice: Help explicitly not spoken, no hold beyond immediate completion',async()=>{
 const r=standalone([cloud]);const ticket=r.requestPauseHelp();assert.equal(await ticket.finished,'unavailable');await Promise.resolve();assert.deepEqual(r.calls,[]);assert.match(r.help.textContent,/Help was not spoken/);assert.equal(r.live.textContent,'I need help');assert.equal(JSON.parse(r.data.get('switchcity-voice')).voice,'Cloud');
});
