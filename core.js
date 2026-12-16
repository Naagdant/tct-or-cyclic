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

function footprint(mod) { const m = MODS[mod]; return { Wa: N * m.W, D: N * m.H * Math.cos(TILT * Math.PI / 180), L: N * m.H }; }

// obstacle {type, edge, dist, pos, a (along edge), b (away), h} -> plan box [x0,x1,y0,y1,h]
function obsBox(o, mod) {
  const f = footprint(mod); let a = o.a, b = o.b, pos = o.pos;
  const Ledge = o.edge === "south" ? f.Wa : f.D;
  if (o.type === "parapet") { a = Ledge; b = 0.2; pos = Ledge / 2; }
  if (o.edge === "south") return [pos - a / 2, pos + a / 2, -o.dist - b, -o.dist, o.h];
  if (o.edge === "east") return [f.Wa + o.dist, f.Wa + o.dist + b, pos - a / 2, pos + a / 2, o.h];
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
function shadowHulls(el, az, boxes, H0) {
  const b = TILT * Math.PI / 180, nrm = [0, -Math.sin(b), Math.cos(b)], ups = [0, Math.cos(b), Math.sin(b)];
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
  const CELLS = cells(mod), boxes = obstacles.map(o => obsBox(o, mod));
  let gs = 0, nT = 0, nC = 0, shadedH = 0; const freq = new Float64Array(81);
  for (let i = 0; i < wx.n; i++) {
    const G = wx.G[i], B = wx.B[i], D = wx.D[i]; gs += G;
    if (B <= 0 || !boxes.length) continue;
    const sh = shadedModules(shadowHulls(wx.el[i], wx.az[i], boxes, H0), CELLS);
    let any = 0; for (let p = 0; p < 81; p++) if (sh[p]) { any = 1; freq[p]++; }
    if (!any) continue;
    shadedH++;
    nT += G * rowCV(sh, G, D, TCTL).cv; nC += G * rowCV(sh, G, D, CYC).cv;
  }
  const S_TCT = gs > 0 ? nT / gs : 0, S_CYC = gs > 0 ? nC / gs : 0;
  return { S_TCT, S_CYC, dS: S_TCT - S_CYC, shadedH, sunH: wx.n, freq: Array.from(freq, v => v / wx.n) };
}

// frozen cutoffs of the index (Bodha et al., training roofs 0-699, New Delhi, 25-year NPV objective)
const CUTOFFS = {
  M155: { dom: { cable: { dealer: 0.014330, list: 0.022702 }, full: { dealer: 0.0213, list: 0.0405 } } },
  M450: { dom: { cable: { dealer: 0.007904, list: 0.011849 }, full: { dealer: 0.0097, list: 0.0129 } },
          nondom: { cable: { dealer: 0.005760, list: 0.009712 } } }
};

if (typeof module !== "undefined") module.exports = { MODS, cells, obsBox, shadowHulls, shadedModules, rowCV, annual, CUTOFFS, CYC, TCTL, footprint };
