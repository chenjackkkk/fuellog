import SwiftUI

extension View {
    // iOS 專用的修飾詞集中在這裡，其他檔案就能用 macOS SDK 做型別檢查
    @ViewBuilder func decimalKeyboard() -> some View {
        #if os(iOS)
        keyboardType(.decimalPad)
        #else
        self
        #endif
    }
    @ViewBuilder func inlineTitle() -> some View {
        #if os(iOS)
        navigationBarTitleDisplayMode(.inline)
        #else
        self
        #endif
    }
}

struct NumberRow: View {
    let title: String
    var unit = ""
    @Binding var text: String

    var body: some View {
        LabeledContent(title) {
            HStack(spacing: 4) {
                TextField("0", text: $text)
                    .multilineTextAlignment(.trailing)
                    .decimalKeyboard()
                    .accessibilityLabel(title)
                if !unit.isEmpty { Text(unit).foregroundColor(.secondary) }
            }
        }
    }
}

struct EmptyState: View {
    let icon: String
    let title: String
    let message: String

    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: icon).font(.largeTitle).foregroundColor(.accentColor)
            Text(title).font(.headline)
            Text(message).font(.subheadline).foregroundColor(.secondary).multilineTextAlignment(.center)
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
    }
}

/// 多台車時顯示的切換選單
struct VehiclePicker: View {
    @EnvironmentObject private var store: Store

    var body: some View {
        if store.data.vehicles.count > 1 {
            Picker("車輛", selection: $store.selectedID) {
                ForEach(store.data.vehicles) { Text($0.name).tag(Optional($0.id)) }
            }
            .pickerStyle(.menu)
        }
    }
}

struct FormButtons: ToolbarContent {
    let canSave: Bool
    let cancel: () -> Void
    let save: () -> Void

    var body: some ToolbarContent {
        ToolbarItem(placement: .cancellationAction) { Button("取消", action: cancel) }
        ToolbarItem(placement: .confirmationAction) { Button("儲存", action: save).disabled(!canSave) }
    }
}
