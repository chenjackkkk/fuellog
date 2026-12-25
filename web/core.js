// 計算與資料格式。規則和原生版 FuelLog/Core 相同，備份檔可以互通。
export const GRADES = { gas92: '92 無鉛', gas95: '95 無鉛', gas98: '98 無鉛', diesel: '超級柴油', other: '其他' };
export const CATEGORIES = {
  maintenance: '保養', repair: '維修', parking: '停車', toll: '過路費', insurance: '保險',
  tax: '稅費', wash: '洗車', fine: '罰單', other: '其他',
};
/** 統計用的分類；停車、保險等較少見的合併成「其他支出」 */
export const COSTS = { fuel: '加油', maintenance: '保養', repair: '維修', rest: '其他支出' };
export const costOf = r => r.kind === 'fuel' ? 'fuel' : r.entry.category in COSTS ? r.entry.category : 'rest';
export const emptyData = () => ({ vehicles: [], fuels: [], expenses: [], reminders: [] });

/** Swift 的 ISO 8601 解碼不接受毫秒 */
export const iso = d => new Date(d).toISOString().replace(/\.\d+Z$/, 'Z');
const time = r => Date.parse(r.date);

export function parseNumber(s) {
  const t = String(s ?? '').replace(/[,\s]/g, '');
  return /^(\d+\.?\d*|\.\d+)$/.test(t) && Number.isFinite(Number(t)) ? Number(t) : null;
}
export const inputNumber = v => String(Math.round(v * 100) / 100);
export const number = (v, digits = 0) =>
  v.toLocaleString('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const money = (v, digits = 0) => 'NT$\u00a0' + number(v, digits); // 不換行空格，金額不會被拆成兩行

/** 加滿到加滿：未加滿的油量累計到下一次加滿 */
export function segments(fuels) {
  const out = [];
  let start = null, liters = 0;
  for (const e of [...fuels].sort((a, b) => a.odometer - b.odometer || time(a) - time(b))) {
    if (e.missedPrevious) { start = null; liters = 0; }
    if (start !== null) liters += e.liters;
    if (!e.isFull) continue;
    if (start !== null && e.odometer > start && liters > 0) {
      const distance = e.odometer - start;
      out.push({ id: e.id, date: e.date, distance, liters, kmPerLiter: distance / liters });
    }
    start = e.odometer; liters = 0;
  }
  return out;
}
/** 到 now 那個月為止、共幾個月內的項目，和 monthly 的範圍一致 */
export const within = (items, months, now = new Date()) => { const from = new Date(now.getFullYear(), now.getMonth() - months + 1, 1), to = new Date(now.getFullYear(), now.getMonth() + 1, 1); return items.filter(x => new Date(x.date) >= from && new Date(x.date) < to); };
/** 每次加油的單價，由舊到新。不同油品不能混著比，只取最近使用的那一種 */
export function prices(fuels) {
  const list = fuels.filter(f => f.pricePerLiter > 0).sort((a, b) => time(a) - time(b) || a.odometer - b.odometer), grade = list.at(-1)?.grade;
  return { grade, list: list.filter(f => f.grade === grade) };
}
export function averageEconomy(segs) {
  const liters = segs.reduce((s, x) => s + x.liters, 0);
  return liters > 0 ? segs.reduce((s, x) => s + x.distance, 0) / liters : null;
}

/** 由最近編輯的兩欄推算第三欄；recent 由新到舊 */
export function derive(recent, { liters, price, total }) {
  if (recent.length < 2) return null;
  const target = ['liters', 'price', 'total'].find(f => !recent.slice(0, 2).includes(f));
  if (target === 'liters') return price > 0 && total !== null ? [target, total / price] : null;
  if (target === 'price') return liters > 0 && total !== null ? [target, total / liters] : null;
  return liters !== null && price !== null ? [target, liters * price] : null;
}

export function records(data, vehicleID) {
  return [
    ...data.fuels.filter(f => f.vehicleID === vehicleID).map(f => ({ kind: 'fuel', id: f.id, date: f.date, amount: f.total, odometer: f.odometer, entry: f })),
    ...data.expenses.filter(e => e.vehicleID === vehicleID).map(e => ({ kind: 'expense', id: e.id, date: e.date, amount: e.amount, odometer: e.odometer ?? null, entry: e })),
  ].sort((a, b) => time(b) - time(a));
}
export function currentOdometer(data, vehicle) {
  return Math.max(vehicle.initialOdometer, ...records(data, vehicle.id).map(r => r.odometer ?? 0));
}
export function odometerWarning(value, date, others) {
  const t = Date.parse(date), withOdo = others.filter(r => r.odometer !== null);
  const before = Math.max(...withOdo.filter(r => time(r) < t).map(r => r.odometer));
  const after = Math.min(...withOdo.filter(r => time(r) > t).map(r => r.odometer));
  if (value < before) return `里程低於較早的紀錄（${number(before)} km），請確認。`;
  if (value > after) return `里程高於較晚的紀錄（${number(after)} km），請確認。`;
  return null;
}
export function monthly(recs, months, now = new Date()) {
  return Array.from({ length: months }, (_, i) => {
    const month = new Date(now.getFullYear(), now.getMonth() - months + 1 + i, 1);
    const row = { month, ...Object.fromEntries(Object.keys(COSTS).map(k => [k, 0])) };
    for (const r of recs) {
      const d = new Date(r.date);
      if (d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth()) row[costOf(r)] += r.amount;
    }
    return row;
  });
}

const dayNumber = d => { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5; };
export function reminderStatus(r, odometer, now = new Date()) {
  if (r.isDone) return 'done';
  const days = r.dueDate ? dayNumber(r.dueDate) - dayNumber(now) : Infinity;
  const km = r.dueOdometer != null ? r.dueOdometer - odometer : Infinity;
  if (days < 0 || km <= 0) return 'overdue';
  return days <= 14 || km <= 500 ? 'soon' : 'upcoming';
}
export function addMonths(date, n) {
  const d = new Date(date), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d;
}
export function completeReminder(r, odometer, now = new Date()) {
  if (!r.repeatMonths && !r.repeatKm) return { ...r, isDone: true };
  const { dueDate, dueOdometer, ...next } = r;
  if (r.repeatMonths) next.dueDate = iso(addMonths(now, r.repeatMonths));
  if (r.repeatKm) next.dueOdometer = odometer + r.repeatKm;
  return next;
}

/** 驗證並整理外部資料，格式不對就丟出錯誤 */
export function parseBackup(text) {
  const raw = JSON.parse(text);
  const fail = () => { throw new Error('備份格式不正確'); };
  const num = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fail());
  const str = v => (typeof v === 'string' ? v : fail());
  const bool = v => (typeof v === 'boolean' ? v : fail());
  const date = v => (Number.isNaN(Date.parse(str(v))) ? fail() : iso(v));
  const key = (v, set) => (Object.hasOwn(set, v) ? v : fail());
  const id = v => (/^[0-9a-f-]{36}$/i.test(str(v)) ? v.toUpperCase() : fail());
  const opt = (o, k, f) => (o[k] == null ? {} : { [k]: f(o[k]) });
  const list = v => (Array.isArray(v) ? v : fail());
  const vehicles = list(raw?.vehicles).map(v => ({
    id: id(v.id), name: str(v.name), plate: str(v.plate), grade: key(v.grade, GRADES), initialOdometer: num(v.initialOdometer) }));
  const known = new Set(vehicles.map(v => v.id));
  const owner = v => (known.has(id(v)) ? id(v) : fail());
  const out = {
    vehicles,
    fuels: list(raw.fuels).map(f => ({
      id: id(f.id), vehicleID: owner(f.vehicleID), date: date(f.date), odometer: num(f.odometer), liters: num(f.liters),
      pricePerLiter: num(f.pricePerLiter), total: num(f.total), grade: key(f.grade, GRADES), isFull: bool(f.isFull),
      missedPrevious: bool(f.missedPrevious), station: str(f.station), note: str(f.note) })),
    expenses: list(raw.expenses).map(e => ({
      id: id(e.id), vehicleID: owner(e.vehicleID), date: date(e.date), ...opt(e, 'odometer', num),
      category: key(e.category, CATEGORIES), amount: num(e.amount), note: str(e.note) })),
    reminders: list(raw.reminders).map(r => ({
      id: id(r.id), vehicleID: owner(r.vehicleID), title: str(r.title), ...opt(r, 'dueDate', date), ...opt(r, 'dueOdometer', num),
      ...opt(r, 'repeatMonths', num), ...opt(r, 'repeatKm', num), isDone: bool(r.isDone) })),
  };
  for (const items of Object.values(out)) if (new Set(items.map(x => x.id)).size !== items.length) fail();
  return out;
}

// ---- 同步 ----
const LISTS = ['vehicles', 'fuels', 'expenses', 'reminders'];
const tidy = d => parseBackup(JSON.stringify(d)); // 統一欄位順序，才能直接比較
const keyed = d => Object.fromEntries(LISTS.map(l => [l, new Map((d?.[l] ?? []).map(x => [x.id, x]))]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const sameData = (a, b) => { const [x, y] = [a, b].map(d => keyed(tidy(d))); return LISTS.every(l => x[l].size === y[l].size && [...x[l]].every(([id, v]) => same(v, y[l].get(id)))); };
/** 逐筆三方合併：只有一邊改就用那一邊，兩邊都改以這台裝置為準；一邊刪除、另一邊有修改時保留 */
export function merge(base, local, remote) {
  const [b, l, r] = [base && tidy(base), tidy(local), tidy(remote)].map(keyed), out = {};
  for (const k of LISTS) out[k] = [...new Set([...l[k].keys(), ...r[k].keys()])].flatMap(id => {
    const [old, mine, theirs] = [b, l, r].map(d => d[k].get(id));
    if (mine && theirs) return [old && same(mine, old) ? theirs : mine];
    return old && same(mine ?? theirs, old) ? [] : [mine ?? theirs];
  });
  const known = new Set(out.vehicles.map(v => v.id)); // 車輛被刪但另一邊新增了紀錄時，把車輛留下
  for (const x of [...out.fuels, ...out.expenses, ...out.reminders]) if (!known.has(x.vehicleID)) {
    known.add(x.vehicleID); out.vehicles.push([l, r, b].map(d => d.vehicles.get(x.vehicleID)).find(Boolean));
  }
  return out;
}

const csvField = v => {
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // 避免被試算表當成公式
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
export function csv(data) {
  const p = n => String(n).padStart(2, '0');
  const stamp = s => { const d = new Date(s); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const names = new Map(data.vehicles.map(v => [v.id, v.name]));
  const all = data.vehicles.flatMap(v => records(data, v.id)).sort((a, b) => time(a) - time(b));
  const rows = [['車輛', '日期', '類型', '里程', '公升', '單價', '金額', '油品', '加滿', '加油站', '備註'],
    ...all.map(({ kind, entry: e }) => kind === 'fuel'
      ? [names.get(e.vehicleID), stamp(e.date), '加油', e.odometer, e.liters, e.pricePerLiter, e.total, GRADES[e.grade], e.isFull ? '是' : '否', e.station, e.note]
      : [names.get(e.vehicleID), stamp(e.date), CATEGORIES[e.category], e.odometer ?? '', '', '', e.amount, '', '', '', e.note])];
  return '\uFEFF' + rows.map(r => r.map(csvField).join(',')).join('\r\n');
}

// ---- CSV 匯入 ----
export function csvRows(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('CSV 的引號沒有結束');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const COLUMNS = {
  vehicle: ['車輛'], date: ['日期'], odometer: ['里程'], type: ['類型'], item: ['項目'], liters: ['油量', '公升'], price: ['單價'],
  total: ['金額'], economy: ['油耗'], grade: ['油品'], full: ['加滿'], station: ['加油站'], note: ['備註'],
};
/** 只有日期時當作中午；不存在的日期回傳 null */
function parseDate(s) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(s);
  if (!m) return null;
  const [y, mo, d, h, min] = [m[1], m[2], m[3], m[4] ?? 12, m[5] ?? 0].map(Number);
  const x = new Date(y, mo - 1, d, h, min);
  return x.getMonth() === mo - 1 && x.getDate() === d && h < 24 && min < 60 ? iso(x) : null;
}

export function importCsv(text, { vehicleID, grade, newID }) {
  const [head = [], ...body] = csvRows(text);
  const names = head.map(h => h.replace(/[（(].*$/, '').trim());
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, list]) => [k, names.findIndex(n => list.includes(n))]));
  const missing = ['date', 'type', 'total'].filter(k => at[k] < 0).map(k => COLUMNS[k][0]);
  if (missing.length) throw new Error(`找不到欄位：${missing.join('、')}`);

  const fuels = [], expenses = [], errors = [], vehicleNames = new Set();
  body.forEach((cells, i) => {
    if (cells.every(c => !c.trim())) return;
    const get = k => (cells[at[k]] ?? '').trim().replace(/^'(?=[=+\-@])/, '');
    const fail = message => errors.push({ line: i + 2, message });
    if (get('vehicle')) vehicleNames.add(get('vehicle'));
    const date = parseDate(get('date')), type = get('type'), total = parseNumber(get('total'));
    const odometer = parseNumber(get('odometer'));
    if (!date) return fail('日期格式不對');
    if (!type) return fail('缺少類型');
    if (total === null) return fail('金額不是有效數字');
    if (get('odometer') && odometer === null) return fail('里程不是有效數字');
    const base = { id: newID(), vehicleID, date };
    if (type !== '加油') {
      const category = Object.keys(CATEGORIES).find(k => CATEGORIES[k] === type) ?? 'other';
      const note = [get('item'), get('note'), category === 'other' && type !== '其他' ? type : ''].filter(Boolean).join('；');
      expenses.push({ ...base, ...(odometer !== null && { odometer }), category, amount: total, note });
      return;
    }
    let liters = parseNumber(get('liters')), price = parseNumber(get('price'));
    if (!liters && price > 0) liters = Math.round(total / price * 100) / 100;
    if (price === null && liters > 0) price = Math.round(total / liters * 100) / 100;
    if (!odometer) return fail('加油紀錄缺少里程');
    if (!liters || price === null) return fail('缺少油量或單價');
    fuels.push({
      entry: { ...base, odometer, liters, pricePerLiter: price, total,
        grade: Object.keys(GRADES).find(k => GRADES[k] === get('grade')) ?? grade,
        isFull: get('full') !== '否', missedPrevious: false, station: get('station'), note: get('note') },
      economy: get('economy'),
    });
  });

  // 沒有「加滿」欄時，由「油耗」欄推斷。每列的油耗是「這次到下次加滿」的結果：
  // 相鄰兩列數字相同，代表後一次沒加滿；中間出現空白，代表那一段不列入計算。
  fuels.sort((a, b) => a.entry.odometer - b.entry.odometer || time(a.entry) - time(b.entry));
  if (at.full < 0 && fuels.some(f => f.economy)) {
    for (let i = 0; i + 1 < fuels.length; i++) {
      if (!fuels[i].economy) fuels[i + 1].entry.missedPrevious = true;
      else if (fuels[i].economy === fuels[i + 1].economy) fuels[i + 1].entry.isFull = false;
    }
  }
  return { fuels: fuels.map(f => f.entry), expenses, errors, vehicleNames: [...vehicleNames] };
}

/** 併入指定車輛，略過已經有的紀錄，所以同一個檔案匯入兩次不會重複 */
export function mergeImport(data, vehicle, parsed) {
  const day = d => new Date(d).toDateString();
  const fuelKey = f => [day(f.date), f.odometer, f.liters, f.total].join('|');
  const expenseKey = e => [day(e.date), e.odometer ?? '', e.category, e.amount, e.note].join('|');
  const fresh = (items, existing, key) => {
    const seen = new Set(existing.filter(x => x.vehicleID === vehicle.id).map(key));
    return items.filter(x => !seen.has(key(x))).map(x => ({ ...x, vehicleID: vehicle.id }));
  };
  const fuels = fresh(parsed.fuels, data.fuels, fuelKey), expenses = fresh(parsed.expenses, data.expenses, expenseKey);
  const odometers = [...fuels, ...expenses].map(x => x.odometer).filter(x => x != null);
  const exists = data.vehicles.some(v => v.id === vehicle.id);
  const start = exists ? Math.min(vehicle.initialOdometer, ...odometers) : odometers.length ? Math.min(...odometers) : 0;
  const saved = { ...vehicle, initialOdometer: start };
  return {
    data: { ...data, vehicles: exists ? data.vehicles.map(v => (v.id === vehicle.id ? saved : v)) : [...data.vehicles, saved],
      fuels: [...data.fuels, ...fuels], expenses: [...data.expenses, ...expenses] },
    added: fuels.length + expenses.length,
    skipped: parsed.fuels.length + parsed.expenses.length - fuels.length - expenses.length,
  };
}
