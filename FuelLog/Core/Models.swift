import Foundation

enum FuelGrade: String, Codable, CaseIterable, Identifiable {
    case gas92, gas95, gas98, diesel, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .gas92: return "92 無鉛"
        case .gas95: return "95 無鉛"
        case .gas98: return "98 無鉛"
        case .diesel: return "超級柴油"
        case .other: return "其他"
        }
    }
}

enum ExpenseCategory: String, Codable, CaseIterable, Identifiable {
    case maintenance, repair, parking, toll, insurance, tax, wash, fine, other
    var id: String { rawValue }
    var label: String {
        switch self {
        case .maintenance: return "保養"
        case .repair: return "維修"
        case .parking: return "停車"
        case .toll: return "過路費"
        case .insurance: return "保險"
        case .tax: return "稅費"
        case .wash: return "洗車"
        case .fine: return "罰單"
        case .other: return "其他"
        }
    }
    var icon: String {
        switch self {
        case .maintenance: return "wrench.and.screwdriver.fill"
        case .repair: return "hammer.fill"
        case .parking: return "parkingsign.circle.fill"
        case .toll: return "road.lanes"
        case .insurance: return "shield.fill"
        case .tax: return "building.columns.fill"
        case .wash: return "drop.fill"
        case .fine: return "exclamationmark.triangle.fill"
        case .other: return "ellipsis.circle.fill"
        }
    }
}

struct Vehicle: Codable, Identifiable, Hashable {
    var id = UUID()
    var name = ""
    var plate = ""
    var grade: FuelGrade = .gas95
    /// 開始記錄時的里程
    var initialOdometer: Double = 0
}

struct FuelEntry: Codable, Identifiable, Hashable {
    var id = UUID()
    var vehicleID: UUID
    var date = Date()
    var odometer: Double
    var liters: Double
    var pricePerLiter: Double
    var total: Double
    var grade: FuelGrade = .gas95
    var isFull = true
    /// 這次之前有加油沒記到，油耗需重新起算
    var missedPrevious = false
    var station = ""
    var note = ""
}

struct ExpenseEntry: Codable, Identifiable, Hashable {
    var id = UUID()
    var vehicleID: UUID
    var date = Date()
    var odometer: Double?
    var category: ExpenseCategory = .maintenance
    var amount: Double
    var note = ""
}

struct Reminder: Codable, Identifiable, Hashable {
    var id = UUID()
    var vehicleID: UUID
    var title = ""
    var dueDate: Date?
    var dueOdometer: Double?
    var repeatMonths: Int?
    var repeatKm: Double?
    var isDone = false

    enum Status { case overdue, soon, upcoming, done }

    func status(odometer: Double, now: Date = Date(), calendar: Calendar = .current) -> Status {
        if isDone { return .done }
        let today = calendar.startOfDay(for: now)
        let days = dueDate.map {
            calendar.dateComponents([.day], from: today, to: calendar.startOfDay(for: $0)).day ?? 0
        }
        let km = dueOdometer.map { $0 - odometer }
        if (days ?? 1) < 0 || (km ?? 1) <= 0 { return .overdue }
        if (days ?? .max) <= 14 || (km ?? .infinity) <= 500 { return .soon }
        return .upcoming
    }

    /// 有設定週期就排到下一次，否則標為完成
    func completed(odometer: Double, now: Date = Date(), calendar: Calendar = .current) -> Reminder {
        var next = self
        if repeatMonths == nil && repeatKm == nil {
            next.isDone = true
            return next
        }
        next.dueDate = repeatMonths.flatMap { calendar.date(byAdding: .month, value: $0, to: now) }
        next.dueOdometer = repeatKm.map { odometer + $0 }
        return next
    }
}

struct AppData: Codable, Equatable {
    var vehicles: [Vehicle] = []
    var fuels: [FuelEntry] = []
    var expenses: [ExpenseEntry] = []
    var reminders: [Reminder] = []
}

enum LogRecord: Identifiable {
    case fuel(FuelEntry)
    case expense(ExpenseEntry)
    var id: UUID {
        switch self {
        case .fuel(let f): return f.id
        case .expense(let e): return e.id
        }
    }
    var date: Date {
        switch self {
        case .fuel(let f): return f.date
        case .expense(let e): return e.date
        }
    }
    var amount: Double {
        switch self {
        case .fuel(let f): return f.total
        case .expense(let e): return e.amount
        }
    }
    var odometer: Double? {
        switch self {
        case .fuel(let f): return f.odometer
        case .expense(let e): return e.odometer
        }
    }
}
