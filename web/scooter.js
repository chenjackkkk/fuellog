// 大地名流 2.0 125（前碟後鼓）的零件紀錄比對與 3D 檢視。幾何在 scooter-model.js，不需要任何函式庫。
import { ATLAS, bakeLight, buildModel } from './scooter-model.js';
export { buildModel };

export const PARTS = {
  oil: { name: '機油', match: /(?<!齒輪)機油/, tip: '油底殼 → 油泵 → 曲軸、汽缸頭 → 流回（示意）' },
  frontTire: { name: '前輪胎', match: /輪胎|外胎|新胎|換胎|前胎/, side: 'front' },
  rearTire: { name: '後輪胎', match: /輪胎|外胎|新胎|換胎|後胎/, side: 'rear' },
  frontShock: { name: '前避震', match: /避震|前叉/, side: 'front' },
  rearShock: { name: '後避震', match: /避震/, side: 'rear' },
  frontBrake: { name: '前碟煞', match: /煞車|剎車|來令|碟盤|碟煞|前煞/, side: 'front' },
  rearBrake: { name: '後鼓煞', match: /煞車|剎車|來令|鼓煞|後煞/, tip: '透視輪圈內的鼓煞', side: 'rear' },
  air: { name: '空氣濾清器', match: /空氣?濾|空濾/ },
  belt: { name: '傳動皮帶', match: /皮帶|傳動|普利|滑件|離合/, tip: '透視傳動箱內部' },
  gear: { name: '齒輪油', match: /齒輪油/, tip: '透視齒輪箱位置' },
  plug: { name: '火星塞', match: /火星塞/, tip: '透視車殼內部' },
  battery: { name: '電瓶', match: /電瓶|電池/, tip: '在車殼裡，位置為示意' },
  fuel: { name: '油路', match: /油路|噴油嘴|節流閥|汽油濾/, tip: '在車殼裡，位置為示意' },
  light: { name: '燈具', match: /大燈|尾燈|方向燈|燈泡/, tip: '再點一次切換大燈、尾燈' },
  seat: { name: '坐墊', match: /坐墊|椅墊/ },
  mirror: { name: '後照鏡', match: /後照鏡|後視鏡/ },
  exhaust: { name: '排氣管', match: /排氣管|消音/ },
};

/** 找出提到這個零件的保養與維修紀錄，新的在前 */
export function partHistory(expenses, key) {
  const part = PARTS[key];
  return expenses.filter(e => {
    if (e.category !== 'maintenance' && e.category !== 'repair') return false;
    if (!part.match.test(e.note)) return false;
    // 有註明前或後時只算那一邊
    const front = /前/.test(e.note), rear = /後(?!照|視)/.test(e.note);
    return !(part.side === 'front' && rear && !front) && !(part.side === 'rear' && front && !rear);
  }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

// ---- 每個零件的最佳視角 ----
// at 看的位置（公分：x 車頭為正、y 高度、z 右側為正），yaw 0 右側、1.57 車尾、3.14 左側、4.71 車頭；xray 是藏在裡面、要讓車殼變透明的零件
const LOOK = {
  oil: [{ at: [-25, 22.6, 3], yaw: .42, pitch: .16, zoom: 4.4, xray: 'oilIn' }],
  frontTire: [{ at: [62.5, 22, 0], yaw: 3.75, pitch: .06, zoom: 3 }],
  rearTire: [{ at: [-64, 24, 0], yaw: 2.52, pitch: .05, zoom: 3 }],
  frontShock: [{ at: [61, 35, 0], yaw: 3.85, pitch: .05, zoom: 3.8 }],
  rearShock: [{ at: [-67, 41, -10], yaw: 2.75, pitch: .06, zoom: 4 }],
  frontBrake: [{ at: [62, 21.5, -8], yaw: 3.3, pitch: .05, zoom: 4.6 }],
  rearBrake: [{ at: [-62.5, 21.5, 0], yaw: 2.5, pitch: .1, zoom: 3.8, xray: 'rearBrake' }],
  air: [{ at: [-49, 38, -18], yaw: 2.95, pitch: .1, zoom: 3.8 }],
  belt: [{ at: [-42, 23, -16], yaw: 2.85, pitch: .12, zoom: 3, xray: 'beltIn' }],
  gear: [{ at: [-66, 23, -9], yaw: 2.6, pitch: .1, zoom: 4.2, xray: 'gear' }],
  plug: [{ at: [-22, 33, 13], yaw: 5.8, pitch: .15, zoom: 5.4, xray: 'plug' }],
  battery: [{ at: [-38, 46, 6], yaw: .45, pitch: .3, zoom: 3.2, xray: 'battery' }],
  fuel: [{ at: [-33, 37, 11], yaw: .3, pitch: .2, zoom: 4, xray: 'fuel' }],
  light: [{ at: [64, 88, 0], yaw: 4.3, pitch: .05, zoom: 2.4 }, { at: [-84, 75, 0], yaw: 1.85, pitch: .1, zoom: 3 }],
  seat: [{ at: [-39, 72, 0], yaw: 3.7, pitch: .4, zoom: 2 }],
  mirror: [{ at: [27, 104, 0], yaw: 1.75, pitch: .08, zoom: 2 }],
  exhaust: [{ at: [-52, 26, 18], yaw: .25, pitch: .08, zoom: 2.6 }],
};
export const looks = key => LOOK[key] || [];

// ---- 視角與點選 ----
/** 畫面半寬（公分） */
export const HALF = 104;
const CENTER = [-7, 55, 0], EYE = 700, NEAR = 170, FAR = -230;
/** 回傳透視後的畫面座標（公分）與深度 */
export function project([x, y, z], yaw, pitch) {
  const [dx, dy, dz] = [x - CENTER[0], y - CENTER[1], z - CENTER[2]];
  const rx = dx * Math.cos(yaw) + dz * Math.sin(yaw), rz = -dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const ry = dy * Math.cos(pitch) - rz * Math.sin(pitch), depth = dy * Math.sin(pitch) + rz * Math.cos(pitch), s = EYE / (EYE - depth);
  return [rx * s, ry * s, depth];
}

/** nx、ny 是 -1 到 1 的畫面座標；回傳最靠近觀看者的零件 */
const OWNER = { beltIn: 'belt', oilIn: 'oil', oilFlow: 'oil' }; // 只有透視時才畫的內部零件
export function pick(model, nx, ny, yaw, pitch, aspect, view = { zoom: 1, x: 0, y: 0 }) {
  const px = (nx * HALF - view.x) / view.zoom, py = (ny * HALF / aspect - view.y) / view.zoom, { pos, index } = model, n = pos.length / 3, q = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) q.set(project([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], yaw, pitch), i * 3);
  let best = -Infinity, part = null;
  const hidden = Object.keys(OWNER).map(k => model.parts.indexOf(k));
  for (let t = 0; t < model.cut; t += 3) {
    if (hidden.includes(model.partOf[t / 3])) continue;
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], bx = q[b] - q[a], by = q[b + 1] - q[a + 1], cx = q[c] - q[a], cy = q[c + 1] - q[a + 1];
    const area = bx * cy - cx * by;
    if (Math.abs(area) < 1e-9) continue;
    const u = ((px - q[a]) * cy - cx * (py - q[a + 1])) / area, v = (bx * (py - q[a + 1]) - (px - q[a]) * by) / area;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const depth = q[a + 2] + u * (q[b + 2] - q[a + 2]) + v * (q[c + 2] - q[a + 2]);
    if (depth > best) { best = depth; part = model.parts[model.partOf[t / 3]]; }
  }
  return part;
}

// ---- 著色 ----
const DEPTH_B = (-(EYE - NEAR) - (EYE - FAR)) / EYE / (NEAR - FAR), DEPTH_A = -(EYE - NEAR) / EYE - NEAR * DEPTH_B;
const f = n => n.toFixed(6);
const VS = `attribute vec3 p, n; attribute vec4 c; attribute vec2 t, ao; attribute float k;
uniform float yaw, pitch, aspect; uniform vec3 view;
varying vec3 v, nor, w; varying vec4 col; varying vec2 uv, occ; varying float kind;
vec3 turn(vec3 d) {
  float rx = d.x*cos(yaw) + d.z*sin(yaw), rz = -d.x*sin(yaw) + d.z*cos(yaw);
  return vec3(rx, d.y*cos(pitch) - rz*sin(pitch), d.y*sin(pitch) + rz*cos(pitch));
}
void main() {
  v = turn(p - vec3(${CENTER.map(f)})); nor = turn(n); w = p; col = c; uv = t; occ = ao; kind = k;
  float persp = 1.0 - v.z / ${f(EYE)};
  gl_Position = vec4((v.x * view.x + view.y * persp) / ${f(HALF)}, (v.y * view.x + view.z * persp) / ${f(HALF)} * aspect, ${f(DEPTH_A)} + (${f(DEPTH_B)}) * v.z, persp);
}`;
const FS = `#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 v, nor, w; varying vec4 col; varying vec2 uv, occ; varying float kind;
uniform sampler2D art; uniform bool blending; uniform float ghost, lit, time;
// 攝影棚：上方大柔光箱、兩側長條燈，下方偏暗
vec3 studio(vec3 r, float rough) {
  float e = 0.04 + rough * 0.5, level = mix(0.10, 0.95, smoothstep(-0.55 - rough * 0.4, 0.25, r.y));
  level *= 1.0 - 0.4 * smoothstep(0.4, 1.0, r.z);
  float crisp = (1.0 - rough) * (1.0 - rough) * (1.0 - rough); // 光滑表面反射的燈較亮、較集中
  level += (3.0 + 2.0 * crisp) * smoothstep(0.74 - e * 0.8, 0.74 + e * 0.8, dot(r, normalize(vec3(-0.1, 0.86, -0.5))));
  level += (1.3 + 6.0 * crisp) * smoothstep(0.9 - e * 0.6, 0.9 + e * 0.6, dot(r, normalize(vec3(-0.8, 0.3, 0.5)))) + (0.9 + 3.0 * crisp) * smoothstep(0.92 - e * 0.6, 0.92 + e * 0.6, dot(r, normalize(vec3(0.85, 0.25, 0.42))));
  return level * vec3(0.98, 1.0, 1.04);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  if (kind > 8.5) { float r = length(uv); float a = 0.62 * pow(max(1.0 - r, 0.0), 1.25); gl_FragColor = vec4(vec3(0.03, 0.045, 0.08) * a, a); return; }
  vec4 ink = texture2D(art, max(uv, 0.0), -0.7); bool drawn = uv.x > -0.5 && kind < 3.95;
  if (drawn && ink.a < (blending ? 0.02 : 0.5)) discard;
  ink.rgb /= max(ink.a, 0.004);
  vec3 eye = normalize(vec3(0.0, 0.0, ${f(EYE)}) - v), n = normalize(nor);
  vec3 plane = cross(dFdx(v), dFdy(v)); plane *= sign(dot(plane, eye));
  float side = dot(n, plane) < 0.0 ? -1.0 : 1.0; n *= side;
  float open = max(side > 0.0 ? occ.x : occ.y, lit), pattern = floor(kind + 0.01), metal = min((kind - pattern) / 0.9, 1.0), gloss = col.a;
  vec3 paint = drawn ? ink.rgb : col.rgb;
  float px = fwidth(w.x) + fwidth(w.y) + fwidth(w.z);
  if (pattern == 1.0) { // 坐墊的波浪織紋
    float a = (w.y * 1.6 + abs(w.z) * 0.55 + sin(w.x * 0.11) * 2.2) * 5.2, fade = 1.0 - smoothstep(0.12, 0.5, px);
    paint *= 1.0 + 0.32 * fade * sin(a); n = normalize(n + vec3(0.0, 0.16 * fade * cos(a), 0.0));
  } else if (pattern == 4.0) { // 流動的機油：亮的油段沿著油路前進
    float s = fract(uv.x * 0.3 - uv.y * 0.3 - time * 0.9), b = smoothstep(0.35, 0.8, s) * smoothstep(1.0, 0.92, s); paint = mix(paint, vec3(1.0, 0.88, 0.45), b);
  } else if (pattern == 5.0) { // 油底殼的油面
    float a = w.x * 0.9 + w.z * 0.5 - time * 2.0, b = w.z * 1.1 - w.x * 0.45 + time * 1.5, up = smoothstep(0.6, 0.95, n.y); n = normalize(n + up * vec3(0.09 * cos(a) - 0.05 * cos(b), 0.0, 0.05 * cos(a) + 0.1 * cos(b)));
  } else if (pattern >= 2.0) { // 皮革與咬花塑膠
    float fade = 1.0 - smoothstep(0.05, 0.25, px); vec2 g = floor((pattern == 2.0 ? 9.0 : 14.0) * vec2(w.x + w.z, w.y + w.z * 0.5));
    paint *= 1.0 + 0.12 * fade * (hash(g) - 0.5);
  }
  if (side < 0.0 && metal > 0.15 && metal < 0.4) { paint = vec3(0.13); metal = 0.0; gloss = 0.1; } // 車殼背面是黑色塑膠
  float rough = 1.0 - gloss, ndv = max(dot(n, eye), 0.0), sky = 0.5 + 0.5 * n.y;
  vec3 base = paint * paint, r = reflect(-eye, n);
  float shade = mix(0.08, 1.0, open);
  float key = max(dot(n, normalize(vec3(-0.35, 0.85, 0.36))), 0.0), face = max(n.z, 0.0);
  vec3 diffuse = base * (0.05 + 0.62 * sky * sky + 0.42 * key * key + 0.07 * face) * shade;
  vec3 f0 = mix(vec3(mix(0.014, 0.045, gloss)), base, metal);
  vec3 spec = f0 + (vec3(1.0) - f0) * pow(1.0 - ndv, 5.0) * (0.14 + 0.7 * gloss * gloss);
  float flake = pow(max(dot(n, normalize(eye + normalize(vec3(-0.35, 0.8, 0.45)))), 0.0), 18.0) * metal;
  vec3 light = diffuse * (1.0 - metal * 0.6) * (blending ? 2.1 : drawn ? mix(1.12, 2.1, smoothstep(0.5, 0.9, gloss)) : 1.12) + studio(r, rough) * spec * mix(0.12, 1.0, open) + base * flake * 0.7 * open;
  if (pattern == 4.0 || pattern == 5.0) light += base * 0.5; // 油自己帶一點透光
  float alpha = (blending ? ink.a : pattern == 5.0 ? 0.74 : pattern == 4.0 ? 0.9 : 1.0) * mix(1.0, 0.1 + 0.5 * pow(1.0 - ndv, 2.0), ghost); // 透視時車殼只留輪廓
  gl_FragColor = vec4(sqrt(light / (1.0 + 0.1 * light)) * alpha, alpha);
}`;

// ---- 貼圖：全部用畫布畫出來 ----
function drawArt(plate) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d'), sans = '"Helvetica Neue", Arial, sans-serif';
  const area = (key, draw) => { const [x, y, w, h] = ATLAS[key]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); };
  const poly = (pts, fill, stroke, width = 1) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); } };
  const line = (pts, stroke, width) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); };
  const disk = (x, y, r, fill, stroke, width = 1) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); } };
  const ramp = (x0, y0, x1, y1, stops) => { const l = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([t, s]) => l.addColorStop(t, s)); return l; };
  const word = (text, x, y, width, size, color, { font = sans, slant = 0, weight = 900, stroke = null, line: lw = 0 } = {}) => {
    g.save(); g.translate(x, y); g.transform(1, 0, slant, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${weight} ${size}px ${font}`; if (width) g.scale(width / g.measureText(text).width, 1);
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.strokeText(text, 0, 0); }
    g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
  };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const logo = (x, y, w, color) => { // 橢圓外框、粗體 K 與右側弧形
    g.save(); g.translate(x, y); g.scale(w / 200, w / 200); g.strokeStyle = g.fillStyle = color;
    g.lineWidth = 11; g.beginPath(); g.ellipse(0, 0, 92, 56, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(0, 0, 80, 45, 0, 0, 7); g.clip();
    g.beginPath(); g.moveTo(-50, -46); g.lineTo(-25, -46); g.lineTo(-37, 46); g.lineTo(-62, 46); g.fill();
    g.beginPath(); g.moveTo(-30, -2); g.lineTo(10, -46); g.lineTo(42, -46); g.lineTo(-2, 0); g.lineTo(26, 46); g.lineTo(-6, 46); g.fill();
    g.lineWidth = 15; g.beginPath(); g.ellipse(42, 0, 34, 33, 0, -2.1, 2.1); g.stroke();
    g.restore();
  };

  area('name', w => {
    word('大地名流', w / 2, 66, 480, 116, ramp(0, -60, 0, 60, [[0, '#fffaf0'], [.5, '#ecdfc2'], [1, '#fbf1da']]), { font: '"PingFang TC", "Heiti TC", sans-serif', slant: -.2, stroke: '#2a2622', line: 9 });
    word('GOODWAY 2.0', w * .66, 140, 230, 24, '#eee6d4', { slant: -.2 });
  });
  area('shield', (w, h) => {
    const s = k => [[.5, .02], [.72, .1], [.96, .08], [.94, .5], [.8, .8], [.5, .98], [.2, .8], [.06, .5], [.04, .08], [.28, .1]].map(([x, y]) => [(x - .5) * k * w + w / 2, (y - .5) * k * h + h / 2]);
    poly(s(1), '#16171a'); poly(s(.93), '#d8dade'); poly(s(.84), '#15161a');
    g.save(); poly(s(.8)); g.clip(); g.fillStyle = '#c3281f'; g.fillRect(0, h * .36, w, h * .24); g.fillStyle = '#f0bd2f'; g.fillRect(0, h * .6, w, h * .4); g.restore();
    word('2.0', w / 2, h * .48, w * .56, 62, '#f4f4f2', { slant: -.15, stroke: '#1a1a1c', line: 8 });
  });
  area('logo', (w, h) => logo(w / 2, h / 2, 244, '#eef1f4'));
  area('kymco', (w, h) => { word('KYMCO', w / 2 + 3, h / 2 + 5, 480, 112, 'rgba(112,116,122,.7)'); word('KYMCO', w / 2, h / 2, 480, 112, '#1f2123'); });
  area('plate', (w, h) => {
    if (plate) { // 白底黑字車牌
      g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 20); g.fillStyle = '#eceeef'; g.fill(); g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 14); g.strokeStyle = '#17181a'; g.lineWidth = 7; g.stroke();
      word(plate, w / 2, h * .54, Math.min(430, plate.length * 56), 176, '#17181a', { font: '"DIN Condensed", "Arial Narrow", "Helvetica Neue", sans-serif' });
    } else { g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 20); g.fillStyle = '#0b0c0d'; g.fill(); logo(w / 2, h * .4, 210, '#e8eaec'); word('KYMCO', w / 2, h * .77, 250, 62, '#d5281f'); }
  });
  area('head', (w, h) => { // 大燈：直條反射鏡、燈泡座與下方小燈
    const o = w / 2;
    g.fillStyle = ramp(0, 0, 0, h, [[0, '#868d93'], [.2, '#aab0b5'], [.55, '#8f969c'], [1, '#a4abb0']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) { // 不規則的亮暗直紋
      const x = o + (rnd() - .5) * w * .96, y = rnd() * h * .85, l = h * (.08 + rnd() * .3), d = 3 + rnd() * 13, k = (x - o) * -.0016 * l, t = rnd();
      poly([[x, y], [x + d, y], [x + d * .7 + k, y + l], [x + k, y + l]], t > .58 ? `rgba(255,255,255,${.35 + rnd() * .6})` : `rgba(28,33,38,${.15 + rnd() * .6})`);
    }
    for (const s of [-1, 1]) {
      poly([[o + s * 150, h * .03], [o + s * 246, h * .05], [o + s * 170, h * .2], [o + s * 120, h * .14]], 'rgba(240,243,245,.85)'); poly([[o + s * 142, h * .24], [o + s * 214, h * .23], [o + s * 184, h * .4], [o + s * 150, h * .42]], '#33393f', 'rgba(250,251,252,.9)', 5);
      poly([[o + s * 176, h * .43], [o + s * 196, h * .44], [o + s * 132, h * .66], [o + s * 118, h * .62]], 'rgba(40,46,52,.75)'); line([[o + s * 246, h * .16], [o + s * 176, h * .5], [o + s * 80, h * .95]], '#f7f8f9', 9); line([[o + s * 232, h * .2], [o + s * 162, h * .52], [o + s * 70, h * .92]], 'rgba(45,50,56,.55)', 4);
    }
    const well = g.createRadialGradient(o, h * .42, 4, o, h * .42, 74); [[0, '#c5cbcf'], [.12, '#5b6269'], [.3, '#23282c'], [.42, '#7a8188'], [.55, '#2b3035'], [.72, '#4e555b'], [.86, '#d9dde0'], [1, 'rgba(170,176,182,0)']].forEach(([t, c]) => well.addColorStop(t, c));
    disk(o, h * .42, 74, well); disk(o, h * .82, 27, '#1f2327', '#8d949a', 6); disk(o, h * .82, 12, '#6d757c'); disk(o - 5, h * .81, 5, '#eef1f2');
    line([[0, 5], [w, 5]], '#3a4046', 14); g.fillStyle = ramp(0, 0, w, h * .5, [[.3, 'rgba(255,255,255,0)'], [.44, 'rgba(255,255,255,.22)'], [.5, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, w, h);
  });
  area('signal', (w, h) => { // 定位燈／方向燈：左邊是車頭端，上緣貼近中央
    g.fillStyle = ramp(0, 0, w, h * .6, [[0, '#f3f5f6'], [.3, '#d4d9dd'], [.55, '#c1c8cd'], [.72, '#8d959c'], [.88, '#6d757c'], [1, '#b9c0c5']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = i * 12 + rnd() * 4, t = rnd(); line([[x, h * (.34 + rnd() * .1)], [x + 22, h]], t > .5 ? `rgba(255,255,255,${.25 + t * .4})` : `rgba(80,88,96,${.1 + t * .4})`, 2 + rnd() * 3); }
    for (let i = 0; i < 17; i++) { const x = w * .36 + i * 16; line([[x, h * .52], [x + 14, h * .95]], `rgba(214,138,48,${.14 + .3 * Math.sin(i / 16 * Math.PI)})`, 9); }
    for (let i = 0; i < 5; i++) line([[0, h * (.5 + i * .1)], [w * .8, h * (.44 + i * .11)]], 'rgba(255,255,255,.35)', 2);
    poly([[0, 0], [w, 0], [w, h * .16], [w * .6, h * .34], [0, h * .42]], ramp(0, 0, 0, h * .42, [[0, '#fbfcfc'], [.55, '#e2e6e9'], [1, '#a2aab0']])); line([[0, h * .43], [w * .6, h * .35], [w, h * .17]], '#fdfdfd', 5); line([[0, h * .46], [w * .6, h * .38], [w, h * .2]], 'rgba(70,78,86,.5)', 3);
    poly([[w * .66, h * .4], [w * .94, h * .2], [w * .93, h * .5], [w * .74, h * .72]], ramp(w * .66, 0, w * .94, 0, [[0, '#4a5158'], [1, '#8f979d']]), 'rgba(240,243,245,.7)', 4);
    disk(w * .67, h * .55, 27, '#24282c', '#b9c0c5', 4); disk(w * .675, h * .55, 15, ramp(0, h * .5, 0, h * .6, [[0, '#ef9c3c'], [1, '#a8440f']])); disk(w * .678, h * .53, 5, '#ffe9c4');
    line([[0, 4], [w, 4]], '#2a2d30', 7); line([[0, h - 4], [w, h - 4]], '#5a6168', 6);
  });
  area('tail', (w, h) => { // u：車尾中央 → 側面前端
    const e = w * .36;
    g.fillStyle = ramp(0, 0, 0, h, [[0, '#b22d22'], [.3, '#ea4a3a'], [.7, '#c93a2d'], [1, '#7c1a15']]); g.fillRect(0, 0, e, h);
    for (let x = 0; x < e; x += 20) { // 直欄狀燈珠
      const lit = rnd() > .45; g.fillStyle = 'rgba(52,6,6,.55)'; g.fillRect(x, 0, 6, h);
      for (let y = h * .06; y < h * .82; y += 13) { g.fillStyle = lit && rnd() > .3 ? `rgba(255,${120 + rnd() * 90 | 0},60,${.35 + rnd() * .5})` : `rgba(255,96,78,${.1 + rnd() * .4})`; g.fillRect(x + 7, y, 11, 8); }
    }
    const dim = g.createRadialGradient(0, h * .6, 10, 0, h * .6, e * .5); dim.addColorStop(0, 'rgba(70,24,24,.6)'); dim.addColorStop(1, 'rgba(60,20,20,0)'); g.fillStyle = dim; g.fillRect(0, 0, e, h);
    poly([[0, h * .84], [e * .3, h * .9], [e, h * .8], [e, h], [0, h]], 'rgba(236,214,212,.4)'); line([[e * .1, h * .86], [e * .42, h * .9]], 'rgba(255,255,255,.9)', 10);
    g.fillStyle = ramp(e, 0, w, h, [[0, '#a7afb6'], [.25, '#d9dee2'], [.6, '#c3cacf'], [1, '#eef1f3']]); g.fillRect(e, 0, w - e, h);
    poly([[e, 0], [w * .47, 0], [w * .56, h * .98], [e, h * .98]], '#3b3c3e'); for (let i = 0; i < 11; i++) { const x = w * (.375 + i * .012); line([[x, h * .08], [x + w * (.004 + i * .006), h * .94]], i % 3 === 1 ? '#c98a45' : i % 3 ? '#b9bfc4' : '#1f2123', 7); }
    for (let i = 0; i < 22; i++) line([[w * (.55 + i * .021), 0], [w * (.575 + i * .02), h]], i % 2 ? 'rgba(96,104,112,.35)' : 'rgba(255,255,255,.75)', 5);
    line([[e, 0], [w * .385, h * .45], [e, h]], '#eef1f3', 13); line([[w * .47, 0], [w * .565, h]], '#f4f6f7', 11); line([[e + 8, 0], [w * .4, h * .45], [e + 8, h]], '#3b3f44', 4);
  });
  area('disc', (w, h) => { // 220 mm 波浪碟：車頭在右
    const o = w / 2, k = w / 22.2;
    g.translate(o, o);
    const steel = g.createRadialGradient(0, 0, 7 * k, 0, 0, 11 * k); [[0, '#a3a9ae'], [.35, '#d3d7da'], [.7, '#b4babf'], [1, '#d9dddf']].forEach(([t, s]) => steel.addColorStop(t, s));
    g.fillStyle = steel; g.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * 2 * Math.PI, r = (10.85 - .34 * Math.max(0, Math.cos(a * 10))) * k; g.lineTo(r * Math.cos(a), r * Math.sin(a)); } g.arc(0, 0, 7.4 * k, 7, 0, true); g.fill('evenodd');
    for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(0, 0, (7.5 + i * .072) * k, 0, 7); g.strokeStyle = `rgba(${i % 3 ? '90,96,102' : '255,255,255'},.1)`; g.lineWidth = 1; g.stroke(); }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 10; i++) { g.save(); g.rotate(i / 10 * 2 * Math.PI + .3); const q = (r, a) => [r * k * Math.cos(a), r * k * Math.sin(a)]; poly([q(8.1, .02), q(8.35, .13), q(9.3, .1), q(10.35, .2), q(10.45, .13), q(9.5, .02), q(8.7, -.02)], '#000'); poly([q(9.3, -.1), q(9.6, -.06), q(10.5, -.2), q(10.3, -.26)], '#000'); g.restore(); }
    g.beginPath(); g.arc(0, 0, 7.4 * k, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 5; i++) { g.save(); g.rotate(i / 5 * 2 * Math.PI + .5); poly([[3 * k, -1.5 * k], [7.9 * k, -2.3 * k], [8.3 * k, 0], [7.9 * k, 2.3 * k], [3 * k, 1.5 * k]], '#1f2124'); g.globalCompositeOperation = 'destination-out'; poly([[5 * k, -.55 * k], [7.1 * k, -1.2 * k], [7.1 * k, 1.2 * k], [5 * k, .55 * k]], '#000'); g.globalCompositeOperation = 'source-over'; for (const y of [-1.5, 1.5]) disk(7.6 * k, y * k, .42 * k, '#c8cdd1', '#54595e', 3); g.restore(); }
    disk(0, 0, 4.4 * k, '#1f2124');
  });
  area('fan', w => { // 風扇蓋格柵
    const o = w / 2; g.translate(o, o); disk(0, 0, o, '#101113');
    for (let i = 0; i < 20; i++) { g.save(); g.rotate(i / 20 * 2 * Math.PI); g.beginPath(); g.moveTo(40, 0); g.quadraticCurveTo(130, 34, 240, 20); g.strokeStyle = '#34373b'; g.lineWidth = 16; g.stroke(); g.restore(); }
    for (const r of [58, 98, 138, 178, 218]) disk(0, 0, r, null, '#9a9ea3', 9);
    for (let i = 0; i < 8; i++) { g.save(); g.rotate(i / 8 * 2 * Math.PI + .2); line([[34, 0], [244, 0]], '#8b8f94', 9); g.restore(); }
    disk(0, 0, 40, '#7c8085', '#b5b9bd', 6); disk(0, 0, o - 6, null, '#6f7378', 12);
  });
  area('dash', (w, h) => { // 儀表
    g.fillStyle = ramp(0, 0, w, h, [[0, '#8d97a3'], [.35, '#4a535f'], [.7, '#59636f'], [1, '#a5afb9']]); g.fillRect(0, 0, w, h);
    const cx = w * .5, cy = h * .57, r = 158;
    disk(cx, cy, r, '#f1f2f3'); disk(cx, cy, r - 24, '#59626d'); disk(cx, cy, r - 30, null, '#8f9baa', 12);
    g.beginPath(); g.arc(cx, cy, r - 30, -1.75, .1); g.strokeStyle = '#d23a2c'; g.lineWidth = 12; g.stroke();
    for (let i = 0; i <= 7; i++) { const a = 2.62 + i / 7 * 3.4, p = q => [cx + q * Math.cos(a), cy + q * Math.sin(a)]; line([p(r - 40), p(r - 72)], i > 4 ? '#f0705c' : '#e8ebee', 6); word(String(i * 20), ...p(r - 92), 0, 26, i > 4 ? '#f0705c' : '#f0f2f4', { weight: 700 }); }
    g.fillStyle = '#0d0e10'; g.fillRect(cx - 44, cy - 52, 88, 26); word('00000', cx - 6, cy - 38, 66, 23, '#f2f2f2', { weight: 600 }); word('km/h', cx - 82, cy + 74, 0, 20, '#dfe3e6', { weight: 600 });
    word('KYMCO', cx, cy + 92, 92, 26, '#f3f4f5'); g.strokeStyle = '#aeb6be'; g.lineWidth = 2; g.strokeRect(cx + 42, cy + 8, 74, 24); word('OIL SERVICE', cx + 79, cy + 21, 66, 13, '#e3e6e9', { weight: 600 });
    line([[cx + 26, cy - 10], [cx - 104, cy + 46]], '#f2a32b', 9); disk(cx, cy, 20, '#16181b', '#3b4048', 3);
    g.beginPath(); g.arc(w * .16, h * .62, 92, 3.5, 5.3); g.strokeStyle = '#e8b987'; g.lineWidth = 18; g.stroke(); g.beginPath(); g.arc(w * .16, h * .62, 92, 3.3, 3.6); g.strokeStyle = '#d23a2c'; g.stroke();
    line([[w * .18, h * .64], [w * .07, h * .47]], '#f2a32b', 7); disk(w * .18, h * .64, 14, '#16181b'); word('F', w * .23, h * .33, 0, 26, '#f0d8b4'); word('E', w * .05, h * .62, 0, 22, '#f0705c');
    word('⇦', w * .29, h * .2, 0, 38, '#3fae6a'); word('⇨', w * .71, h * .2, 0, 38, '#5b636c'); g.strokeStyle = '#69727b'; g.lineWidth = 3; g.strokeRect(w * .79, h * .4, 100, 34); word('◐', w * .91, h * .45, 0, 26, '#3f9bb0'); word('⚙', w * .83, h * .45, 0, 26, '#c79340');
  });
  area('badge', (w, h) => { g.save(); g.translate(w / 2, h / 2); g.beginPath(); g.ellipse(0, 0, 58, 122, 0, 0, 7); g.fillStyle = '#26272a'; g.fill(); g.strokeStyle = '#4b4e53'; g.lineWidth = 5; g.stroke(); g.restore(); g.save(); g.translate(w / 2, h * .34); g.rotate(-Math.PI / 2); word('KYMCO', 0, 0, 78, 26, '#5e6268'); g.restore(); disk(w / 2, h * .66, 25, '#0f1012', '#55585d', 6); });
  area('label', (w, h) => { g.fillStyle = '#17181b'; g.fillRect(0, 0, w, h); disk(28, 28, 13, '#3c74c9'); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(214,218,222,.7)'; g.fillRect(50 - (i ? 34 : 0), 22 + i * 20, (i ? 190 : 150) - i * 9, 6); } });
  area('pill', (w, h) => { g.beginPath(); g.roundRect(8, 10, w - 16, h - 20, 24); g.fillStyle = '#a3a8ad'; g.fill(); g.strokeStyle = '#4a4e53'; g.lineWidth = 5; g.stroke(); word('KYMCO', w / 2, h / 2 + 2, 150, 34, '#26282b'); });
  area('pad', (w, h) => { g.fillStyle = '#2d2e31'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 26; x++) disk(8 + x * 14 + (y % 2) * 7, 9 + y * 14.5, 4.4, '#17181a', '#46494d', 1.5); });
  area('mat', (w, h) => { // u：前 → 後，v：右 → 左
    g.fillStyle = '#2f3033'; g.fillRect(0, 0, w, h);
    for (const s of [0, 1]) { const y = v => (s ? h - v : v); g.fillStyle = '#26272a'; g.fillRect(0, y(58) - (s ? 40 : 0), w, 40); for (let x = 0; x < w; x += 11) { line([[x, y(20)], [x + 7, y(56)]], '#111214', 4); line([[x + 4, y(20)], [x + 11, y(56)]], '#4a4d51', 2); } line([[0, y(14)], [w, y(14)]], '#4a4d51', 4); line([[0, y(64)], [w, y(64)]], '#17181a', 4); }
    for (const s of [-1, 1]) { g.save(); g.translate(0, h / 2); g.scale(1, s); line([[70, 30], [70, 130], [150, 158], [330, 150], [390, 112], [350, 86], [380, 30]], '#1a1b1d', 6); line([[74, 34], [74, 128], [152, 154]], '#46494d', 2); disk(170, 96, 7, '#141517', '#4a4d51', 2); g.restore(); }
    for (const x of [420, 470, 520, 570]) line([[x, h * .2], [x + 26, h * .5], [x, h * .8]], '#1c1d1f', 5);
  });
  area('tread', (w, h) => { // u 一節花紋，v 左胎肩 → 右胎肩：中央斜長溝、兩側短溝
    g.fillStyle = '#1f2022'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
    const cut = (pts, wd) => { for (const o of [-w, 0, w]) { const p = pts.map(([x, y]) => [o + x * w, y * h]); g.save(); g.translate(4, 3); line(p, 'rgba(168,172,178,.55)', wd); g.restore(); line(p, '#060607', wd); } };
    cut([[.02, .5], [.2, .41], [.62, .3], [.8, .33]], 13); cut([[.52, .5], [.7, .59], [1.12, .7], [1.3, .67]], 13);
    cut([[.1, .1], [.34, .17], [.5, .27]], 11); cut([[.6, .9], [.84, .83], [1, .73]], 11); cut([[.62, .04], [.8, .12], [.88, .2]], 8); cut([[.12, .96], [.3, .88], [.38, .8]], 8);
  });
  area('wall', (w, h) => { // 胎壁：上緣靠胎面
    g.fillStyle = ramp(0, 0, 0, h, [[0, '#1f2022'], [.3, '#292a2d'], [.8, '#1c1d1f'], [1, '#131415']]); g.fillRect(0, 0, w, h);
    line([[0, 16], [w, 16]], '#111214', 4); line([[0, 20], [w, 20]], '#3e4145', 2); line([[0, 84], [w, 84]], '#0f1011', 4); line([[0, 78], [w, 78]], '#3a3d41', 2);
    word('100/90-10', w * .27, 49, 210, 36, '#26272a', { weight: 800, stroke: '#54575c', line: 3 }); word('TUBELESS  56J', w * .72, 49, 190, 22, '#45484c', { weight: 700 });
  });
  return c;
}

/** 只建立一次畫布，切換分頁時重複使用 */
export function createViewer(onPick, onLost) {
  const canvas = document.createElement('canvas');
  canvas.className = 'model whole';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '藍色大地名流 2.0 的 3D 模型，左右拖曳旋轉、雙指放大、點兩下看全車，點零件查看紀錄。也可以用下方按鈕選零件。');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl || !gl.getExtension('OES_standard_derivatives') || !gl.getExtension('OES_element_index_uint')) return null;
  const model = buildModel(), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(program, s);
  }
  gl.linkProgram(program); gl.useProgram(program);
  const buffer = (name, size, data) => {
    const b = gl.createBuffer(), at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, 0, 0);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  };
  // 最後四個頂點是地面陰影（種類 9）
  const n = model.pos.length / 3, join = (a, extra) => { const o = new Float32Array(a.length + extra.length); o.set(a); o.set(extra, a.length); return o; };
  buffer('p', 3, join(model.pos, [-112, .1, -30, 104, .1, -30, 104, .1, 30, -112, .1, 30]));
  buffer('n', 3, join(model.nor, [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]));
  buffer('t', 2, join(model.uv, [-1, -1, 1, -1, 1, 1, -1, 1]));
  buffer('c', 4, join(model.mat, new Array(16).fill(1)));
  buffer('k', 1, join(model.kind, [9, 9, 9, 9]));
  const light = bakeLight(model), ao = new Float32Array((n + 4) * 2).fill(1);
  ao.set(light);
  buffer('ao', 2, ao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  const all = new Uint32Array(model.index.length + 6); all.set(model.index); all.set([n, n + 1, n + 2, n, n + 2, n + 3], model.index.length);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  let plateText = null;
  function setPlate(text) {
    if (text === plateText) return;
    plateText = text;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawArt(text));
    gl.generateMipmap(gl.TEXTURE_2D);
    draw();
  }
  const uniform = Object.fromEntries(['yaw', 'pitch', 'aspect', 'view', 'blending', 'ghost', 'lit', 'time'].map(k => [k, gl.getUniformLocation(program, k)]));
  let yaw = 3.75, pitch = .1, frame = 0;
  const cam = { zoom: 1, x: 0, y: 0 };
  let pivot = CENTER, inside = null, ghost = 0; // 旋轉中心、透視的零件、車殼透明程度

  let moving = null, tick = 0;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function paint() {
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 3);
    if (!w) return;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(uniform.yaw, yaw); gl.uniform1f(uniform.pitch, pitch); gl.uniform1f(uniform.aspect, w / h); gl.uniform3f(uniform.view, cam.zoom, cam.x, cam.y);
    gl.uniform1f(uniform.ghost, 0); gl.uniform1f(uniform.lit, 0); gl.uniform1f(uniform.time, still() ? .3 : performance.now() / 1000 % 500);
    const blend = (on, decals = on) => { on ? gl.enable(gl.BLEND) : gl.disable(gl.BLEND); gl.uniform1i(uniform.blending, decals ? 1 : 0); }, run = (from, to) => { if (to > from) gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4); };
    const end = model.index.length, hole = ghost > .001 && model.range[inside];
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    blend(true); gl.depthMask(false); run(end, end + 6); gl.depthMask(true);
    // 內部零件平常不畫，其餘分段畫
    const skip = Object.keys(model.range).filter(k => OWNER[k] || (hole && k === inside)).map(k => model.range[k]).sort((a, b) => a[0] - b[0]);
    const rest = () => { let from = 0; for (const [a, b] of skip) { run(from, a); from = b; } run(from, model.cut); };
    if (!hole) { blend(false); rest(); blend(true); run(model.cut, end); return; }
    // 透視：先畫裡面的零件，再把其餘部分只取最外層、半透明地疊上去
    blend(false); gl.uniform1f(uniform.lit, .8); run(...hole);
    if (inside === 'oilIn') { // 半透明的油：只取最外層，才不會前後重疊
      gl.colorMask(false, false, false, false); run(...model.range.oilFlow); gl.colorMask(true, true, true, true); blend(true, false); run(...model.range.oilFlow);
    }
    gl.uniform1f(uniform.lit, 0); blend(false);
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); rest(); gl.colorMask(true, true, true, true);
    gl.uniform1f(uniform.ghost, ghost); blend(true, false); rest(); blend(true); run(model.cut, end);
    if (inside === 'oilIn' && !moving && !still()) { clearTimeout(tick); tick = setTimeout(() => { if (!moving) draw(); }, 25); } // 油在流動，持續更新畫面
  }
  function draw() { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); }

  // 鏡頭移動：每一格都對準「正在看的點」，畫面不會甩開
  const aim = (at, ox = 0, oy = 0) => { const q = project(at, yaw, pitch); cam.x = ox - q[0] * cam.zoom; cam.y = oy - q[1] * cam.zoom; };
  const offset = () => { const q = project(pivot, yaw, pitch); return [cam.x + q[0] * cam.zoom, cam.y + q[1] * cam.zoom]; };
  function fly(to) {
    const from = { yaw, pitch, zoom: cam.zoom, at: pivot, off: offset(), ghost }, turn = Math.atan2(Math.sin(to.yaw - yaw), Math.cos(to.yaw - yaw));
    if (to.xray && to.xray !== inside) { inside = to.xray; from.ghost = 0; }
    const target = to.xray ? 1 : 0, begun = performance.now();
    const step = now => {
      const t = still() ? 1 : Math.min(1, Math.max(0, now - begun) / 750), k = t * t * (3 - 2 * t), mix = (a, b) => a + (b - a) * k;
      yaw = from.yaw + turn * k; pitch = mix(from.pitch, to.pitch); cam.zoom = from.zoom * (to.zoom / from.zoom) ** k; ghost = mix(from.ghost, target);
      pivot = from.at.map((v, i) => mix(v, to.at[i])); aim(pivot, from.off[0] * (1 - k), from.off[1] * (1 - k));
      if (t < 1) frame = requestAnimationFrame(step); else moving = null;
      paint();
    };
    canvas.classList.toggle('whole', to.zoom === 1);
    cancelAnimationFrame(frame); moving = () => { cancelAnimationFrame(frame); ghost = target; moving = null; draw(); };
    frame = requestAnimationFrame(step);
  }
  const whole = (angle = yaw, tilt = .06) => fly({ at: CENTER, yaw: angle, pitch: tilt, zoom: 1 });
  let shown = null, turnTo = 0;
  /** 直接回到一開始的全車角度，不播動畫 */
  function reset() {
    cancelAnimationFrame(frame); clearTimeout(tick); moving = null;
    yaw = 3.75; pitch = .1; pivot = CENTER; inside = null; ghost = 0; shown = null; Object.assign(cam, { x: 0, y: 0, zoom: 1 });
    canvas.classList.add('whole');
  }
  /** 移到某個零件；有多個位置時，再選一次看下一個，nearest 則挑離目前角度最近的 */
  function focus(key, nearest = false) {
    const list = looks(key), away = l => Math.abs(Math.atan2(Math.sin(l.yaw - yaw), Math.cos(l.yaw - yaw)));
    if (!list.length) return;
    turnTo = nearest ? list.indexOf([...list].sort((a, b) => away(a) - away(b))[0]) : shown === key ? (turnTo + 1) % list.length : 0;
    shown = key; fly(list[turnTo]);
  }
  // 單指旋轉、雙指縮放與移動、點兩下看全車
  const fingers = new Map(), unit = () => 2 * HALF / canvas.clientWidth;
  let start = null, tapped = 0;
  const pose = () => { const p = [...fingers.values()]; return p.length < 2 ? { x: p[0].x, y: p[0].y, d: 0 } : { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }; };
  const begin = moved => { start = fingers.size ? { ...pose(), yaw, pitch, cam: { ...cam }, moved, count: fingers.size } : null; };
  /** 以畫面上某點為中心縮放，並限制不要移出畫面 */
  function zoomAt(x, y, zoom, from, dx = 0, dy = 0) {
    const b = canvas.getBoundingClientRect(), cx = (x - b.x - b.width / 2) * unit(), cy = (b.y + b.height / 2 - y) * unit(), z = Math.max(1, Math.min(7, zoom)), k = z / from.zoom, room = HALF * (z - 1) * 2.2;
    cam.zoom = z; cam.x = Math.max(-room, Math.min(room, cx - (cx - dx - from.x) * k)); cam.y = Math.max(-room, Math.min(room, cy - (cy - dy - from.y) * k));
    draw();
  }
  canvas.addEventListener('pointerdown', e => { moving?.(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); begin(fingers.size > 1); });
  canvas.addEventListener('pointermove', e => {
    if (!start || !fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pose(), dx = p.x - start.x, dy = p.y - start.y;
    if (Math.hypot(dx, dy) > 6) start.moved = true;
    if (start.count > 1) { zoomAt(p.x, p.y, start.cam.zoom * p.d / (start.d || 1), start.cam, dx * unit(), -dy * unit()); return; }
    if (!start.moved) return;
    const slow = 1 / Math.sqrt(cam.zoom);
    const [ox, oy] = offset(); // 放大時以正在看的零件為中心旋轉
    yaw = start.yaw + dx * .012 * slow;
    pitch = Math.max(0, Math.min(.9, start.pitch + dy * .006 * slow));
    if (cam.zoom > 1.02) aim(pivot, ox, oy);
    draw();
  });
  canvas.addEventListener('pointerup', e => {
    const tap = start && !start.moved && start.count === 1;
    fingers.delete(e.pointerId); begin(true);
    if (!tap) return;
    if (e.timeStamp - tapped < 320) { tapped = 0; whole(); return; }
    tapped = e.timeStamp;
    const b = canvas.getBoundingClientRect(), part = pick(model, (e.clientX - b.x) / b.width * 2 - 1, 1 - (e.clientY - b.y) / b.height * 2, yaw, pitch, b.width / b.height, cam);
    if (part) onPick(part);
  });
  canvas.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); begin(true); });
  canvas.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, cam.zoom * Math.exp(-e.deltaY * .01), { ...cam }); }, { passive: false });
  // iPhone 上雙指或放大後拖曳時，不讓頁面跟著捲動
  canvas.addEventListener('touchmove', e => { if (e.cancelable && (e.touches.length > 1 || cam.zoom > 1)) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('webglcontextlost', () => { removeEventListener('resize', draw); onLost?.(); }); // 系統回收繪圖資源時由 App 重建
  addEventListener('resize', draw);
  setPlate('');
  return { canvas, draw, setPlate, focus, reset, view: whole };
}
