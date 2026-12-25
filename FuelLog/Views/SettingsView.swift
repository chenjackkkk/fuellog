import SwiftUI
import UniformTypeIdentifiers

/// 分享時才產生檔案內容
struct ExportFile: Transferable {
    let name: String
    let make: () throws -> Data

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .data) { file in
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(file.name)
            try file.make().write(to: url, options: .atomic)
            return SentTransferredFile(url)
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject private var store: Store
    @State private var adding = false
    @State private var editing: Vehicle?
    @State private var deleting: Vehicle?
    @State private var importing = false
    @State private var restoring: AppData?

    var body: some View {
        NavigationStack {
            List {
                Section("我的車輛") {
                    ForEach(store.data.vehicles) { v in
                        Button { editing = v } label: {
                            LabeledContent {
                                Text("\(Format.number(store.odometer(for: v.id))) km")
                            } label: {
                                Text(v.name)
                                if !v.plate.isEmpty { Text(v.plate) }
                            }
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .swipeActions { Button("刪除") { deleting = v }.tint(.red) }
                    }
                    Button { adding = true } label: { Label("新增車輛", systemImage: "plus") }
                }
                Section {
                    let snapshot = store.data
                    let csv = store.csv()
                    ShareLink(item: ExportFile(name: "油跡紀錄.csv") { Data(csv.utf8) },
                              preview: SharePreview("油跡紀錄.csv")) {
                        Label("匯出 CSV（Excel 可開啟）", systemImage: "tablecells")
                    }
                    ShareLink(item: ExportFile(name: "油跡備份.json") { try Store.encode(snapshot) },
                              preview: SharePreview("油跡備份.json")) {
                        Label("備份全部資料", systemImage: "square.and.arrow.up")
                    }
                    Button { importing = true } label: { Label("從備份還原", systemImage: "square.and.arrow.down") }
                } header: {
                    Text("資料")
                } footer: {
                    Text("資料只存在這支手機。刪除 App 會一併刪除資料，請定期備份。")
                }
            }
            .navigationTitle("車輛")
            .sheet(isPresented: $adding) { VehicleForm(vehicle: nil) }
            .sheet(item: $editing) { VehicleForm(vehicle: $0) }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json], onCompletion: readBackup)
            .alert("刪除「\(deleting?.name ?? "")」？", isPresented: isPresent($deleting), presenting: deleting) { v in
                Button("刪除車輛與所有紀錄", role: .destructive) { store.delete(v) }
                Button("取消", role: .cancel) {}
            } message: { _ in Text("這台車的加油、支出和提醒都會刪除，無法復原。") }
            .alert("用備份取代目前資料？", isPresented: isPresent($restoring), presenting: restoring) { new in
                Button("取代", role: .destructive) { store.replaceAll(with: new) }
                Button("取消", role: .cancel) {}
            } message: { new in
                Text("備份內有 \(new.vehicles.count) 台車、\(new.fuels.count) 筆加油、\(new.expenses.count) 筆支出。目前的資料會被取代，無法復原。")
            }
        }
    }

    private func isPresent<T>(_ value: Binding<T?>) -> Binding<Bool> {
        Binding(get: { value.wrappedValue != nil }, set: { if !$0 { value.wrappedValue = nil } })
    }

    private func readBackup(_ result: Result<URL, Error>) {
        do {
            let url = try result.get()
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            restoring = try Store.decode(Data(contentsOf: url))
        } catch {
            store.errorMessage = "無法讀取這個備份檔。"
        }
    }
}
