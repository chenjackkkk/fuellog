import Foundation
import Combine

final class Store: ObservableObject {
    @Published private(set) var data = AppData()
    @Published var selectedID: UUID? {
        didSet { defaults.set(selectedID?.uuidString, forKey: "selectedVehicle") }
    }
    @Published var errorMessage: String?

    private let url: URL
    private let defaults: UserDefaults

    static var defaultURL: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("FuelLog/data.json")
    }

    init(url: URL = Store.defaultURL, defaults: UserDefaults = .standard) {
        self.url = url
        self.defaults = defaults
        load()
        let saved = defaults.string(forKey: "selectedVehicle").flatMap(UUID.init(uuidString:))
        selectedID = data.vehicles.first { $0.id == saved }?.id ?? data.vehicles.first?.id
    }

    // MARK: 查詢

    var vehicle: Vehicle? { data.vehicles.first { $0.id == selectedID } }

    func fuels(for id: UUID) -> [FuelEntry] { data.fuels.filter { $0.vehicleID == id } }

    func records(for id: UUID) -> [LogRecord] {
        (fuels(for: id).map(LogRecord.fuel)
            + data.expenses.filter { $0.vehicleID == id }.map(LogRecord.expense))
            .sorted { $0.date > $1.date }
    }

    func odometer(for id: UUID) -> Double {
        let initial = data.vehicles.first { $0.id == id }?.initialOdometer ?? 0
        return max(initial, records(for: id).compactMap(\.odometer).max() ?? 0)
    }

    // MARK: 變更

    func save(_ v: Vehicle) {
        Self.upsert(v, in: &data.vehicles)
        if vehicle == nil { selectedID = v.id }
        persist()
    }
    func save(_ f: FuelEntry) { Self.upsert(f, in: &data.fuels); persist() }
    func save(_ e: ExpenseEntry) { Self.upsert(e, in: &data.expenses); persist() }
    func save(_ r: Reminder) { Self.upsert(r, in: &data.reminders); persist() }

    func delete(_ record: LogRecord) {
        data.fuels.removeAll { $0.id == record.id }
        data.expenses.removeAll { $0.id == record.id }
        persist()
    }
    func delete(_ r: Reminder) { data.reminders.removeAll { $0.id == r.id }; persist() }

    func delete(_ v: Vehicle) {
        data.vehicles.removeAll { $0.id == v.id }
        data.fuels.removeAll { $0.vehicleID == v.id }
        data.expenses.removeAll { $0.vehicleID == v.id }
        data.reminders.removeAll { $0.vehicleID == v.id }
        if selectedID == v.id { selectedID = data.vehicles.first?.id }
        persist()
    }

    func replaceAll(with new: AppData) {
        data = new
        selectedID = new.vehicles.first?.id
        persist()
    }

    private static func upsert<T: Identifiable>(_ item: T, in list: inout [T]) {
        if let i = list.firstIndex(where: { $0.id == item.id }) { list[i] = item } else { list.append(item) }
    }

    // MARK: 檔案

    static func encode(_ data: AppData) throws -> Data {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try e.encode(data)
    }
    static func decode(_ raw: Data) throws -> AppData {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return try d.decode(AppData.self, from: raw)
    }

    private func load() {
        guard FileManager.default.fileExists(atPath: url.path) else { return }
        do {
            data = try Self.decode(Data(contentsOf: url))
        } catch {
            // 保留讀不出來的原檔，避免下次儲存時被覆蓋
            let backup = url.deletingLastPathComponent()
                .appendingPathComponent("data-unreadable-\(Int(Date().timeIntervalSince1970)).json")
            try? FileManager.default.moveItem(at: url, to: backup)
            errorMessage = "無法讀取資料，原檔已保留為 \(backup.lastPathComponent)。"
        }
    }

    private func persist() {
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Self.encode(data).write(to: url, options: .atomic)
        } catch {
            errorMessage = "儲存失敗：\(error.localizedDescription)"
        }
    }

    // MARK: 匯出

    func csv() -> String {
        let names = Dictionary(data.vehicles.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
        let day = DateFormatter()
        day.locale = Locale(identifier: "en_US_POSIX")
        day.dateFormat = "yyyy-MM-dd HH:mm"
        var rows = [["車輛", "日期", "類型", "里程", "公升", "單價", "金額", "油品", "加滿", "加油站", "備註"]]
        let all = (data.fuels.map(LogRecord.fuel) + data.expenses.map(LogRecord.expense)).sorted { $0.date < $1.date }
        for r in all {
            switch r {
            case .fuel(let f):
                rows.append([names[f.vehicleID] ?? "", day.string(from: f.date), "加油", Format.input(f.odometer),
                             Format.input(f.liters), Format.input(f.pricePerLiter), Format.input(f.total),
                             f.grade.label, f.isFull ? "是" : "否", f.station, f.note])
            case .expense(let e):
                rows.append([names[e.vehicleID] ?? "", day.string(from: e.date), e.category.label,
                             e.odometer.map(Format.input) ?? "", "", "", Format.input(e.amount), "", "", "", e.note])
            }
        }
        // BOM 讓 Excel 正確辨識中文
        return "\u{FEFF}" + rows.map { $0.map(Self.csvField).joined(separator: ",") }.joined(separator: "\r\n")
    }

    static func csvField(_ s: String) -> String {
        // 避免試算表把使用者文字當成公式
        let safe = s.first.map { "=+-@".contains($0) } == true ? "'" + s : s
        guard safe.contains(where: { $0 == "," || $0 == "\"" || $0.isNewline }) else { return safe }
        return "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"") + "\""
    }
}
