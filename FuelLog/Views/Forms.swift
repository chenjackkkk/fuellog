import SwiftUI

struct FuelForm: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    private let vehicle: Vehicle
    private let isNew: Bool

    @State private var entry: FuelEntry
    @State private var odometer: String
    @State private var liters: String
    @State private var price: String
    @State private var total: String
    @State private var recent: [FuelField]
    @FocusState private var focus: FuelField?

    /// 新增時沿用上次的單價、油品和加油站
    init(vehicle: Vehicle, entry: FuelEntry?, store: Store) {
        self.vehicle = vehicle
        isNew = entry == nil
        let last = store.fuels(for: vehicle.id).max { $0.date < $1.date }
        let e = entry ?? FuelEntry(vehicleID: vehicle.id, odometer: 0, liters: 0,
                                   pricePerLiter: last?.pricePerLiter ?? 0, total: 0,
                                   grade: last?.grade ?? vehicle.grade, station: last?.station ?? "")
        func text(_ v: Double) -> String { v == 0 ? "" : Format.input(v) }
        _entry = State(initialValue: e)
        _odometer = State(initialValue: text(e.odometer))
        _liters = State(initialValue: text(e.liters))
        _price = State(initialValue: text(e.pricePerLiter))
        _total = State(initialValue: text(e.total))
        _recent = State(initialValue: e.pricePerLiter > 0 ? [.price] : [])
    }

    private var result: FuelEntry? {
        guard let o = Format.parse(odometer), o > 0,
              let l = Format.parse(liters), l > 0,
              let p = Format.parse(price), let t = Format.parse(total) else { return nil }
        var e = entry
        (e.odometer, e.liters, e.pricePerLiter, e.total) = (o, l, p, t)
        return e
    }
    private var warning: String? {
        guard let o = Format.parse(odometer) else { return nil }
        let others = store.records(for: vehicle.id).filter { $0.id != entry.id }
        return Stats.odometerWarning(o, date: entry.date, others: others)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("日期", selection: $entry.date)
                    NumberRow(title: "里程", unit: "km", text: $odometer)
                } footer: {
                    if let warning {
                        Label(warning, systemImage: "exclamationmark.triangle.fill").foregroundColor(.orange)
                    } else {
                        Text("目前最高里程：\(Format.number(store.odometer(for: vehicle.id))) km")
                    }
                }
                Section {
                    NumberRow(title: "單價", unit: "元/L", text: $price).focused($focus, equals: .price)
                    NumberRow(title: "金額", unit: "元", text: $total).focused($focus, equals: .total)
                    NumberRow(title: "公升", unit: "L", text: $liters).focused($focus, equals: .liters)
                } footer: {
                    Text("填其中兩項，會自動算出第三項。")
                }
                Section {
                    Picker("油品", selection: $entry.grade) {
                        ForEach(FuelGrade.allCases) { Text($0.label).tag($0) }
                    }
                    Toggle("加滿", isOn: $entry.isFull)
                    Toggle("上次加油漏記了", isOn: $entry.missedPrevious)
                } footer: {
                    Text("油耗以兩次加滿之間的里程計算。")
                }
                Section {
                    TextField("加油站", text: $entry.station)
                    TextField("備註", text: $entry.note, axis: .vertical)
                }
            }
            .navigationTitle(isNew ? "新增加油" : "編輯加油")
            .inlineTitle()
            .toolbar {
                FormButtons(canSave: result != nil, cancel: { dismiss() }) {
                    if let result { store.save(result) }
                    dismiss()
                }
            }
            .onChange(of: price) { _ in edited(.price) }
            .onChange(of: total) { _ in edited(.total) }
            .onChange(of: liters) { _ in edited(.liters) }
        }
    }

    private func edited(_ field: FuelField) {
        guard focus == field else { return } // 忽略程式自動填入造成的變更
        recent = [field] + recent.filter { $0 != field }
        guard let (target, value) = FuelCalculator.derive(
            recent: recent, liters: Format.parse(liters), price: Format.parse(price), total: Format.parse(total)
        ) else { return }
        switch target {
        case .liters: liters = Format.input(value)
        case .price: price = Format.input(value)
        case .total: total = Format.input(value.rounded())
        }
    }
}

struct ExpenseForm: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    private let isNew: Bool
    @State private var entry: ExpenseEntry
    @State private var amount: String
    @State private var odometer: String

    init(vehicle: Vehicle, entry: ExpenseEntry?) {
        isNew = entry == nil
        let e = entry ?? ExpenseEntry(vehicleID: vehicle.id, amount: 0)
        _entry = State(initialValue: e)
        _amount = State(initialValue: entry == nil ? "" : Format.input(e.amount))
        _odometer = State(initialValue: e.odometer.map(Format.input) ?? "")
    }

    private var result: ExpenseEntry? {
        guard let a = Format.parse(amount), a > 0 else { return nil }
        var e = entry
        e.amount = a
        if odometer.isEmpty { e.odometer = nil } else {
            guard let o = Format.parse(odometer) else { return nil }
            e.odometer = o
        }
        return e
    }
    private var warning: String? {
        guard let o = Format.parse(odometer) else { return nil }
        let others = store.records(for: entry.vehicleID).filter { $0.id != entry.id }
        return Stats.odometerWarning(o, date: entry.date, others: others)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("類別", selection: $entry.category) {
                        ForEach(ExpenseCategory.allCases) { Text($0.label).tag($0) }
                    }
                    NumberRow(title: "金額", unit: "元", text: $amount)
                    DatePicker("日期", selection: $entry.date)
                    NumberRow(title: "里程（選填）", unit: "km", text: $odometer)
                } footer: {
                    if let warning {
                        Label(warning, systemImage: "exclamationmark.triangle.fill").foregroundColor(.orange)
                    }
                }
                Section { TextField("備註", text: $entry.note, axis: .vertical) }
            }
            .navigationTitle(isNew ? "新增支出" : "編輯支出")
            .inlineTitle()
            .toolbar {
                FormButtons(canSave: result != nil, cancel: { dismiss() }) {
                    if let result { store.save(result) }
                    dismiss()
                }
            }
        }
    }
}

struct VehicleForm: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    private let isNew: Bool
    @State private var vehicle: Vehicle
    @State private var odometer: String

    init(vehicle: Vehicle?) {
        isNew = vehicle == nil
        _vehicle = State(initialValue: vehicle ?? Vehicle())
        _odometer = State(initialValue: vehicle.map { Format.input($0.initialOdometer) } ?? "")
    }

    private var result: Vehicle? {
        var v = vehicle
        v.name = v.name.trimmingCharacters(in: .whitespaces)
        guard !v.name.isEmpty, let o = odometer.isEmpty ? 0 : Format.parse(odometer) else { return nil }
        v.initialOdometer = o
        return v
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("名稱，例如：我的車", text: $vehicle.name)
                    TextField("車牌（選填）", text: $vehicle.plate)
                    Picker("常用油品", selection: $vehicle.grade) {
                        ForEach(FuelGrade.allCases) { Text($0.label).tag($0) }
                    }
                }
                Section {
                    NumberRow(title: "起始里程", unit: "km", text: $odometer)
                } footer: {
                    Text("開始記錄時儀表板上的里程，用來計算每公里成本。")
                }
            }
            .navigationTitle(isNew ? "新增車輛" : "編輯車輛")
            .inlineTitle()
            .toolbar {
                FormButtons(canSave: result != nil, cancel: { dismiss() }) {
                    if let result { store.save(result) }
                    dismiss()
                }
            }
        }
    }
}

struct ReminderForm: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    private let isNew: Bool
    @State private var reminder: Reminder
    @State private var useDate: Bool
    @State private var date: Date
    @State private var months: Int
    @State private var useKm: Bool
    @State private var km: String
    @State private var repeatKm: String

    init(vehicle: Vehicle, reminder: Reminder?) {
        isNew = reminder == nil
        let r = reminder ?? Reminder(vehicleID: vehicle.id)
        _reminder = State(initialValue: r)
        _useDate = State(initialValue: isNew || r.dueDate != nil)
        _date = State(initialValue: r.dueDate ?? Calendar.current.date(byAdding: .month, value: 6, to: Date()) ?? Date())
        _months = State(initialValue: r.repeatMonths ?? 0)
        _useKm = State(initialValue: r.dueOdometer != nil)
        _km = State(initialValue: r.dueOdometer.map(Format.input) ?? "")
        _repeatKm = State(initialValue: r.repeatKm.map(Format.input) ?? "")
    }

    private var result: Reminder? {
        var r = reminder
        r.title = r.title.trimmingCharacters(in: .whitespaces)
        guard !r.title.isEmpty, useDate || useKm else { return nil }
        r.dueDate = useDate ? date : nil
        r.repeatMonths = useDate && months > 0 ? months : nil
        r.dueOdometer = nil
        r.repeatKm = nil
        if useKm {
            guard let k = Format.parse(km), k > 0 else { return nil }
            r.dueOdometer = k
            if !repeatKm.isEmpty {
                guard let every = Format.parse(repeatKm) else { return nil }
                r.repeatKm = every > 0 ? every : nil
            }
        }
        r.isDone = false
        return r
    }

    var body: some View {
        NavigationStack {
            Form {
                Section { TextField("項目，例如：換機油", text: $reminder.title) }
                Section {
                    Toggle("依日期", isOn: $useDate)
                    if useDate {
                        DatePicker("到期日", selection: $date, displayedComponents: .date)
                        Picker("重複", selection: $months) {
                            Text("不重複").tag(0)
                            ForEach([1, 3, 6, 12, 24], id: \.self) { Text("每 \($0) 個月").tag($0) }
                        }
                    }
                }
                Section {
                    Toggle("依里程", isOn: $useKm)
                    if useKm {
                        NumberRow(title: "到期里程", unit: "km", text: $km)
                        NumberRow(title: "每隔（選填）", unit: "km", text: $repeatKm)
                    }
                } footer: {
                    Text("目前里程：\(Format.number(store.odometer(for: reminder.vehicleID))) km。兩種都設定時，先到者為準。")
                }
            }
            .navigationTitle(isNew ? "新增提醒" : "編輯提醒")
            .inlineTitle()
            .toolbar {
                FormButtons(canSave: result != nil, cancel: { dismiss() }) {
                    if let result { store.save(result) }
                    dismiss()
                }
            }
        }
    }
}
