'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),site=path.join(root,'_site'),mf=path.join(site,'offline-manifest.json'),first=fs.readFileSync(mf),manifest=JSON.parse(first),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=[],excluded=new Set(['.nojekyll','offline-manifest.json','offline-worker.js','js/voice-pack.js','hub/ios-audio-fix.js']);
function walk(dir=''){
 for(const e of fs.readdirSync(path.join(site,dir),{withFileTypes:true})){
  const rel=dir?dir+'/'+e.name:e.name;if(e.isSymbolicLink())throw Error('Unexpected packaged symlink: '+rel);
  if(e.isDirectory()){if(rel!=='assets/voice')walk(rel);}
  else if(e.isFile()&&!excluded.has(rel)){const b=fs.readFileSync(path.join(site,rel));files.push({path:rel,bytes:b.length,sha256:sha(b)});}
 }
}
walk();files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
assert.deepEqual(manifest,{schemaVersion:1,gameId:'taxi',version:sha(JSON.stringify(files)),entry:'index.html',files,totalBytes:files.reduce((n,f)=>n+f.bytes,0)});
const required=['index.html','hub.config.json','cover.png','assets/city/modular_city_environment.glb','assets/taxi/scene.gltf','assets/taxi/scene.bin','vendor/three-r128/build/three.min.js','vendor/fonts/bungee.css','vendor/fonts/nunito.css','hub/voice-manager.js','js/imported-models.js'];for(const f of required)assert(files.some(x=>x.path===f),`Missing runtime ${f}`);
const html=fs.readFileSync(path.join(site,'index.html'),'utf8');assert(!html.includes('src="js/voice-pack.js'),'obsolete recorded voice pack must not be loaded');
assert.deepEqual(fs.readFileSync(path.join(site,'offline-worker.js')),fs.readFileSync(path.join(root,'offline-worker.js')));
execFileSync(process.execPath,[path.join(root,'tools/generate-offline-manifest.cjs'),site,'taxi',...files.map(f=>f.path).reverse()],{stdio:'inherit'});
assert.deepEqual(fs.readFileSync(mf),first,'Exact packaged runtime has deterministic version regardless of enumeration order');
console.log('Exact Switch Cab offline runtime verified:',files.length,manifest.totalBytes,manifest.version);
