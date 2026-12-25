// 核心邏輯檢查，不需要 Xcode。執行方式見 README。
import Foundation

var failures = 0
func check(_ ok: Bool, _ name: String) {
    print(ok ? "✓" : "✗", name)
    if !ok { failures += 1 }
}
let vid = UUID()
let now = ISO8601DateFormatter().date(from: "2026-12-24T04:00:00Z")!
func day(_ n: Int) -> Date { now.addingTimeInterval(Double(n) * 86400) }
func fuel(_ d: Int, _ odo: Double, _ l: Double, full: Bool = true, missed: Bool = false) -> FuelEntry {
    FuelEntry(vehicleID: vid, date: day(d), odometer: odo, liters: l, pricePerLiter: 30, total: l * 30,
              isFull: full, missedPrevious: missed)
}

let base = [fuel(-30, 1000, 40), fuel(-20, 1300, 10, full: false), fuel(-10, 1600, 30)]
let seg = Stats.segments(base.reversed())
check(seg.count == 1 && seg[0].distance == 600 && seg[0].liters == 40, "未加滿的油量累計到下次加滿")
check(Stats.averageEconomy(seg) == 15, "平均油耗 15 km/L")
check(Stats.averageEconomy([]) == nil, "沒有資料時不顯示油耗")
let missed = Stats.segments(base + [fuel(-5, 2400, 30, missed: true), fuel(-1, 2800, 20)])
check(missed.map(\.distance) == [600, 400], "漏記加油時重新起算")
check(Stats.segments([fuel(-2, 1000, 30), fuel(-1, 1000, 5)]).isEmpty, "里程相同時不會除以零")

let d1 = FuelCalculator.derive(recent: [.total, .price], liters: nil, price: 30, total: 900)
check(d1?.0 == .liters && d1?.1 == 30, "由單價與金額推算公升")
let d2 = FuelCalculator.derive(recent: [.liters, .price], liters: 20, price: 31, total: 1)
check(d2?.0 == .total && d2?.1 == 620, "由公升與單價推算金額")
check(FuelCalculator.derive(recent: [.total, .price], liters: nil, price: 0, total: 9) == nil, "單價為零不推算")

check(Format.parse("1,234.5", decimalSeparator: ".") == 1234.5, "解析千分位")
check(Format.parse("12,5", decimalSeparator: ",") == 12.5, "解析逗號小數")
check(Format.parse("-3") == nil && Format.parse("nan") == nil && Format.parse("") == nil, "拒絕無效數字")
check(Format.input(100) == "100" && Format.input(30.50) == "30.5", "輸入格式")

let recs = base.map(LogRecord.fuel)
check(Stats.odometerWarning(900, date: now, others: recs) != nil, "里程倒退會提示")
check(Stats.odometerWarning(1700, date: now, others: recs) == nil, "正常里程不提示")
check(Stats.monthly(recs, months: 6, now: now).reduce(0) { $0 + $1.amount } == 2400, "每月支出合計")

var r = Reminder(vehicleID: vid, title: "機油", dueOdometer: 2000, repeatKm: 5000)
check(r.status(odometer: 1000, now: now) == .upcoming && r.status(odometer: 1600, now: now) == .soon
      && r.status(odometer: 2000, now: now) == .overdue, "里程提醒狀態")
check(r.completed(odometer: 2100, now: now).dueOdometer == 7100, "週期提醒排到下一次")
r = Reminder(vehicleID: vid, title: "驗車", dueDate: day(-1))
check(r.status(odometer: 0, now: now) == .overdue && r.completed(odometer: 0).isDone, "日期提醒")

let dir = FileManager.default.temporaryDirectory.appendingPathComponent("fuellog-\(UUID())")
let file = dir.appendingPathComponent("data.json")
let prefs = UserDefaults(suiteName: "fuellog-checks")!
let store = Store(url: file, defaults: prefs)
let car = Vehicle(id: vid, name: "小白, \"測試\"", initialOdometer: 900)
store.save(car)
base.forEach { store.save($0) }
store.save(ExpenseEntry(vehicleID: vid, date: now, odometer: 1650, amount: 500, note: "=1+1"))
let again = Store(url: file, defaults: prefs)
check(again.data.fuels.count == 3 && again.vehicle?.id == vid && again.odometer(for: vid) == 1650, "重新開啟後資料仍在")
check(store.csv().contains("\"小白, \"\"測試\"\"\"") && store.csv().contains("'=1+1"), "CSV 跳脫")
again.delete(car)
check(again.data == AppData() && again.selectedID == nil, "刪除車輛一併刪除紀錄")
try Data("壞檔".utf8).write(to: file)
let broken = Store(url: file, defaults: prefs)
let kept = try FileManager.default.contentsOfDirectory(atPath: dir.path).contains { $0.hasPrefix("data-unreadable") }
check(broken.errorMessage != nil && kept, "壞檔會保留並提示")
prefs.removePersistentDomain(forName: "fuellog-checks")
try FileManager.default.removeItem(at: dir)

print(failures == 0 ? "全部通過" : "\(failures) 項失敗")
exit(failures == 0 ? 0 : 1)
