import SwiftUI
import Charts

struct StatsView: View {
    @EnvironmentObject private var store: Store
    @State private var months = 6

    var body: some View {
        NavigationStack {
            Group {
                if let v = store.vehicle, !store.records(for: v.id).isEmpty {
                    content(v)
                } else {
                    EmptyState(icon: "chart.bar.fill", title: "還沒有統計", message: "新增加油或支出紀錄後，這裡會顯示油耗和花費。")
                }
            }
            .navigationTitle("統計")
            .toolbar { ToolbarItem(placement: .primaryAction) { VehiclePicker() } }
        }
    }

    private func content(_ v: Vehicle) -> some View {
        let records = store.records(for: v.id)
        let segments = Stats.segments(store.fuels(for: v.id))
        let distance = Stats.distance(records, initial: v.initialOdometer)
        let total = records.reduce(0) { $0 + $1.amount }
        return List {
            Section("累計") {
                row("平均油耗", Stats.averageEconomy(segments).map { "\(Format.number($0, digits: 2)) km/L" })
                row("最近一次油耗", segments.last.map { "\(Format.number($0.kmPerLiter, digits: 2)) km/L" })
                row("每公里成本", distance > 0 ? Format.money(total / distance, digits: 2) : nil)
                row("行駛里程", "\(Format.number(distance)) km")
                row("總支出", Format.money(total))
            }
            Section("每月支出") {
                Picker("期間", selection: $months) {
                    Text("近 6 個月").tag(6)
                    Text("近 12 個月").tag(12)
                }
                .pickerStyle(.segmented)
                Chart(Stats.monthly(records, months: months)) { item in
                    BarMark(x: .value("月份", item.month, unit: .month), y: .value("金額", item.amount))
                        .foregroundStyle(by: .value("類型", item.kind))
                }
                .chartForegroundStyleScale(["加油": Color.accentColor, "其他支出": Color.orange])
                .chartXAxis {
                    AxisMarks(values: .stride(by: .month, count: months == 12 ? 2 : 1)) { _ in
                        AxisValueLabel(format: .dateTime.month(.defaultDigits), centered: true)
                    }
                }
                .frame(height: 220)
                .padding(.vertical, 8)
            }
            Section("油耗趨勢（km/L）") {
                if segments.count > 1 {
                    Chart(segments.suffix(20)) { s in
                        LineMark(x: .value("日期", s.date), y: .value("km/L", s.kmPerLiter))
                        PointMark(x: .value("日期", s.date), y: .value("km/L", s.kmPerLiter))
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .foregroundStyle(Color.accentColor)
                    .frame(height: 200)
                    .padding(.vertical, 8)
                } else {
                    Text("至少加滿三次後會顯示趨勢。").foregroundColor(.secondary)
                }
            }
        }
    }

    private func row(_ title: String, _ value: String?) -> some View {
        LabeledContent(title) { Text(value ?? "資料不足").monospacedDigit() }
    }
}
