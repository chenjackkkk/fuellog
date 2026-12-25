// 大地名流 2.0 125（SJ25TU，前碟後鼓）的幾何。輪廓與稜線照官網側面、正面、背面圖描出，
// 比例依原廠規格：全長 1810、軸距 1250、全高 1090 mm，輪胎 100/90-10，前碟盤 220 mm。
// 世界座標：x 朝車頭、y 朝上、z 朝車身右側，單位公分。

// 側視圖座標 (px, py, 半寬) → 世界座標。官網側面圖並非正側面：由八張圖的共同特徵點反算，
// 相機距離約 7 公尺、俯角約 4.5 度，左側圖往車頭偏 8.6 度、右側圖偏 6.1 度。這裡把透視還原。
const camera = (turn, tilt, u, v, s) => ({ c: Math.cos(turn), n: Math.sin(turn), cp: Math.cos(tilt), sp: Math.sin(tilt), u: 350 + u, v: 233.5 + v, k: s * 696 });
const S = 3.2; // 側面圖每公分的像素
const LEFT = camera(.1501, .0829, -32, 2.9, 3.197), RIGHT = camera(.1065, .0747, -33.5, 2.7, 3.194);
function P(px, py, w = 0, side = -1, { c, n, cp, sp, u, v, k } = LEFT) {
  const a = (px - u) / k, b = (v - py) / k, m11 = a * n * cp - c, m12 = a * sp, m21 = n * (b * cp - sp), m22 = cp + b * sp;
  const r1 = a * (696 - w * c * cp) - w * n, r2 = b * (696 - w * c * cp) + w * c * sp, det = m11 * m22 - m12 * m21;
  return [(r1 * m22 - m12 * r2) / det, 54 + (m11 * r2 - m21 * r1) / det, side * w];
}
/** 世界座標（左右視為對稱）→ 左側圖座標 */
function toLeft([x, y, z]) {
  const { c, n, cp, sp, u, v, k } = LEFT, w = Math.abs(z), rz = x * n + w * c, f = k / (696 - (y - 54) * sp - rz * cp);
  return [u + (w * n - x * c) * f, v - ((y - 54) * cp - rz * sp) * f];
}
/** 右側視圖座標 */
const R = (px, py, w) => P(700 - px, py, w, 1, RIGHT);
const flipX = pts => pts.map(q => [700 - q[0], ...q.slice(1)]);

export const AXLE = 21.7, FRONT = 62.5, REAR = -62.5;

// 材質：顏色、光澤、金屬感、紋理（1 坐墊織紋、2 皮革、3 咬花塑膠）
const M = {
  blue: ['#5c7094', .5, .3, 0], blueDark: ['#435370', .3, .2, 0],
  black: ['#4a4c52', .34, 0, 3], skirt: ['#222326', .5, 0, 3], satin: ['#4a4d53', .42, 0, 3], shield: ['#686b71', .46, 0, 3], gloss: ['#17181b', .9, 0, 0], dark: ['#0d0e10', .05, 0, 0], frame: ['#25272a', .5, 0, 0],
  seat: ['#676a70', .3, 0, 1], leather: ['#55585d', .36, 0, 2], rubber: ['#1f2023', .25, 0, 0],
  engine: ['#5b5e64', .42, 0, 3], cast: ['#74777b', .42, .45, 3], silver: ['#c3c7cb', .72, .8, 0], chrome: ['#e4e7ea', .95, 1, 0],
  fork: ['#1b1c1f', .95, .1, 0], rim: ['#1d1e21', .8, .05, 0], red: ['#e02a1d', .55, 0, 0], visor: ['#8494ae', .92, .1, 0], amber: ['#c8801f', .6, 0, 0], lampRed: ['#8e130e', .8, 0, 0],
  mirror: ['#dfe6ec', 1, 1, 0], gold: ['#a8905a', .6, .8, 0], flow: ['#d67806', .7, 0, 4], pool: ['#dc8400', .62, 0, 5], art: ['#ffffff', .3, 0, 0], lens: ['#ffffff', .9, 0, 0], tyre: ['#ffffff', .1, 0, 0],
};

// 貼圖圖集 2048×2048 裡的位置：[x, y, 寬, 高]
export const ATLAS = {
  name: [0, 0, 512, 160], shield: [512, 0, 160, 180], logo: [700, 0, 256, 160], signal: [1024, 0, 1024, 320],
  kymco: [0, 190, 512, 120], plate: [0, 320, 500, 312], head: [512, 320, 500, 500], tail: [1024, 330, 1024, 370],
  disc: [0, 832, 512, 512], fan: [520, 832, 500, 500], dash: [1024, 710, 630, 390], badge: [1670, 710, 128, 256], label: [1810, 710, 230, 130],
  pill: [1810, 850, 230, 70], pad: [1670, 980, 370, 120], mat: [1024, 1110, 640, 480], tread: [0, 1350, 250, 250], wall: [260, 1350, 750, 100],
};

export function buildModel() {
  const pos = [], nor = [], uvs = [], mat = [], kind = [], index = [], partOf = [], parts = [null];
  let cut = 0; // 這個索引之後是貼紙，需要透明混合
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const partId = p => { let i = parts.indexOf(p); if (i < 0) i = parts.push(p) - 1; return i; };
  const texel = (key, u, v) => { const [x, y, w, h] = ATLAS[key]; return [(x + 2 + u * (w - 4)) / 2048, (y + 2 + v * (h - 4)) / 2048]; };

  /** 輸出一片格狀曲面；g[i][j] 是世界座標 */
  function put(g, { m, part = null, closeU = false, closeV = false, uv = null, flip = false, ridge = true, tex = null, raw = false }) {
    const nu = g.length, nv = g[0].length, base = pos.length / 3, n = new Float64Array(nu * nv * 3), [c, gloss, metal, k] = M[m];
    const col = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), id = partId(part);
    const at = (i, j) => (i % nu) * nv + (j % nv);
    const face = (a, b, d) => {
      const [A, B, C] = [a, b, d].map(q => g[Math.floor(q / nv)][q % nv]), f = cross(sub(B, A), sub(C, A));
      if (Math.hypot(...f) < 1e-7) return;
      for (const q of [a, b, d]) { n[q * 3] += f[0]; n[q * 3 + 1] += f[1]; n[q * 3 + 2] += f[2]; }
      index.push(base + a, base + b, base + d); partOf.push(id);
    };
    for (let i = 0; i < nu - (closeU ? 0 : 1); i++) for (let j = 0; j < nv - (closeV ? 0 : 1); j++) {
      const a = at(i, j), b = at(i + 1, j), d = at(i + 1, j + 1), e = at(i, j + 1);
      if (flip) { face(a, d, b); face(a, e, d); } else { face(a, b, d); face(a, d, e); }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = i * nv + j, p = g[i][j];
      if (!ridge && Math.abs(p[2]) < 1e-6) n[q * 3 + 2] = 0;
      const l = Math.hypot(n[q * 3], n[q * 3 + 1], n[q * 3 + 2]) || 1;
      pos.push(...p); nor.push(n[q * 3] / l, n[q * 3 + 1] / l, n[q * 3 + 2] / l);
      const t = uv ? uv(i / (nu - (closeU ? 0 : 1) || 1), j / (nv - (closeV ? 0 : 1) || 1), p) : null;
      uvs.push(...(t && raw ? t : t && tex ? texel(tex, ...t) : [-1, -1]));
      mat.push(...col, gloss); kind.push(k + metal * .9);
    }
  }

  // ---- 曲線與曲面 ----
  /** 不等距三次 Hermite 內插；pts 是向量陣列 */
  function spline(pts, n, knots) {
    const N = pts.length;
    if (N < 3) return Array.from({ length: n + 1 }, (_, i) => ({ q: mix(pts[0], pts[N - 1], i / n), t: i / n }));
    const slope = pts.map((p, i) => p.map((v, k) => {
      const h0 = i ? knots[i] - knots[i - 1] : 0, h1 = i < N - 1 ? knots[i + 1] - knots[i] : 0;
      const d0 = i ? (v - pts[i - 1][k]) / h0 : 0, d1 = i < N - 1 ? (pts[i + 1][k] - v) / h1 : 0;
      return !i ? d1 : i === N - 1 ? d0 : (d0 * h1 + d1 * h0) / (h0 + h1);
    }));
    const out = [], span = knots[N - 1] - knots[0];
    for (let i = 0; i + 1 < N; i++) for (let s = 0; s < n + (i === N - 2 ? 1 : 0); s++) {
      const t = s / n, h = knots[i + 1] - knots[i], a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t, c = 3 * t * t - 2 * t ** 3, d = t ** 3 - t * t;
      out.push({ q: pts[i].map((v, k) => a * v + b * h * slope[i][k] + c * pts[i + 1][k] + d * h * slope[i + 1][k]), t: (knots[i] + t * h - knots[0]) / span });
    }
    return out;
  }
  const chord = rows => { // rows[i] = 點陣列；以平均弦長當參數
    const k = [0];
    for (let i = 1; i < rows.length; i++) k.push(k[i - 1] + Math.max(1e-3, rows[i].reduce((s, p, j) => s + Math.hypot(...p.map((v, a) => v - rows[i - 1][j][a])), 0) / rows[i].length));
    return k;
  };
  /**
   * 車殼曲面：rows[i][j] 是側視圖座標 [px, py, 半寬]。預設左右對稱；
   * creaseR、creaseC 指定要保留稜線的列與欄。回傳可查詢半寬的函式。
   */
  function net(rows, o) {
    const { creaseR = [], creaseC = [], n = [5, 5], sides = [-1, 1], uv = null, lift = 0, cam = LEFT, core = [15, 45, 0] } = o;
    const cutAt = (len, marks) => { const e = [0, ...marks, len - 1], out = []; for (let i = 0; i + 1 < e.length; i++) out.push([e[i], e[i + 1]]); return out; };
    const ku = chord(rows.map(r => r.map(([x, y, w]) => [x, y, w * S]))), T = rows[0].map((_, j) => rows.map(r => r[j])), kv = chord(T.map(r => r.map(([x, y, w]) => [x, y, w * S])));
    const pieces = [];
    for (const [a, b] of cutAt(rows.length, creaseR)) for (const [c, d] of cutAt(T.length, creaseC)) {
      const block = rows.slice(a, b + 1).map(r => r.slice(c, d + 1)), w = block[0].length;
      const long = spline(block.map(r => r.flat()), n[0], ku.slice(a, b + 1));
      const grid = long.map(({ q, t }) => {
        const pts = Array.from({ length: w }, (_, j) => q.slice(j * 3, j * 3 + 3));
        return spline(pts, n[1], kv.slice(c, d + 1)).map(z => ({ q: z.q, u: (ku[a] + t * (ku[b] - ku[a])) / ku.at(-1), v: (kv[c] + z.t * (kv[d] - kv[c])) / kv.at(-1) }));
      });
      pieces.push(grid);
      for (const s of sides) {
        const world = grid.map(r => r.map(({ q }) => P(q[0], q[1], Math.max(0, q[2] + lift), s, cam)));
        let out = 0; // 讓正面朝外（背面在著色時當成黑色內側）
        for (let i = 0; i + 1 < world.length; i++) for (let j = 0; j + 1 < world[0].length; j++) { const p = world[i][j], n = cross(sub(world[i + 1][j], p), sub(world[i + 1][j + 1], p)), v = sub(p, core); out += n[0] * v[0] + n[1] * v[1] + n[2] * v[2]; }
        put(world, {
        ...o, flip: out < 0, uv: o.tex && ((i, j, p) => { const e = grid[Math.round(i * (grid.length - 1))][Math.round(j * (grid[0].length - 1))]; return uv ? uv(p, e, s) : [e.u, e.v]; }),
        });
      }
    }
    /** 從 o 沿 d 射向曲面，回傳最近交點與法線（貼紙用） */
    const cast = (o, d, s) => {
      let best = null, far = Infinity;
      for (const g of pieces) for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j + 1 < g[i].length; j++) {
        const [a, b, c, e] = [g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]].map(({ q }) => P(q[0], q[1], Math.max(0, q[2] + lift), s, cam));
        for (const [B, C] of [[b, c], [c, e]]) {
          const e1 = sub(B, a), e2 = sub(C, a), n = cross(e1, e2), k = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]); if (Math.abs(k) < 1e-9) continue;
          const ao = sub(o, a), t = (ao[0] * n[0] + ao[1] * n[1] + ao[2] * n[2]) / k, m = cross(ao, d), u = (e2[0] * m[0] + e2[1] * m[1] + e2[2] * m[2]) / k, v = -(e1[0] * m[0] + e1[1] * m[1] + e1[2] * m[2]) / k;
          if (t > 0 && t < far && u >= -.002 && v >= -.002 && u + v <= 1.004) { far = t; best = { p: add(o, d, t), n: norm(n) }; }
        }
      }
      return best;
    };
    const width = (px, py) => { // 查詢曲面上某點的半寬
      let w = -1, near = 0, far = Infinity;
      for (const g of pieces) for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j + 1 < g[i].length; j++) for (const [a, b, c] of [[g[i][j].q, g[i + 1][j].q, g[i + 1][j + 1].q], [g[i][j].q, g[i + 1][j + 1].q, g[i][j + 1].q]]) {
        const d = (a[0] - px) ** 2 + (a[1] - py) ** 2;
        if (d < far) { far = d; near = a[2]; }
        if (d > 900) continue;
        const k = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]), u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / k, v = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / k;
        if (k && u >= -.01 && v >= -.01 && u + v <= 1.01) w = Math.max(w, a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]));
      }
      return w < 0 ? near : w;
    };
    return { width, cast };
  }
  /** 平滑路徑（世界座標） */
  const curve = (pts, n = 6) => spline(pts, n, chord(pts.map(p => [p]))).map(e => e.q);
  /** 沿路徑的管子；r 可為函式或陣列，flat 是截面寬高比 */
  function tube(path, r, m, part = null, { n = 10, caps = true, flat = 1, up = null } = {}) {
    const rad = i => (typeof r === 'function' ? r(i / (path.length - 1)) : Array.isArray(r) ? r[i] : r);
    let s = up;
    const g = path.map((c, i) => {
      const u = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), ref = s || (Math.abs(u[2]) < .9 ? [0, 0, 1] : [0, 1, 0]);
      const t = norm(cross(u, ref)); s = cross(t, u);
      const base = up ? s : s;
      return Array.from({ length: n }, (_, k) => { const a = k / n * 2 * Math.PI, q = rad(i); return add(add(c, base, Math.cos(a) * q * flat), t, Math.sin(a) * q); });
    });
    put(g, { m, part, closeV: true });
    if (caps) for (const [ring, c, f] of [[g[0], path[0], 1], [g.at(-1), path.at(-1), 0]]) put([ring, ring.map(() => c)], { m, part, closeV: true, flip: !!f });
  }
  /** 旋轉體：o 圓心、axis 軸向、profile = [半徑, 高度, 稜線?] */
  function lathe(o, axis, profile, m, part = null, { n = 32, tex = null, uv = null, repeat = 1 } = {}) {
    const a = norm(axis), e1 = norm(cross(a, Math.abs(a[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), e2 = cross(a, e1);
    const cuts = [0, ...profile.map((p, i) => (p[2] ? i : 0)).filter(Boolean), profile.length - 1];
    for (let c = 0; c + 1 < cuts.length; c++) {
      const prof = profile.slice(cuts[c], cuts[c + 1] + 1), seg = tex && repeat > 1 ? repeat : 1;
      const len = prof.reduce((s, p, i) => (s.push(i ? s[i - 1] + Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0), s), []);
      for (let q = 0; q < seg; q++) {
        const per = n / seg, g = Array.from({ length: seg > 1 || tex ? per + 1 : n }, (_, i) => {
          const t = (q + i / per) / seg * 2 * Math.PI;
          return prof.map(([r, h]) => add(add(add(o, a, h), e1, r * Math.cos(t)), e2, r * Math.sin(t)));
        });
        const start = nor.length;
        put(g, { m, part, closeU: !(seg > 1 || tex), tex, uv: tex && (uv || ((i, j) => [i, len[Math.round(j * (prof.length - 1))] / len.at(-1)])) });
        if (seg > 1 || tex) { // 分段輪胎：法線改用解析值，接縫才不會露出
          const slope = prof.map((_, j) => { const p = prof[Math.max(0, j - 1)], w = prof[Math.min(prof.length - 1, j + 1)]; return [w[1] - p[1], -(w[0] - p[0])]; });
          for (let i = 0, k = start; i < g.length; i++) { const t = (q + i / per) / seg * 2 * Math.PI; for (let j = 0; j < prof.length; j++, k += 3) {
            const [dr, dh] = slope[j], v = norm(add(add(e1.map(x => x * dr * Math.cos(t)), e2, dr * Math.sin(t)), a, dh)); nor[k] = v[0]; nor[k + 1] = v[1]; nor[k + 2] = v[2];
          } }
        }
      }
    }
  }
  const ball = (o, r, m, part, n = 14) => lathe(o, [0, 1, 0], Array.from({ length: 9 }, (_, i) => [r * Math.sin(i / 8 * Math.PI), -r * Math.cos(i / 8 * Math.PI)]), m, part, { n });
  const bolt = (o, axis, r = .8, m = 'silver', part = null) => lathe(o, axis, [[r, 0], [r, r * .7, 1], [r * .8, r * .9], [r * .45, r * .9, 1], [r * .4, r * .4], [0, r * .4]], m, part, { n: 12 });

  /** 耳切法三角化 */
  function fill(pts) {
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sign = Math.sign(area), id = pts.map((_, i) => i), out = [];
    const c = (a, b, d) => sign * ((b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]));
    let guard = 4000;
    while (id.length > 3 && guard--) {
      const n = id.length; let ok = false;
      for (let i = 0; i < n; i++) {
        const [ia, ib, ic] = [id[(i + n - 1) % n], id[i], id[(i + 1) % n]], [a, b, d] = [pts[ia], pts[ib], pts[ic]];
        if (c(a, b, d) <= 1e-9) continue;
        if (id.some(k => k !== ia && k !== ib && k !== ic && c(a, b, pts[k]) >= 0 && c(b, d, pts[k]) >= 0 && c(d, a, pts[k]) >= 0)) continue;
        out.push([ia, ib, ic]); id.splice(i, 1); ok = true; break;
      }
      if (!ok) { id.splice(0, 1); }
    }
    out.push(id.slice(0, 3));
    return out;
  }
  /** Chaikin 磨圓；第三個值為 1 的點保留尖角 */
  function soften(points, times = 2) {
    for (let k = 0; k < times; k++) points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length], q = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      return [a[2] ? a : q(.25), ...(b[2] ? [] : [q(.75)])];
    });
    return points;
  }
  /** 有厚度的蓋子：輪廓 + 每層 [內縮, 高度, 稜線?]，map 把 (a, b, 高度) 換成世界座標 */
  function cover(outline, levels, m, part = null, { map = (a, b, w) => P(a, b, w), soft = 2, cap = true, capM = m, uv = null, tex = null } = {}) {
    const pts = soft ? soften(outline, soft) : outline, n = pts.length;
    const ccw = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
    const inward = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [-d[1] / l * ccw, d[0] / l * ccw]; });
    const loop = ([inset, w]) => pts.map((p, i) => [p[0] + inward[i][0] * inset, p[1] + inward[i][1] * inset, typeof w === 'function' ? w(p[0], p[1]) : w]);
    const loops = levels.map(loop), cuts = [0, ...levels.map((l, i) => (l[2] ? i : 0)).filter(Boolean), levels.length - 1];
    for (let c = 0; c + 1 < cuts.length; c++) if (cuts[c + 1] > cuts[c]) put(loops.slice(cuts[c], cuts[c + 1] + 1).map(l => l.map(q => map(...q))), { m, part, closeV: true });
    if (!cap) return;
    const top = loops.at(-1), W = top.map(q => map(...q)), xs = top.map(q => q[0]), ys = top.map(q => q[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const [a, b, d] of fill(top)) { const g = [[W[a], W[b]], [W[a], W[d]]], w = [[a, b], [a, d]]; put(g, { m: capM, part, tex, uv: tex && ((i, j) => { const q = top[w[Math.round(i)][Math.round(j)]]; return uv ? uv(q) : [(q[0] - x0) / (x1 - x0), (q[1] - y0) / (y1 - y0)]; }) }); }
  }
  /** 方塊：中心、三個半軸 */
  function box(c, a, b, d, m, part = null, bevel = .25) {
    const [la, lb] = [a, b].map(v => Math.hypot(...v)), sh = k => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * (1 - k / la), j * (1 - k / lb)]);
    const ring = (k, h) => sh(k).flatMap(([i, j]) => { const e = bevel * .6; return [[i - Math.sign(i) * (j * i > 0 ? e / la : 0), j - Math.sign(j) * (j * i > 0 ? 0 : e / lb)], [i - Math.sign(i) * (j * i > 0 ? 0 : e / la), j - Math.sign(j) * (j * i > 0 ? e / lb : 0)]]; }).map(([i, j]) => add(add(add(c, a, i), b, j), d, h));
    const h = 1 - bevel / Math.hypot(...d);
    const rings = [ring(bevel, -1), ring(0, -h), ring(0, h), ring(bevel, 1)];
    for (let i = 0; i < 3; i++) put([rings[i], rings[i + 1]], { m, part, closeV: true });
    for (const r of [rings[0], rings[3]]) for (let i = 1; i < 7; i++) put([[r[0], r[i]], [r[0], r[i + 1]]], { m, part });
  }
  const both = f => { f(-1); f(1); };
  /** 板件接縫：沿側視圖座標的一條細黑線 */
  const seam = (pts, r = .14, m = 'dark', sides = [-1, 1], part = null) => { for (const s of sides) tube(curve(pts.map(q => P(q[0], q[1], q[2], s)), 5), r, m, part, { n: 5, caps: false }); };

  // ================= 車頭面板 =================
  const creaseLine = [[69.3, 266.7, 1.4], [81.5, 245.5, 1.9], [101.5, 216.3, 2.6], [122, 194.5, 3.5], [147.6, 169.6, 4.7], [176, 154.5, 7.3], [212, 141.8, 14.3], [233, 134.5, 17.2]];
  const lampTop = [[72.4, 266, 3.7], [87, 249.4, 5.8], [103, 232, 7.8], [123, 213.8, 10.1], [146, 196.6, 12.4], [166, 182.3, 14.4], [207, 160, 17.1], [230, 150, 18.2]];
  const midLine = [[70.6, 266.4, 2.6], [84, 247.2, 4.2], [102, 223.7, 5.9], [122.2, 202.8, 7.9], [147, 179.5, 10.4], [172, 163.2, 12.1], [210, 146.3, 16.2], [232, 139.6, 18]];
  const noseRows = creaseLine.map((k, i) => [k, midLine[i], lampTop[i]]), noseW = net(noseRows, { m: 'blue', n: [7, 5] });
  net(noseRows, { m: 'blue', n: [5, 3], lift: -.25 });
  // 中央凸起的脊面
  const spine = [[68.8, 266.8, 0], [80, 244.5, 0], [99.5, 215, 0], [119.5, 192.3, 0], [140, 172.8, 0]];
  const spineRows = spine.map((c, i) => [c, [(c[0] + creaseLine[i][0]) / 2, (c[1] + creaseLine[i][1]) / 2 - .3, creaseLine[i][2] / 2], creaseLine[i]]);
  net(spineRows, { m: 'blue', n: [7, 3], ridge: false });
  net(spineRows.map(r => [...r, [r[2][0] + 1.4, r[2][1] + 1, r[2][2] + .6]].map(([x, y, w]) => [x + .5, y + .5, w])), { m: 'blue', n: [7, 2], ridge: false });
  // 車頭上蓋
  net([
    [[160.5, 158, 0], [168, 148.5, 0], [180, 133.2, 0], [190, 126.8, 0], [200, 123, 0]],
    [[168, 156.4, 4], [176, 146, 4.6], [187, 133.8, 5], [196, 128.3, 5.2], [205, 125.5, 5.4]],
    [[185, 150.8, 9.2], [192, 143.2, 9.7], [200.5, 135.3, 9.9], [206, 130.8, 10], [212, 127.8, 10.2]],
    [[212, 141.3, 14.4], [214, 137.4, 14.5], [217, 133.8, 14.4], [220, 131.8, 14.3], [224, 130.5, 14]],
    [[232.5, 134.6, 17.3], [232.8, 134.2, 17.3], [233, 133.8, 17.2], [233.2, 133.3, 17.1], [233.5, 133, 17]],
  ], { m: 'blue', n: [6, 5] });
  net([[[200, 123, 0], [205, 125.5, 5.4], [212, 127.8, 10.2], [224, 130.5, 14], [233.5, 133, 17]], [[206, 128, 0], [211, 130, 5.2], [218, 132, 9.8], [229, 134, 13.4], [236, 137, 16.2]]], { m: 'blueDark', n: [1, 5] });
  // 上蓋與面板之間的接縫，底下墊深色避免透光
  const hoodEdge = [[160.5, 158, 0], [168, 156.4, 4], [185, 150.8, 9.2], [212, 141.3, 14.4], [232.5, 134.6, 17.3]];
  net(hoodEdge.map(([x, y, w]) => [[x + 4, y - 2.5, Math.max(0, w - 1)], [x + 5, y + 4, Math.max(0, w - .7)]]), { m: 'dark', n: [5, 1] });
  seam(hoodEdge, .1);
  // K 標誌凹槽
  net([
    [[140, 172.8, 0], [143, 171.4, 2.5], [147.6, 169.6, 4.7], [176, 154.5, 7.3]],
    [[148, 174.4, 0], [150, 173, 2.4], [155, 169.4, 4.3], [177, 156, 7]],
    [[164, 160, 0], [166, 159, 2.4], [169, 157.5, 4], [177.5, 154.5, 7.1]],
  ], { m: 'gloss', n: [4, 4], ridge: false });
  both(s => { for (const d of [0, 2.6]) tube(curve([P(150 + d, 167 - d, 1.6, s), P(156 + d, 163.5 - d * .7, 4, s), P(172, 156.2 - d * .2, 6.6, s)]), .28, 'satin', null, { n: 6 }); });
  { // 標誌底座朝前上方
    const o = P(147.5, 168.5, 0), up = norm(sub(P(176, 140, 0), P(150, 168, 0))), fwd = norm(cross([0, 0, 1], up)), f = fwd[0] > 0 ? fwd : fwd.map(v => -v);
    const q = (a, h) => add(add(add(o, [0, 0, 1], a[0]), up, a[1]), f, h), ring = k => Array.from({ length: 28 }, (_, i) => [2.5 * k * Math.cos(i / 14 * Math.PI), 1.5 * k * Math.sin(i / 14 * Math.PI)]);
    put([ring(1).map(a => q(a, -.4)), ring(1).map(a => q(a, .25)), ring(.86).map(a => q(a, .5))], { m: 'chrome', closeV: true });
    put([ring(.86).map(a => q(a, .45)), ring(0).map(a => q(a, .55))], { m: 'gloss', closeV: true });
    var emblem = { q };
  }
  // 燈下窄飾條與接縫
  const strip = [[79.6, 264.8, 6.4], [95, 246.5, 8.9], [112, 231, 10.7]];
  net([[lampTop[0], strip[0]], [lampTop[1], strip[1]], [lampTop[2], strip[2]]], { m: 'blue', n: [6, 3], lift: -.12 });
  seam(lampTop.slice(0, 3), .09); seam(strip, .09);
  // 定位燈／方向燈
  const lampLow = [[104, 232.4, 8], [125, 228.7, 12.2], [147, 221.9, 15.6], [165, 207.3, 17.4], [187, 186, 17.8], [205, 163.8, 17.4]];
  const lampUp = [[103, 232, 7.8], [123, 213.8, 10.1], [146, 196.6, 12.4], [166, 182.3, 14.4], [187, 170.6, 15.9], [207, 160, 17.1]];
  net(lampUp.map((a, i) => { const b = lampLow[i]; return [a, [a[0] * .5 + b[0] * .5, a[1] * .5 + b[1] * .5, (a[2] + b[2]) / 2 + (i && i < 5 ? .7 : .1)], b]; }), { m: 'lens', tex: 'signal', part: 'light', n: [8, 6], lift: .1 });
  seam([[102, 232.8, 7.7], ...lampUp.slice(1), [208, 159.6, 17.2]], .17, 'gloss', [-1, 1], 'light');
  seam([[103, 232.6, 7.9], ...lampLow.slice(1), [207.5, 160.5, 17.2]], .12, 'gloss', [-1, 1], 'light');
  // 燈後側板
  const rearEdge = [[230, 150, 18.3], [223, 160, 18.9], [205, 180, 19.6], [187, 201, 19.9], [168, 221.5, 20]];
  net([[[207, 160, 17.1], [219, 154.5, 17.9], rearEdge[0]], [[205, 163.8, 17.4], [214, 161.5, 18.4], rearEdge[1]], [[188, 185, 17.8], [197, 182.5, 19], rearEdge[2]], [[173, 199.6, 17.8], [180, 201, 19.2], rearEdge[3]], [[160, 212.4, 17.5], [164, 217.5, 19.1], rearEdge[4]]], { m: 'blue', n: [6, 4] });
  // 導流凹槽與銳利稜線
  const ridge = [[81.4, 264.6, 6.7], [100, 252.5, 10], [122, 244.5, 13.2], [134, 239.3, 15.4], [148, 229, 17.3], [161, 215.3, 18.1]];
  const intake = net([
    [strip[0], [80.5, 264.7, 6.5], ridge[0]], [strip[1], [97.5, 250, 8.7], ridge[1]], [strip[2], [116.5, 240, 10], ridge[2]],
    [[130, 227.6, 12.9], [131.5, 236, 11.2], ridge[3]], [[147, 221.4, 15.5], [147.5, 227.5, 13.8], ridge[4]], [[160, 212.4, 17.5], [160.6, 213.8, 17.5], ridge[5]],
  ], { m: 'blue', n: [6, 5] });
  { const on = ([x, y]) => [x, y, intake.width(x, y) + .1]; net([[[125, 235], [125.6, 235.4]], [[133, 231.4], [133.8, 232.7]], [[141, 227.6], [142, 229.2]], [[148, 224.2], [148.8, 225.6]], [[153, 220.8], [153.3, 221.3]]].map(r => r.map(on)), { m: 'dark', n: [4, 2] }); }
  // 下緣與前腿側板
  const legRear = [[168, 221.5, 20], [163.5, 233, 20.2], [173, 250, 20.4], [190, 272, 20.6], [210, 296, 20.8], [231, 320, 20.9], [225, 338, 20], [219, 351, 18.4]];
  const arch = [[82.4, 265, 6.3], [100, 261, 8.8], [116, 258.3, 11.2], [130, 257.4, 13.2], [143, 261, 15.3], [152, 267, 16.3], [160, 273.5, 16.8], [170, 284.5, 16.7], [181, 298, 16], [191, 314, 15], [198, 329, 14], [203, 342, 13.4], [207, 353, 13], [212, 358, 13]];
  net([
    [ridge[0], [81.8, 264.8, 6.7], [82.1, 264.9, 6.5], arch[0]], [ridge[1], [100, 256, 10], [100, 259.2, 9.6], arch[1]], [ridge[2], [120, 250, 13.3], [118, 255.5, 12.6], arch[2]],
    [ridge[3], [134, 247, 15.6], [132, 254, 14.7], arch[3]], [ridge[4], [148, 242.5, 17.7], [146, 254, 16.9], arch[4]], [ridge[5], [156, 243.5, 18.9], [154, 258, 18], arch[5]],
    [legRear[0], [163, 247, 19.8], [161, 263.5, 18.8], arch[6]], [legRear[1], [166.5, 257, 20.3], [168.5, 274, 19.4], arch[7]], [legRear[2], [176, 270, 20.6], [179, 287.5, 19.5], arch[8]],
    [legRear[3], [190, 289, 20.7], [190.5, 304, 19.3], arch[9]], [legRear[4], [205, 308, 20.7], [201, 320.5, 18.8], arch[10]], [legRear[5], [221, 328, 20.6], [210.5, 336.5, 18.2], arch[11]],
    [legRear[6], [219, 342, 19.6], [212, 348.5, 17.4], arch[12]], [legRear[7], [217, 353.5, 18], [214.5, 356, 16], arch[13]],
  ], { m: 'blue', n: [5, 5], creaseC: [2] });
  net([[[68.8, 266.8, 0], [74, 263, 0]], [[69.3, 266.7, 1.4], [74.5, 263, 1]], [[72.4, 266, 3.7], [77.5, 262.6, 3]], [[79.6, 264.8, 6.4], [84, 262, 5]], [[82.4, 265, 6.3], [86, 263, 5]]], { m: 'blueDark', n: [4, 1], ridge: false });
  net(arch.map(a => [[a[0] + .3, a[1] - .8, a[2] - .15], [a[0] + 2, a[1] + 1.2, a[2] - 1.6], [a[0] + 7, a[1] + 1, a[2] - 2.6]]), { m: 'blueDark', n: [4, 2] });
  // 內土除：輪後弧面與肋條
  const liner = [[128, 252], [146, 262], [163, 276], [178, 297], [190, 318], [198, 337], [204, 350], [214, 362]];
  net(liner.map(([x, y], i) => [[x + (i > 1 ? 8 : 3), y - 2, 0], [x + 5, y - 1, 7], [x + 1, y, 11], [x + 3, y, 15.4 - i * .25]]), { m: 'black', n: [5, 4], ridge: false });
  for (const i of [3, 4, 5]) seam([[liner[i][0] + 7.6, liner[i][1] - 2, 0], [liner[i][0] + 4.5, liner[i][1] - 1, 7], [liner[i][0] + .5, liner[i][1], 11.4]], .22, 'black');

  // ================= 內側腳擋 =================
  const rim = [[232.6, 135.4, 17.2], [221.5, 162.5, 18.8], [205, 181, 19.5], [187, 202, 19.8], [168, 222, 19.9], [164.5, 235, 20.1], [181, 261, 20.4], [201, 286, 20.6], [222, 308, 20.8]];
  net([
    [[250, 146.5, 0], [249, 146, 6.5], [237.5, 134, 8.8], [234.5, 131.6, 14], rim[0]],
    [[244, 165, 0], [243, 165, 6.6], [231, 163, 10], [225, 162, 16.6], rim[1]],
    [[238, 180, 0], [237, 180, 7], [222, 181, 11], [211, 181, 17.4], rim[2]],
    [[232, 198, 0], [231, 198, 8], [215, 199, 12.5], [196, 201.5, 18.6], rim[3]],
    [[223, 226, 0], [222, 226, 8.8], [210, 226, 13], [178, 224, 19], rim[4]],
    [[225, 241, 0], [223, 241, 9.2], [212, 241, 13.8], [178, 238, 19.4], rim[5]],
    [[230, 262, 0], [228, 262, 10], [215, 262, 15], [193, 262, 19.7], rim[6]],
    [[236, 285, 0], [234, 285, 11.2], [222, 285, 16.4], [208, 286, 20.1], rim[7]],
    [[240, 302, 0], [239, 302, 12], [234, 303, 17.2], [228, 306, 20.2], rim[8]],
  ], { m: 'black', n: [5, 4], ridge: false });
  seam(rim, .15, 'gloss'); seam([[177, 226, 18.9], [173.5, 238, 19.3], [190, 262, 19.9], [207, 285, 20.2], [227, 303.5, 20]], .16, 'satin');
  // 兩側置物槽的外牆：右邊開口、左邊有蓋
  const lip = [[239, 193, 7], [240.5, 195.5, 11.5], [233, 192.5, 16.4], [209, 186, 19.2]];
  net([lip, [[232, 208, 8], [233, 210, 12], [222, 209, 17], [197, 201, 19.6]], [[224, 224, 8.8], [223, 226, 12.4], [210, 226, 17], [178, 222, 19.7]]], { m: 'black', n: [4, 5] });
  net([lip, [[236, 180, 7], [229, 180, 11], [221, 178, 15.5], [210, 178, 18.8]]], { m: 'black', n: [2, 5], sides: [-1] });
  net([lip.map(([a, b, c]) => [a - .5, b + 1.5, c]), [[228, 186, 7.4], [223, 188, 11], [214, 187, 15], [204, 183, 18.6]]], { m: 'dark', n: [2, 5], sides: [1] });
  seam(lip, .4, 'satin', [1]); seam(lip, .3, 'black', [-1]);
  { const o = P(230, 184, 11.8), a = norm([-.75, .62, -.12]); lathe(o, a, [[3.4, -.4], [3.4, .3], [3, .6, 1], [2.7, .35], [0, .35]], 'gloss', null, { n: 30 }); }
  { const o = [27, 81.5, 9], a = norm([-.92, .35, .12]); lathe(o, a, [[2.5, -1], [2.5, 1], [2.2, 1.4, 1], [1.5, 1.3], [1.4, .9, 1], [0, .9]], 'cast', null, { n: 26 }); box(add(o, a, 1.3), [0, .9, 0], [0, 0, .16], a.map(v => v * .3), 'dark', null, .05); }
  { // 掛勾：平貼的橢圓座與收折的勾
    const o = P(242.6, 170.5, 0), up = norm(sub(P(246.5, 160, 0), P(238.5, 181, 0))), f = norm([up[1], -up[0], 0]).map(v => -Math.abs(v)), g = [f[0], Math.abs(f[1]), 0], q = (a, b, h) => add(add(add(o, [0, 0, 1], a), up, b), g, h);
    tube(Array.from({ length: 33 }, (_, i) => q(1.7 * Math.cos(i / 16 * Math.PI), 2.7 * Math.sin(i / 16 * Math.PI), .25)), .42, 'gloss', null, { n: 8, caps: false });
    tube([q(0, 2.2, .5), q(0, .4, .9), q(.1, -1.4, .7)], .5, 'gloss', null, { n: 8 });
  }
  both(s => { for (const [x, y, w] of [[238.5, 141.5, 13.8], [184, 243, 19.4], [209, 281, 20]]) bolt(P(x, y, w, s), [-.8, .1, .5 * s], .62, 'dark'); });
  // 圓形橘色反光片
  both(s => {
    const o = P(179, 232.5, 19.4, s), a = norm([.04, .02, s]);
    lathe(o, a, [[3.15, -1.2], [3.15, .7], [2.95, .95, 1]], 'dark', 'light', { n: 36 });
    lathe(o, a, [[2.95, .9], [2.7, 1.25], [1.6, 1.4], [0, 1.45]], 'amber', 'light', { n: 36 });
    box(add(o, a, 1.42), [0, 2.4, 0], [.09, 0, 0], a.map(v => v * .06), 'dark', 'light', .02);
  });

  // ================= 龍頭 =================
  const frame = [[197, 75, 0], [203, 73.6, 4.6], [211.5, 73.2, 9.2], [217, 81, 10.4], [213.6, 89.5, 8.9], [209.4, 98.5, 7.2], [204.6, 107.5, 5.4], [199, 110.8, 3.8], [187.6, 113.2, 0]];
  const headW = net([frame,
    [[203, 66.2, 0], [209, 66.2, 4.8], [216, 67.6, 9], [221.5, 78, 12.4], [221, 88, 12.6], [217.5, 98, 11.2], [212.5, 108, 8.8], [205, 115, 5.8], [197, 118.6, 0]],
    [[215, 60.6, 0], [220, 61.6, 6], [227, 65.2, 12], [231, 74.5, 17.2], [225, 88.5, 18.4], [224, 100, 17.4], [225, 109, 14.4], [216, 116.5, 8.4], [207, 121.4, 0]],
    [[229, 58.5, 0], [234, 60.3, 7], [244, 66.5, 13.8], [255, 76.8, 20.6], [227.5, 90, 22.2], [232, 101.5, 22.2], [250, 107, 20.4], [236, 113, 10.5], [213, 123.5, 0]],
  ], { m: 'blue', n: [6, 6], creaseC: [2, 3, 5, 7], creaseR: [1], core: [18, 96, 0] });
  net([[[255, 76.8, 20.6], [227.5, 90, 22.2], [232, 101.5, 22.2], [250, 107, 20.4]], [[256, 80, 19], [234, 90, 19.4], [237, 100, 19.4], [251, 104.5, 18.6]], [[257, 88, 17], [246, 91, 17], [246, 97, 17], [252, 100, 17]]], { m: 'dark', n: [2, 6] });
  // 大燈
  net([
    [[197, 75.8, 0], [202, 74.6, 4.4], [211, 74.2, 8.9]], [[190.5, 82, 0], [197.5, 81.6, 5], [216.3, 81.4, 10.1]], [[187, 92, 0], [193.5, 92, 4.4], [211.4, 94, 7.9]],
    [[186.4, 103, 0], [191, 103.4, 3], [204, 106.4, 5.3]], [[187, 112.4, 0], [190.5, 111.9, 1.9], [198.4, 110.4, 3.6]],
  ], { m: 'lens', part: 'light', n: [6, 7], creaseR: [1], ridge: false, tex: 'head', uv: (p, e) => [.5 + p[2] / 20.4, e.u] });
  for (const [r, m, k] of [[.36, 'gloss', 0], [.26, 'chrome', .55]]) for (const [a, b] of [[0, 2], [2, 3], [3, 7], [7, 8]]) seam(frame.slice(a, b + 1).map(([x, y, w]) => [x - .8 - k, y + (y < 80 ? k : -k) * 1.6, Math.max(0, w - k)]), r, m, [-1, 1], 'light');
  // 頸部
  net([[[207, 121.5, 0], [212, 121, 4.4], [222, 117, 7.2], [238, 111, 7.8]], [[212, 128, 0], [216, 128, 4.4], [224, 128, 6.6], [236, 126, 7.2]], [[219, 138, 0], [222, 139, 4.6], [228, 139, 6.9], [235, 138, 7.5]]], { m: 'blue', n: [4, 5], ridge: false, core: [14, 90, 0] });
  // 後蓋
  net([
    [[256, 78, 0], [247.6, 74.4, 9], [243.5, 70.5, 11.8], [247.5, 68.8, 14], [255, 76.5, 20.6]],
    [[262, 85, 0], [257, 82, 9.8], [254, 79.5, 12.6], [256, 78, 17], [259, 83, 21.2]],
    [[263.5, 95, 0], [261.6, 94, 8.2], [257.5, 94, 11.4], [259, 93, 16.5], [260, 94, 21.4]],
    [[261, 107, 0], [260.4, 107, 6.2], [255, 107, 7.9], [254, 105, 13.5], [250.5, 107, 20.3]],
    [[257, 121, 0], [256.4, 121, 4.9], [250, 120, 6.3], [242, 116, 7], [237, 113, 7.6]],
    [[250, 145, 0], [249.3, 144.5, 4.9], [243.5, 141.5, 6.7], [237, 138, 7.2], [233, 135, 7.5]],
  ], { m: 'black', n: [5, 5], ridge: false, creaseC: [1], core: [18, 92, 0] });
  // 兩側開關座
  net([[[251.5, 72.2, 14.2], [254.4, 75.4, 17.6], [255.6, 77.2, 20.8]], [[257.5, 80, 14], [260, 83, 17.6], [259.8, 84, 21.3]], [[260, 92.5, 14], [262, 93, 17.6], [261, 94, 21.5]], [[256.4, 103.6, 14.6], [257, 104.4, 17.6], [253.6, 105.4, 20.7]]], { m: 'satin', n: [4, 4], lift: .35 });
  // 儀表：鏡面、外框與中央亮黑飾條
  const meterRim = [[229.5, 59, 0], [232, 60.4, 5], [236.5, 63.8, 9], [241.5, 69, 11.8], [246, 73, 9], [251.5, 76.2, 5], [255.8, 78, 0]];
  net([
    [[232.5, 61.6, 0], [234.5, 63, 5], [238, 66, 8.6], [242, 69.8, 11.1]], [[238, 64.4, 0], [238.8, 65.2, 5.4], [240.3, 67.2, 8.8], [242.1, 69.9, 11.15]],
    [[245.5, 68.5, 0], [245, 69, 5.4], [243.5, 69.8, 8.8], [242, 69.6, 11.25]], [[254.5, 77, 0], [250.7, 75.2, 5], [246, 72.4, 8.6], [242.4, 69.8, 11.2]],
  ], { m: 'lens', n: [5, 5], ridge: false, tex: 'dash', uv: (p, e) => [.5 - p[2] / 23.2, e.u] });
  seam(meterRim.map(([x, y, w]) => [x, y - .5, w]), .42, 'gloss');
  net([[[256.4, 77.8, 0], [254.4, 76.8, 3.4], [250.4, 75.4, 6.6]], [[260.4, 82.4, 0], [258.8, 81.6, 3.2], [255.6, 79.6, 5.8]], [[263.2, 88, 0], [262.2, 87.4, 2.6], [260.4, 86, 4.5]]], { m: 'visor', n: [4, 3], lift: .1, core: [18, 80, 0] });
  net([[[263.4, 87.4, 0], [262, 87, 4]], [[265.2, 95, 0], [264.2, 95, 3.3]], [[264.6, 103, 0], [263.8, 103, 2.7]], [[262.2, 111.5, 0], [261.7, 111.5, 2]]], { m: 'gloss', n: [4, 3], core: [18, 92, 0] });
  for (const [x, y, w, s, a, b] of [[258.6, 79.6, 17.4, -1, .9, 1.2], [262.4, 86.4, 17.4, -1, .55, 1.7], [262.8, 91, 17.4, -1, .5, 1.7], [262, 97.5, 17.4, -1, .7, 1.4], [262, 97, 17.4, 1, .7, 1.4], [258.6, 79.6, 17.4, 1, .7, 1.2]]) box(P(x, y, w, s), [0, a, 0], [0, 0, b], [-.5, .1, 0], 'gloss', null, .2);
  // 握把、拉桿、後照鏡
  both(s => {
    const g0 = P(249, 88, 21, s), g1 = P(273.5, 95, 34.6, s), ax = norm(sub(g1, g0)), part = s < 0 ? 'rearBrake' : 'frontBrake';
    lathe(g0, ax, [[0, -.2], [2.5, -.2], [2.6, .5], [2.1, .9]], 'gloss', null, { n: 24 });
    const len = Math.hypot(...sub(g1, g0)), prof = [[1.75, .8]];
    for (let i = 0; i < 22; i++) prof.push([i % 2 ? 1.62 : 1.8, 1.3 + i / 22 * (len - 2.6)]);
    lathe(g0, ax, [...prof, [1.8, len - 1.1], [2.35, len - .9], [2.45, len - .3], [2.2, len], [.5, len, 1], [.4, len - .4], [0, len - .4]], 'rubber', null, { n: 24 });
    tube(curve([P(243, 96, 21, s), P(238, 97, 24, s), P(238, 99.5, 28, s), P(243, 103.5, 35.2, s)]), t => .75 - t * .2, 'fork', part, { n: 10, flat: 1.25 });
    ball(P(243.2, 103.8, 35.6, s), .85, 'fork', part);
    box(P(240, 94.5, 21.6, s), [1.5, 0, 0], [0, 1.3, 0], [0, 0, 1.4], 'dark', part);
    tube(curve([P(236.5, 83, 19.2, s), P(236, 72, 19.4, s), P(235.8, 62.5, 19.6, s)]), t => 1.75 - .65 * t, 'black', 'mirror', { n: 14 });
    lathe(P(236.5, 83, 19.2, s), [0, 1, 0], [[2.5, -.4], [2.4, .3], [1.6, .7]], 'gloss', 'mirror', { n: 20 });
    tube(curve([P(235.8, 63, 19.6, s), [28.6, 112.2, 19.6 * s], [28.4, 114.6, 21.4 * s], [28.2, 115.4, 25 * s], [28, 116, 28.6 * s]]), .62, 'fork', 'mirror', { n: 10 });
    tube([[28.2, 115.3, 24.6 * s], [28.1, 115.6, 26 * s], [28, 115.9, 27.4 * s], [28, 116.2, 28.8 * s]], [.8, 1.25, 1.2, 1.8], 'rubber', 'mirror', { n: 12 });
    // 鏡頭：a 朝外、b 朝上、c 朝前
    const o = [28, 118.1, 35.1 * s], yaw = .06, tilt = .2, a = [-Math.sin(yaw), 0, Math.cos(yaw) * s], up = norm([Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw) * s]), fw = cross(up, a).map(v => v * s);
    const f = fw[0] > 0 ? fw : fw.map(v => -v), map = (x, y, h) => add(add(add(o, a, x), up, y), f, h);
    const shape = [[-7.6, -3.6], [-6, -5.3], [-1, -5.7], [4.4, -4.9], [7.7, -1.6], [7.9, 1.9], [5.2, 4.9], [.6, 5.6], [-3.6, 4], [-6.5, .2]];
    cover(shape, [[.7, -1], [.15, -1.3], [0, -.7], [.25, .3], [1.1, 1.5], [2.4, 2.4], [3.8, 2.8]], 'satin', 'mirror', { map });
    cover(shape, [[.65, -1.05]], 'mirror', 'mirror', { map });
  });
  tube(curve([P(232, 104, 19, 1), P(226, 111, 14, 1), P(222, 117, 9.5, 1), P(221, 122, 6.4, 1)]), .3, 'dark', 'frontBrake', { n: 6 });
  box(P(235, 73, 15.6, 1), [2.4, .5, 0], [0, 1.1, 0], [0, 0, 3], 'gloss', 'frontBrake', .4);

  // ================= 坐墊與車身 =================
  const seat = [
    [[311, 221, 0], [311.5, 220.5, 5.5], [314, 221, 8.8], [317, 225, 9.3]], [[313.5, 211, 0], [314.2, 211, 6], [318.5, 211, 9.8], [323, 226.6, 10]],
    [[320, 195.5, 0], [320.6, 195.6, 6.4], [326, 197.5, 10.5], [332, 227, 10.9]], [[329, 177.5, 0], [329.6, 178, 6.6], [335.5, 183.5, 11], [343, 226.8, 11.9]],
    [[338, 166.2, 0], [338.5, 167.2, 6.9], [345, 176, 11.6], [356, 225.6, 13]], [[350, 161.8, 0], [350.5, 162.8, 7.7], [357, 173, 12.6], [370, 223.6, 14.1]],
    [[370, 162.3, 0], [370, 163.6, 8.8], [375, 174.5, 13.7], [387, 220.6, 15.3]], [[400, 164, 0], [400, 165.5, 10.2], [403, 176, 15.2], [410, 214, 16.4]],
    [[425, 161.5, 0], [425, 163, 11], [427, 174, 15.9], [432, 206, 16.9]], [[450, 153.5, 0], [450, 155.3, 11.2], [451, 167.5, 16.1], [454, 197, 16.9]],
    [[470, 146.6, 0], [470, 148.4, 11.2], [471, 160.5, 15.9], [474, 188.5, 16.5]], [[495, 141.5, 0], [495, 143.3, 11], [496, 153.5, 15.1], [498, 177.5, 15.7]],
    [[525, 137.5, 0], [525, 139.2, 10], [525, 147, 13.7], [526, 164, 14.2]], [[550, 134.6, 0], [550, 136.2, 8.6], [549, 141.5, 11.8], [547, 154.5, 12.2]],
    [[560.5, 136.8, 0], [560, 138.2, 7.4], [558.5, 142.5, 10], [555.5, 151.5, 10.4]], [[563.8, 145, 0], [563, 146, 6.8], [560.5, 148.5, 9.2], [556.5, 153, 9.6]],
  ].map(([a, b, c, d]) => [a, b, c, [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2, (c[2] + d[2]) / 2 + .7], d]);
  { // 每欄當成 px 的函數，依斜縫線重新取樣
    const col = Array.from({ length: 5 }, (_, j) => seat.map(r => r[j])), look = (j, x) => { const c = col[j]; let i = 0; while (i < c.length - 2 && c[i + 1][0] < x) i++; const t = (x - c[i][0]) / (c[i + 1][0] - c[i][0]); return [x, c[i][1] + t * (c[i + 1][1] - c[i][1]), c[i][2] + t * (c[i + 1][2] - c[i][2])]; };
    seat.splice(8, 8, ...[[430, 427, 428, 429, 431], [470, 460, 452, 450, 449], [533, 505, 481, 475, 470], [545, 525, 505, 497, 492], [553, 541, 530, 522, 517], [559, 552, 545, 539, 534], [562, 558, 554, 550, 546]].map(r => r.map((x, j) => look(j, x))), seat[15]);
  }
  for (const [a, b, m] of [[0, 4, 'leather'], [4, 10, 'seat'], [10, 15, 'leather']]) net(seat.slice(a, b + 1), { m, part: 'seat', n: [6, 6], ridge: false });
  for (const i of [4, 10]) { seam(seat[i].map(([x, y, w]) => [x, y - .2, w + .05]), .1, 'dark', [-1, 1], 'seat'); }
  net(seat.map(r => [r[4], [r[4][0] + 1, r[4][1] + 1.5, r[4][2] - 1.5], [r[4][0] + 2, r[4][1] + 1, Math.max(0, r[4][2] - 5)]]), { m: 'dark', part: 'seat', n: [4, 2] });
  { // 坐墊前緣的橢圓飾蓋與鉸鏈
    const o = P(318.5, 199, 0), up = norm(sub(P(329, 177.5), P(311, 221))), f = norm([up[1], -up[0], 0]), ring = k => Array.from({ length: 28 }, (_, i) => [1.5 * k * Math.cos(i / 14 * Math.PI), 2.9 * k * Math.sin(i / 14 * Math.PI)]), q = (a, h) => add(add(add(o, [0, 0, 1], a[0]), up, a[1]), f, h);
    put([ring(1).map(a => q(a, -.6)), ring(1).map(a => q(a, .2)), ring(.85).map(a => q(a, .45)), ring(.7).map(a => q(a, .3)), ring(0).map(a => q(a, .4))], { m: 'gloss', part: 'seat', closeV: true });
    box(P(327, 229, 0), [2.6, 0, 0], [0, .9, 0], [0, 0, 5], 'dark', 'seat');
    for (let i = -4; i <= 4; i++) box(add(P(321, 229.5, 0), [0, 0, i * 1.05]), [.5, 0, 0], [0, .8, 0], [0, 0, .22], 'satin', 'seat', .05);
  }
  net([[[330, 222, 9], [330, 236, 9]], [[400, 211, 13], [400, 232, 13]], [[450, 193, 13.2], [450, 214, 13.4]], [[500, 171, 12.4], [500, 192, 13.2]], [[545, 153, 10], [545, 172, 12]], [[575, 152, 6], [575, 168, 8]]], { m: 'dark', n: [3, 1] });
  // 坐墊下前方車身
  const arc = [[402, 227, 14.2], [385, 245, 15.7], [369.5, 260, 17.2], [352, 280, 17.3], [342, 301, 17.2]];
  net([
    [[322, 231, 0], [323, 231, 7], [329, 231, 11], [358, 229, 13.6], arc[0]], [[327.5, 245, 0], [328.5, 245, 7.6], [334, 245, 11.4], [357, 245, 14.2], arc[1]],
    [[331, 262, 0], [332, 262, 8.2], [337, 262, 12], [351, 262, 14.9], arc[2]], [[331.5, 280, 0], [332, 280, 8.8], [336, 281, 12.6], [342, 281, 15.4], arc[3]],
    [[329, 296, 0], [330, 297, 9.2], [333, 298, 13], [337, 300, 15.6], arc[4]],
  ], { m: 'black', n: [5, 5], ridge: false });
  seam(arc, .12);
  box(P(332, 288, 0), [1.2, 0, 0], [0, .7, 0], [0, 0, 2.2], 'chrome', null, .2);

  // ================= 後側藍色車殼 =================
  // 每列：上緣、肩線、凹面上段、凹面下段、下稜線、底緣
  const tail = [
    [[371.6, 256, 14.9], [372, 256.3, 15], [372.3, 256.5, 15.1], [372.7, 256.7, 15.2], [373, 257, 15.2], [373.5, 257.2, 15.1]],
    [[391, 240, 16.6], [394, 242.4, 17.4], [395, 245.4, 17.9], [396.4, 249.4, 18.4], [397.5, 252.5, 18.7], [399, 256, 18.3]],
    [[404.5, 226, 17.7], [411, 231.6, 18.6], [412.6, 235.6, 19.2], [414.6, 240, 19.8], [416.4, 244.6, 20.6], [420, 256, 20.3]],
    [[412, 220.4, 18.2], [420.5, 226.8, 19.2], [422.4, 230.4, 18.9], [424, 237.4, 19.1], [426, 245, 21.4], [433, 256.8, 21.2]],
    [[430, 212.5, 18.9], [440, 217.4, 20], [441, 220.8, 19.7], [446, 239.6, 20.5], [447.6, 248.2, 22.8], [455, 260, 22.7]],
    [[455, 201, 19.6], [463, 206.7, 20.8], [465, 210, 20.6], [474.4, 241.6, 21.6], [478, 250.2, 24], [478.5, 262.4, 23.4]],
    [[485, 188.5, 19.6], [490, 195, 20.9], [492, 198.2, 20.8], [498, 229.6, 21.6], [502, 236.8, 23.4], [506, 245, 22.8]],
    [[512, 177, 18.8], [517, 185.4, 20], [519, 188.4, 20.1], [527, 209.6, 20.6], [532.5, 216.2, 21.6], [537, 223.5, 20.7]],
    [[528, 172.3, 17.8], [534, 180.2, 18.9], [537, 183.4, 19.1], [547, 196.6, 19.4], [553, 201.6, 19.8], [557.5, 208.2, 18.8]],
    [[536, 178.7, 18.4], [540.5, 179.4, 18.5], [545, 180, 18.6], [556, 182, 18.4], [565, 186, 17.6], [574, 191, 16.4]],
  ], lensFront = tail.at(-1);
  const tailW = net(tail, { m: 'blue', n: [6, 5], creaseC: [1, 4], core: [-45, 50, 0] });
  net([[[528, 172.3, 17.8], [536, 178.7, 18.4]], [[540, 168.2, 14.6], [556, 171, 16.7]], [[552, 164.6, 13.6], [572, 163.6, 12.6]]], { m: 'blue', n: [5, 4], core: [-45, 50, 0] });
  net([[[505, 180, 19], [505, 178, 8], [505, 177, 0]], [[528, 172.3, 17.8], [528, 170, 8], [528, 169, 0]], [[552, 164.6, 13.6], [554, 162.8, 7], [555, 162, 0]], [[572, 163, 12.4], [581, 157.8, 5], [582, 157.4, 0]]], { m: 'blue', n: [5, 4], ridge: false, core: [-45, 50, 0] });
  seam([[534.5, 178.4, 18.4], [560, 169.8, 16.5], [578, 165.4, 13.5], [591, 160.8, 9.4]], .1); seam([[535, 179.2, 18.5], ...lensFront.slice(3), [584, 192.6, 11]], .1);
  // 側下蓋與踏桿座
  const hipLow = [[346, 304.5, 19.2], [368, 302.5, 21.2], [398, 292, 22.6], [425, 279, 23.4], [455, 266, 24.1], [474, 263.4, 24]];
  net([[[342, 301, 17.2], [344, 303, 18.2], hipLow[0]], [[352, 280, 17.3], [361, 293, 19.4], hipLow[1]], [[369.5, 260, 17.2], [384, 278, 20], hipLow[2]], [[400, 256.5, 18.7], [412, 268, 21.2], hipLow[3]], [[440, 258, 21.2], [447, 262, 22.7], hipLow[4]], [[470, 262, 23.5], [472, 262.7, 23.8], hipLow[5]]], { m: 'black', n: [5, 5] });
  seam([[404, 256.8, 19.1], [388, 269, 19.5], [374, 286, 20.4], [362, 298, 20.6]], .2);
  net([[[363, 294.5, 20.6], [368, 299.5, 21.2]], [[377, 286, 20.9], [383, 296, 22.2]], [[395, 283.5, 21.9], [399, 288.5, 22.6]]], { m: 'art', n: [3, 3], lift: .25, tex: 'pad' });
  const podTop = hipLow.slice(1).map(([x, y, w]) => [x, y, w + .5]), podLow = [[380, 314, 22.6], [402, 316, 23.3], [432, 297, 24.2], [457, 280, 24.6], [474, 272, 24.3]];
  net(podTop.map((a, i) => [hipLow[i + 1], a, [(a[0] + podLow[i][0]) / 2, (a[1] + podLow[i][1]) / 2, Math.max(a[2], podLow[i][2]) + .15], podLow[i], [podLow[i][0], podLow[i][1] + 1, podLow[i][2] - 5]]), { m: 'black', n: [5, 3], creaseC: [1, 3] });
  seam(podTop, .2, 'satin');
  both(s => { // 收折的後座踏桿
    const a = P(391, 308.5, 24.2, s), b = P(431, 284.5, 25.2, s), u = sub(b, a).map(v => v / 2), n = norm(cross(u, [0, 0, 1]));
    box(mix(a, b, .5), u, n.map(v => v * 1.35), [0, 0, .75 * s], 'silver', null, .3);
    box(mix(a, b, .06), u.map(v => v * .16), n.map(v => v * 1.7), [0, 0, 1 * s], 'dark', null, .2);
    for (let i = 0; i < 9; i++) box(add(mix(a, b, .34 + i * .068), [0, 0, .75 * s]), u.map(v => v * .018), n.map(v => v * .9), [0, 0, .12 * s], 'cast', null, .03);
  });

  // ================= 踏板與下護板 =================
  const floorEdge = [[226, 311, 20.7], [247, 318.4, 21], [280, 319, 21.1], [312, 317, 21.1], [340, 311, 21], [372, 303.6, 21.5]];
  const floor = [[[236, 302, 0], [234, 305, 12], [231, 309, 17]], [[250, 301.5, 0], [250, 305.5, 12.5], [248, 311.5, 17.5]], [[280, 301, 0], [280, 305.5, 12.5], [280, 311.8, 17.5]], [[310, 297, 0], [310, 302.5, 12.5], [311, 309, 17.5]], [[332, 292.5, 0], [332, 298.5, 12.8], [334, 304.5, 17.5]], [[344, 296, 0], [346, 299.5, 14], [350, 303, 18]]];
  net(floor.map((r, i) => [...r, floorEdge[i]]), { m: 'art', n: [5, 6], ridge: false, tex: 'mat', uv: (p, e) => [Math.min(1, e.u), .5 + p[2] / 44] });
  net([
    [floorEdge[0], [231, 320, 20.9], [230, 326, 20.8], [227, 335, 19.9], [220, 351, 18.2]], [floorEdge[1], [247, 320, 21.5], [248, 328, 21.5], [252, 339.5, 20.4], [240, 360, 16.8]],
    [floorEdge[2], [280, 320.6, 21.7], [280, 331, 21.6], [278, 343, 20.5], [275, 362, 16.5]], [floorEdge[3], [312, 318.6, 21.7], [313, 328.5, 21.8], [314, 340.5, 20.9], [312, 361, 16.5]],
    [floorEdge[4], [340, 312.6, 21.6], [343, 322.5, 21.9], [347, 334.5, 21.2], [342, 359, 16.3]], [floorEdge[5], [373, 305, 22], [378, 314.5, 22.4], [378, 325, 21.8], [366, 350, 16.3]],
  ], { m: 'skirt', n: [5, 4], creaseC: [1, 3] });
  net([
    [[219, 351, 18.2], [215, 359, 14], [214, 362, 0]], [[240, 360, 16.8], [236, 371, 13.5], [236, 373.5, 0]], [[275, 362, 16.5], [272, 374, 13], [270, 376, 0]],
    [[312, 361, 16.5], [312, 372.5, 13], [312, 374, 0]], [[342, 359, 16.3], [342, 370.5, 13], [342, 372, 0]], [[366, 350, 16.3], [366, 368.5, 13], [366, 370, 0]],
  ], { m: 'dark', n: [5, 4], ridge: false });
  net([[[366, 369, 0], [366, 368.5, 13], [378, 325, 21.8]], [[366, 330, 0], [366, 330, 10], [372, 306, 18]]], { m: 'dark', n: [2, 3] });
  both(s => bolt(P(236.5, 326.5, 20.8, s), [.1, 0, s], .75, 'dark'));
  net([[[276, 353, 17], [290, 350.5, 19.8], [298, 357, 18.8]], [[325, 341.5, 20], [328, 344.5, 21.6], [330, 353, 19.5]], [[372, 331, 21], [373, 335, 22], [366, 346, 19.5]]], { m: 'satin', n: [4, 3], sides: [-1], creaseC: [1] });
  both(s => cover([[-2, -1], [2, -1], [1, 1.2], [-1, 1.2]], [[0, 0], [.2, .4]], 'black', null, { soft: 0, map: (a, b, h) => add(P(352, 354, 16.3, s), [a, b, (h + .2) * s]) }));

  // ================= 尾燈、尾下蓋、土除、車牌 =================
  net([
    [[582, 157.6, 0], [581, 158, 5], [578.5, 160.4, 9.4], [572, 163.6, 12.6], [556, 171, 16.6], [536.5, 178.6, 18.4]],
    [[594.5, 162, 0], [594, 161.6, 5], [591, 161.4, 9.4], [578, 166, 13.5], [560, 170.4, 16.5], [537, 178.8, 18.5]],
    [[593.5, 177, 0], [592.8, 176.5, 5.5], [588.5, 176, 10.5], [577, 177.5, 15.2], [562, 177.4, 17.8], [537.5, 179.2, 18.6]],
    [[590, 186.4, 0], [587, 194.4, 5], [583.6, 191.4, 10.7], [574, 190.6, 16.2], [557, 182, 18.4], [538, 179.7, 18.6]],
  ], { m: 'lens', part: 'light', n: [7, 7], ridge: false, tex: 'tail', uv: (p, e) => [e.v, e.u] });
  net([
    [[589.4, 186.6, 0], [586.4, 194.6, 5], [583, 191.8, 10.8], [574, 191.2, 16.3]], [[588.4, 199, 0], [586, 199.6, 5], [581.5, 199, 10.6], [566, 200.4, 17]],
    [[575, 206, 0], [574, 207.5, 5], [567, 209.5, 10.4], [549, 214.6, 19]], [[562, 214, 0], [561, 215.5, 5], [555, 218, 9.8], [527, 230, 20.9]],
  ], { m: 'black', n: [4, 5], creaseR: [1] });
  net([
    [[562, 214, 0], [561, 215.5, 5], [555, 218, 9.8], [540, 223, 16], [527, 230, 20.8]], [[569, 229, 0], [568, 229, 7], [563, 229, 11], [553, 231, 14], [540, 232, 16.5]],
    [[574, 243, 0], [573.5, 243, 5], [568, 243, 7.6], [560, 245, 9.6], [555, 242, 10.4]], [[582.5, 262, 0], [582, 262, 4.6], [576, 262, 7], [569, 264, 9], [566, 263, 9]],
    [[592, 284, 0], [591, 284, 4.4], [585, 285, 7.2], [578, 286, 9.6], [575, 285, 9.4]], [[605.5, 308, 0], [604, 308, 3.6], [599.5, 309, 5.8], [594, 311, 7.2], [592, 310, 7]],
    [[614, 325, 0], [612.6, 325, 3], [609, 325, 4.6], [605, 325, 5.6], [603, 324, 5.4]], [[618, 334, 0], [617.4, 333.6, .7], [616.6, 333, 1.1], [615.4, 332, 1.5], [614, 331, 1.4]],
  ], { m: 'skirt', n: [5, 4], creaseC: [1, 3] });
  { // 反光片與車牌
    const rear = (px, py, w, h) => { const o = P(px, py, 0); return add(o, [-h, h * .1, w]); };
    box(rear(572, 214, 0, 1.2), [0, 1.9, 0], [0, 0, 4.9], [-.5, 0, 0], 'gloss', null, .2); box(rear(572, 214, 0, 1.8), [0, 1.5, 0], [0, 0, 4.4], [-.4, 0, 0], 'lampRed', 'light', .15);
    net([[[566, 205.5, 0], [566, 206, 6.5]], [[577, 207, 0], [576, 208, 6]], [[578, 210, 0], [577, 211, 6]]], { m: 'satin', n: [2, 4] });
    const t = P(572, 226.5, 0), b = P(598.5, 266.5, 0), c = mix(t, b, .5), v = sub(b, t).map(x => x / 2), out = norm([v[1], -v[0], 0]), o = add(c, out, .2);
    cover([[-12.5, -7.6], [12.5, -7.6], [12.5, 7.6], [-12.5, 7.6]].flatMap(([a, b], i) => (i % 2 ? [[a, b * .92], [a * .95, b]] : [[a * .95, b], [a, b * .92]])), [[.1, -.2], [0, -.1], [0, .1], [.1, .18]], 'cast', null, { soft: 1, map: (a, b, h) => add(add(add(o, v, b / 7.6), [0, 0, 1], a), out, h) });
    var plate = { o: add(o, out, .3), v, out };
    both(s => bolt(add(add(o, v, -.84), add(out.map(x => x * .3), [0, 0, 5.3 * s])), out, .62, 'silver'));
    box(add(c, out, -1.1), v.map(x => x * .6), [0, 0, 5], out.map(x => x * .9), 'skirt');
  }
  // 後扶手
  const rail = [[494, 187, 513, 186, 19.8], [501, 176, 518, 180, 20], [512, 166.8, 526, 172, 19.5], [535, 157.6, 541, 164.4, 18], [560, 149.4, 561.6, 156, 15.7], [580, 143.6, 580.6, 149.4, 13.2], [592, 141.4, 592.4, 146.2, 9.4], [596.6, 141, 596.8, 145.4, 4.6], [597.4, 141, 597.6, 145.4, 0]];
  net(rail.map(([x, y, X, Y, w], i) => { const d = i > 5 ? [3, 0] : [0, 1.7], m = [(x + X) / 2, (y + Y) / 2], e = Math.max(0, w - d[1]); return [[x - d[0], y + .6, e], [x, y, w], [m[0] + (i > 5 ? .5 : 0), m[1], w + (i > 5 || !w ? 0 : .4)], [X, Y, w], [X - d[0], Y - .4, e]]; }), { m: 'frame', n: [6, 3], core: [-60, 74, 0] });
  both(s => { for (const [x, y, w] of [[548, 160, 12], [575, 153, 9]]) box(P(x, y, w, s), [2.6, .8, 0], [-.3, 1.1, 0], [0, 0, 2.4], 'black', null, .4); });

  // ================= 車輪 =================
  const arcs = (r0, r1) => { // 胎面斷面
    const out = []; for (let i = 0; i <= 14; i++) { const a = (i / 14 - .5) * 2.5; out.push([r0 + r1 * Math.cos(a), 5 * Math.sin(a) / Math.sin(1.25) * (1 - .04 * Math.cos(a))]); } return out;
  };
  function wheel(cx, part) {
    const o = [cx, AXLE, 0], z = [0, 0, 1];
    lathe(o, z, arcs(16.6, 5.15), 'tyre', part, { n: 126, tex: 'tread', repeat: 18, uv: (i, j) => [i, j] });
    for (const s of [-1, 1]) lathe(o, [0, 0, s], [[18.25, 4.8], [17.4, 5.08], [16.4, 5.12], [15.4, 4.95], [14.5, 4.62], [13.7, 4.2]], 'tyre', part, { n: 96, tex: 'wall', repeat: 4, uv: (i, j) => [1 - i, j] });
    for (const s of [-1, 1]) lathe(o, [0, 0, s], [[13.75, 3.9], [13.7, 4.7], [13.3, 4.85], [12.9, 4.5, 1], [12.6, 3.2], [12, 1.6], [11.7, 0]], 'rim', part, { n: 64 });
    for (let i = 0; i < 3; i++) { // 三組分岔輻條
      const a = i / 3 * 2 * Math.PI + (cx > 0 ? .1 : .5), q = (r, t, h) => add(o, [r * Math.cos(t), r * Math.sin(t), h]);
      for (const d of [-1, 1]) tube(curve([q(3, a + d * .25, 1.2), q(7, a + d * .17, 1.4), q(12.4, a + d * .3, .8)], 5), t => 1.35 - .35 * t, 'rim', part, { n: 10, flat: 1.5 });
      tube([q(4, a, .3), q(8, a, .3)], [1.6, .9], 'rim', part, { n: 8 });
    }
    lathe(o, z, [[0, -4.6], [3.3, -4.6], [3.9, -3.2], [4, 3.2], [3.4, 4.8], [0, 4.8]], 'rim', part, { n: 30 });
    tube([add(o, [12.6 * Math.cos(2.6), 12.6 * Math.sin(2.6), 1.6]), add(o, [10.6 * Math.cos(2.6), 10.6 * Math.sin(2.6), 2.6])], .4, 'rubber', part, { n: 8 });
  }
  wheel(FRONT, 'frontTire'); wheel(REAR, 'rearTire');

  // ================= 前叉與碟煞 =================
  both(s => {
    const a = P(101.5, 356, 10.5, s), b = P(134.5, 291, 10.5, s), c = P(138, 281, 10.5, s), e = P(150, 257, 10.5, s), u = norm(sub(b, a));
    lathe(a, u, [[0, -.6], [1, -.6], [1.4, 0], [1.62, .4], [1.65, 2], [1.58, 4], [1.58, Math.hypot(...sub(b, a))]], 'fork', 'frontShock', { n: 26 });
    lathe(b, u, [[1.6, -.4], [2, 0], [2.1, 1.2], [2.1, 3.2], [1.9, 3.8]], 'satin', 'frontShock', { n: 26 });
    const len = Math.hypot(...sub(e, c)), prof = []; for (let i = 0; i <= 28; i++) prof.push([2.35 + .4 * Math.cos(i * Math.PI / 2), .2 + i / 28 * len]);
    lathe(c, norm(sub(e, c)), prof, 'rubber', 'frontShock', { n: 26 });
    box(P(110, 347, 9.4, s), [1.9, .5, 0], [-.5, 1.6, 0], [0, 0, .8], 'fork', 'frontShock', .4);
  });
  tube([[FRONT, AXLE, -11.4], [FRONT, AXLE, 11.4]], 1, 'silver', 'frontShock', { n: 14 });
  both(s => lathe([FRONT, AXLE, 10.6 * s], [0, 0, s], [[1.75, -1], [1.75, .4], [1.5, .7, 1], [1.1, .7], [1.05, 1.2], [0, 1.25]], 'silver', 'frontShock', { n: 6 }));
  box(P(146, 266, 0), [3, 1.4, 0], [-1, 2, 0], [0, 0, 11.5], 'dark'); tube([P(148, 262, 0), P(226, 118, 0)], 2.4, 'dark');
  for (const h of [-6.7, -7.05]) { const g = [[-11.6, -11.6], [11.6, -11.6], [11.6, 11.6], [-11.6, 11.6]].map(([a, b]) => [FRONT + a, AXLE + b, h]); put([[g[0], g[1]], [g[3], g[2]]], { m: 'lens', part: 'frontBrake', tex: 'disc', uv: (i, j) => [j, 1 - i] }); }
  lathe([FRONT, AXLE, -5], [0, 0, -1], [[4.6, 0], [4.6, 1.3], [4, 1.7], [0, 1.7]], 'rim', 'frontBrake', { n: 30 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * Math.PI + .5; bolt([FRONT + 3.3 * Math.cos(a), AXLE + 3.3 * Math.sin(a), -7.1], [0, 0, -1], .55, 'silver', 'frontBrake'); }
  cover([[124, 343], [121, 335], [128, 325], [131, 313], [138, 312], [146, 316], [156, 322], [160, 332], [156, 342], [143, 347], [130, 338]], [[0, 7.6], [0, 8.4], [.6, 8.6]], 'fork', 'frontBrake');
  { // 卡鉗：本體、活塞蓋、滑銷防塵套與跨橋
    const u = norm(sub(P(157, 336, 10), P(143, 318, 10))), n = [u[1], -u[0], 0], at = (x, y, w) => P(x, y, w), put3 = (x, y, w, a, b, d, m) => box(at(x, y, w), u.map(v => v * a), n.map(v => v * b), [0, 0, d], m, 'frontBrake', .35);
    put3(150.5, 327, 9.4, 3.9, 2.5, 2, 'fork'); put3(154, 323.6, 8.4, 3.6, 1.4, 2.6, 'fork'); put3(146.6, 316.6, 9.8, 1.1, 1.2, 1.2, 'satin');
    for (const [x, y] of [[147, 324], [152.6, 331.4]]) lathe(at(x, y, 11), [0, 0, -1], [[1.75, -.6], [1.75, .5], [1.55, .8, 1], [1.15, .7], [1.1, .4, 1], [0, .4]], 'fork', 'frontBrake', { n: 24 });
    for (const [x, y] of [[140, 315.4], [157.6, 339]]) { const o = at(x, y, 7.6); lathe(o, [0, 0, -1], [[.9, 0], [1.15, .5], [.85, .9], [1.1, 1.4], [.8, 1.9], [.95, 2.3], [.6, 2.6], [0, 2.7]], 'rubber', 'frontBrake', { n: 16 }); }
    tube([at(158, 324, 10.6), at(160.6, 321, 10.8)], .35, 'silver', 'frontBrake', { n: 8 });
  }
  for (const [x, y, m] of [[131, 321, 'gold'], [123, 338.5, 'gold'], [165, 329.5, 'silver'], [135, 350, 'silver'], [119, 357, 'silver']]) bolt(P(x, y, 9.6), [0, 0, -1], .85, m, 'frontBrake');
  tube(curve([P(164, 329.5, 10.4), P(163, 321, 11.3), P(166, 311, 11.6), P(163, 299, 11.3), P(158, 291, 10.6), P(161, 278, 9.6), P(160, 262, 8)]), .42, 'rubber', 'frontBrake', { n: 8 });
  tube([P(152, 288, 11), P(147, 304, 11.4)], .8, 'fork', 'frontBrake', { n: 8 });
  // 右側里程表線
  tube(curve([R(573, 350, 9), R(552, 346, 11), R(534, 326, 12), R(527, 303, 11.5), R(530, 285, 10)]), .38, 'rubber', null, { n: 7 });
  lathe([FRONT, AXLE, 6], [0, 0, 1], [[4.4, -1], [4.4, 1.2], [3.6, 1.8], [0, 1.8]], 'dark', null, { n: 26 });

  // ================= 引擎與傳動（左側） =================
  const cvt = [[412, 334], [416, 320], [428, 313, 1], [470, 313.5], [502, 315.5], [524, 322], [538, 333, 1], [539, 349, 1], [527, 357], [508, 365], [488, 363], [452, 358], [436, 359], [418, 350]];
  { // 引擎裡的機油循環（示意，選「機油」時才看得到）：油底殼 → 濾網 → 油泵 → 曲軸與汽缸頭 → 流回
    const part = 'oilIn', c = [-28.2, 23.8, 0], z = [0, 0, 1];
    const flow = (pts, r) => { // 貼圖座標放的是沿油路的公分數，著色時用來讓油往前流
      const path = curve(pts, 8), len = path.map((_, i) => i).reduce((a, i) => (a.push(i ? a[i - 1] + Math.hypot(...sub(path[i], path[i - 1])) : 0), a), []), n = 14; let up = [0, 0, 1];
      put(path.map((q, i) => { const u = norm(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), t = norm(cross(u, Math.abs(u[0] * up[0] + u[1] * up[1] + u[2] * up[2]) > .95 ? [0, 1, 0] : up)); up = cross(t, u); return Array.from({ length: n }, (_, k) => add(add(q, up, r * Math.cos(k / n * 2 * Math.PI)), t, r * Math.sin(k / n * 2 * Math.PI))); }),
        { m: 'flow', part: 'oilFlow', closeV: true, raw: true, uv: (i, j) => [len[Math.round(i * (path.length - 1))], Math.abs(((j * 2) % 1) * 2 - 1)] });
    };
    { // 圓角油池
      const ring = (k, y) => Array.from({ length: 56 }, (_, i) => { const t = i / 56 * 2 * Math.PI, f = v => Math.sign(v) * Math.abs(v) ** .5; return [-31 + 11 * k * f(Math.cos(t)), y, 1 + 8 * k * f(Math.sin(t))]; });
      put([[0, 14.3], [.82, 14.3], [.95, 14.8], [1, 15.6], [1, 17.1], [.985, 17.45], [.95, 17.55], [.6, 17.55], [0, 17.55]].map(q => ring(...q)), { m: 'pool', part: 'oilFlow', closeV: true });
    }
    lathe([-35, 15.4, 6], [0, 1, 0], [[0, 0], [2, 0], [2, 1.7, 1], [1, 2.3], [0, 2.3]], 'silver', part, { n: 28 });
    lathe([-31, 19.6, 9], z, [[0, -1.2], [2.3, -1.2, 1], [2.3, .8, 1], [1.7, 1.3], [0, 1.3]], 'cast', part, { n: 32 });
    for (const d of [-1, 1]) lathe(add(c, z, d * 1.9), [0, 0, d], [[0, -.8], [4.3, -.8, 1], [4.4, .6, 1], [3.6, 1], [0, 1]], 'silver', part, { n: 44 });
    tube([add(c, z, -11), add(c, z, 9.5)], 1.15, 'silver', part, { n: 20 });
    { const a = add(c, [2.2, 1.5, 0]), b = [-17.4, 24.6, 0], u = norm(sub(b, a)); box(mix(a, b, .5), sub(b, a).map(v => v / 2), [-u[1] * .8, u[0] * .8, 0], [0, 0, .5], 'cast', part, .2); lathe([-18.8, 24.6, 0], [1, 0, 0], [[0, 0], [2.7, 0, 1], [2.7, 1], [2.5, 1.15], [2.7, 1.3], [2.7, 1.8], [2.5, 1.95], [2.7, 2.1], [2.7, 3.2, 1], [0, 3.2]], 'silver', part, { n: 36 }); }
    { const o = [-11.8, 28.4, 0]; tube([add(o, z, -4.2), add(o, z, 4.2)], .7, 'silver', part, { n: 16 }); for (const [h, g] of [[-1.7, 1.9], [1.7, -.6]]) { const ring = k => Array.from({ length: 30 }, (_, i) => { const t = i / 30 * 2 * Math.PI, r = 1.25 + .95 * Math.max(0, Math.cos(t - g)) ** 2; return [o[0] + r * Math.cos(t), o[1] + r * Math.sin(t), h + k]; }); put([ring(-.6), ring(.6)], { m: 'silver', part, closeV: true, flip: true }); for (const [k, f] of [[-.6, false], [.6, true]]) put([ring(k), ring(k).map(() => [o[0], o[1], h + k])], { m: 'silver', part, closeV: true, flip: f }); } }
    flow([[-35, 17.5, 6], [-34.6, 19, 7.6], [-33, 19.7, 8.8], [-31, 19.6, 10.8]], .75);
    flow([[-31, 19.6, 10.8], [-29.6, 21, 11.8], [-28.4, 23, 11.8], [-28.2, 23.8, 10.6], [-28.2, 23.8, 9.4]], .75);
    flow([[-31, 19.6, 10.8], [-27, 19.2, 11.4], [-21, 19.6, 10.6], [-15.5, 21.6, 9], [-12.2, 25.4, 7], [-11.6, 28.2, 5.4], [-11.8, 28.4, 4]], .75);
    flow([[-11.8, 26.6, -1.7], [-11.9, 24, -3.4], [-13.4, 21, -4.4], [-17, 19, -4.2], [-21.5, 17.4, -3]], .7);
    for (const [x, h] of [[-32.6, -1.9], [-31.4, 1.9], [-25.4, 1.9]]) flow([[x, 21.2, h], [x + Math.sign(x + 28.2) * .7, 19.4, h * 1.1], [x + Math.sign(x + 28.2) * .8, 17.2, h * 1.1]], .34);
  }
  { // 傳動箱裡的普利盤、皮帶與離合器（選「傳動皮帶」時才看得到）
    const z = -16, a = [...P(416, 337, 16).slice(0, 2), z], b = [...P(506, 340, 16).slice(0, 2), z], L = Math.hypot(...sub(b, a)), u = norm(sub(b, a)), n = [-u[1], u[0], 0], ra = 3.9, rb = 5.5, t = Math.acos((ra - rb) / L), loop = [];
    const at = (o, r, g) => [add(add(o, u, r * Math.cos(g)), n, r * Math.sin(g)), add(u.map(v => v * Math.cos(g)), n, Math.sin(g))];
    for (let i = 0; i <= 24; i++) loop.push(at(a, ra, t + (2 * Math.PI - 2 * t) * i / 24));
    for (let i = 0; i <= 24; i++) loop.push(at(b, rb, -t + 2 * t * i / 24));
    const edge = (h, w) => loop.map(([q, e]) => add(add(q, e, h), [0, 0, w])), sect = [[-.55, -.85], [.55, -1.15], [.55, 1.15], [-.55, .85]].map(q => edge(...q));
    for (let i = 0; i < 4; i++) put([sect[i], sect[(i + 1) % 4]], { m: 'rubber', part: 'beltIn', closeV: true });
    for (const [o, R] of [[a, 5.2], [b, 6.7]]) { for (const d of [-1, 1]) lathe(o, [0, 0, d], [[1, .5], [R, 1.45], [R, 1.8, 1], [R * .55, 2.3], [1.2, 2.6], [0, 2.6]], 'silver', 'beltIn', { n: 40 }); }
    lathe(add(b, [0, 0, -2.6]), [0, 0, -1], [[6.1, 0], [6.2, 2.2], [5.8, 2.6, 1], [1.6, 2.6], [1.5, 3.4, 1], [0, 3.4]], 'cast', 'beltIn', { n: 40 }); lathe(add(a, [0, 0, 2.2]), [0, 0, 1], [[4.6, 0], [4.7, 2.4], [4, 2.9, 1], [0, 2.9]], 'cast', 'beltIn', { n: 36 });
  }
  cover(cvt, [[0, 9], [0, 19.4], [1.2, 21], [3, 21.7], [5, 21.9]], 'engine', 'belt');
  lathe(P(506, 340, 20.4), [0, 0, -1], [[7.9, 0], [7.7, .9], [7, 1.9], [5.6, 2.6], [3.6, 3], [0, 3.1]], 'engine', 'belt', { n: 40 });
  net([[[425, 329, 21.7], [428, 325, 22.6], [431, 322.5, 21.8]], [[455, 325.5, 21.9], [456, 321.5, 23], [457, 318.5, 21.9]], [[488, 321, 21.8], [488, 319, 22.2], [488, 317.5, 21.6]]], { m: 'engine', part: 'belt', sides: [-1], n: [4, 3], creaseC: [1] });
  for (const [x, y] of [[422, 316.5], [470, 315.5], [512, 319], [536, 341], [482, 361.5], [444, 357.5]]) bolt(P(x, y, 20.9), [0, 0, -1], .6, 'dark', 'belt');
  { const prof = [[1.9, 0]]; for (let i = 0; i < 7; i++) prof.push([2.6 + i * .3, .8 + i * 1.05], [2.2 + i * .3, 1.35 + i * 1.05]); prof.push([5, 8.4], [5.1, 10]); lathe(P(376, 334, 14.5), [-1, 0, 0], prof, 'rubber', 'belt', { n: 28 }); }
  // 曲軸箱、汽缸與油底
  cover([[384, 322], [398, 312], [440, 310], [470, 318], [478, 346], [440, 361], [396, 360], [382, 346]], [[0, -10], [0, 11], [2, 13]], 'engine', 'oil', { map: (a, b, w) => P(a, b, Math.abs(w), w < 0 ? 1 : -1) });
  cover([[395, 347], [408, 342], [424, 345], [434, 352], [430, 361], [400, 362]], [[0, 8], [0, 15.6], [1.2, 16.6]], 'cast', 'oil');
  bolt(P(399, 358, 17), [0, 0, -1], 1.1, 'silver', 'oil'); bolt(P(416, 366, 12), [0, -1, 0], 1.4, 'silver', 'oil');
  for (let i = 0; i < 7; i++) box(P(388 - i * 3.4, 331, 0), [.28, 0, 0], [0, 4.6, 0], [0, 0, 8 - (i > 5 ? 1 : 0)], 'cast', 'oil', .08);
  // 空氣濾清器：多面外殼與束帶
  {
    const top = [[458, 299.4, 20.4], [478, 287.4, 21.6], [498, 275, 22.2], [517, 264.2, 21.8], [533, 275.4, 20.9], [545, 284.7, 19.8]], fold = [[461, 305, 20.8], [478.5, 293, 22.6], [500, 293.4, 23.7], [516, 295, 23.7], [526, 296.4, 22.9], [534, 297.4, 21.4]];
    const low = [[463.8, 312.6, 19.6], [480, 311.8, 20.6], [500, 310.8, 21.2], [512, 309.4, 21.1], [524, 306.4, 20.4], [532, 301.4, 19.8]], edge = [[452, 299.5, 17], [463, 275, 17], [478, 262, 17], [504, 258.4, 17], [522, 263, 17], [537, 274, 17], [547, 285, 16.6]], o = { part: 'air', sides: [-1], core: [-45, 45, -8] };
    net(top.map((a, i) => [a, [(a[0] + fold[i][0]) / 2, (a[1] + fold[i][1]) / 2, (a[2] + fold[i][2]) / 2 + .25], fold[i]]), { m: 'engine', n: [5, 4], creaseR: [3], ...o });
    net(fold.map((a, i) => { const b = low[i]; return [a, [a[0] + (b[0] - a[0]) * .3, a[1] + (b[1] - a[1]) * .3, a[2] - .15], [a[0] + (b[0] - a[0]) * .7, a[1] + (b[1] - a[1]) * .7, Math.max(b[2], a[2] - .8)], b, [b[0], b[1] + 1.4, b[2] - 5]]; }), { m: 'engine', n: [5, 3], creaseC: [3], ...o });
    net(edge.map((a, i) => { const b = [top[0], top[1], top[2], [510, 268, 22], top[3], top[4], top[5]][i]; return [[a[0], a[1], 9], a, [(a[0] * 2 + b[0]) / 3, (a[1] * 2 + b[1]) / 3, 19.6], b]; }), { m: 'black', n: [4, 3], creaseC: [1], ...o });
    cover([...edge.map(([x, y]) => [x, y]), ...low.map(([x, y]) => [x, y + 1]).reverse()], [[0, 9], [0, 16.4], [2.5, 18.6], [6, 19]], 'engine', 'air', { map: (a, b, w) => P(a, b, w) });
    net([[[547, 285, 9], [547, 285, 16.6], top[5]], [[540, 295, 9], [540.5, 295, 16.6], fold[5]], [[534, 303.5, 9], [534, 303.5, 16.6], low[5]]], { m: 'engine', n: [3, 3], ...o });
    seam([[477, 288.6, 21.8], [487, 298, 22.4], [496, 308.6, 21.2]], .09, 'dark', [-1], 'air');
    for (const [x, y] of [[491, 263.6], [525, 267], [489, 312.4], [505, 311.6]]) bolt(P(x, y, 19.4), [0, 0, -1], .7, 'dark', 'air');
    tube(curve([P(432, 302, 17), P(446, 292, 18.6), P(462, 279, 18.6), P(478, 270, 16)]), t => 3.6 + t * .8, 'black', 'air', { n: 14 });
    for (let i = 0; i < 4; i++) { const p = t => P(441 + i * 8 + t, 296 - i * 6.6, 0); const o = P(441 + i * 8, 296 - i * 6.6, 18.5); lathe(o, norm([-.8, .62, 0]), [[4.2, -.9], [4.6, -.6], [4.6, .6], [4.2, .9]], 'rubber', 'air', { n: 24 }); }
  }
  // 齒輪箱與後鼓煞
  cover([[508, 322], [522, 311], [540, 312], [548, 326], [546, 348], [534, 360], [514, 358]], [[0, 5.4], [0, 11.2], [1.6, 12.2]], 'cast', 'gear');
  lathe(P(541, 326, 11.8), [0, 0, -1], [[1.8, -1], [1.8, 1], [1.4, 1.4, 1], [0, 1.4]], 'cast', 'gear', { n: 20 }); bolt(P(531, 349, 12), [0, 0, -1], 1, 'silver', 'gear'); bolt(P(524, 316, 11.8), [0, 0, -1], .8, 'silver', 'gear');
  lathe([REAR, AXLE, 0], [0, 0, -1], [[7.6, 1], [7.6, 5.2], [7, 5.8, 1], [0, 5.8]], 'cast', 'rearBrake', { n: 40 }); lathe([REAR, AXLE, 0], [0, 0, 1], [[0, 5], [3, 5], [4.2, 4.6], [7.4, 4], [8, 3], [8, 0]], 'rim', 'rearBrake', { n: 40 });
  box(P(527, 366, 11.5), [2.4, -1.2, 0], [.4, .9, 0], [0, 0, .5], 'cast', 'rearBrake', .2); tube(curve([P(520, 370, 11.5), P(480, 367, 12), P(440, 364, 12)]), .2, 'frame', 'rearBrake', { n: 6 });
  lathe([REAR, AXLE, 7], [0, 0, 1], [[1.7, -1], [1.7, .6], [1.4, 1, 1], [0, 1]], 'silver', 'rearTire', { n: 6 });

  // 起動桿、駐車架
  tube(curve([P(449, 309, 26.2), P(448.6, 326, 26), P(447.4, 344, 25.6), P(445.4, 360, 24.4), P(443, 370, 21.6), P(442, 373, 18)]), t => .55 + .3 * t, 'rubber', null, { n: 10 });
  box(P(449, 306.5, 26.4), [1.1, 0, 0], [0, 1.1, 0], [0, 0, 1.3], 'rubber', null, .4);
  tube(curve([P(374, 352, 9), P(384, 362, 13), P(410, 368, 15), P(446, 375, 15.5)]), .8, 'rubber', null, { n: 10 }); tube(curve([R(334, 356, 9), R(322, 364, 12), R(290, 368, 14), R(264, 374, 14.5)]), .8, 'rubber', null, { n: 10 });
  tube([P(384, 366, 12), P(384, 366, 12, 1)], 1.1, 'fork', null, { n: 10 }); tube([P(446, 375, 15.5), P(450, 371, 15.5)], [1, .7], 'rubber', null, { n: 8 });
  tube(curve([P(372, 342, 14), P(380, 354, 16), P(396, 361, 17), P(436, 366, 17.5)]), .6, 'rubber', null, { n: 8 });
  bolt(P(396, 364, 17.6), [0, 0, -1], .7, 'cast'); box(P(388, 352, 8), [3.4, 0, 0], [0, 3, 0], [0, 0, 4], 'dark');
  // 車架與引擎室內部
  both(s => { tube(curve([P(366, 344, 9, s), P(392, 316, 10, s), P(440, 282, 10.5, s), P(500, 252, 10.5, s), P(556, 222, 8, s)]), 1.3, 'dark', null, { n: 10 }); });
  box(P(430, 276, 0), [13, 6, 0], [-3, 6, 0], [0, 0, 9.5], 'dark', null, 1.5);
  net([[[478, 262, 23.4], [490, 250, 13], [492, 244, 0]], [[506, 245, 21.8], [512, 236, 12], [514, 230, 0]], [[527, 230, 19.4], [534, 224, 11], [538, 220, 0]]], { m: 'dark', n: [3, 4], ridge: false });

  // ================= 後避震（左側單支） =================
  {
    const a = P(531.5, 229, 10.4), b = P(541.5, 329, 10.4), at = t => mix(a, b, t), u = norm(sub(b, a)), e1 = norm(cross(u, [0, 0, 1])), e2 = cross(u, e1);
    lathe(at(0), u, [[0, -1.4], [1.7, -1.4], [2.1, 0], [3.1, .8], [3.3, 1.6], [3, 2.1], [1.7, 2.4], [1.6, 9]], 'fork', 'rearShock', { n: 24 });
    tube([at(.06), at(.9)], .85, 'silver', 'rearShock', { n: 14 }); tube([at(.68), at(.9)], 1.35, 'silver', 'rearShock', { n: 18 }); tube([at(.84), at(.97)], 1.6, 'fork', 'rearShock', { n: 18 }); tube([at(.665), at(.69)], 2.1, 'fork', 'rearShock', { n: 24 });
    const coil = [], turns = 9.5, N = 9.5 * 20; // 上密下疏的彈簧
    for (let i = 0; i <= N; i++) { const t = i / N, g = t * turns * 2 * Math.PI, c = at(.075 + .59 * (.62 * t + .38 * t ** 2.2)); const q = 2.75 - 1.05 * Math.max(0, (t - .55) / .45) ** 1.3; coil.push(add(add(c, e1, q * Math.cos(g)), e2, q * Math.sin(g))); }
    tube(coil, .52, 'red', 'rearShock', { n: 9 });
    lathe(at(1), [0, 0, 1], [[0, -1.3], [1.9, -1.3], [2.1, -.8], [2.1, .8], [1.9, 1.3], [0, 1.3]], 'fork', 'rearShock', { n: 22 });
  }

  // ================= 右側：排氣管、風扇、後內土除 =================
  tube(curve([R(334, 330, 4), R(322, 340, 7), R(304, 350, 10.5), R(284, 358, 13), R(262, 359.5, 14.5), R(244, 356, 15.5)]), 1.75, 'fork', 'exhaust', { n: 14 });
  {
    const a = R(112, 316, 15.6), b = R(234, 351, 15.6), u = norm(sub(b, a)), L = Math.hypot(...sub(b, a));
    lathe(a, u, [[0, .8], [2.6, .8], [4.8, .2], [6.1, .5], [6.6, 1.4], [6.7, 3], [6.7, L * .62], [5.8, L * .78], [3.4, L * .94], [1.9, L]], 'frame', 'exhaust', { n: 36 });
    const e = add(a, [0, 1, 0], 1.1); lathe(a, u, [[0, .35], [4.4, .35], [4.6, .1], [4.9, .3]], 'frame', 'exhaust', { n: 36 }); tube([add(e, u, 1), add(e, u, -2.4)], 1.25, 'fork', 'exhaust', { n: 18, caps: false }); lathe(add(e, u, -1.9), u, [[1.1, 0], [0, 0]], 'dark', 'exhaust', { n: 16 });
  }
  net([
    [[108, 303, 16], [105, 306.5, 19.6], [104, 312, 21.4], [106, 319, 21], [111, 324, 18]], [[121, 297, 16], [120, 302, 21.4], [119.5, 313, 24.3], [120, 325.5, 23.4], [122, 334, 18.4]],
    [[150, 298.5, 16.4], [150, 304.5, 22.4], [150, 318, 25.5], [150, 334, 24.2], [150, 344.5, 18.6]], [[182, 311, 16.4], [182, 316.5, 22.2], [182, 330, 25.3], [182, 345, 23.8], [182, 352, 18.6]],
    [[212, 323, 16], [212, 328, 21.5], [212, 340, 24.1], [212, 351, 23], [212, 357, 18]], [[234, 339.5, 15.4], [235, 343, 19.8], [236, 349, 21.6], [237, 355, 20.8], [238, 359, 17]],
    [[262, 355.5, 14], [262, 357, 16.8], [262, 358.6, 17.6], [262, 360.4, 16.8], [262, 362, 14]],
  ].map(flipX), { m: 'shield', part: 'exhaust', sides: [1], n: [6, 5], cam: RIGHT });
  { // 護罩上的凸起面板
    const o = [[127, 303, 23.4], [148, 303, 23.6], [176, 315, 23.8], [206, 333, 23.7], [217, 346, 22.9], [208, 349, 23], [184, 345, 24], [160, 336, 25], [140, 318, 25.4]];
    tube(curve([...o, o[0]].map(([x, y, w]) => R(x, y, w + .1)), 5), .28, 'black', 'exhaust', { n: 6, caps: false });
    for (const [x, y, w] of [[144, 312, 25.2], [228, 352, 21.6]]) { lathe(R(x, y, w), [0, 0, 1], [[1.6, -.6], [1.6, .3], [1.2, .5]], 'dark', 'exhaust', { n: 18 }); bolt(R(x, y, w + .1), [0, 0, 1], .8, 'silver', 'exhaust'); }
  }
  cover([[250, 331], [256, 313], [270, 304], [290, 304], [303, 318], [304, 340], [293, 356], [268, 359], [254, 349]], [[0, 6], [0, 14], [1.6, 15.6], [3, 16]], 'engine', 'oil', { map: (a, b, w) => R(a, b, w) });
  { const o = R(276, 333, 15.6); lathe(o, [0, 0, 1], [[8.1, -.4], [8.1, 1.4], [7.5, 2, 1], [7.1, 1.7], [7, 1]], 'black', 'oil', { n: 48 }); const c = add(o, [0, 0, 1.1]), g = [[-7.1, -7.1], [7.1, -7.1], [7.1, 7.1], [-7.1, 7.1]].map(([a, b]) => add(c, [a, b, 0])); put([[g[0], g[1]], [g[3], g[2]]], { m: 'art', part: 'oil', tex: 'fan', uv: (i, j) => [j, 1 - i] }); }
  for (const [x, y] of [[263, 311], [296, 322], [262, 350], [292, 349]]) bolt(R(x, y, 16.2), [0, 0, 1], .6, 'silver', 'oil');
  tube([R(300, 322, 8), R(306, 317, 13)], .9, 'chrome', 'plug', { n: 10 }); tube([R(305, 318, 12.4), R(313, 311, 17)], [1.4, 1.2], 'rubber', 'plug', { n: 12 }); tube(curve([R(313, 311, 17), R(318, 300, 17), R(308, 288, 14), R(292, 284, 11)]), .42, 'rubber', 'plug', { n: 7 });
  // 節流閥與管線
  lathe(R(262, 296, 9), norm([.6, .4, .3]), [[2.4, -3], [2.6, 0], [2.6, 3], [2, 3.4], [0, 3.4]], 'cast', 'fuel', { n: 20 }); tube(curve([R(262, 292, 11), R(276, 298, 14), R(290, 306, 13), R(300, 300, 10)]), .5, 'rubber', 'fuel', { n: 7 }); tube(curve([R(246, 300, 12), R(256, 286, 13), R(272, 280, 12)]), .45, 'cast', 'fuel', { n: 7 });
{ // 電瓶（位置為示意）
    const o = [-38, 44, 6]; box(o, [7.5, 0, 0], [0, 3.7, 0], [0, 0, 4.3], 'cast', 'battery', .4); box(add(o, [0, 4.4, 0]), [7.5, 0, 0], [0, .8, 0], [0, 0, 4.3], 'black', 'battery', .3);
    for (const [x, m] of [[-5.6, 'red'], [5.6, 'silver']]) { box(add(o, [x, 5.6, 2.6]), [1.1, 0, 0], [0, .7, 0], [0, 0, 1.1], m, 'battery', .2); tube(curve([add(o, [x, 6, 2.6]), add(o, [x * .8, 8, 1]), add(o, [x * .3, 8.6, -2]), add(o, [x * .2, 8.2, -5])]), .35, m === 'red' ? 'red' : 'rubber', 'battery', { n: 8 }); }
  }
  box(R(236, 262, 9), [2, 0, 0], [0, 1.8, 0], [0, 0, 2.5], 'red', null, .4);
  { // 輪上內土除與右側支臂
    const g = []; for (let i = 0; i <= 26; i++) { const t = .72 + i / 26 * 1.5, r = 24.2; g.push([-7, -5.4, 0, 5.4, 7.4].map(z => [REAR + (r - (Math.abs(z) > 6 ? 1.6 : 0)) * Math.cos(t), AXLE + (r - (Math.abs(z) > 6 ? 1.6 : 0)) * Math.sin(t), z])); }
    put(g, { m: 'black' });
    cover([[148, 282], [168, 277], [190, 276.5], [212, 283], [236, 298], [248, 300], [247, 318], [232, 313], [206, 301], [178, 296], [168, 299], [158, 298]], [[0, 7], [0, 9.6], [1, 10.4]], 'satin', null, { map: (a, b, w) => R(a, b, w) });
    cover([[206, 322], [240, 320], [252, 318], [254, 346], [240, 344], [222, 332]], [[0, 6], [0, 9.4], [1, 10]], 'cast', null, { map: (a, b, w) => R(a, b, w) }); bolt(R(240, 325.5, 10.2), [0, 0, 1], 1.1, 'silver'); bolt(R(245, 307, 10.4), [0, 0, 1], .9, 'dark');
  }

  // ================= 標誌與字樣（需要透明混合，放最後） =================
  cut = index.length;
  const decal = (tex, f, part = null, nu = 12, nv = 6, m = 'art') => put(Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => f(i / nu, j / nv))), { m, part, tex, uv: (i, j) => [i, j] });
  /** 投影貼紙：from、to 是側面圖上字的左右端點（該側座標），H 是高度（公分） */
  function project(tex, surface, s, from, to, H, part = null) {
    const cam = s < 0 ? LEFT : RIGHT, on = ([x, y]) => { let q = P(x, y, surface.width(x, y), s, cam); for (let i = 0; i < 4; i++) q = P(x, y, surface.width(...toLeft(q)), s, cam); return q; };
    const A = on(from), B = on(to), mid = mix(A, B, .5), out = [.25, .3, s], hit = surface.cast(add(mid, norm(out), 12), norm(out).map(v => -v), s);
    let n = hit ? hit.n : norm(out); if (n[2] * s < 0) n = n.map(v => -v);
    const c = hit ? hit.p : mid, along = sub(B, A), W = Math.hypot(...along), u = norm(add(along, n, -(along[0] * n[0] + along[1] * n[1] + along[2] * n[2]))), v = cross(u, n);
    decal(tex, (i, j) => { const q = add(add(add(c, u, (i - .5) * W), v, (j - .5) * H), n, 6), h = surface.cast(q, n.map(x => -x), s); return add(h && Math.hypot(...sub(h.p, q)) < 12 ? h.p : add(q, n, -6), n, .12); }, part, 14, 8);
  }
  const side = (tex, s, w, x, y, W, H, tilt, part) => decal(tex, (u, v) => { const a = (u - .5) * W, b = (v - .5) * H; return P(x + (a * Math.cos(tilt) + b * Math.sin(tilt)) * -s, y - a * Math.sin(tilt) + b * Math.cos(tilt), w() + .14, s); }, part);
  project('name', tailW, -1, [493.5, 208.5], [519, 199.5], 2.7); project('shield', tailW, -1, [520.5, 197], [531.5, 196], 3.9);
  project('name', tailW, 1, [532, 197], [506, 206.5], 2.7); project('shield', tailW, 1, [504, 208], [493, 209], 3.9);
  project('name', noseW, 1, [213.5, 142.3], [190.5, 151.3], 2.5); project('shield', noseW, 1, [188, 154.4], [176.8, 157.4], 4.1);
  side('kymco', -1, () => 23.5, 504, 341, 26, 6.4, -.05, 'belt'); side('kymco', -1, () => 9.85, 134.5, 341.5, 10, 3, -.12, 'frontBrake');
  decal('logo', (u, v) => emblem.q([(.5 - u) * 4.1, (.5 - v) * 2.5], .62));
  decal('plate', (u, v) => add(add(plate.o, plate.v, v * 2 - 1), [0, 0, (u - .5) * 24.6]));
  { const o = P(319, 199, 0), up = norm(sub(P(329, 177.5), P(311, 221))), f = norm([up[1], -up[0], 0]); decal('badge', (u, v) => add(add(add(o, [0, 0, 1], (u - .5) * -2.2), up, (.5 - v) * 4.4), f, .62), 'seat', 3, 5); }
  decal('label', (u, v) => P(249.6 - v * 5.2, 149 + v * 10, Math.abs(u - .5) * 6 + .001, u < .5 ? -1 : 1).map((q, i) => q + [-.35, .1, 0][i]), null, 4, 3);
  decal('pill', (u, v) => P(254.5 - v * 1.6, 128 + v * 4.6, Math.abs(u - .5) * 5.6 + .001, u < .5 ? -1 : 1).map((q, i) => q + [-.4, 0, 0][i]), null, 4, 2);

  // 同一零件的三角形排在一起，透視時才能單獨畫某個零件
  const total = index.length / 3, order = Array.from({ length: total }, (_, t) => t).sort((a, b) => (a * 3 >= cut) - (b * 3 >= cut) || partOf[a] - partOf[b] || a - b);
  const sorted = order.flatMap(t => index.slice(t * 3, t * 3 + 3)), owner = order.map(t => partOf[t]), range = {};
  parts.forEach((k, i) => { const from = owner.indexOf(i); if (k && from >= 0 && from * 3 < cut) { let to = from; while (to * 3 < cut && owner[to] === i) to++; range[k] = [from * 3, to * 3]; } });
  return {
    pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uvs), mat: new Float32Array(mat), kind: new Float32Array(kind),
    index: new Uint32Array(sorted), partOf: new Uint8Array(owner), parts, range, cut,
  };
}

/** 環境遮蔽：從多個方向投影取樣點，算出每個頂點看得到多少天空。回傳 [正面, 背面] */
export function bakeLight({ pos, nor, index }) {
  const N = 144, SPAN = 118, count = pos.length / 3, out = new Float32Array(count * 2), pts = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const e = Math.max(Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]), Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]));
    const n = Math.min(24, Math.ceil(e / 1.5));
    if (n < 2) { pts.push((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3); continue; }
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) { const u = (i + .33) / n, v = (j + .33) / n, w = 1 - u - v; pts.push(pos[a] * u + pos[b] * v + pos[c] * w, pos[a + 1] * u + pos[b + 1] * v + pos[c + 1] * w, pos[a + 2] * u + pos[b + 2] * v + pos[c + 2] * w); }
  }
  const dirs = [], sum = new Float32Array(count * 2);
  for (let i = 0; i < 44; i++) { const y = 1 - (i + .5) / 44 * 1.45, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([r * Math.cos(a), y, r * Math.sin(a), y > 0 ? 1 : .55, 0]); }
  const z = new Float32Array(N * N);
  for (const [dx, dy, dz, weight] of dirs) {
    const l = Math.hypot(dx, dz) || 1, ax = dz / l, az = -dx / l, bx = dy * az, by = dz * ax - dx * az, bz = -dy * ax; // b = d × a
    z.fill(-1e9);
    const k = N / 2 / SPAN;
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] + 5, y = pts[i + 1] - 55, w = pts[i + 2], u = ((x * ax + w * az) * k + N / 2) | 0, v = ((x * bx + y * by + w * bz) * k + N / 2) | 0, d = x * dx + y * dy + w * dz;
      if (u >= 0 && v >= 0 && u < N && v < N && d > z[v * N + u]) z[v * N + u] = d;
    }
    for (let i = 0; i < count; i++) {
      const j = i * 3, c = nor[j] * dx + nor[j + 1] * dy + nor[j + 2] * dz, s = c < 0 ? -1 : 1, m = c * s;
      if (m < .04) continue;
      const x = pos[j] + 5 + nor[j] * s * 1.3, y = pos[j + 1] - 55 + nor[j + 1] * s * 1.3, w = pos[j + 2] + nor[j + 2] * s * 1.3;
      const u = ((x * ax + w * az) * k + N / 2) | 0, v = ((x * bx + y * by + w * bz) * k + N / 2) | 0, d = x * dx + y * dy + w * dz + 1.6, q = c < 0 ? 1 : 0;
      sum[i * 2 + q] += m * weight;
      if (u < 0 || v < 0 || u >= N || v >= N || d >= z[v * N + u]) out[i * 2 + q] += m * weight;
    }
  }
  for (let i = 0; i < count * 2; i++) out[i] /= sum[i] || 1;
  return out;
}
