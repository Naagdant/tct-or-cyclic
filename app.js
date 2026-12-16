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
 ["No obstacle", []]
];
let WX = null, st = null, res = null, view = "T", timer = null;
const S0 = { site: "Delhi", mod: "M450", h0: 0.5, tilt: 25, tar: "dom", price: "dealer", cost: "full", obs: [], city: null };
const version = "1.1";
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
    ...PRESETS.map(([s],k)=>new Option(s.replaceAll("south",front),k)));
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
  clearInterval(timer);timer=null;$("play").textContent="Play day";
}
function reset(title,note){
  clearTimeout(pending);stop();raw=WXC=res=null;
  $("vTitle").textContent=title;$("verdict").className="verdict";
  for(const id of ["scope","basis","vText","vNum","rowsCap","feedback","bars","plan","months"]) $(id).replaceChildren();
  for(const id of ["kT","kC","kH"]) $(id).textContent="–";
  for(const id of ["actions","gauge","monthly","retry"]) $(id).hidden=true;
  plan.hidden=true;$("wxNote").textContent=note;
}
function begin(title,note){
  controller?.abort();controller=new AbortController();
  reset(title,note);sync();drawObs();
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
  $("vTitle").textContent="Computing…";
  pending=setTimeout(()=>{
    res=annual(WXC,st.obs,st.mod,st.h0);
    plan.hidden=false;$("actions").hidden=false;$("monthly").hidden=false;
    activeModule=null;verdict();drawPlan();
  },30);
}
function verdict(){
  const c=cutoff(),d=res.dS,margin=d-c,cyc=d>c,near=Math.abs(margin)<.25*c;
  const indicative=st.site!=="Delhi"||st.tilt!==25;
  const name=st.site==="_other"?st.city.name:st.site;
  $("scope").textContent=indicative ? `${name} · Indicative only · Delhi assumptions · ${st.tilt}°` : "New Delhi · Calibration conditions · 25°";
  $("verdict").className="verdict "+(cyc?"cyc":"tct");
  $("vTitle").textContent=cyc?"Screen favours cyclic":"Screen favours TCT";
  $("vNum").textContent="ΔS = "+d.toFixed(6);
  $("vText").textContent=!res.shadedH?"No direct-beam shade was detected at sampled cell centres.":
    d===0?"Both layouts have equal annual row imbalance.":
    d<0?"Cyclic has higher annual row imbalance.":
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
    `Module ${Math.floor(p/9)+1}, ${p%9+1} · shaded in ${(100*res.freq[p]).toFixed(2)}% of sampled sun hours`;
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
  rows(i, sh);
}
function rows(i, sh) {
  const w = WXC;
  if (i < 0) { $("bars").innerHTML = ""; $("rowsCap").textContent = current()?.above===false?"Sun below the horizon.":"No positive irradiance sample at this time."; return; }
  const G = w.G[i], D = w.D[i], a = rowCV(sh, G, D, TCTL), b = rowCV(sh, G, D, CYC), mx = 9 * G || 1;
  $("rowsCap").textContent = `Blue: TCT, CV ${a.cv.toFixed(3)}. Orange: cyclic, CV ${b.cv.toFixed(3)}. Plane-of-array irradiance ${Math.round(G)} W/m².`;
  $("bars").innerHTML = Array.from({ length: 9 }, (_, k) => `<div class="bar"><span>Row ${k + 1}</span><div><i style="width:${100 * a.rows[k] / mx}%"></i><i class="c" style="width:${100 * b.rows[k] / mx}%"></i></div></div>`).join("");
}
$("day").oninput=()=>{stop();setDay(current()?.t??9);drawPlan();};
$("hour").oninput=()=>{stop();drawPlan();};
$("vT").onclick = () => { view = "T"; $("vT").setAttribute("aria-pressed", "true"); $("vC").setAttribute("aria-pressed", "false"); drawPlan(); };
$("vC").onclick = () => { view = "C"; $("vC").setAttribute("aria-pressed", "true"); $("vT").setAttribute("aria-pressed", "false"); drawPlan(); };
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
$("download").onclick=()=>{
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
restore();loadSite();
}
