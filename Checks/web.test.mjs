import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../web/core.js';

const V = '11111111-1111-4111-8111-111111111111'.toUpperCase();
const now = new Date(2026, 11, 24, 12);
const day = n => C.iso(new Date(2026, 11, 24 + n, 12));
let k = 0;
const id = () => `00000000-0000-4000-8000-${String(++k).padStart(12, '0')}`;
const fuel = (d, odometer, liters, o = {}) => ({ id: id(), vehicleID: V, date: day(d), odometer, liters, pricePerLiter: 30, total: liters * 30, grade: 'gas95', isFull: true, missedPrevious: false, station: '', note: '', ...o });
const base = [fuel(-30, 1000, 40), fuel(-20, 1300, 10, { isFull: false }), fuel(-10, 1600, 30)];
const data = { vehicles: [{ id: V, name: '小白, "測試"', plate: '', grade: 'gas95', initialOdometer: 900 }], fuels: base,
  expenses: [{ id: id(), vehicleID: V, date: day(0), odometer: 1650, category: 'wash', amount: 500, note: '=1+1' }],
  reminders: [{ id: id(), vehicleID: V, title: '機油', dueOdometer: 2000, repeatKm: 5000, isDone: false }] };

test('油耗', () => {
  const s = C.segments([...base].reverse());
  assert.equal(s.length, 1); assert.equal(s[0].distance, 600); assert.equal(C.averageEconomy(s), 15);
  assert.equal(C.averageEconomy([]), null);
  assert.deepEqual(C.segments([...base, fuel(-5, 2400, 30, { missedPrevious: true }), fuel(-1, 2800, 20)]).map(x => x.distance), [600, 400]);
  assert.deepEqual(C.segments([fuel(-2, 1000, 30), fuel(-1, 1000, 5)]), []);
});
test('三欄互算', () => {
  assert.deepEqual(C.derive(['total', 'price'], { liters: null, price: 30, total: 900 }), ['liters', 30]);
  assert.deepEqual(C.derive(['liters', 'price'], { liters: 20, price: 31, total: 1 }), ['total', 620]);
  assert.equal(C.derive(['total', 'price'], { liters: null, price: 0, total: 9 }), null);
  assert.equal(C.derive(['total', 'price'], { liters: null, price: 30, total: null }), null);
});
test('數字輸入', () => {
  assert.equal(C.parseNumber('1,234.5'), 1234.5);
  for (const bad of ['', '-3', 'nan', '1e5', 'Infinity', '.']) assert.equal(C.parseNumber(bad), null);
});
test('里程提示、目前里程與每月合計', () => {
  const r = C.records(data, V);
  assert.ok(C.odometerWarning(900, now, r.filter(x => x.kind === 'fuel')));
  assert.equal(C.odometerWarning(1700, day(1), r), null);
  assert.equal(C.odometerWarning(1, now, []), null);
  assert.equal(C.currentOdometer(data, data.vehicles[0]), 1650);
  assert.equal(C.monthly(r, 6, now).reduce((s, m) => s + Object.keys(C.COSTS).reduce((t, k) => t + m[k], 0), 0), 2900);
  const cost = (kind, category) => C.costOf({ kind, entry: { category } });
  assert.deepEqual([cost('fuel'), cost('expense', 'maintenance'), cost('expense', 'repair'), cost('expense', 'parking'), cost('expense', 'other')], ['fuel', 'maintenance', 'repair', 'rest', 'rest']);
  assert.ok(!C.money(1570).includes(' '), '金額不能在中間換行');
});
test('提醒', () => {
  const r = data.reminders[0];
  assert.deepEqual([1000, 1600, 2000].map(o => C.reminderStatus(r, o, now)), ['upcoming', 'soon', 'overdue']);
  assert.equal(C.completeReminder(r, 2100, now).dueOdometer, 7100);
  assert.equal(C.reminderStatus({ dueDate: day(0) }, 0, now), 'soon');
  assert.equal(C.reminderStatus({ dueDate: day(-1) }, 0, now), 'overdue');
  assert.equal(C.completeReminder({ dueDate: day(-1) }, 0).isDone, true);
  assert.equal(C.addMonths(new Date(2026, 0, 31), 1).getDate(), 28);
});
test('備份往返與拒絕壞檔', () => {
  assert.deepEqual(C.parseBackup(JSON.stringify(data)), data);
  for (const bad of ['x', 'null', '{}', JSON.stringify({ ...data, vehicles: [] }), JSON.stringify({ ...data, fuels: [{ ...base[0], liters: '<b>' }] }),
    JSON.stringify({ ...data, fuels: [base[0], base[0]] })]) assert.throws(() => C.parseBackup(bad));
});
test('CSV 跳脫', () => {
  const s = C.csv(data);
  assert.ok(s.includes('"小白, ""測試"""') && s.includes("'=1+1"));
});

test('CSV 匯入', () => {
  const text = '\uFEFF日期,里程(km),類型,項目,油量(L),單價(元/L),金額(元),油耗(km/L),備註\r\n'
    + '2026-01-01,100,加油,汽油,3,30,90,,\r\n2026-01-02,200,加油,汽油,2,30,60,40.00,\r\n2026-01-03,300,加油,汽油,2,30,60,40.00,\r\n'
    + '2026-01-04,360,加油,汽油,3,30,90,,\r\n2026-01-05,360,保養,"機油,濾芯",,,200,,\r\n2026-02-30,1,加油,汽油,1,1,1,,\r\n';
  const p = C.importCsv(text, { vehicleID: V, grade: 'gas92', newID: id });
  assert.deepEqual(p.fuels.map(f => [f.isFull, f.missedPrevious]), [[true, false], [true, true], [false, false], [true, false]]);
  assert.equal(p.expenses[0].note, '機油,濾芯');
  assert.deepEqual(p.errors.map(e => e.line), [7]);
  const car = { id: V, name: '車', plate: '', grade: 'gas92', initialOdometer: 0 };
  const first = C.mergeImport(C.emptyData(), car, p);
  assert.equal(first.added, 5);
  assert.equal(first.data.vehicles[0].initialOdometer, 100);
  const again = C.mergeImport(first.data, first.data.vehicles[0], C.importCsv(text, { vehicleID: V, grade: 'gas92', newID: id }));
  assert.deepEqual([again.added, again.skipped], [0, 5]);
  assert.deepEqual(C.parseBackup(JSON.stringify(first.data)), first.data);
});
test('匯出的 CSV 可以匯回來', () => {
  const p = C.importCsv(C.csv(data), { vehicleID: V, grade: 'gas92', newID: id });
  assert.equal(p.errors.length, 0);
  assert.deepEqual(p.fuels.map(f => [f.odometer, f.liters, f.isFull, f.grade]), base.map(f => [f.odometer, f.liters, f.isFull, f.grade]));
  assert.equal(p.expenses[0].note, '=1+1');
  assert.throws(() => C.importCsv('a,b\n1,2', { vehicleID: V, grade: 'gas92', newID: id }));
});

test('零件紀錄比對與點選', async () => {
  const S = await import('../web/scooter.js');
  const e = (note, category = 'maintenance') => ({ note, category, date: day(0) });
  const list = [e('更換機油'), e('新輪胎'), e('換後輪胎'), e('齒輪油'), e('後照鏡'), e('機油', 'parking')];
  const notes = k => S.partHistory(list, k).map(x => x.note);
  assert.deepEqual(notes('oil'), ['更換機油']);
  assert.deepEqual(notes('frontTire'), ['新輪胎']);
  assert.deepEqual(notes('rearTire'), ['新輪胎', '換後輪胎']);
  assert.deepEqual(notes('gear'), ['齒輪油']);
  assert.deepEqual(notes('mirror'), ['後照鏡']);
  const model = S.buildModel();
  for (const k of ['pos', 'nor', 'uv', 'mat', 'kind']) assert.ok(model[k].every(Number.isFinite), k);
  assert.ok(model.index.every(i => i < model.pos.length / 3));
  for (const k of Object.keys(S.PARTS)) {
    assert.ok(model.range[k], k);
    assert.ok(S.looks(k).length, k);
    for (const l of S.looks(k)) if (l.xray) assert.ok(model.range[l.xray], l.xray);
  }
  // 正左側看，點前後輪胎下緣
  const at = (x, y) => { const [px, py] = S.project([x, y, 0], Math.PI, 0); return S.pick(model, px / S.HALF, py / S.HALF, Math.PI, 0, 1); };
  assert.equal(at(64, 2), 'frontTire');
  assert.equal(at(-64, 2), 'rearTire');
});

test('GitHub 同步：逐筆合併', () => {
  const base = structuredClone(data), a = structuredClone(data), b = structuredClone(data);
  a.fuels[0].note = '手機改'; b.fuels[1].note = '另一台改';
  const removed = b.expenses.pop();
  const m = C.merge(base, a, b);
  assert.equal(m.fuels.find(x => x.id === a.fuels[0].id).note, '手機改');
  assert.equal(m.fuels.find(x => x.id === b.fuels[1].id).note, '另一台改');
  assert.ok(!m.expenses.some(x => x.id === removed.id));
  assert.ok(C.sameData(C.merge(null, C.emptyData(), data), data), '新手機應拿回全部紀錄');
  assert.ok(C.sameData(C.merge(base, C.emptyData(), a), { ...C.emptyData(), vehicles: a.vehicles, fuels: [a.fuels[0]] }), '另一邊改過的紀錄和車輛要保留');
});
test('GitHub 同步：私人限定、衝突重試、不覆蓋壞檔', async () => {
  const { exchange } = await import('../web/sync.js');
  const real = globalThis.fetch, enc = s => Buffer.from(s).toString('base64');
  let isPrivate = true, file = null, clash = 0, puts = 0;
  globalThis.fetch = async (url, o) => {
    const json = (status, body) => new Response(JSON.stringify(body), { status });
    if (!url.includes('/contents/')) return json(200, { private: isPrivate });
    if (o.method === 'GET') return file ? json(200, { encoding: 'base64', content: file.text, sha: file.sha }) : json(404, {});
    const body = JSON.parse(o.body); puts++;
    if (clash-- > 0 || body.sha !== file?.sha) return json(409, {});
    file = { text: body.content, sha: `s${puts}` }; return json(200, {});
  };
  try {
    const link = { repo: 'a/b', token: 't' };
    clash = 1; await exchange(link, null, data);
    assert.equal(puts, 2);
    assert.ok(C.sameData(C.parseBackup(Buffer.from(file.text, 'base64').toString()), data));
    await exchange(link, data, data); assert.equal(puts, 2, '沒有變更就不寫入');
    file.text = enc('{壞掉'); await assert.rejects(exchange(link, data, data), /格式不正確/); assert.equal(puts, 2);
    isPrivate = false; file = null; await assert.rejects(exchange(link, null, data), /公開/); assert.equal(puts, 2);
  } finally { globalThis.fetch = real; }
});

test('油價與期間', () => {
  const f = (date, pricePerLiter, grade = 'gas92') => ({ date, pricePerLiter, grade, odometer: 1 });
  const { grade, list } = C.prices([f('2026-12-02T00:00:00Z', 30), f('2026-10-01T00:00:00Z', 28), f('2026-11-01T00:00:00Z', 33, 'gas98'), f('2026-11-05T00:00:00Z', 0)]);
  assert.equal(grade, 'gas92');
  assert.deepEqual(list.map(x => x.pricePerLiter), [28, 30]);
  assert.deepEqual(C.prices([]), { grade: undefined, list: [] });
  assert.equal(C.within([{ date: new Date(2026, 6, 1) }, { date: new Date(2026, 5, 30) }, { date: new Date(2027, 0, 1) }], 6, new Date(2026, 11, 25)).length, 1);
});
