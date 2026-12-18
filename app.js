{
const $ = id => document.getElementById(id);
const TYPES = { tank: "Water tank", parapet: "Parapet wall", chimney: "Chimney", building: "Building" };
const DEF = { tank: { a: 2, b: 2, h: 2.5 }, parapet: { a: 9, b: 0.2, h: 1 }, chimney: { a: 0.6, b: 0.6, h: 4 }, building: { a: 20, b: 10, h: 10 } };
const PRESETS = [
 ["Tank 2 × 2 × 2.5 m, 1 m south", [{ type: "tank", edge: "south", dist: 1, pos: "mid", a: 2, b: 2, h: 2.5 }]],
 ["Tank, 2 m south", [{ type: "tank", edge: "south", dist: 2, pos: "mid", a: 2, b: 2, h: 2.5 }]],
 ["Tank, 4 m south", [{ type: "tank", edge: "south", dist: 4, pos: "mid", a: 2, b: 2, h: 2.5 }]],
 ["Parapet 1 m high, 0.5 m south", [{ type: "parapet", edge: "south", dist: 0.5, pos: "mid", a: 9, b: 0.2, h: 1 }]],
 ["Chimney 0.6 × 0.6 × 4 m, 2 m south, centre", [{ type: "chimney", edge: "south", dist: 2, pos: "mid", a: 0.6, b: 0.6, h: 4 }]],
 ["Chimney, south-east corner", [{ type: "chimney", edge: "south", dist: 2, pos: "end", a: 0.6, b: 0.6, h: 4 }]],
 ["Chimney, south-west corner", [{ type: "chimney", edge: "south", dist: 2, pos: 0.3, a: 0.6, b: 0.6, h: 4 }]],
 ["Building 10 m high, 8 m south", [{ type: "building", edge: "south", dist: 8, pos: "mid", a: 20, b: 10, h: 10 }]],
 ["No obstacle", []],
 ["Tank 2 × 2 × 2.5 m, 3 m south", [{ type: "tank", edge: "south", dist: 3, pos: "mid", a: 2, b: 2, h: 2.5 }]],
 ["Parapet 0.6 m high, 0.5 m south", [{ type: "parapet", edge: "south", dist: 0.5, pos: "mid", a: 9, b: 0.2, h: 0.6 }]],
 ["Building 5 m high, 8 m south", [{ type: "building", edge: "south", dist: 8, pos: "mid", a: 20, b: 10, h: 5 }]],
 ["Small tank 1 × 1 × 1.5 m, 3 m east", [{ type: "tank", edge: "east", dist: 3, pos: "mid", a: 1, b: 1, h: 1.5 }]]
];
// first eight are the named cases of the study, obstacle close to the array; the rest are lightly shaded roofs
const GROUPS = [["Named cases of the study", [0, 1, 2, 3, 4, 5, 6, 7]], ["Light shade, typical of most roofs", [8, 9, 10, 11, 12]]];
let WX = null, st = null, res = null, view = "T", timer = null;
const S0 = { site: "Delhi", mod: "M450", h0: 0.5, tilt: 25, tar: "dom", price: "dealer", cost: "full", obs: [], city: null };
const version = "1.4";
const ranges = {h0:[.2,1.5],tilt:[5,45],dist:[.1,30],pos:[-30,60],a:[.1,60],b:[.1,40],h:[.1,40]};
const fields = ["site","mod","h0","tilt","tar","price","cost"];
const cache = new Map();
const plan = document.querySelector(".plan");
let raw, WXC, controller, pending, hits=[], selected="", slots=[], daySlots=[], retry, activeModule;
function inRange(v,k) {
  return Number.isFinite(v) && v>=ranges[k][0] && v<=ranges[k][1];
}
function valid(s) {
  if (!s || !fields.every(k=>ranges[k] ? inRange(s[k],k) : [...$(k).options].some(o=>o.value===s[k]))) return false;
  if (!Array.isArray(s.obs) || s.obs.length>3 || !s.obs.every(o=>o &&
      Object.hasOwn(TYPES,o.type) && ["south","east","west"].includes(o.edge) &&
      ["dist","pos","a","b","h"].every(k=>inRange(o[k],k)))) return false;
  if (s.city) {
    const {lat,lon,name,zone}=s.city;
    if (!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180||
        typeof name!=="string"||typeof zone!=="string"||!zone) return false;
    new Intl.DateTimeFormat("en",{timeZone:zone});
  }
  return true;
}
function lastYear(zone) {
  return Number(new Intl.DateTimeFormat("en",{year:"numeric",timeZone:zone}).format(new Date()))-1;
}
function fixPos(o) {
  const f=footprint(st.mod,st.tilt),length=o.edge==="south"?f.Wa:f.D;
  if (o.pos==="mid"||o.pos==="end") o.pos=+(o.pos==="mid"?length/2:length-.3).toFixed(2);
  return o;
}
function setPreset(k) {
  selected=k;
  st.obs=PRESETS[k][1].map(o=>fixPos({...o}));
}
function save() {
  try {localStorage.setItem("roofscreen",JSON.stringify(st));} catch {}
}
function restore() {
  st=structuredClone(S0);
  try {
    const shared=new URLSearchParams(location.hash.slice(1)).get("roof");
    if (shared) history.replaceState(null,"",location.pathname+location.search);
    const config=JSON.parse(shared||localStorage.getItem("roofscreen"));
    if (valid(config)) { st=config; if(st.city) $("city").value=st.city.name; return; }
  } catch {}
  setPreset("0");
}
function south() {return st.site==="_other" && st.city?.lat<0;}
function presets() {
  const front=south()?"north":"south";
  $("preset").replaceChildren(new Option("Custom roof",""),
    ...GROUPS.map(([g,ks])=>{const o=document.createElement("optgroup");o.label=g;
      o.append(...ks.map(k=>new Option(PRESETS[k][0].replaceAll("south",front),k)));return o;}));
  $("preset").value=selected;
}
$("preset").onchange=()=>{
  if ($("preset").value==="") {selected="";return;}
  setPreset($("preset").value); drawObs(); run();
};
function drawObs() {
  $("obs").innerHTML = st.obs.map((o, i) => `<div class="ob" data-i="${i}">
   <div class="hd"><span>Obstacle ${i + 1}</span><button type="button" data-del="${i}">Remove</button></div>
   <label>Type<select data-k="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${o.type === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
   <label>Side of the array<select data-k="edge">${[["south", south() ? "Front (north)" : "Front (south)"], ["east", "east"], ["west", "west"]].map(([k, v]) => `<option value="${k}"${o.edge === k ? " selected" : ""}>${v}</option>`).join("")}</select></label>
   <label>Gap to the array (m)<input type="number" data-k="dist" min="0.1" max="30" step="0.01" value="${o.dist}"></label>
   <label>Height above roof (m)<input type="number" data-k="h" min="0.1" max="40" step="0.01" value="${o.h}"></label>
   ${o.type === "parapet" ? `<p class="note" style="grid-column:1/-1">Runs along the full side of the array, 0.2 m thick.</p>` : `
   <label>Length along the side (m)<input type="number" data-k="a" min="0.1" max="60" step="0.01" value="${o.a}"></label>
   <label>Depth away from it (m)<input type="number" data-k="b" min="0.1" max="40" step="0.01" value="${o.b}"></label>
   <label style="grid-column:1/-1">Centre position along the side, from the ${o.edge === "south" ? "west" : "front"} end (m)<input type="number" data-k="pos" min="-30" max="60" step="0.01" value="${o.pos}"></label>`}
  </div>`).join("");
  $("add").disabled = st.obs.length >= 3; $("add").style.display = st.obs.length >= 3 ? "none" : "";
}
function numeric(t,old) {
  const v=t.valueAsNumber;
  const value=Number.isFinite(v)?Math.max(+t.min,Math.min(+t.max,v)):old;
  t.value=value;
  if (t.validity.stepMismatch) t.value=old;
  return +t.value;
}
function edit() {selected="";drawObs();run();}
$("obs").onchange=e=>{
  const t=e.target,k=t.dataset.k;
  if (!k) return;
  const o=st.obs[+t.closest(".ob").dataset.i];
  if (k==="type") fixPos(Object.assign(o,DEF[t.value],{type:t.value,pos:"mid"}));
  else if(k==="edge") fixPos(Object.assign(o,{edge:t.value,pos:"mid"}));
  else {o[k]=numeric(t,o[k]);selected="";run();return;}
  edit();
};
$("obs").onclick=e=>{
  const d=e.target.dataset.del;
  if (d!==undefined) {st.obs.splice(+d,1);edit();}
};
$("add").onclick=()=>{
  if (st.obs.length<3) {st.obs.push(fixPos({type:"tank",edge:"south",dist:2,pos:"mid",...DEF.tank}));edit();}
};
function sync() {
  const fullCell=st.mod==="M155";
  $("tar").options[1].disabled=fullCell;
  if (fullCell) st.tar="dom";
  const commercial=st.tar==="nondom";
  $("cost").options[0].disabled=commercial;
  if (commercial) st.cost="cable";
  $("cutNote").textContent=fullCell?"Only the domestic tariff was calibrated for 154.8 W.":
    commercial?"Non-domestic screening is available for cable only.":"Non-domestic screening uses cable only.";
  for(const k of fields) $(k).value=st[k];
  $("cityBox").hidden=st.site!=="_other";
  $("hits").parentElement.hidden=!hits.length;
  presets(); geometry();save();
}
for(const k of fields) $(k).onchange=e=>{
  st[k]=ranges[k]?numeric(e.target,st[k]):e.target.value;
  if (k==="mod"||k==="tilt") {
    if (selected!=="") setPreset(selected);
    drawObs();
  }
  if (k==="site") {loadSite();return;}
  run();
};
function geometry(){
  const f=footprint(st.mod,st.tilt),rear=st.h0+f.L*Math.sin(rad(st.tilt));
  const scale=Math.min(252/f.D,81/rear),x=45+f.D*scale,y=100-rear*scale,y0=100-st.h0*scale;
  $("side").innerHTML=`<g stroke="var(--mute)" fill="none">
  <path d="M12 100H328 M45 100V${y0} M${x} 100V${y}"/>
  <path stroke="var(--pv)" stroke-width="5" d="M45 ${y0}L${x} ${y}"/></g>
  <g font-size="12" fill="var(--ink)" text-anchor="middle">
  <text x="45" y="${y0-10}">${st.h0.toFixed(2)} m</text>
  <text x="${x}" y="${y-9}">${rear.toFixed(2)} m</text>
  <text x="45" y="116">Front</text><text x="${x}" y="116">Rear</text>
  <text x="${(45+x)/2}" y="116">${f.D.toFixed(2)} m</text></g>`;
  $("dims").textContent=`One continuous plane, ${f.Wa.toFixed(2)} m wide. Rear edge ${rear.toFixed(2)} m above the roof. Stepped racks require a different model.`;
}
function stop(){
  clearInterval(timer);timer=null;$("play").textContent="Play day";$("animate").textContent="▶ Play day";
}
function reset(title,note){
  clearTimeout(pending);stop();raw=WXC=res=null;
  clearRecommendation();
  $("vTitle").textContent=title;$("verdict").className="verdict";
  for(const id of ["scope","basis","vText","vNum","rowsCap","feedback","bars","plan","months"]) $(id).replaceChildren();
  for(const id of ["kT","kC","kH"]) $(id).textContent="–";
  for(const id of ["actions","gauge","monthly","retry"]) $(id).hidden=true;
  plan.hidden=true;$("wxNote").textContent=note;
}
function begin(title,note){
  controller?.abort();controller=new AbortController();
  reset(title,note);sync();drawObs();studio.refresh();
  return controller.signal;
}
async function json(url,signal) {
  const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
  if(!r.ok) throw Error("HTTP "+r.status);
  return r.json();
}
function failure(e,again) {
  reset("Weather unavailable","Check your connection or try another location. "+e.message);
  retry=again;$("retry").hidden=false;
}
$("retry").onclick=()=>retry();
function ready(w) {
  raw=w;
  if(w.slots) slots=w.slots;
  else {
    const lookup=new Map(w.d.map((d,i)=>[d*24+w.t[i],i]));
    slots=Array.from({length:365*24},(_,i)=>({d:Math.floor(i/24),t:i%24,
      label:String(i%24).padStart(2,"0")+":00 IST",index:lookup.get(i)??-1}));
  }
  $("day").max=Math.max(...slots.map(s=>s.d));
  setDay(9);run();
}
async function loadSite() {
  const signal=begin("Loading weather…","Reading the weather record…");
  try {
    if(st.site!=="_other") {
      if(!WX) WX=window.paperWeather || await json("wx.json",signal);
      if (!signal.aborted) ready(WX[st.site]);
      return;
    }
    const city=st.city;
    if (!city) {reset("Choose a city","Search for a city to begin.");return;}
    const yr=lastYear(city.zone),url=archiveURL(city,yr),key=url+city.zone;
    $("wxNote").textContent=`Loading ERA5 for ${city.name} · ${yr}…`;
    if(!cache.has(key)) {
      const data=await json(url,signal);
      if(signal.aborted)return;
      const parsed=fromOpenMeteo(data,city,yr);
      if(cache.size>=5) cache.delete(cache.keys().next().value);
      cache.set(key,parsed);
    }
    if(!signal.aborted) ready(cache.get(key));
  } catch(e) {if(!signal.aborted)failure(e,loadSite);}
}
function chooseCity() {
  const h=hits[+$("hits").value]; if (!h) return;
  st.city={name:[...new Set([h.name,h.admin1,h.country].filter(Boolean))].join(", "),lat:h.latitude,lon:h.longitude,zone:h.timezone};
  loadSite();
}
$("hits").onchange=chooseCity;
async function search(){
  const q=$("city").value.trim();if(!q)return;
  hits=[];$("hits").replaceChildren();st.city=null;
  const signal=begin("Searching…","Looking up the city…");
  try {
    const data=await json("https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name="+encodeURIComponent(q),signal);
    if(signal.aborted)return;
    hits=(data.results||[]).filter(h=>h.timezone&&Number.isFinite(h.latitude)&&Number.isFinite(h.longitude));
    $("hits").replaceChildren(...hits.map((h,i)=>new Option([...new Set([h.name,h.admin1,h.country].filter(Boolean))].join(", ")+` (${h.latitude.toFixed(2)}, ${h.longitude.toFixed(2)})`,i)));
    if(hits.length)chooseCity();else reset("No matching city","Try a different spelling.");
  }catch(e){if(!signal.aborted)failure(e,search);}
}
$("find").onclick=search;
$("city").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();search();}};
function cutoff(){return CUTOFFS[st.mod][st.tar][st.cost][st.price];}
function run(){
  sync(); if(!raw)return;
  clearTimeout(pending);stop();$("actions").hidden=true;$("feedback").textContent="";
  WXC=poa(raw,st.tilt);
  const site=st.site==="_other"?st.city.name:st.site;
  const grid=raw.grid?` · site ${raw.lat.toFixed(3)}, ${raw.lon.toFixed(3)} · grid ${raw.grid.join(", ")} · ${raw.zone}`:" · IST";
  $("wxNote").textContent=`${site} · ${raw.src}${grid} · ${raw.n} sun hours · facing ${WXC.south?"north":"south"}`;
  clearRecommendation();
  $("vTitle").textContent="Computing…";
  studio.refresh();pending=setTimeout(()=>{
    res=annual(WXC,st.obs,st.mod,st.h0);
    plan.hidden=false;$("actions").hidden=false;$("monthly").hidden=false;
    activeModule=null;verdict();setView(layout()==="TCT"?"T":"C");studio.refresh();
  },30);
}
function verdict(){
  const c=cutoff(),d=res.dS,margin=d-c,cyc=d>c,near=Math.abs(margin)<.25*c;
  const indicative=st.site!=="Delhi"||st.tilt!==25;
  const name=st.site==="_other"?st.city.name:st.site;
  $("scope").textContent=indicative ? `${name} · Indicative only · Delhi assumptions · ${st.tilt}°` : "New Delhi · Calibration conditions · 25°";
  $("verdict").className="verdict "+(cyc?"cyc":"tct");
  $("recommended").hidden=false;
  $("vTitle").textContent=layout();
  $("advice").textContent=cyc?"The screen favours cyclic row grouping.":"The screening rule retains standard total-cross-tied wiring.";
  $("jump").textContent=layout()+" · View result ↑";
  $("vNum").textContent="ΔS = "+d.toFixed(6);
  $("vText").textContent=!res.shadedH?"No direct-beam shade was detected at sampled cell centres. Both layouts have equal imbalance.":
    d===0?"Both layouts have equal annual row imbalance.":
    d<0?"Cyclic has higher annual row imbalance.":
    d===c?"ΔS equals the cutoff. The rule retains TCT.":
    near?"Close to the cutoff. Check local costs before choosing a layout.":
    cyc?"The reduction in row imbalance exceeds the study threshold.":"The reduction in row imbalance falls below the study threshold.";
  const pick=k=>$(k).selectedOptions[0].textContent;
  $("basis").textContent=`Cutoff ${c.toFixed(6)} · Margin ${margin>0?"+":""}${margin.toFixed(6)} · ${pick("mod")} · ${pick("tar")} · ${pick("price")} · ${pick("cost")}. Screening only. Payback is not calculated.`;
  const low=Math.min(d*1.1,0),high=Math.max(c*2.5,d*1.1),pct=v=>100*(v-low)/(high-low);
  $("gauge").hidden=false;
  $("gFill").style.left=pct(Math.min(0,d))+"%";$("gFill").style.width=Math.abs(pct(d)-pct(0))+"%";
  $("gCut").style.left=pct(c)+"%";$("gLab").style.left="0";$("gLab").textContent="Cutoff "+c.toFixed(6);
  $("kT").textContent=res.S_TCT.toFixed(6);$("kC").textContent=res.S_CYC.toFixed(6);
  $("kH").textContent=res.shadedH+" / "+res.sunH;
  const mx=Math.max(1e-12,...res.monthly.map(Math.abs));
  $("months").innerHTML=res.monthly.map((v,i)=>`<div><span>${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[i]}</span><i style="width:${100*Math.abs(v)/mx}%;background:var(--${v<0?"hot":"pv"})"></i><span>${v===null?"—":v.toFixed(6)}</span></div>`).join("");
}
function setDay(target) {
  daySlots=slots.filter(s=>s.d===+$("day").value);
  $("hour").max=Math.max(0,daySlots.length-1);
  $("hour").value=daySlots.reduce((k,s,i)=>Math.abs(s.t-target)<Math.abs(daySlots[k].t-target)?i:k,0);
}
function current(){return daySlots[+$("hour").value];}
function hourIndex(){return current()?.index??-1;}
function moduleInfo(){
  const p=activeModule;
  $("moduleInfo").textContent=p===null?"Select a module to see its annual shade frequency.":
    `Module ${moduleID(p)} · shaded in ${(100*res.freq[p]).toFixed(2)}% of sampled sun hours`;
}
$("plan").onclick=e=>{
  const p=e.target.dataset.p;
  if(p!==undefined) {activeModule=+p;moduleInfo();}
};
function drawPlan() {
  if (!res || !WXC) return;
  const svg = $("plan"), m = MODS[st.mod], f = footprint(st.mod, st.tilt), cb = Math.cos(st.tilt * Math.PI / 180), CELLS = cells(st.mod);
  const boxes = st.obs.map(o => obsBox(o, st.mod, st.tilt, WXC.south));
  let x0 = -3.2, x1 = f.Wa + 2.4, y0 = -1.5, y1 = f.D + 1.5;
  for (const [a, b, c, d] of boxes) { x0 = Math.min(x0, a - 0.6); x1 = Math.max(x1, b + 0.6); y0 = Math.min(y0, c - 0.6); y1 = Math.max(y1, d + 0.6); }
  svg.setAttribute("viewBox", `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`);
  const w = WXC, i = hourIndex(); let sh = new Uint8Array(81), hulls = [];
  if (i >= 0 && w.B[i] > 0 && boxes.length) { hulls = shadowHulls(w.el[i], w.az[i], boxes, st.h0, st.tilt); sh = shadedModules(hulls, CELLS); }
  const lab = view === "T" ? TCTL : CYC, mx = Math.max(...res.freq, 1e-9), sw = (x1 - x0) / 400;
  let g = `<rect x="${x0}" y="${-y1}" width="${x1 - x0}" height="${y1 - y0}" style="fill:var(--zone)"/>`;
  for (const [a, b, c, d, h] of boxes) g += `<rect x="${a}" y="${-d}" width="${b - a}" height="${d - c}" style="fill:light-dark(#b9c0cc,#3a4356);stroke:light-dark(#7d8796,#5d6880);stroke-width:${sw}"/>
    <text x="${Math.max(x0 + 0.5, Math.min(x1 - 0.5, (a + b) / 2))}" y="${-Math.max(y0 + 0.4, Math.min(y1 - 0.4, (c + d) / 2))}" font-size="${(x1 - x0) / 38}" text-anchor="middle" dominant-baseline="middle" fill="var(--ink)" font-family="Inter,sans-serif">${h} m</text>`;
  for (let p = 0; p < 81; p++) { const q = CELLS[p], t = res.freq[p] / mx, yA = q.s0 * cb, yB = q.s1 * cb;
    const col = `color-mix(in srgb, var(--pv) ${100 - 70 * t}%, #020614 ${70 * t}%)`;
    g += `<rect data-p="${p}" x="${q.x0 + 0.03}" y="${-yB + 0.03}" width="${m.W - 0.06}" height="${yB - yA - 0.06}" rx="0.06" style="fill:${col};stroke:${sh[p] ? "var(--sun)" : "none"};stroke-width:${sh[p] ? sw * 3 : 0}"/>
      <text data-p="${p}" x="${(q.x0 + q.x1) / 2}" y="${-(yA + yB) / 2}" font-size="${m.W * 0.42}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-family="Space Grotesk,sans-serif" opacity=".9">${lab[p] + 1}</text>`; }
  for (const H of hulls) g += `<polygon pointer-events="none" points="${H.map(([x, s]) => `${x},${-s * cb}`).join(" ")}" fill="rgba(10,14,22,.45)" stroke="none"/>`;
  const L = (x1 - x0) * 0.035, nx = x1 - L * 1.4, ny = -y1 + L * 2.3;
  g += `<g transform="rotate(${w.south ? 180 : 0} ${nx} ${ny + L * 0.4})"><path d="M${nx},${ny - L} l${L * 0.6},${L * 1.6} l${-L * 0.6},${-L * 0.45} l${-L * 0.6},${L * 0.45}z" fill="var(--ink)"/></g><text x="${nx}" y="${w.south ? ny - L * 1.9 : ny + L * 1.6}" font-size="${L * 1.1}" text-anchor="middle" dominant-baseline="hanging" fill="var(--ink)" font-family="Space Grotesk,sans-serif">N</text>`;
  if (i >= 0) { const e = w.el[i] * Math.PI / 180, a = w.az[i] * Math.PI / 180, R = (x1 - x0) * 0.045, sx = x0 + R * 1.4, sy = -y1 + R * 1.6;
    g += `<circle cx="${sx}" cy="${sy}" r="${R}" fill="none" stroke="var(--line)" stroke-width="${sw}"/><circle cx="${sx + Math.sin(a) * R * Math.cos(e)}" cy="${sy - Math.cos(a) * R * Math.cos(e)}" r="${R * 0.28}" fill="var(--sun)"/>`; }
  svg.innerHTML = g;
  const date = new Date(Date.UTC(raw.year||2001,0,1 + +$("day").value));
  $("dayO").textContent=date.toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
  $("hourO").textContent=current()?.label||"No sample";
  moduleInfo();
  rows(i, sh);studio.clock();
}
function rows(i, sh) {
  const w = WXC;
  if (i < 0) { $("bars").innerHTML = ""; $("rowsCap").textContent = current()?.above===false?"Sun below the horizon.":"No positive irradiance sample at this time."; return; }
  const G = w.G[i], D = w.D[i], a = rowCV(sh, G, D, TCTL), b = rowCV(sh, G, D, CYC), mx = 9 * G || 1;
  $("rowsCap").textContent = `Blue: TCT, CV ${a.cv.toFixed(3)}. Orange: cyclic, CV ${b.cv.toFixed(3)}. Bars show row sums relative to an unshaded row. Unshaded plane-of-array irradiance is ${Math.round(G)} W/m².`;
  $("bars").innerHTML = Array.from({ length: 9 }, (_, k) => `<div class="bar"><span>Row ${k + 1}</span><div><i style="width:${100 * a.rows[k] / mx}%"></i><i class="c" style="width:${100 * b.rows[k] / mx}%"></i></div></div>`).join("");
}
$("day").oninput=()=>{stop();setDay(current()?.t??9);drawPlan();};
$("hour").oninput=()=>{stop();drawPlan();};
function setView(next){
  view=next;
  $("vT").setAttribute("aria-pressed",String(view==="T"));
  $("vC").setAttribute("aria-pressed",String(view==="C"));
  $("viewNote").textContent=(view==="T"?"TCT":"CYCLIC")===layout()
    ?"The map shows the recommended electrical rows."
    :"Comparison view only. The wiring diagram and report still show "+layout()+".";
  drawPlan();
}
$("vT").onclick=()=>setView("T");
$("vC").onclick=()=>setView("C");
$("play").onclick=()=>{
  if(timer){stop();return;}
  const first=daySlots.findIndex(s=>s.index>=0),last=daySlots.findLastIndex(s=>s.index>=0);
  if(first<0)return;
  $("play").textContent="Stop";$("hour").value=first;drawPlan();
  timer=setInterval(()=>{
    if(+$("hour").value>=last){stop();return;}
    $("hour").value=+$("hour").value+1;drawPlan();
  },600);
};
$("json").onclick=()=>{
  const c=cutoff(),f=footprint(st.mod,st.tilt);
  const data={version,inputs:{...st,city:st.site==="_other"?st.city:null},module:MODS[st.mod],geometry:{...f,rearHeight:st.h0+f.L*Math.sin(rad(st.tilt)),facing:WXC.south?"north":"south"},
    weather:{source:raw.src,year:raw.year,zone:raw.zone||"Asia/Kolkata",latitude:raw.lat,longitude:raw.lon,grid:raw.grid,url:raw.url},
    model:"Isotropic sky, albedo 0.2. One shaded cell centre removes the module beam.",cutoff:c,margin:res.dS-c,
    screening:res.dS>c?"cyclic":"TCT",scope:$("scope").textContent,assumptions:$("basis").textContent,results:res};
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  a.download="roof-screen.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
$("share").onclick=async()=>{
  const url=new URL(location.href);
  const config={...st,city:st.site==="_other"?st.city:null};
  url.hash=new URLSearchParams({roof:JSON.stringify(config)});
  try {await navigator.clipboard.writeText(url.href);$("feedback").textContent="Copied. Searched cities use the latest full year.";}
  catch {window.prompt("Copy the roof link",url.href);}
};
if(location.protocol==="file:")$("share").hidden=true;
$("cutT").innerHTML = [["154.8 W, domestic, cable + connectors + labour", CUTOFFS.M155.dom.full], ["154.8 W, domestic, cable only", CUTOFFS.M155.dom.cable],
  ["450 W, domestic, cable + connectors + labour", CUTOFFS.M450.dom.full], ["450 W, domestic, cable only", CUTOFFS.M450.dom.cable], ["450 W, non-domestic, cable only", CUTOFFS.M450.nondom.cable]]
  .map(([n, c]) => `<tr><td>${n}</td><td>${c.dealer.toFixed(6)}</td><td>${c.list.toFixed(6)}</td></tr>`).join("");
function layout(){return res.dS>cutoff()?"CYCLIC":"TCT";}
function clearRecommendation(){
  $("recommended").hidden=true;
  $("advice").textContent="";
  $("jump").textContent="View result ↑";
  if($("diagram").open)$("diagram").close();
}
function moduleID(i){return "ABCDEFGHI"[i%9]+(1+Math.floor(i/9));}
function mapping(){
  const labels=layout()==="CYCLIC"?CYC:TCTL;
  const groups=Array.from({length:9},()=>[]);
  labels.forEach((row,i)=>groups[row].push(i));
  for(const group of groups)group.sort((a,b)=>a%9-b%9);
  return {labels,groups};
}
const colors=["#1b49ad","#006f66","#95344d","#683db1","#935300","#116487","#8d386e","#42641a","#414e68"];
function topology(electrical,highlight=-1,selected=-1){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1260;
  const ctx=canvas.getContext("2d"),{labels,groups}=mapping();
  ctx.scale(3,3);ctx.fillStyle="#fff";ctx.fillRect(0,0,420,420);
  ctx.textAlign="center";ctx.textBaseline="middle";
  function text(s,x,y,size=14,color="#152b48"){
    ctx.font="bold "+size+"px Arial, sans-serif";ctx.fillStyle=color;ctx.fillText(s,x,y);
  }
  function line(x,y,X,Y){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.lineWidth=1.6;
    ctx.strokeStyle="#233855";ctx.stroke();
  }
  if(electrical){
    for(let i=0;i<=9;i++){line(52,30+40*i,396,30+40*i);text("J"+i,26,30+40*i,12,"#455976");}
    line(224,18,224,30);line(224,390,224,402);
    text("−",224,10,18);text("+",224,410,18);
  }else{
    text("Rear · "+(south()?"South":"North"),210,13);
    text("Front · "+(south()?"North":"South"),210,405);
    text(south()?"E":"W",12,221);text(south()?"W":"E",408,221);
    for(let i=0;i<9;i++)text("ABCDEFGHI"[i],58+39*i,33);
  }
  for(let r=0;r<9;r++){
    const y=electrical?50+40*r:57+39*r;
    text(electrical?"R"+(r+1):r+1,electrical?26:29,y);
    for(let col=0;col<9;col++){
      const x=electrical?64+40*col:58+39*col;
      const i=electrical?groups[r][col]:9*r+col, row=labels[i];
      if(electrical){
        line(x,y-20,x,y+20);
        ctx.fillStyle="#233855";
        for(const pos of [y-20,y+20]){ctx.beginPath();ctx.arc(x,pos,2.2,0,Math.PI*2);ctx.fill();}
      }
      const muted=highlight>=0 && highlight!==row, h=electrical?25:35;
      ctx.fillStyle=muted?"#e3e9f1":colors[row];
      ctx.fillRect(x-17,y-h/2,34,h);
      if(i===selected){ctx.lineWidth=3;ctx.strokeStyle="#ffbc18";ctx.strokeRect(x-16,y-h/2+1,32,h-2);}
      text(moduleID(i),x,y+1,15,muted?"#46556a":"#fff");
    }
  }
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",electrical?"Nine parallel groups connected in series. Choose a row for its module IDs.":"Roof grid A through I, positions 1 to 9 from rear to front.");
  return canvas;
}
function junction(groups,j){
  const terminals=[];
  if(j>0) terminals.push(groups[j-1].map(p=>moduleID(p)+"+"));
  if(j<9) terminals.push(groups[j].map(p=>moduleID(p)+"−"));
  return {name:"J"+j+(j===0?" · Array −":j===9?" · Array +":""),terminals};
}
function tracePanel(p,{groups,labels}){
  const row=labels[p],col=p%9,id=moduleID(p);
  $("panelPick").value=String(p);
  $("traceRow").textContent="Electrical row "+(row+1);
  const svg=$("pathView");
  svg.setAttribute("aria-label",id+" negative at J"+row+", positive at J"+(row+1));
  let html='<path d="M42 42H298" stroke="currentColor" stroke-width="2"/>';
  for(const [k,x] of [[row-1,42],[row,170],[row+1,298]]){
    const panel=groups[k]?.[col],output=panel===undefined;
    const title=output?(k<0?"Array −":"Array +"):"− "+moduleID(panel)+" +";
    html+='<rect x="'+(x-41)+'" y="23" width="82" height="38" rx="6" fill="'+(output?"#344359":colors[k])+'" />'+
      '<text x="'+x+'" y="47" text-anchor="middle" fill="white" font-size="15" font-weight="bold">'+title+'</text>';
  }
  for(const [j,x] of [[row,106],[row+1,234]]){
    html+='<g fill="currentColor"><circle cx="'+x+'" cy="42" r="4"/><text x="'+x+'" y="32" text-anchor="middle" font-size="14">J'+j+'</text></g>';
  }
  svg.innerHTML=html;
  $("nodes").innerHTML=[row,row+1].map(j=>{
    const {name,terminals}=junction(groups,j);
    const lines=terminals.map(list=>'<p>'+list.map(t=>'<span>'+(t.startsWith(id)?'<mark>'+t+'</mark>':t)+'</span>').join("")+'</p>').join("");
    return '<div><strong>'+id+(j===row?"−":"+")+' → '+name+'</strong>'+lines+'</div>';
  }).join("");
}
function showRows(p){
  const row=Number($("rowPick").value),map=mapping();
  tracePanel(p,map);
  $("physical").replaceChildren(topology(false,row,p));
  $("electrical").replaceChildren(topology(true,row,p));
  $("rowList").textContent=row<0?"Gold outlines identify the traced panel.":"Row "+(row+1)+" · "+map.groups[row].map(moduleID).join(", ");
}
function selectPanel(p){
  $("rowPick").value=String(mapping().labels[p]);
  showRows(p);
}
$("panelPick").replaceChildren(...Array.from({length:81},(_,i)=>new Option(moduleID(i),i)));
$("panelPick").onchange=()=>selectPanel(Number($("panelPick").value));
$("rowPick").replaceChildren(new Option("All rows","-1"),...colors.map((_,i)=>new Option("Row "+(i+1),i)));
$("rowPick").onchange=()=>{
  const row=Number($("rowPick").value),p=Number($("panelPick").value);
  showRows(row<0?p:mapping().groups[row][p%9]);
};
for(const electrical of [false,true]){
  $(electrical?"electrical":"physical").onclick=e=>{
    const box=e.currentTarget.firstChild.getBoundingClientRect();
    const x=(e.clientX-box.left)*420/box.width,y=(e.clientY-box.top)*420/box.height;
    const c=Math.round(electrical?(x-64)/40:(x-58)/39);
    const r=Math.round(electrical?(y-50)/40:(y-57)/39);
    if(c<0||c>8||r<0||r>8)return;
    selectPanel(electrical?mapping().groups[r][c]:9*r+c);
    $("trace").scrollIntoView({block:"center"});
  };
}
$("wiring").onclick=()=>{
  stop();
  $("diagramTitle").textContent=layout()+" wiring diagram";
  $("diagramNote").textContent="Each electrical row contains nine modules in parallel. The nine rows connect in series. The front edge faces "+(south()?"north.":"south.");
  $("rowPick").value="-1";showRows(activeModule??0);
  $("diagram").showModal();$("diagram").scrollTop=0;
};
$("closeDiagram").onclick=()=>$("diagram").close();

// Render printable A4 pages locally. Embedding the browser-rendered page
// preserves non-Latin city names without a font service or a PDF dependency.
function pdfPages(pages){
  const parts=[],offsets=[0],encoder=new TextEncoder();let size=0;
  function add(v){const bytes=typeof v==="string"?encoder.encode(v):v;parts.push(bytes);size+=bytes.length;}
  function object(s){offsets.push(size);add((offsets.length-1)+" 0 obj\n"+s+"\nendobj\n");}
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  const kids=pages.map((_,i)=>(3+3*i)+" 0 R").join(" ");
  object("<< /Type /Pages /Kids ["+kids+"] /Count "+pages.length+" >>");
  pages.forEach((canvas,i)=>{
    const n=3+3*i;
    const jpeg=Uint8Array.from(atob(canvas.toDataURL("image/jpeg",.96).split(",")[1]),c=>c.charCodeAt(0));
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Img ${n+2} 0 R >> >> /Contents ${n+1} 0 R >>`);
    const draw="q\n595 0 0 842 0 0 cm\n/Img Do\nQ\n";
    object("<< /Length "+draw.length+" >>\nstream\n"+draw+"endstream");
    offsets.push(size);
    add(`${n+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    add(jpeg);add("\nendstream\nendobj\n");
  });
  const start=size;
  add("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const offset of offsets.slice(1))add(String(offset).padStart(10,"0")+" 00000 n \n");
  add("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
function downloadReport(){
  const page=document.createElement("canvas");page.width=1785;page.height=2526;
  let ctx=page.getContext("2d");ctx.scale(3,3);
  const ink="#122843",blue="#123d9a";
  function block(y,h,col){ctx.fillStyle=col;ctx.fillRect(0,y,595,h);}
  function label(s,x,y,sz=11,bold=false,color=ink,max=535){
    ctx.font=(bold?"bold ":"")+sz+"px Arial, sans-serif";ctx.fillStyle=color;ctx.fillText(s,x,y,max);
  }
  block(0,842,"white");block(0,60,blue);
  label("Rooftop PV screening report",30,37,20,true,"white");
  label("v"+version+"   /   "+new Date().toISOString().slice(0,10),452,36,10,true,"white");
  block(60,116,"#eef3ff");
  label("RECOMMENDED LAYOUT",30,83,10,true,blue);
  label(layout(),30,117,30,true,blue);
  label("ΔS = "+res.dS.toFixed(6),305,89,15,true);
  label("Cutoff "+cutoff().toFixed(6)+"    Margin "+(res.dS-cutoff()).toFixed(6),305,111,11);
  label($("scope").textContent,30,139,11,true);
  label($("vText").textContent,30,159);
  label("Site and array",30,199,14,true,blue);
  const f=footprint(st.mod,st.tilt), pick=k=>$(k).selectedOptions[0].textContent;
  label($("wxNote").textContent,30,218);
  label(`9 × 9   /   ${pick("mod")}   /   ${st.tilt}° tilt   /   ${f.Wa.toFixed(2)} × ${f.D.toFixed(2)} m footprint   /   ${st.h0} m front clearance`,30,237);
  label([pick("tar"),pick("price")+" price",pick("cost")].join("   /   "),30,256);
  label(`S TCT   ${res.S_TCT.toFixed(6)}       S cyclic   ${res.S_CYC.toFixed(6)}       Shaded hours   ${res.shadedH} of ${res.sunH}`,30,278,11,true);
  label("Obstacles above roof",30,305,14,true,blue);
  if(!st.obs.length)label("No obstacles",30,325);
  st.obs.forEach((o,i)=>{
    const edge=o.edge==="south"?(south()?"north":"south"):o.edge;
    const size=o.type==="parapet"?"full side, 0.2 m thick":`${o.a} × ${o.b} m, centre ${o.pos} m from ${o.edge==="south"?"west":"front"}`;
    label(`${i+1}. ${TYPES[o.type]} · ${edge} · gap ${o.dist} m · height ${o.h} m · ${size}`,30,325+17*i,10);
  });
  label("Roof positions",30,390,14,true,blue);
  label("Electrical connections",310,390,14,true,blue);
  ctx.drawImage(topology(false),30,398,255,255);
  ctx.drawImage(topology(true),310,398,255,255);
  label("IDs match across maps. On the right, each panel has + above and − below.",30,674);
  label("Each row has nine modules in parallel. See page 2 for shared junctions.",30,692);
  block(715,127,"#eff3f8");
  label("Screening limits",30,739,12,true);
  label("The cutoff uses Delhi tariffs and Indian cable prices at 25° tilt. No site-specific payback is calculated.",30,758,10);
  label("One shaded cell centre removes the module beam. Diffuse light and ground reflection remain.",30,775,10);
  label("Conceptual wiring only. Have a qualified PV designer check polarity, ratings, protection and cable routing.",30,792,10);
  label("naagdant.github.io/tct-or-cyclic/     ·     1 / 2",30,820,10,true,blue);
  const sheet=page.cloneNode(false);
  ctx=sheet.getContext("2d");ctx.scale(3,3);
  block(0,842,"white");block(0,60,blue);
  label(layout()+"   /   Panel connections",30,38,20,true,"white");
  label("v"+version,516,36,10,true,"white");
  label($("wxNote").textContent,30,83,10);
  label("Each J label is one shared electrical connection. Panel IDs match the roof map on page 1.",30,105);
  label("Read each sign as the terminal of that panel. J0 and J9 are the array outputs.",30,124);
  const {groups}=mapping();
  for(let j=0;j<=9;j++){
    const {name,terminals}=junction(groups,j),y=142+j*56;
    block(y,54,j%2?"#f5f7fa":"#eaf0fc");
    label(name,30,y+31,11,true,blue);
    terminals.forEach((list,k)=>list.forEach((t,c)=>label(t,138+46*c,y+(terminals.length===1?31:21+20*k),12,true)));
  }
  label("Example   ·   "+moduleID(groups[0][0])+"− and "+moduleID(groups[1][0])+"+ share J1 with the other 16 terminals listed for J1.",30,725,11,true);
  label("This schematic shows electrical continuity only. Junction labels do not specify physical connectors.",30,751,10);
  label("A qualified PV designer must verify polarity, voltage and current limits, fault protection, isolation,",30,768,10);
  label("cable routing and inverter compatibility before installation.",30,785,10);
  label("naagdant.github.io/tct-or-cyclic/     ·     2 / 2",30,820,10,true,blue);
  const a=document.createElement("a");a.href=URL.createObjectURL(pdfPages([page,sheet]));
  a.download="PV-"+layout()+"-report.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$("download").onclick=$("diagramDownload").onclick=downloadReport;

const studio=mountStudio({
  state:()=>({st,res,w:WXC,i:hourIndex(),playing:!!timer,busy:$("actions").hidden&&!!raw}),
  change:o=>{fixPos(o);edit()},preset:k=>{setPreset(k);drawObs();run()},
  add:(type,edge)=>{st.obs.push(fixPos({type,edge,dist:1,pos:"mid",...DEF[type]}));edit()},
  remove:i=>{st.obs.splice(i,1);edit()},stop,cutoff
});
restore();studio.start();loadSite();
}
