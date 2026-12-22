const fs=require("fs"),vm=require("vm"),assert=require("node:assert");
const model=JSON.parse(fs.readFileSync("docs/model.json"));
const ids={},html=fs.readFileSync("docs/index.html","utf8");
for (let a of html.matchAll(/id="(\w+)"/g)) ids[a[1]]={setAttribute(){},add(){},clientWidth:944,value:75};
const ctx={window:{SHIFTCAST_DATA:model,addEventListener(){}},document:{getElementById:id=>ids[id]},Option:class{},console};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync("docs/ui.js","utf8"),ctx);
for (let z=0;z<4;z++) for(let d=0;d<7;d++)for(let w=0;w<3;w++){
 ids.zone.selectedIndex=z;ids.day.selectedIndex=d;ids.weather.selectedIndex=w;ids.zone.onchange();
 assert.deepStrictEqual(Array.from(vm.runInContext("values",ctx)),model.estimates[z][d][w]);
 assert(!ids.plot.innerHTML.includes('NaN'));assert(ids.total.textContent.length>0);
}
ids.tab2.onclick();ids.shift.value=60;ids.shift.oninput();assert(ids.status.textContent.includes('Alert'));ids.tab1.onclick();console.log('84 scenarios and monitor passed')
