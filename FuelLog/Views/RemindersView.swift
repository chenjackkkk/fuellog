import SwiftUI

struct RemindersView: View {
    @EnvironmentObject private var store: Store
    @State private var adding = false
    @State private var editing: Reminder?

    var body: some View {
        NavigationStack {
            Group {
                if let v = store.vehicle { content(v) } else {
                    EmptyState(icon: "bell.fill", title: "還沒有車輛", message: "先到「車輛」新增一台車。")
                }
            }
            .navigationTitle("提醒")
            .toolbar {
                ToolbarItemGroup(placement: .primaryAction) {
                    VehiclePicker()
                    if store.vehicle != nil {
                        Button { adding = true } label: { Label("新增提醒", systemImage: "plus.circle.fill") }
                    }
                }
            }
            .sheet(isPresented: $adding) {
                if let v = store.vehicle { ReminderForm(vehicle: v, reminder: nil) }
            }
            .sheet(item: $editing) { r in
                if let v = store.vehicle { ReminderForm(vehicle: v, reminder: r) }
            }
        }
    }

    @ViewBuilder private func content(_ v: Vehicle) -> some View {
        let odometer = store.odometer(for: v.id)
        let items = store.data.reminders.filter { $0.vehicleID == v.id }
            .sorted { order($0.status(odometer: odometer)) < order($1.status(odometer: odometer)) }
        if items.isEmpty {
            EmptyState(icon: "bell.fill", title: "還沒有提醒", message: "可依日期或里程提醒保養、驗車和保險。")
        } else {
            List(items) { r in
                let status = r.status(odometer: odometer)
                HStack {
                    Button { editing = r } label: {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(r.title).strikethrough(r.isDone)
                            Text(detail(r, odometer)).font(.caption).foregroundColor(.secondary)
                            Text(label(status)).font(.caption.weight(.semibold)).foregroundColor(color(status))
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if !r.isDone {
                        Button("完成") { store.save(r.completed(odometer: odometer)) }
                            .buttonStyle(.bordered)
                    }
                }
                .swipeActions { Button("刪除", role: .destructive) { store.delete(r) } }
            }
        }
    }

    private func detail(_ r: Reminder, _ odometer: Double) -> String {
        var parts: [String] = []
        if let d = r.dueDate {
            parts.append(d.formatted(.dateTime.year().month().day().locale(Locale(identifier: "zh_TW"))))
        }
        if let k = r.dueOdometer {
            let left = k - odometer
            parts.append("\(Format.number(k)) km" + (r.isDone ? "" : left > 0 ? "（還有 \(Format.number(left)) km）" : "（已超過 \(Format.number(-left)) km）"))
        }
        return parts.joined(separator: " · ")
    }
    private func order(_ s: Reminder.Status) -> Int {
        switch s { case .overdue: return 0; case .soon: return 1; case .upcoming: return 2; case .done: return 3 }
    }
    private func label(_ s: Reminder.Status) -> String {
        switch s { case .overdue: return "已到期"; case .soon: return "即將到期"; case .upcoming: return "未到期"; case .done: return "已完成" }
    }
    private func color(_ s: Reminder.Status) -> Color {
        switch s { case .overdue: return .red; case .soon: return .orange; case .upcoming, .done: return .secondary }
    }
}
