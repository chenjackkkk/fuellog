import SwiftUI

private enum LogSheet: Identifiable {
    case fuel(FuelEntry?), expense(ExpenseEntry?), vehicle
    var id: String {
        switch self {
        case .fuel(let f): return "fuel-\(f?.id.uuidString ?? "new")"
        case .expense(let e): return "expense-\(e?.id.uuidString ?? "new")"
        case .vehicle: return "vehicle"
        }
    }
}

struct LogView: View {
    @EnvironmentObject private var store: Store
    @State private var sheet: LogSheet?

    var body: some View {
        NavigationStack {
            Group {
                if let v = store.vehicle {
                    content(v)
                } else {
                    VStack {
                        EmptyState(icon: "car.fill", title: "先新增一台車", message: "之後就能記錄加油、保養和其他支出。")
                        Button("新增車輛") { sheet = .vehicle }
                            .buttonStyle(.borderedProminent)
                            .padding(.bottom, 40)
                    }
                }
            }
            .navigationTitle(store.vehicle?.name ?? "油跡")
            .toolbar {
                ToolbarItemGroup(placement: .primaryAction) {
                    VehiclePicker()
                    if store.vehicle != nil {
                        Menu {
                            Button { sheet = .fuel(nil) } label: { Label("加油", systemImage: "fuelpump.fill") }
                            Button { sheet = .expense(nil) } label: { Label("其他支出", systemImage: "creditcard.fill") }
                        } label: {
                            Label("新增紀錄", systemImage: "plus.circle.fill")
                        }
                    }
                }
            }
            .sheet(item: $sheet) { item in
                switch item {
                case .fuel(let f): if let v = store.vehicle { FuelForm(vehicle: v, entry: f, store: store) }
                case .expense(let e): if let v = store.vehicle { ExpenseForm(vehicle: v, entry: e) }
                case .vehicle: VehicleForm(vehicle: nil)
                }
            }
        }
    }

    @ViewBuilder private func content(_ v: Vehicle) -> some View {
        let records = store.records(for: v.id)
        let economy = Dictionary(uniqueKeysWithValues:
            Stats.segments(store.fuels(for: v.id)).map { ($0.id, $0.kmPerLiter) })
        if records.isEmpty {
            EmptyState(icon: "fuelpump.fill", title: "還沒有紀錄",
                       message: "點右上角的 + 記錄第一次加油。\n加滿兩次後就會算出油耗。")
        } else {
            List {
                ForEach(months(records), id: \.month) { group in
                    Section {
                        ForEach(group.records) { r in
                            Button { edit(r) } label: { RecordRow(record: r, economy: economy[r.id]) }
                                .buttonStyle(.plain)
                                .swipeActions {
                                    Button("刪除", role: .destructive) { store.delete(r) }
                                }
                        }
                    } header: {
                        HStack {
                            Text(group.month, format: .dateTime.year().month())
                            Spacer()
                            Text(Format.money(group.records.reduce(0) { $0 + $1.amount }))
                        }
                    }
                }
            }
        }
    }

    private func edit(_ r: LogRecord) {
        switch r {
        case .fuel(let f): sheet = .fuel(f)
        case .expense(let e): sheet = .expense(e)
        }
    }

    private func months(_ records: [LogRecord]) -> [(month: Date, records: [LogRecord])] {
        Dictionary(grouping: records) { Calendar.current.dateInterval(of: .month, for: $0.date)?.start ?? $0.date }
            .map { (month: $0.key, records: $0.value) }
            .sorted { $0.month > $1.month }
    }
}

private struct RecordRow: View {
    let record: LogRecord
    let economy: Double?

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .foregroundColor(.white)
                .frame(width: 36, height: 36)
                .background(isFuel ? Color.accentColor : Color.orange, in: RoundedRectangle(cornerRadius: 9))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.body.weight(.medium))
                Text(detail).font(.caption).foregroundColor(.secondary)
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                Text(Format.money(record.amount)).font(.body.monospacedDigit())
                if let economy {
                    Text("\(Format.number(economy, digits: 1)) km/L")
                        .font(.caption.monospacedDigit()).foregroundColor(.accentColor)
                }
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private var isFuel: Bool { if case .fuel = record { return true } else { return false } }
    private var icon: String {
        switch record {
        case .fuel: return "fuelpump.fill"
        case .expense(let e): return e.category.icon
        }
    }
    private var title: String {
        switch record {
        case .fuel(let f): return f.station.isEmpty ? f.grade.label : f.station
        case .expense(let e): return e.category.label
        }
    }
    private var detail: String {
        var parts = [record.date.formatted(.dateTime.month().day().locale(Locale(identifier: "zh_TW")))]
        if case .fuel(let f) = record {
            parts.append("\(Format.number(f.liters, digits: 2)) L")
            if !f.isFull { parts.append("未加滿") }
        }
        if let o = record.odometer { parts.append("\(Format.number(o)) km") }
        if case .expense(let e) = record, !e.note.isEmpty { parts.append(e.note) }
        return parts.joined(separator: " · ")
    }
}
