// RoofScreen core: annual shading of a 9 x 9 array and the row-current index (Bodha et al.)
const MODS = {
  M155: { W: 1.0, H: 2.0, nc: 6, nr: 12, name: "154.8 W full-cell" },
  M450: { W: 1.038, H: 2.094, nc: 6, nr: 24, name: "450 W half-cut" }
};
const TILT = 25, N = 9;
const CYC = [], TCTL = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { TCTL.push(r); CYC.push(((r - c) % N + N) % N); }
const EDGES = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];

function cells(mod) {
  const m = MODS[mod], out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const xs = [], ss = [];
    for (let cr = 0; cr < m.nr; cr++) for (let cc = 0; cc < m.nc; cc++) {
      xs.push(c * m.W + (cc + 0.5) * m.W / m.nc); ss.push((N - 1 - r) * m.H + (cr + 0.5) * m.H / m.nr);
    }
    out.push({ xs, ss, x0: c * m.W, x1: (c + 1) * m.W, s0: (N - 1 - r) * m.H, s1: (N - r) * m.H });
  }
  return out;
}

function footprint(mod, tilt = TILT) { const m = MODS[mod]; return { Wa: N * m.W, D: N * m.H * Math.cos(tilt * Math.PI / 180), L: N * m.H }; }

// obstacle {type, edge, dist, pos, a (along edge), b (away), h} -> plan box [x0,x1,y0,y1,h]
function obsBox(o, mod, tilt = TILT, south = false) {
  const f = footprint(mod, tilt); let a = o.a, b = o.b, pos = o.pos;
  const edge = south && o.edge !== "south" ? (o.edge === "east" ? "west" : "east") : o.edge;
  if (south && o.edge === "south") pos = f.Wa - pos;
  const Ledge = edge === "south" ? f.Wa : f.D;
  if (o.type === "parapet") { a = Ledge; b = 0.2; pos = Ledge / 2; }
  if (edge === "south") return [pos - a / 2, pos + a / 2, -o.dist - b, -o.dist, o.h];
  if (edge === "east") return [f.Wa + o.dist, f.Wa + o.dist + b, pos - a / 2, pos + a / 2, o.h];
  return [-o.dist - b, -o.dist, pos - a / 2, pos + a / 2, o.h];
}

function hull(P) {
  P = P.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up);
}

// shadow hulls of all boxes on the array plane (x, s) for one sun position
function shadowHulls(el, az, boxes, H0, tilt = TILT) {
  const b = tilt * Math.PI / 180, nrm = [0, -Math.sin(b), Math.cos(b)], ups = [0, Math.cos(b), Math.sin(b)];
  const e = el * Math.PI / 180, a = az * Math.PI / 180;
  const s = [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)];
  const ns = s[1] * nrm[1] + s[2] * nrm[2]; if (ns <= 1e-12) return [];
  const out = [];
  for (const [x0, x1, y0, y1, h] of boxes) {
    const V = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, h]) V.push([x, y, z]);
    const f = V.map(v => v[1] * nrm[1] + (v[2] - H0) * nrm[2]);
    const pts = [];
    for (let i = 0; i < 8; i++) if (f[i] >= 0) pts.push([V[i][0] - f[i] / ns * s[0], V[i][1] - f[i] / ns * s[1], V[i][2] - f[i] / ns * s[2]]);
    for (const [i, j] of EDGES) if (f[i] * f[j] < 0) { const t = f[i] / (f[i] - f[j]); pts.push([0, 1, 2].map(k => V[i][k] + (V[j][k] - V[i][k]) * t)); }
    if (pts.length < 3) continue;
    const P2 = pts.map(p => [p[0], p[1] * ups[1] + (p[2] - H0) * ups[2]]);
    const Hh = hull(P2); if (Hh.length >= 3) out.push(Hh);
  }
  return out;
}

function inHull(H, x, y) {
  for (let i = 0, n = H.length; i < n; i++) {
    const [ax, ay] = H[i], [bx, by] = H[(i + 1) % n];
    if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) <= 0) return false;
  }
  return true;
}

function shadedModules(hulls, CELLS) {
  const sh = new Uint8Array(81); if (!hulls.length) return sh;
  const bb = hulls.map(H => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of H) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return [a, b, c, d]; });
  for (let p = 0; p < 81; p++) {
    const m = CELLS[p];
    for (let k = 0; k < hulls.length && !sh[p]; k++) {
      const [a, b, c, d] = bb[k]; if (b < m.x0 || a > m.x1 || d < m.s0 || c > m.s1) continue;
      const H = hulls[k];
      for (let q = 0; q < m.xs.length; q++) if (inHull(H, m.xs[q], m.ss[q])) { sh[p] = 1; break; }
    }
  }
  return sh;
}

function rowCV(sh, G, D, lab) {
  const rows = new Float64Array(9);
  for (let p = 0; p < 81; p++) rows[lab[p]] += sh[p] ? D : G;
  let m = 0; for (const v of rows) m += v; m /= 9;
  if (m <= 0) return { cv: 0, rows };
  let s = 0; for (const v of rows) s += (v - m) ** 2;
  return { cv: Math.sqrt(s / 9) / m, rows };
}

// annual index for one roof
function annual(wx, obstacles, mod, H0) {
  const tilt = wx.tilt ?? TILT, CELLS = cells(mod), boxes = obstacles.map(o => obsBox(o, mod, tilt, wx.south));
  const months = Array.from({length:12},()=>({weight:0,delta:0}));
  const year = wx.year || 2001;
  let gs = 0, nT = 0, nC = 0, shadedH = 0; const freq = new Float64Array(81);
  for (let i = 0; i < wx.n; i++) {
    const G = wx.G[i], B = wx.B[i], D = wx.D[i]; gs += G;
    const month = months[new Date(Date.UTC(year,0,1+wx.d[i])).getUTCMonth()];
    month.weight += G;
    if (B <= 0 || !boxes.length) continue;
    const sh = shadedModules(shadowHulls(wx.el[i], wx.az[i], boxes, H0, tilt), CELLS);
    let any = 0; for (let p = 0; p < 81; p++) if (sh[p]) { any = 1; freq[p]++; }
    if (!any) continue;
    shadedH++;
    const tct = G * rowCV(sh,G,D,TCTL).cv, cyc = G * rowCV(sh,G,D,CYC).cv;
    nT += tct; nC += cyc; month.delta += tct-cyc;
  }
  const S_TCT = gs > 0 ? nT / gs : 0, S_CYC = gs > 0 ? nC / gs : 0;
  return { S_TCT, S_CYC, monthly: months.map(m=>m.weight ? m.delta/m.weight : null), dS: S_TCT - S_CYC, shadedH, sunH: wx.n, freq: Array.from(freq, v => v / wx.n) };
}


// ---- weather: sun position (NOAA) and isotropic plane-of-array irradiance
const rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
function sunpos(ms, lat, lon) {
  const jd = ms / 86400000 + 2440587.5, T = (jd - 2451545) / 36525;
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T), e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T), Mr = rad(M);
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const om = 125.04 - 1934.136 * T, lam = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(om));
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(om));
  const dec = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))), y = Math.tan(rad(eps) / 2) ** 2;
  const eot = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * Mr));
  const mins = ((ms / 60000) % 1440 + 1440) % 1440, tst = ((mins + eot + 4 * lon) % 1440 + 1440) % 1440;
  let ha = tst / 4 - 180; if (ha < -180) ha += 360;
  const la = rad(lat), cz = Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(rad(ha))));
  const z = Math.acos(cz); let el = 90 - deg(z);
  const den = Math.cos(la) * Math.sin(z); let az = 180;
  if (Math.abs(den) > 1e-9) { const ca = Math.max(-1, Math.min(1, (Math.sin(la) * cz - Math.sin(dec)) / den)); az = deg(Math.acos(ca)); az = ha > 0 ? (az + 180) % 360 : (540 - az) % 360; }
  let r = 0; if (el > 85) r = 0; else if (el > 5) { const t = Math.tan(rad(el)); r = 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5; }
  else if (el > -0.575) r = 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711))); else r = -20.774 / Math.tan(rad(el));
  return { el: el + r / 3600, az };
}
// raw: {n, d, t, el, az, ghi, dni, dhi, lat}; returns POA (equator-facing) for any tilt. Southern sites are rotated by 180 deg.
function poa(raw, tilt) {
  const b = rad(tilt), cb = Math.cos(b), sb = Math.sin(b), south = raw.lat < 0, G = [], B = [], D = [], az = [];
  for (let i = 0; i < raw.n; i++) {
    const a = south ? (raw.az[i] + 180) % 360 : raw.az[i], z = rad(90 - raw.el[i]);
    const cai = Math.cos(z) * cb + Math.sin(z) * sb * Math.cos(rad(a - 180));
    const bb = Math.max(0, raw.dni[i] * cai), dd = raw.dhi[i] * (1 + cb) / 2 + raw.ghi[i] * 0.2 * (1 - cb) / 2;
    B.push(bb); D.push(dd); G.push(bb + dd); az.push(a);
  }
  return { year:raw.year, n: raw.n, d: raw.d, t: raw.t, el: raw.el, az, G, B, D, tilt, south, src: raw.src };
}
// Radiation is a mean over the hour ENDING at each UTC Unix timestamp.
// Fetch a day on either side so the local calendar year is fully covered.
function archiveURL(site, year) {
  const params = new URLSearchParams({
    latitude: site.lat, longitude: site.lon, models: "era5",
    start_date: (year - 1) + "-12-31", end_date: (year + 1) + "-01-01",
    hourly: "shortwave_radiation,direct_normal_irradiance,diffuse_radiation",
    timezone: "GMT", timeformat: "unixtime"
  });
  return "https://archive-api.open-meteo.com/v1/archive?" + params;
}

function fromOpenMeteo(j, site, year) {
  const H = j.hourly;
  if (!site.zone || !Number.isInteger(year) || !Number.isFinite(site.lat) ||
      !Number.isFinite(site.lon) || !Number.isFinite(j.latitude) ||
      !Number.isFinite(j.longitude) || j.utc_offset_seconds !== 0) {
    throw Error("Invalid coordinates or time zone.");
  }
  const keys = ["shortwave_radiation","direct_normal_irradiance","diffuse_radiation"];
  const start = Date.UTC(year-1,11,31)/1000, end = Date.UTC(year+1,0,2)/1000;
  const count = (end-start)/3600;
  if (!H || !["time", ...keys].every(k => Array.isArray(H[k]) && H[k].length === count)) {
    throw Error("Incomplete hourly archive.");
  }
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone:site.zone, year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZoneName:"shortOffset"
  });
  const out = {lat:site.lat, lon:site.lon, year, zone:site.zone, grid:[j.latitude,j.longitude],
    src:"Open-Meteo ERA5 · "+year, n:0, d:[], t:[], el:[], az:[], ghi:[], dni:[], dhi:[],
    slots:[], url:archiveURL(site,year)};
  for (let i=0; i<count; ++i) {
    if (H.time[i] !== start+i*3600) throw Error("Missing or unordered UTC hours.");
    const mid = H.time[i]*1000-1800000;
    const p = Object.fromEntries(clock.formatToParts(mid).map(v=>[v.type,v.value]));
    if (+p.year !== year) continue;
    if (!keys.every(k=>Number.isFinite(H[k][i]) && H[k][i]>=0)) {
      throw Error("Missing or invalid radiation in the selected year.");
    }
    const d = (Date.UTC(year,+p.month-1,+p.day)-Date.UTC(year,0,1))/86400000;
    const t = +p.hour+(+p.minute)/60, s = sunpos(mid,site.lat,site.lon);
    const lit = s.el>0 && H.shortwave_radiation[i]>0;
    out.slots.push({d,t,ms:mid,label:p.hour+":"+p.minute+" "+p.timeZoneName,
      index:lit ? out.n : -1, above:s.el>0});
    if (!lit) continue;
    out.d.push(d); out.t.push(t); out.el.push(s.el); out.az.push(s.az);
    out.ghi.push(H.shortwave_radiation[i]); out.dni.push(H.direct_normal_irradiance[i]);
    out.dhi.push(H.diffuse_radiation[i]); out.n++;
  }
  if (!out.n) throw Error("No usable daylight observations.");
  return out;
}

// frozen cutoffs of the index (Bodha et al., training roofs 0-699, New Delhi, 25-year NPV objective)
const CUTOFFS = {
  M155: { dom: { cable: { dealer: 0.014330, list: 0.022702 }, full: { dealer: 0.0213, list: 0.0405 } } },
  M450: { dom: { cable: { dealer: 0.007904, list: 0.011849 }, full: { dealer: 0.0097, list: 0.0129 } },
          nondom: { cable: { dealer: 0.005760, list: 0.009712 } } }
};

if (typeof module !== "undefined") module.exports = { archiveURL, sunpos, poa, fromOpenMeteo, MODS, cells, obsBox, shadowHulls, shadedModules, rowCV, annual, CUTOFFS, CYC, TCTL, footprint };
