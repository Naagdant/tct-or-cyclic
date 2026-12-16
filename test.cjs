// Run with node test.cjs. All fixtures are local.
const assert = require('node:assert/strict');
const core = require('./core.js');
const weather = require('./wx.json');
const site = {lat:19.076,lon:72.8777,zone:'Asia/Kolkata'};
const year = 2024;
const count = (366+2)*24;
const start = Date.UTC(year-1,11,31)/1000;
const hourly = {
  time: Array.from({length:count},(_,i)=>start+i*3600),
  shortwave_radiation: Array(count).fill(500),
  direct_normal_irradiance: Array(count).fill(550),
  diffuse_radiation: Array(count).fill(120)
};
const response = {hourly,latitude:19,longitude:73,utc_offset_seconds:0};
const params = new URL(core.archiveURL(site,year)).searchParams;
assert.equal(params.get('models'),'era5');
assert.equal(params.get('timeformat'),'unixtime');
assert.equal(params.get('timezone'),'GMT');
const india = core.fromOpenMeteo(response,site,year);
assert.equal(india.slots.length,366*24);
assert.equal(india.slots[0].ms,Date.UTC(2023,11,31,18,30));
assert.equal(india.slots[9].t,9);
assert.equal(india.slots.at(-1).d,365);
assert.equal(india.lat,site.lat);
assert.deepEqual(india.grid,[19,73]);
assert.equal(india.el[0],core.sunpos(india.slots.find(s=>s.index===0).ms,site.lat,site.lon).el);
const madrid = core.fromOpenMeteo(response,{zone:'Europe/Madrid',lat:40.42,lon:-3.7},year);
assert.equal(madrid.slots.filter(s=>s.d===90).length,23);
assert.equal(madrid.slots.filter(s=>s.d===300).length,25);
const repeated = madrid.slots.filter(s=>s.d===300 && s.t===2.5);
assert.equal(repeated.length,2);
assert.notEqual(repeated[0].label,repeated[1].label);
hourly.time[55]++;
assert.throws(()=>core.fromOpenMeteo(response,site,year),/unordered/);
hourly.time[55]--;
hourly.diffuse_radiation[55]=null;
assert.throws(()=>core.fromOpenMeteo(response,site,year),/radiation/);
for(let i=0;i<9;i++) for(let j=0;j<9;j++) {
  assert.equal(core.CYC[9*i+j],(9+i-j)%9);
  assert.equal(core.TCTL[9*i+j],i);
}
for (const edge of ['south','east','west']) {
  const o={edge,pos:1.3,a:2,b:2,dist:1,h:4};
  const other={...o,edge:edge==='south'?'south':edge==='east'?'west':'east',
    pos:edge==='south'?core.footprint('M450').Wa-o.pos:o.pos};
  assert.deepEqual(core.obsBox(o,'M450',25,true),core.obsBox(other,'M450',25,false));
}
// Baselines from the public build 13bb29d, independent of the revised UI.
const tank={type:'tank',edge:'south',pos:4.67,dist:1,a:2,b:2,h:2.5};
for (const [key,dist,expected,hours] of [
  ['Delhi',1,0.028188852854005325,1823],
  ['Delhi',2,0.011546453660462072,1031],
  ['Delhi',4,0,33],
  ['Jodhpur',2,0.009771896159342618,897]
]) {
  const w=core.poa(weather[key],25);
  const result=core.annual(w,[{...tank,dist}],'M450',.5);
  assert.ok(Math.abs(result.dS-expected)<1e-12);
  assert.equal(result.shadedH,hours);
  assert.equal(result.monthly.length,12);
  const extended={...w,n:w.n+1,G:[...w.G,100],D:[...w.D,100],B:[...w.B,0],d:[...w.d,0]};
  const total=w.G.reduce((a,b)=>a+b,0);
  assert.ok(Math.abs(core.annual(extended,[{...tank,dist}],'M450',.5).dS-expected*total/(total+100))<1e-12);
  assert.equal(core.annual(w,[],'M155',.5).dS,0);
}
console.log('Weather, calendar, orientation, weighting and paper-site regression checks passed.');
