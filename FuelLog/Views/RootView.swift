import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        TabView {
            LogView().tabItem { Label("紀錄", systemImage: "list.bullet.rectangle") }
            StatsView().tabItem { Label("統計", systemImage: "chart.bar.fill") }
            RemindersView().tabItem { Label("提醒", systemImage: "bell.fill") }
            SettingsView().tabItem { Label("車輛", systemImage: "car.fill") }
        }
        .alert("資料問題", isPresented: Binding(get: { store.errorMessage != nil },
                                             set: { if !$0 { store.errorMessage = nil } })) {
            Button("好", role: .cancel) {}
        } message: {
            Text(store.errorMessage ?? "")
        }
    }
}
