const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root=path.join(__dirname,"..");
const source=fs.readFileSync(path.join(root,"js/input-scanning-voice.js"),"utf8").split("/* ======================= visual selection feedback")[0];
assert.ok(!fs.readFileSync(path.join(root,"index.html"),"utf8").includes('src="js/voice-pack.js'),"no partial voice pack loaded");
async function run(){
  let utterance, calls=[], hubCalls=[], saved={"switchcity-voice":JSON.stringify({tts:true,voice:"__kokoro_emma__"})};
  let voices=[{name:"US",lang:"en-US",localService:true},{name:"British",lang:"en-GB",localService:true},{name:"British Natural",lang:"en-GB",localService:false}];
  const synth={getVoices:()=>voices,cancel(){},speak(u){utterance=u;calls.push([u.text,u.voice?.name]);u.onstart?.();}};
  const win={speechSynthesis:synth,Audio:class {constructor(){throw Error("partial recording must not be used");}},SwitchCabRecordedClips:{Settings:"aac17d5a33e06d1d.mp3"}};
  const storage={getItem:k=>saved[k]??null,setItem:(k,v)=>saved[k]=v};
  let heldTicket;
  const make=()=>new Function("window","localStorage","speechSynthesis","SpeechSynthesisUtterance","Scan",source+"\nreturn {Voice,requestPauseHelp};")(win,storage,synth,function(text){this.text=text},{holdForSpeech(t){heldTicket=t}});
  const V=make().Voice;
  assert.equal(JSON.parse(saved["switchcity-voice"]).voice,"");
  assert.equal(V.name(),"British Natural");
  const phrases=["Switch Cab. Main menu.","Settings","Start a taxi shift. Carry passengers, dodge the police.","Choose a city","You have 12 dollars","Settings. Speech and sound. Voice, spoken directions, music and sounds."];
  for(const p of phrases){const done=V.speak(p);utterance.onend();assert.equal(await done,"ended");}
  assert.deepEqual(calls,phrases.map(p=>[p,"British Natural"]),"all static, dynamic and previously recorded phrases use one voice");
  voices=[voices[0],voices[1],{name:"Another Natural",lang:"en-GB",localService:true},voices[2]];
  const next=V.speak("Back");utterance.onend();await next;assert.equal(calls.at(-1)[1],"British Natural","voice list updates do not switch the session voice");
  V.cycle();assert.equal(V.name(),"US");const reload=make().Voice;assert.equal(reload.name(),"US","explicit choice survives reload");
  const chosen=reload.speak("Settings");utterance.onend();await chosen;assert.equal(calls.at(-1)[1],"US");
  const muted=reload.speak("Back");reload.toggle();assert.equal(await muted,"disabled");assert.equal(await reload.speak("Settings"),"disabled");
  const forced=reload.speak("I need help",{force:true});utterance.onend();assert.equal(await forced,"ended");assert.equal(calls.at(-1)[0],"I need help","standalone Help overrides mute");
  const count=calls.length;let enabled=true;
  win.NarbeVoiceManager={getSettings:()=>({ttsEnabled:enabled}),getCurrentVoice:()=>({name:"Hub Voice"}),speak(t,options){hubCalls.push(options?.force ? "forced:"+t : t);return {finished:Promise.resolve({reason:"end"})}},cycleVoice(){hubCalls.push("cycle")},toggleTTS(){enabled=!enabled}};
  const hub=make().Voice;assert.equal(hub.name(),"Hub Voice");
  for(const p of phrases)assert.equal(await hub.speak(p),"ended");
  hub.cycle();hub.toggle();assert.equal(await hub.speak("Back"),"disabled");
  assert.equal(calls.length,count,"Hub never calls standalone speech engine");
  assert.deepEqual(hubCalls,[...phrases,"cycle"]);
  const api=make();const fallback=api.requestPauseHelp();assert.equal(heldTicket,fallback);assert.equal(hubCalls.at(-1),"forced:I need help","Hub fallback forces speech despite mute");
  let request;const ticket={finished:Promise.resolve({reason:"ended"})};
  win.NarbeCommunicationSpeech={help(fallback,text){request=text;return ticket}};
  assert.equal(api.requestPauseHelp(),ticket);assert.equal(request,"I need help");assert.equal(heldTicket,ticket,"Hub speaker ticket controls scan hold");
  // Exercise the actual audio lifecycle and Voice wrapper with simulated HTML5 media.
  const sound=fs.readFileSync(path.join(root,"js/sound.js"),"utf8");
  const playback=sound.slice(sound.indexOf("function sfx("),sound.indexOf("// direction earcons"));
  const harness=new Function(`const SOUNDS={engine:"engine",siren:"siren",music:"music",hover:"hover"},game={music:true,engine:true,sfx:true},events={},docEvents={},effects=[],calls=[],window={};
 const document={hidden:false,addEventListener:(name,fn)=>docEvents[name]=fn};
 const addEventListener=(name,fn)=>events[name]=fn;
 const SafeAudio=window.SafeAudio={preload:(...a)=>calls.push(["preload",...a]),play:(...a)=>calls.push(["play",...a]),stopAll:()=>calls.push(["stop"]),setEnabled:v=>calls.push(["enable",v])};
 class Audio {constructor(src){this.src=src;this.volume=0;this.paused=true;effects.push(this)}play(){this.paused=false;return Promise.resolve()}pause(){this.paused=true}addEventListener(){}}
 const Voice={speak:(t,o)=>{calls.push(["voice",t,o]);return Promise.resolve("ended")}};
 ${playback}
 return {game,events,docEvents,document,loops,effects,calls,Voice,sfx,updateLoops,syncSoundEffects,suspendGameAudio,resumeGameAudio};`)();
 assert.equal(harness.effects.length,0,"no loop allocation before activation");
 harness.events.keydown();await Promise.resolve();
 assert.equal(harness.effects.length,3,"exactly one HTML5 element per loop");
 assert.ok(harness.effects.every(a=>a.loop&&!a.paused));
 harness.updateLoops({engineOn:true,rate:1,siren:1});
 assert.ok(harness.loops.music.volume>0&&harness.loops.engine.volume>0&&harness.loops.siren.volume>0);
 assert.equal(harness.loops.engine.playbackRate,1.6);
 harness.sfx("hover",0.5);assert.deepEqual(harness.calls.at(-1),["play","switchcab-hover",0.5],"short effects use SafeAudio");
 harness.game.sfx=false;harness.syncSoundEffects();harness.updateLoops({engineOn:true,rate:1,siren:1});
 assert.equal(harness.loops.siren.volume,0);assert.ok(harness.loops.music.volume>0&&harness.loops.engine.volume>0,"independent music and engine controls");
 harness.game.music=false;harness.game.engine=false;harness.updateLoops({engineOn:true,rate:1,siren:1});assert.equal(harness.loops.music.volume,0);assert.equal(harness.loops.engine.volume,0);
 await harness.Voice.speak("I need help",{force:true});assert.deepEqual(harness.calls.at(-1),["voice","I need help",{force:true}],"ducking wrapper forwards forced speech");
 harness.document.hidden=true;harness.docEvents.visibilitychange();assert.ok(harness.effects.every(a=>a.paused&&a.volume===0),"hidden page stops loops");
 harness.events.keydown();assert.ok(harness.effects.every(a=>a.paused),"hidden page cannot restart audio");
 harness.document.hidden=false;harness.docEvents.visibilitychange();harness.events.keydown();await Promise.resolve();assert.equal(harness.effects.length,3);assert.ok(harness.effects.every(a=>!a.paused),"resume reuses existing elements");
 harness.suspendGameAudio();assert.ok(harness.effects.every(a=>a.paused),"exit stops loops");
  console.log("Single voice: menu titles, options, dynamic speech, preference migration, persistence, mute and Hub delegation passed");
}
run().catch(e=>{console.error(e);process.exitCode=1});
