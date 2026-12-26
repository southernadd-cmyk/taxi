const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const out = path.resolve(root, process.argv[2] || "_site");
assert.equal(path.dirname(out), root, "package must be a child of repository root");
assert.equal(path.basename(out), "_site", "package destination must be _site");
fs.rmSync(out, { recursive:true, force:true });
fs.mkdirSync(out, { recursive:true });
for (const name of ["index.html","favicon.svg","js","assets","vendor","CREDITS.md","LICENSE.txt","hub","hub.config.json"]) {
  fs.cpSync(path.join(root,name),path.join(out,name),{recursive:true});
}
fs.copyFileSync(path.join(root,"docs","screenshots","driving-chase.png"),path.join(out,"cover.png"));
fs.writeFileSync(path.join(out,".nojekyll"),"");
const html = fs.readFileSync(path.join(out,"index.html"),"utf8");
const local = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)]
  .map(m=>m[1].split(/[?#]/)[0]).filter(x=>x && !/^(?:[a-z]+:|\/)/i.test(x));
for(const name of local) {
  const file=path.resolve(out,name);
  assert.ok(file.startsWith(out+path.sep),name+" must stay inside package");
  assert.ok(fs.existsSync(file)&&fs.statSync(file).isFile()&&fs.statSync(file).size>0,"Missing packaged dependency: "+name);
}
assert.ok(local.some(x=>x==="vendor/three-r128/build/three.min.js"),"local Three.js is required");
assert.ok(local.some(x=>x==="vendor/fonts/bungee.css"),"local fonts are required");
console.log("Packaged website verified: "+local.length+" local script/link dependencies.");

const manifest=JSON.parse(fs.readFileSync(path.join(out,"hub.config.json"),"utf8"));assert.equal(manifest.id,"taxi");assert.equal(manifest.schemaVersion,1);assert.equal(manifest.hubs.switch,true);assert.equal(manifest.hubs.benny,false);assert.equal(manifest.keyboardNavigation,1);assert.ok(fs.existsSync(path.join(out,manifest.image)));

for(const name of ['platform','scan-status-badge','choice-scan','scan-manager','voice-manager','graphics-quality','communication-channel','communication-speech','safe-audio'])assert.ok(fs.existsSync(path.join(out,'hub',name+'.js')),'Missing independent hub module '+name);
