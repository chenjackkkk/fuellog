import * as C from './core.js';
import * as S from './scooter.js';
import { exchange } from './sync.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'fuellog.data', PREF = 'fuellog.prefs', LINK = 'fuellog.sync';
const uid = () => crypto.randomUUID().toUpperCase();

// ---- 資料 ----
let data = C.emptyData();
let prefs = {};
let tab = 'log', part = null, viewer;
let picked = null; // 圖表上點選的月份
let range = {}; // 統計區間的開始與結束月份，沒選就是全部
const hidden = new Set(); // 沒有勾選的支出類別

function load() {
  try { prefs = JSON.parse(localStorage.getItem(PREF)) || {}; } catch { prefs = {}; }
  const raw = localStorage.getItem(KEY);
  if (!raw) { data = C.emptyData(); forgetBase(); return; }
  try { data = C.parseBackup(raw); } catch {
    localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw); // 保留原始內容，避免被覆蓋
    localStorage.removeItem(KEY);
    data = C.emptyData();
    forgetBase();
    alert('無法讀取資料，原始內容已另外保留。請用備份檔還原。');
  }
}
function savePrefs(change) {
  Object.assign(prefs, change);
  try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { /* 只影響偏好設定 */ }
}
// ---- GitHub 同步 ----
// 金鑰只存在這支手機，只會送到 api.github.com
let syncing = false, waiting = false, syncError = '', syncTimer;
const link = () => { try { return JSON.parse(localStorage.getItem(LINK)); } catch { return null; } };
const saveLink = x => { try { x ? localStorage.setItem(LINK, JSON.stringify(x)) : localStorage.removeItem(LINK); return true; } catch { return false; } };
/** 本機資料不見時不能當成「全部刪除」同步出去 */
function forgetBase() { const x = link(); if (x) saveLink({ ...x, base: null }); }
const later = (ms = 2500) => { clearTimeout(syncTimer); if (link()) syncTimer = setTimeout(sync, ms); };
/** 在「資料」只換同步那一塊：整頁重畫會讓正在選的檔案失效 */
function showSync() {
  if (tab === 'settings') $('#sync').innerHTML = syncCard(); else if (tab === 'log' || !data.vehicles.length) render();
}
async function sync() {
  const x = link();
  if (!x) return;
  if (syncing) { waiting = true; return; } // 這次結束後再同步一次
  clearTimeout(syncTimer);
  syncing = true; syncError = '';
  showSync();
  const before = data;
  let again = false;
  try {
    const merged = await exchange(x, x.base, before), now = link();
    if (now?.repo !== x.repo || now.token !== x.token) again = true; // 途中改了設定
    else if (data !== before) { // 途中又有新紀錄：先併進來，再同步一次
      again = true;
      if (commit(C.merge(before, data, merged), true)) saveLink({ ...now, base: merged, at: Date.now() });
    } else if (C.sameData(merged, before) || commit(merged, true)) saveLink({ ...now, base: merged, at: Date.now() });
  } catch (e) { syncError = e.message; }
  syncing = false;
  showSync();
  if (again || waiting) { waiting = false; later(); }
}
/** 從 GitHub Pages 開啟時，紀錄預設放在同一個帳號的 fuellog-data */
const defaultRepo = () => location.hostname.endsWith('.github.io') ? `${location.hostname.split('.')[0]}/fuellog-data` : '';
function syncForm() {
  const x = link();
  openSheet({
    title: 'GitHub 同步', action: '連接',
    body: card(text('repo', '儲存庫', x?.repo ?? defaultRepo(), '帳號/fuellog-data'), field('金鑰', '<input name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…">'))
      + '<p class="note">儲存庫必須是私人的。金鑰請用 Fine-grained token，只選這個儲存庫，權限只開 Contents 的 Read and write。金鑰只存在這支手機。</p>',
    build(f) {
      const repo = f.repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), token = f.token.value.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return '儲存庫請填「帳號/名稱」。';
      if (!/^[\w-]{20,}$/.test(token)) return '請貼上完整的金鑰。';
      return { repo, token, base: x?.repo === repo ? x.base : null };
    },
    save: r => { if (!saveLink(r)) { alert('儲存失敗，手機的儲存空間可能不足。'); return false; } render(); sync(); return true; },
    remove: x && (() => { if (!confirm('停止同步？這支手機和 GitHub 上的紀錄都會保留。')) return false; saveLink(null); syncError = ''; render(); return true; }),
  });
}
function syncCard() {
  const x = link();
  const status = syncing ? '同步中…' : syncError ? `<span class="danger">${esc(syncError)}</span>` : x?.at ? `已同步：${dateText(x.at, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '尚未同步';
  return `<h2>GitHub 同步</h2><div class="card">${x ? `<button class="row" data-act="syncForm"><span class="grow">${esc(x.repo)}<span class="sub">${status}</span></span></button><button class="row link" data-act="sync">立即同步</button>`
    : '<button class="row link" data-act="syncForm">設定同步</button>'}</div>`;
}

/** 寫入成功才更新畫面 */
function commit(next, synced = false) {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {
    alert('儲存失敗，手機的儲存空間可能不足。這次的變更沒有存下來。');
    return false;
  }
  data = next;
  render();
  if (!synced) later();
  return true;
}
const put = (list, item) => commit({ ...data, [list]: data[list].some(x => x.id === item.id)
  ? data[list].map(x => (x.id === item.id ? item : x)) : [...data[list], item] });
const drop = (list, id) => commit({ ...data, [list]: data[list].filter(x => x.id !== id) });
const vehicle = () => data.vehicles.find(v => v.id === prefs.vehicle) || data.vehicles[0];

// ---- 顯示 ----
const dateText = (d, opts) => new Date(d).toLocaleDateString('zh-TW', opts);
const shortDate = d => dateText(d, { month: 'long', day: 'numeric' });
const pad = n => String(n).padStart(2, '0');
const dateInput = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dateTimeInput = d => { d = new Date(d); return `${dateInput(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const TABS = {
  log: ['紀錄', 'M4 6h16M4 12h16M4 18h10'], stats: ['統計', 'M5 20V11M12 20V4M19 20v-6'],
  bike: ['愛車', 'M5 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8 16h7l3-9h-4M7 11h6l2 5'],
  reminders: ['提醒', 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4'], settings: ['資料', 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6'],
};
function render() {
  const v = vehicle();
  $('#title').textContent = tab === 'log' ? v?.name || '油跡' : TABS[tab][0];
  $('#actions').innerHTML = data.vehicles.length > 1 && tab !== 'settings'
    ? `<select id="pick" aria-label="切換車輛">${options(data.vehicles.map(x => [x.id, x.name]), v.id)}</select>` : '';
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, [label, d]]) =>
    `<button data-act="tab" data-id="${k}" ${k === tab ? 'aria-current="page"' : ''}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>${label}</button>`).join('');
  $('#main').innerHTML = tab === 'settings' ? settingsView() : !v ? emptyView()
    : { bike: bikeView, log: logView, stats: statsView, reminders: remindersView }[tab](v);
  if (tab === 'bike' && hasModel(v)) mountViewer(v);
}
/** 3D 模型只有大地名流這一款，其他車不能顯示成它 */
const hasModel = v => /大地名流|goodway/i.test((v?.name ?? '').replace(/\s/g, ''));
function bikeView(v) {
  const list = data.expenses.filter(e => e.vehicleID === v.id);
  const info = S.PARTS[part], history = info ? S.partHistory(list, part) : [], last = history[0];
  const odometer = C.currentOdometer(data, v);
  const since = last?.odometer != null ? `，之後騎了 ${C.number(Math.max(0, odometer - last.odometer))}\u00a0km` : '';
  const rows = history.map(e => `<button class="row" data-act="expense" data-id="${esc(e.id)}"><span class="grow">${esc(e.note)}<span class="sub">${[dateText(e.date), e.odometer != null && `${C.number(e.odometer)}\u00a0km`].filter(Boolean).join(' · ')}</span></span><span class="end">${C.money(e.amount)}</span></button>`).join('');
  const model = !hasModel(v) ? `<p class="note">「${esc(v.name)}」沒有 3D 模型，目前只有大地名流 2.0 有。如果這台就是大地名流，請到「資料」把名稱改成含有「大地名流」。</p>` : `<div class="card stage"><div id="model-slot"></div>${info ? `<p class="caption"><strong>${info.name}</strong><span>${last ? `最近一次 ${dateText(last.date)}` : '還沒有紀錄'}${info.tip ? `<br>${info.tip}` : ''}</span></p>` : ''}<div class="views">${[['左側', 3.14159], ['車頭', 4.71239], ['右側', 0], ['車尾', 1.5708]].map(([l, a]) => `<button data-act="angle" data-id="${a}">${l}</button>`).join('')}</div></div>
    <p class="note">大地名流 2.0 125 霧海藍（前碟後鼓）。左右拖曳旋轉、雙指放大、點兩下看全車。點零件會靠近並列出紀錄。</p>`;
  return `${model}
    <div class="chips">${Object.entries(S.PARTS).map(([k, p]) => `<button data-act="part" data-id="${k}" aria-pressed="${k === part}">${p.name}${S.partHistory(list, k).length ? ' ●' : ''}</button>`).join('')}</div>
    ${!info ? '<p class="note">選一個零件，這裡會列出更換紀錄。有 ● 的表示已有紀錄。</p>' : `<h2><span>${info.name}</span><span class="num">${history.length} 次紀錄</span></h2>
    ${last ? `<p class="note">最近一次：${dateText(last.date)}${since}</p><div class="card">${rows}</div>` : '<p class="note">還沒有紀錄。紀錄的備註寫到零件名稱，就會顯示在這裡。</p>'}
    <div class="card add-part"><button class="row link" data-act="replace">＋ 記錄更換${info.name}</button></div>`}`;
}
function mountViewer(v) {
  if (viewer === undefined) viewer = S.createViewer(k => selectPart(k, true), () => { viewer = undefined; if (!document.hidden && tab === 'bike') render(); });
  if (!viewer) { $('#model-slot').innerHTML = '<p class="note">這個瀏覽器無法顯示 3D 模型，仍可用下方按鈕查看紀錄。</p>'; return; }
  $('#model-slot').append(viewer.canvas);
  viewer.setPlate(v.plate.trim().toUpperCase().slice(0, 10));
  viewer.draw();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab === 'bike' && viewer === undefined) render(); });
function selectPart(k, tapped = false) {
  part = k; render();
  if (!hasModel(vehicle())) return;
  viewer?.focus(k, tapped);
  if (tapped) return;
  const top = $('.stage').getBoundingClientRect().top; // 從下方按鈕選的時候，把車子捲回畫面內
  if (top < 0) scrollBy({ top: top - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
const empty = (title, text, action = '') => `<div class="empty"><strong>${title}</strong><p>${text}</p>${action}</div>`;
const options = (pairs, value) => pairs.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('');

/** 還沒有車輛時的畫面。已經有 GitHub 紀錄的人要先連接，不然會多出一台重複的車 */
function emptyView() {
  if (link()) return syncing ? empty('正在從 GitHub 下載紀錄…', '完成後車輛和紀錄會自動出現。')
    : syncError ? empty('下載沒有成功', esc(syncError), '<button class="primary" data-act="sync">再試一次</button><br><button class="link" data-act="syncForm">修改同步設定</button>')
      : empty('GitHub 上還沒有紀錄', '新增車輛後會自動同步。', '<button class="primary" data-act="vehicle">新增車輛</button>');
  return empty('開始使用油跡', '連接 GitHub 後，會自動帶入車輛和所有紀錄。', '<button class="primary" data-act="syncForm">連接 GitHub 同步</button>');
}
function backupNotice() {
  const x = link();
  if (x && syncError && !(Date.now() - x.at < 864e5)) return `<div class="notice"><span class="grow">GitHub 同步沒有成功：${esc(syncError)}</span><button class="link" data-act="sync">再試</button></div>`;
  if (x?.at && Date.now() - x.at < 30 * 864e5) return '';
  const count = data.fuels.length + data.expenses.length;
  if (count < 5 || (prefs.backup && Date.now() - prefs.backup < 30 * 864e5)) return '';
  return `<div class="notice"><span class="grow">${prefs.backup ? '超過 30 天沒有備份了。' : '還沒有備份過資料。'}</span><button class="link" data-act="backup">立即備份</button></div>`;
}
function logView(v) {
  const recs = C.records(data, v.id);
  const eco = new Map(C.segments(data.fuels.filter(f => f.vehicleID === v.id)).map(s => [s.id, s.kmPerLiter]));
  const groups = new Map();
  for (const r of recs) {
    const k = dateText(r.date, { year: 'numeric', month: 'long' });
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const row = r => {
    const e = r.entry, fuel = r.kind === 'fuel';
    const detail = [shortDate(r.date), fuel && `${C.number(e.liters, 2)}\u00a0L`, fuel && !e.isFull && '未加滿',
      r.odometer !== null && `${C.number(r.odometer)}\u00a0km`, e.note].filter(Boolean).join(' · ');
    return `<button class="row" data-act="${r.kind}" data-id="${esc(r.id)}"><span class="badge ${r.kind}" aria-hidden="true">${fuel ? '油' : C.CATEGORIES[e.category].slice(0, 2)}</span>
      <span class="grow">${esc(fuel ? e.station || C.GRADES[e.grade] : C.CATEGORIES[e.category])}<span class="sub">${esc(detail)}</span></span>
      <span class="end">${C.money(r.amount)}${eco.has(r.id) ? `<span class="sub">${C.number(eco.get(r.id), 1)} km/L</span>` : ''}</span></button>`;
  };
  return backupNotice() + (recs.length ? [...groups].map(([k, rs]) =>
    `<h2><span>${k}</span><span class="num">${C.money(rs.reduce((s, r) => s + r.amount, 0))}</span></h2><div class="card">${rs.map(row).join('')}</div>`).join('')
    : empty('還沒有紀錄', '從下方按鈕記錄第一次加油。加滿兩次後就會算出油耗。'))
    + '<div class="addbar"><button class="primary" data-act="fuel">＋ 加油</button><button class="secondary" data-act="expense">＋ 其他支出</button></div>';
}

// ---- 圖表 ----
function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 2, 3, 4, 5, 6, 8, 10].map(m => m * p).find(x => x >= v);
}
// 三張圖共用選擇的區間，月份欄位相同，上下可以直接對照
const W = 340, H = 180, L = 40, B = 22, T = 18;
const plot = (v, lo, hi, pad = 0) => T + (H - B - pad - T) * (1 - (v - lo) / (hi - lo));
const gridLines = (ticks, y) => ticks.map(v => `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${C.number(v, v % 1 ? 1 : 0)}</text>`).join('');
const monthIndex = d => { d = new Date(d); return d.getFullYear() * 12 + d.getMonth(); };
const monthAt = i => new Date(Math.floor(i / 12), i % 12, 1);
/** 選擇的區間。可以選的月份從第一筆紀錄開始，到本月為止；日期打錯時最多往前 10 年 */
function chosenSpan(recs) {
  const all = recs.map(r => monthIndex(r.date)), newest = Math.max(monthIndex(new Date()), ...all), oldest = Math.max(newest - 119, Math.min(...all));
  const to = Math.min(newest, range.to ?? newest), from = Math.max(oldest, Math.min(to, range.from ?? oldest));
  return { oldest, newest, from, to, months: to - from + 1, end: monthAt(to), whole: from === oldest && to === newest };
}
const rangePicker = ({ oldest, newest, from, to, whole }) => {
  const list = Array.from({ length: newest - oldest + 1 }, (_, i) => [newest - i, `${monthAt(newest - i).getFullYear()}年${(newest - i) % 12 + 1}月`]);
  return `<div class="range" role="group" aria-label="統計區間"><select id="range-from" aria-label="開始月份">${options(list, from)}</select><span>到</span><select id="range-to" aria-label="結束月份">${options(list, to)}</select>${whole ? '' : '<button class="link" data-act="wholeRange">全部</button>'}</div>`;
};
/** 月份多的時候只標幾個月，一月改標年份 */
const monthNames = ({ months, end }) => { const slot = (W - L) / months, every = months <= 8 ? 1 : months <= 24 ? 3 : months <= 42 ? 6 : months <= 84 ? 12 : 24; return Array.from({ length: months }, (_, i) => {
  const m = new Date(end.getFullYear(), end.getMonth() - months + 1 + i, 1), n = m.getMonth(), x = L + slot * (i + .5);
  return (every > 12 ? n || m.getFullYear() % 2 : n % every) || x > W - 8 ? '' : `<text x="${x}" y="${H - 5}" text-anchor="middle">${n || months <= 8 ? `${n + 1}月` : m.getFullYear()}</text>`;
}).join(''); };
const hit = (x, w, html, label, on, cls = '') => `<rect class="hit ${cls} ${on ? 'on' : ''}" x="${x}" y="0" width="${w}" height="${H - B}" rx="6" tabindex="0" role="img" aria-label="${esc(label)}" data-readout="${esc(html)}"/>`;
const averageLine = y => `<line class="average" x1="${L}" x2="${W}" y1="${y}" y2="${y}"/>`;
const monthText = m => dateText(m, { year: 'numeric', month: 'long' });
const sum = (r, keys) => keys.reduce((s, k) => s + r[k], 0);
const figure = (title, value, sub) => `<span class="sub">${title}</span><strong>${value}</strong><span class="sub">${sub}</span>`;
/** 圖上方的數字：左邊是點選的那一筆，右邊是整個期間 */
const chartCard = (id, total, readout, svg, details, before = '') => `<div class="card chart" id="${id}">${before}<div class="total">${total}</div><div class="readout" aria-live="polite">${readout}</div>${svg}${details}</div>`;

function costCard(recs, span) {
  const { months, end } = span, name = span.whole ? '全部' : '區間';
  const seen = new Set(recs.map(C.costOf)), all = Object.keys(C.COSTS).filter(k => k === 'fuel' || k === 'maintenance' || seen.has(k));
  const keys = all.filter(k => !hidden.has(k)), rows = C.monthly(recs, months + 1, end), before = rows.shift(); // 多算一個月，第一根也能和上月比
  const totals = Object.fromEntries(keys.map(k => [k, rows.reduce((s, r) => s + r[k], 0)])), total = sum(totals, keys), mean = total / months;
  const max = niceMax(Math.max(100, ...rows.map(r => sum(r, keys)))), y = v => plot(v, 0, max), slot = (W - L) / months, bw = Math.min(26, slot * .6);
  const readout = (r, i) => {
    if (monthIndex(r.month) === span.oldest) return month(r, '開始記錄的月份');
    const now = sum(r, keys), diff = now - sum(rows[i - 1] ?? before, keys);
    return month(r, monthText(r.month) === monthText(new Date()) ? '本月到目前為止' : diff ? `比上月${diff > 0 ? '多' : '少'} ${C.money(Math.abs(diff))}` : '和上月相同');
  };
  const month = (r, note) => figure(monthText(r.month), C.money(sum(r, keys)), note)
      + (keys.length > 1 ? `<span class="parts">${keys.map(k => `<span><i class="key ${k}"></i>${C.COSTS[k]} ${C.number(r[k])}</span>`).join('')}</span>` : '');
  // 只有最上層的資料端有圓角
  const bar = (x, top, bottom, cls, round) => {
    const h = bottom - top; if (h <= 0) return '';
    const r = round ? Math.min(4, h, bw / 2) : 0;
    return `<path class="${cls}" d="M${x} ${bottom}V${top + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${bottom}z"/>`;
  };
  const at = Math.max(0, picked === null ? months - 1 : rows.findIndex(r => +r.month === picked));
  const body = rows.map((r, i) => {
    const x = L + slot * i + (slot - bw) / 2, used = keys.filter(k => r[k]);
    let base = 0;
    const label = `${monthText(r.month)} ${keys.map(k => `${C.COSTS[k]} ${C.money(r[k])}`).join('，')}`;
    return hit(L + slot * i, slot, readout(r, i), label, i === at, 'band').replace('/>', ` data-month="${+r.month}"/>`)
      + used.map((k, n) => { const from = base; base += r[k]; return bar(x, y(base), y(from) - (n ? 2 : 0), `f-${k}`, n === used.length - 1); }).join('')
  }).join('');
  const top = Math.max(...rows.map(r => sum(r, keys))), few = months <= 8; // 月份多時只標最高的那個月
  const values = rows.map((r, i) => (sum(r, keys) && (few || sum(r, keys) === top) ? `<text class="value" x="${L + slot * (i + .5)}" y="${y(sum(r, keys)) - 5}" text-anchor="middle">${C.number(sum(r, keys))}</text>` : '')).join('');
  const head = ['月份', ...keys.map(k => C.COSTS[k]), ...(keys.length === 1 ? [] : ['合計'])];
  const cells = r => [...keys.map(k => r[k]), ...(keys.length === 1 ? [] : [sum(r, keys)])].map(n => C.number(n));
  return chartCard('cost', figure(`${name}合計`, C.money(total), keys.length ? `<i class="dash"></i>平均每月 ${C.money(mean)}` : '請選擇至少一個類別'), readout(rows[at], at),
    `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="每月支出圖">${gridLines([0, max / 2, max], y)}${body}${total ? averageLine(y(mean)) : ''}${values}${monthNames(span)}</svg>`,
    table(head, [...rows.map(r => [`${r.month.getFullYear()}/${r.month.getMonth() + 1}`, ...cells(r)]), ['合計', ...cells(totals)]]),
    `<div class="kinds" role="group" aria-label="要統計的類別，可複選"><button data-act="kind" data-id="all" aria-pressed="${keys.length === all.length}"><i class="key all"></i>全選</button>${all.map(k => `<button data-act="kind" data-id="${k}" aria-pressed="${!hidden.has(k)}"><i class="key ${k}"></i>${C.COSTS[k].replace('支出', '')}</button>`).join('')}</div>`);
}

/** 依日期畫的折線。points：{ date, value }，由舊到新 */
function lineChart(cls, name, points, mean, readout, span) {
  const { months, end } = span, first = end.getFullYear() * 12 + end.getMonth() - months + 1, slot = (W - L) / months;
  const vals = points.map(p => p.value), low = Math.min(...vals), high = Math.max(...vals);
  const step = [.5, 1, 2, 5, 10, 20, 50].find(s => (high - low) / s <= 3) ?? 100, lo = Math.floor(low / step) * step, hi = Math.max(lo + step, Math.ceil(high / step) * step);
  const y = v => plot(v, lo, hi, 12), ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + step * i);
  const xs = points.map(p => { const d = new Date(p.date), days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return L + slot * (d.getFullYear() * 12 + d.getMonth() - first + (d.getDate() - .5) / days); });
  const edge = i => (i <= 0 ? L : i >= xs.length ? W : (xs[i - 1] + xs[i]) / 2);
  const mark = (v, dy) => { const i = vals.indexOf(v); return `<text class="value" x="${Math.max(L + 12, Math.min(W - 12, xs[i]))}" y="${y(v) + dy}" text-anchor="middle">${C.number(v, 1)}</text>`; };
  return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${name}">${gridLines(ticks, y)}${averageLine(y(mean))}
    <polyline class="trend" points="${xs.map((x, i) => `${x.toFixed(1)},${y(vals[i]).toFixed(1)}`).join(' ')}"/>
    ${points.length <= 30 ? xs.map((x, i) => `<circle class="dot" cx="${x}" cy="${y(vals[i])}" r="3.5"/>`).join('') : ''}
    ${xs.map((x, i) => hit(edge(i), Math.max(0, edge(i + 1) - edge(i)), readout(i), readout(i).replace(/<[^>]*>/g, ' '), i === xs.length - 1)
      + `<g class="cursor"><line x1="${x}" x2="${x}" y1="${T - 6}" y2="${H - B}"/><circle class="dot" cx="${x}" cy="${y(vals[i])}" r="5.5"/></g>`).join('')}${high > low ? mark(high, -9) + mark(low, 18) : ''}${monthNames(span)}</svg>`;
}
const fullDate = d => dateText(d, { year: 'numeric', month: 'long', day: 'numeric' });
const fewPoints = text => `<div class="card chart"><p class="note">${text}</p></div>`;
function trendCard(all, span) {
  const segs = C.within(all, span.months, span.end).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (segs.length < 2) return fewPoints(span.whole ? '至少加滿三次後會顯示趨勢。' : '這段區間的紀錄太少，請選長一點。');
  const mean = C.averageEconomy(segs), points = segs.map(s => ({ date: s.date, value: s.kmPerLiter }));
  const readout = i => { const p = Math.round((points[i].value / mean - 1) * 100); return figure(fullDate(points[i].date), `${C.number(points[i].value, 1)} km/L`, p ? `比平均${p > 0 ? '省' : '耗'}油 ${Math.abs(p)}%` : '和平均差不多'); };
  return chartCard('economy', figure(`<i class="dash"></i>${span.whole ? '全部' : '區間'}平均`, `${C.number(mean, 1)} km/L`, '越高越省油'), readout(points.length - 1),
    lineChart('economy', '油耗趨勢圖', points, mean, readout, span), table(['日期', '里程', 'km/L'], segs.map(s => [dateText(s.date), C.number(s.distance), C.number(s.kmPerLiter, 2)])));
}
function priceCard(fuels, span) {
  const all = C.prices(fuels).list, list = C.within(all, span.months, span.end);
  if (list.length < 2) return fewPoints(span.whole ? '至少加油兩次後會顯示油價變化。' : '這段區間的紀錄太少，請選長一點。');
  const points = list.map(f => ({ date: f.date, value: f.pricePerLiter })), liters = list.reduce((s, f) => s + f.liters, 0), mean = list.reduce((s, f) => s + f.pricePerLiter * f.liters, 0) / liters;
  const offset = all.indexOf(list[0]);
  const readout = i => { const last = all[offset + i - 1], d = last ? Math.round((points[i].value - last.pricePerLiter) * 100) / 100 : null;
    return figure(fullDate(points[i].date), `${C.number(points[i].value, 2)} 元/L`, d === null ? '第一次加油' : d ? `比上次${d > 0 ? '漲' : '跌'} ${C.number(Math.abs(d), 2)} 元` : '和上次相同'); };
  const vals = points.map(p => p.value);
  return chartCard('price', figure(`<i class="dash"></i>${span.whole ? '全部' : '區間'}平均`, `${C.number(mean, 2)} 元/L`, `${C.number(Math.min(...vals), 1)}～${C.number(Math.max(...vals), 1)} 元`), readout(points.length - 1),
    lineChart('price', '油價波動圖', points, mean, readout, span), table(['日期', '元/L', '公升'], list.map(f => [dateText(f.date), C.number(f.pricePerLiter, 2), C.number(f.liters, 2)])));
}
const table = (head, rows) => `<details><summary>看表格</summary><div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;

function statsView(v) {
  const recs = C.records(data, v.id);
  if (!recs.length) return empty('還沒有統計', '新增加油或支出紀錄後，這裡會顯示油耗和花費。');
  const fuels = data.fuels.filter(f => f.vehicleID === v.id), segs = C.segments(fuels), span = chosenSpan(recs), mixed = new Set(fuels.map(f => f.grade)).size > 1; // 換過油品時註明是哪一種
  const total = recs.reduce((s, r) => s + r.amount, 0), avg = C.averageEconomy(segs);
  const distance = Math.max(0, ...recs.filter(r => r.odometer !== null).map(r => r.odometer - v.initialOdometer));
  const stat = (k, val) => `<div class="row"><span class="grow">${k}</span><span class="end">${val ?? '資料不足'}</span></div>`;
  return `<h2>累計</h2><div class="card">${stat('平均油耗', avg && `${C.number(avg, 2)} km/L`)}${stat('最近一次油耗', segs.length ? `${C.number(segs.at(-1).kmPerLiter, 2)} km/L` : null)}
    ${stat('每公里成本', distance ? C.money(total / distance, 2) : null)}${stat('行駛里程', `${C.number(distance)} km`)}${stat('總支出', C.money(total))}</div>
    <h2>選擇區間</h2>${rangePicker(span)}
    <h2>每月支出（元）</h2>${costCard(recs, span)}
    <h2>油耗趨勢（km/L）</h2>${trendCard(segs, span)}
    <h2>油價波動（元/L）${mixed ? `<span>${C.GRADES[C.prices(fuels).grade]}</span>` : ''}</h2>${priceCard(fuels, span)}`;
}

const STATUS = { overdue: '已到期', soon: '即將到期', upcoming: '未到期', done: '已完成' };
function remindersView(v) {
  const odo = C.currentOdometer(data, v), order = Object.keys(STATUS);
  const items = data.reminders.filter(r => r.vehicleID === v.id).map(r => ({ r, s: C.reminderStatus(r, odo) }))
    .sort((a, b) => order.indexOf(a.s) - order.indexOf(b.s));
  const detail = r => [r.dueDate && dateText(r.dueDate), r.dueOdometer != null && `${C.number(r.dueOdometer)} km`
    + (r.isDone ? '' : r.dueOdometer > odo ? `（還有 ${C.number(r.dueOdometer - odo)} km）` : `（已超過 ${C.number(odo - r.dueOdometer)} km）`)].filter(Boolean).join(' · ');
  return (items.length ? `<h2>目前里程 ${C.number(odo)} km</h2><div class="card">${items.map(({ r, s }) => `<div class="row"><button class="grow row-main" data-act="reminder" data-id="${esc(r.id)}">
      <span class="sub ${s}">${STATUS[s]}</span>${esc(r.title)}<span class="sub">${detail(r)}</span></button>${r.isDone ? '' : `<button class="secondary" data-act="complete" data-id="${esc(r.id)}">完成</button>`}</div>`).join('')}</div>`
    : empty('還沒有提醒', '可依日期或里程提醒保養、驗車和保險。'))
    + '<div class="addbar"><button class="primary" data-act="reminder">＋ 新增提醒</button></div>';
}
function settingsView() {
  return `<div id="sync">${syncCard()}</div>
    <h2>我的車輛</h2><div class="card">${data.vehicles.map(v => `<button class="row" data-act="vehicle" data-id="${esc(v.id)}"><span class="grow">${esc(v.name)}<span class="sub">${esc(v.plate)}</span></span><span class="end">${C.number(C.currentOdometer(data, v))} km</span></button>`).join('')}
    <button class="row link" data-act="vehicle">＋ 新增車輛</button></div>
    <h2>${link() ? '手動備份（選用）' : '備份與匯入'}</h2><div class="card"><button class="row link" data-act="backup">備份全部資料</button>${fileButton('restore', '從備份還原', 'row link')}${fileButton('csv', '匯入 CSV', 'row link')}<button class="row link" data-act="csv">匯出 CSV（Excel 可開啟）</button></div>${link() ? '' : `<p class="note">${prefs.backup ? `上次備份：${dateText(prefs.backup)}。` : ''}資料只存在這支手機的這個 App 裡。從主畫面刪除 App 或清除網站資料都會刪掉紀錄，請定期備份到「檔案」或 iCloud 雲碟。</p>`}`;
}

// 檔案欄位透明地蓋在按鈕上，手指點到的就是系統元件
const fileButton = (kind, label, cls) => `<label class="file ${cls}">${label}<input type="file" data-file="${kind}" aria-label="${label}"></label>`;

// ---- 表單 ----
const field = (label, control, unit = '') => `<label class="field"><span>${label}</span>${control}${unit && `<span class="unit">${unit}</span>`}</label>`;
const num = (name, label, value, unit) => field(label, `<input name="${name}" inputmode="decimal" autocomplete="off" placeholder="0" value="${value == null || value === '' ? '' : C.inputNumber(value)}">`, unit);
const text = (name, label, value, ph = '') => field(label, `<input name="${name}" autocomplete="off" maxlength="200" placeholder="${ph}" value="${esc(value)}">`);
const select = (name, label, pairs, value) => field(label, `<select name="${name}">${options(pairs, value)}</select>`);
const check = (name, label, on) => field(label, `<input type="checkbox" name="${name}" ${on ? 'checked' : ''}>`);
const card = (...fields) => `<div class="card">${fields.join('')}</div>`;

/** build(form) 回傳要存的物件，或以字串說明哪裡沒填好 */
function openSheet({ title, body, build, save, remove, changed, action = '儲存' }) {
  const d = $('#sheet');
  d.innerHTML = `<form novalidate><div class="bar"><button type="button" class="link" data-close>取消</button><strong id="sheet-title">${title}</strong><button type="submit" class="link">${action}</button></div>
    ${body}<p class="note danger" id="form-error" role="alert"></p>${remove ? '<div class="card"><button type="button" class="row danger" data-remove>刪除</button></div>' : ''}</form>`;
  const form = d.querySelector('form');
  form.addEventListener('input', e => { $('#form-error').textContent = ''; changed?.(form, e.target.name); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const result = build(form.elements);
    if (typeof result === 'string') { $('#form-error').textContent = result; $('#form-error').scrollIntoView({ block: 'nearest' }); return; }
    if (save(result)) d.close();
  });
  form.querySelector('[data-close]').onclick = () => d.close();
  if (remove) form.querySelector('[data-remove]').onclick = () => { if (remove()) d.close(); };
  changed?.(form);
  d.showModal();
  d.scrollTop = 0;
}
const n = el => C.parseNumber(el.value);
const showWarning = (form, id, vid) => {
  const o = n(form.elements.odometer), t = form.elements.date.value;
  const w = o !== null && t ? C.odometerWarning(o, new Date(t), C.records(data, vid).filter(r => r.id !== id)) : null;
  const el = form.querySelector('#odo-note');
  el.textContent = w ? '⚠ ' + w : `目前最高里程：${C.number(C.currentOdometer(data, data.vehicles.find(v => v.id === vid)))} km`;
  el.classList.toggle('soon', !!w);
};

function fuelForm(id) {
  const old = data.fuels.find(f => f.id === id), vid = old?.vehicleID || vehicle().id;
  const last = C.records(data, vid).find(r => r.kind === 'fuel')?.entry;
  const e = old || { id: uid(), vehicleID: vid, date: new Date(), pricePerLiter: last?.pricePerLiter, grade: last?.grade || vehicle().grade, isFull: true, missedPrevious: false, station: last?.station || '', note: '' };
  let recent = e.pricePerLiter ? ['price'] : [];
  openSheet({
    title: old ? '編輯加油' : '新增加油',
    body: card(field('日期', `<input type="datetime-local" name="date" value="${dateTimeInput(e.date)}">`), num('odometer', '里程', e.odometer, 'km')) + '<p class="note" id="odo-note"></p>'
      + card(num('price', '單價', e.pricePerLiter, '元/L'), num('total', '金額', e.total, '元'), num('liters', '公升', e.liters, 'L')) + '<p class="note">填其中兩項，會自動算出第三項。</p>'
      + card(select('grade', '油品', Object.entries(C.GRADES), e.grade), check('isFull', '加滿', e.isFull), check('missedPrevious', '上次加油漏記了', e.missedPrevious)) + '<p class="note">油耗以兩次加滿之間的里程計算。</p>'
      + card(text('station', '加油站', e.station, '選填'), text('note', '備註', e.note, '選填')),
    changed(form, name) {
      const f = form.elements;
      if (['price', 'total', 'liters'].includes(name)) {
        recent = [name, ...recent.filter(x => x !== name)];
        const r = C.derive(recent, { liters: n(f.liters), price: n(f.price), total: n(f.total) });
        if (r) f[r[0]].value = C.inputNumber(r[0] === 'total' ? Math.round(r[1]) : r[1]);
      }
      showWarning(form, e.id, vid);
    },
    build(f) {
      if (!f.date.value) return '請選擇日期。';
      const [odometer, liters, pricePerLiter, total] = [f.odometer, f.liters, f.price, f.total].map(n);
      if (!odometer) return '請填寫里程。';
      if (!liters || pricePerLiter === null || total === null) return '請填寫單價、金額、公升的其中兩項。';
      return { ...e, date: C.iso(f.date.value), odometer, liters, pricePerLiter, total, grade: f.grade.value, isFull: f.isFull.checked, missedPrevious: f.missedPrevious.checked, station: f.station.value.trim(), note: f.note.value.trim() };
    },
    save: x => put('fuels', x),
    remove: old && (() => confirm('刪除這筆加油紀錄？') && drop('fuels', id)),
  });
}
function expenseForm(id, preset) {
  const old = data.expenses.find(x => x.id === id), vid = old?.vehicleID || vehicle().id;
  const e = old || { id: uid(), vehicleID: vid, date: new Date(), category: 'maintenance', note: preset || '' };
  openSheet({
    title: old ? '編輯支出' : '新增支出',
    body: card(select('category', '類別', Object.entries(C.CATEGORIES), e.category), num('amount', '金額', e.amount, '元'),
      field('日期', `<input type="datetime-local" name="date" value="${dateTimeInput(e.date)}">`), num('odometer', '里程（選填）', e.odometer, 'km')) + '<p class="note" id="odo-note"></p>' + card(text('note', '備註', e.note, '選填')),
    changed: form => showWarning(form, e.id, vid),
    build(f) {
      if (!f.date.value) return '請選擇日期。';
      const amount = n(f.amount), odometer = n(f.odometer);
      if (!amount) return '請填寫金額。';
      if (f.odometer.value.trim() && odometer === null) return '里程不是有效的數字。';
      const { odometer: _, ...rest } = e;
      return { ...rest, date: C.iso(f.date.value), category: f.category.value, amount, ...(odometer !== null && { odometer }), note: f.note.value.trim() };
    },
    save: x => put('expenses', x),
    remove: old && (() => confirm('刪除這筆支出？') && drop('expenses', id)),
  });
}
function vehicleForm(id) {
  const old = data.vehicles.find(v => v.id === id);
  const e = old || { id: uid(), name: '', plate: '', grade: 'gas95' };
  openSheet({
    title: old ? '編輯車輛' : '新增車輛',
    body: card(text('name', '名稱', e.name, '例如：我的車'), text('plate', '車牌', e.plate, '選填'), select('grade', '常用油品', Object.entries(C.GRADES), e.grade), num('odometer', '起始里程', e.initialOdometer, 'km'))
      + '<p class="note">起始里程是開始記錄時儀表板上的數字，用來計算每公里成本。</p>',
    build(f) {
      const name = f.name.value.trim(), odometer = f.odometer.value.trim() ? n(f.odometer) : 0;
      if (!name) return '請填寫車輛名稱。';
      if (odometer === null) return '起始里程不是有效的數字。';
      return { ...e, name, plate: f.plate.value.trim(), grade: f.grade.value, initialOdometer: odometer };
    },
    save: x => { if (!old) savePrefs({ vehicle: x.id }); return put('vehicles', x); },
    remove: old && (() => confirm(`刪除「${old.name}」和它的所有加油、支出、提醒？這無法復原。`) && commit({
      vehicles: data.vehicles.filter(v => v.id !== id), ...Object.fromEntries(['fuels', 'expenses', 'reminders'].map(k => [k, data[k].filter(x => x.vehicleID !== id)])) })),
  });
}
function reminderForm(id) {
  const old = data.reminders.find(r => r.id === id), v = vehicle();
  const e = old || { id: uid(), vehicleID: v.id, title: '', dueDate: C.addMonths(new Date(), 6) };
  openSheet({
    title: old ? '編輯提醒' : '新增提醒',
    body: card(text('title', '項目', e.title, '例如：換機油'))
      + card(field('到期日', `<input type="date" name="date" value="${e.dueDate ? dateInput(e.dueDate) : ''}">`), select('months', '重複', [[0, '不重複'], ...[...new Set([1, 3, 6, 12, 24, ...(e.repeatMonths ? [e.repeatMonths] : [])])].map(m => [m, `每 ${m} 個月`])], e.repeatMonths || 0))
      + card(num('km', '到期里程', e.dueOdometer, 'km'), num('repeatKm', '每隔', e.repeatKm, 'km'))
      + `<p class="note">日期和里程至少填一項，兩項都填時先到者為準。目前里程 ${C.number(C.currentOdometer(data, v))} km。</p>`,
    build(f) {
      const title = f.title.value.trim(), km = n(f.km), every = n(f.repeatKm);
      if (!title) return '請填寫項目。';
      if ((f.km.value.trim() && !km) || (f.repeatKm.value.trim() && every === null)) return '里程不是有效的數字。';
      if (!f.date.value && !km) return '請填寫到期日或到期里程。';
      if (every && !km) return '設定「每隔」時，也要填到期里程。';
      if (+f.months.value && !f.date.value) return '設定重複月數時，也要填到期日。';
      return { id: e.id, vehicleID: e.vehicleID, title, ...(f.date.value && { dueDate: C.iso(f.date.value + 'T00:00') }), ...(km && { dueOdometer: km }),
        ...(+f.months.value && { repeatMonths: +f.months.value }), ...(every && { repeatKm: every }), isDone: false };
    },
    save: x => put('reminders', x),
    remove: old && (() => confirm('刪除這個提醒？') && drop('reminders', id)),
  });
}

// ---- 檔案 ----
/** 成功交出檔案時回傳 true，使用者取消時回傳 false */
async function shareFile(name, content, type) {
  const file = new File([content], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function backup() {
  if (await shareFile(`油跡備份-${dateInput(new Date())}.json`, JSON.stringify(data, null, 2), 'application/json')) { savePrefs({ backup: Date.now() }); render(); }
}
async function restore(file) {
  let next;
  try { next = C.parseBackup(await file.text()); } catch { alert('無法讀取這個備份檔，目前的資料沒有變動。'); return; }
  if (confirm(`備份內有 ${next.vehicles.length} 台車、${next.fuels.length} 筆加油、${next.expenses.length} 筆支出。要取代目前的所有資料嗎？這無法復原。`)) commit(next);
}

// ---- CSV 匯入 ----
async function readCsv(file) {
  try {
    const bytes = await file.arrayBuffer();
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { content = new TextDecoder('big5').decode(bytes); } // Excel 舊版常存成 Big5
    importForm(content);
  } catch (e) { alert(`無法匯入：${e.message}`); }
}
function importForm(content) {
  const read = grade => C.importCsv(content, { vehicleID: '', grade, newID: uid });
  const first = read(vehicle()?.grade || 'gas95');
  if (first.vehicleNames.length > 1) throw new Error('檔案裡有多台車，請分成每台一個檔案，或改用「從備份還原」。');
  if (!first.fuels.length && !first.expenses.length) throw new Error(first.errors.length ? `第 ${first.errors[0].line} 行：${first.errors[0].message}` : '檔案裡沒有紀錄。');
  const fresh = { id: uid(), name: first.vehicleNames[0] || '我的車', plate: '', grade: 'gas95', initialOdometer: 0 };
  const target = f => data.vehicles.find(v => v.id === f.target.value) || { ...fresh, name: f.name.value.trim(), grade: f.grade.value };
  const plan = f => C.mergeImport(data, target(f), read(f.grade.value));
  const dates = [...first.fuels, ...first.expenses].map(x => x.date).sort();
  const errors = first.errors.length ? `<p class="note danger">有 ${first.errors.length} 行讀不懂，不會匯入：<br>${first.errors.slice(0, 5).map(e => `第 ${e.line} 行：${esc(e.message)}`).join('<br>')}</p>` : '';
  openSheet({
    title: '匯入 CSV', action: '匯入',
    body: `<p class="note">${dateText(dates[0])} 到 ${dateText(dates.at(-1))}<br>加油 ${first.fuels.length} 筆、其他支出 ${first.expenses.length} 筆</p>`
      + card(select('target', '匯入到', [...data.vehicles.map(v => [v.id, v.name]), ['', '新增車輛']], vehicle()?.id ?? ''),
        text('name', '新車名稱', fresh.name), select('grade', '油品', Object.entries(C.GRADES), vehicle()?.grade || 'gas95'))
      + '<p class="note" id="import-summary"></p>' + errors,
    changed(form) {
      const f = form.elements, isNew = !f.target.value;
      f.name.closest('.field').hidden = !isNew;
      const r = plan(f), v = r.data.vehicles.find(x => x.id === target(f).id);
      const avg = C.averageEconomy(C.segments(r.data.fuels.filter(x => x.vehicleID === v.id)));
      const partial = read(f.grade.value).fuels.filter(x => !x.isFull).length;
      form.querySelector('#import-summary').textContent = `將新增 ${r.added} 筆${r.skipped ? `，略過已存在的 ${r.skipped} 筆` : ''}。`
        + (partial ? `其中 ${partial} 次加油判定為未加滿。` : '') + (avg ? `匯入後平均油耗 ${C.number(avg, 2)} km/L。` : '');
    },
    build(f) {
      if (!f.target.value && !f.name.value.trim()) return '請填寫車輛名稱。';
      const r = plan(f);
      if (!r.added) return '這些紀錄都已經匯入過了。';
      return { ...r, vehicleID: target(f).id };
    },
    save(r) {
      savePrefs({ vehicle: r.vehicleID });
      tab = 'log';
      return commit(r.data);
    },
  });
}

// ---- 事件 ----
/** 重畫統計時，保留展開的表格和目前按鈕的焦點 */
function renderStats() {
  const open = [...document.querySelectorAll('.chart:has(details[open])')].map(x => x.id), { act, id } = document.activeElement?.dataset ?? {};
  render();
  for (const x of open) { const d = $(`#${x} details`); if (d) d.open = true; }
  if (act) $(`#main [data-act="${act}"][data-id="${id}"]`)?.focus({ preventScroll: true });
}
/** 換分頁時回到初始狀態，不留下之前選的區間、類別、月份和零件 */
function openTab(id) {
  tab = id; picked = null; range = {}; part = null; hidden.clear();
  viewer?.reset();
  render(); scrollTo(0, 0);
}
const actions = {
  tab: openTab,
  wholeRange: () => { range = {}; picked = null; renderStats(); },
  kind: id => {
    if (id !== 'all') hidden.delete(id) || hidden.add(id);
    else { const on = $('.kinds [data-id=all]').ariaPressed === 'true'; hidden.clear(); if (on) Object.keys(C.COSTS).forEach(k => hidden.add(k)); } // 已全選時再按一次就全部取消
    renderStats();
  },
  fuel: fuelForm, expense: expenseForm, vehicle: vehicleForm, reminder: reminderForm, backup, sync, syncForm,
  part: selectPart, angle: a => viewer?.view(+a),
  replace: () => expenseForm(undefined, `更換${S.PARTS[part].name}`),
  csv: () => shareFile('油跡紀錄.csv', C.csv(data), 'text/csv'),
  complete: id => { const r = data.reminders.find(x => x.id === id); put('reminders', C.completeReminder(r, C.currentOdometer(data, vehicle()))); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b.dataset.id); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'range-from' || el.id === 'range-to') { // 開始比結束晚時，把另一邊一起移過去
    let [from, to] = [+$('#range-from').value, +$('#range-to').value];
    if (from > to) el.id === 'range-from' ? to = from : from = to;
    range = { from, to }; picked = null; renderStats(); $('#' + el.id).focus({ preventScroll: true });
  }
  if (el.id === 'pick') { range = {}; picked = null; savePrefs({ vehicle: el.value }); render(); }
  const file = el.dataset.file && el.files[0];
  if (!file) return;
  ({ csv: readCsv, restore })[el.dataset.file](file);
  el.value = ''; // 讓同一個檔案可以再選一次
});
function pickPoint(h) {
  if (!h || h.classList.contains('on')) return;
  const c = h.closest('.chart');
  c.querySelectorAll('.hit.on').forEach(x => x.classList.remove('on'));
  h.classList.add('on');
  if (h.dataset.month) picked = +h.dataset.month;
  c.querySelector('.readout').innerHTML = h.dataset.readout; // 內容只由日期與數字組成
}
for (const type of ['click', 'focusin', 'pointerover']) document.addEventListener(type, e => pickPoint(e.target.closest?.('.hit')));
document.addEventListener('pointermove', e => { if (e.target.closest?.('.chart svg')) pickPoint(document.elementFromPoint(e.clientX, e.clientY)?.closest('.hit')); }); // 手指在圖上左右滑動
addEventListener('storage', e => { if (e.key === KEY) { load(); render(); } });

addEventListener('online', () => later(500));
document.addEventListener('visibilitychange', () => { if (link()) sync(); });

load();
render();
sync(); // 每次開啟都先取得最新紀錄
sync();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, updating = !!sw.controller; // 第一次安裝不用重新載入
  sw.addEventListener('controllerchange', () => {
    if (!updating) return;
    const d = $('#sheet'), reload = () => location.reload();
    if (d.open) d.addEventListener('close', reload, { once: true }); else reload(); // 正在填表單就等填完
  });
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
}
