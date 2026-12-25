import Foundation

/// 兩次加滿之間的一段行程
struct EconomySegment: Identifiable, Equatable {
    var id: UUID
    var date: Date
    var distance: Double
    var liters: Double
    var kmPerLiter: Double { distance / liters }
}

struct MonthlyCost: Identifiable, Equatable {
    var month: Date
    var kind: String
    var amount: Double
    var id: String { "\(month.timeIntervalSince1970)-\(kind)" }
}

enum Stats {
    /// 「加滿到加滿」：中途未加滿的油量會累計到下一次加滿才計算。
    static func segments(_ fuels: [FuelEntry]) -> [EconomySegment] {
        var result: [EconomySegment] = []
        var start: Double?
        var liters = 0.0
        for e in fuels.sorted(by: { ($0.odometer, $0.date) < ($1.odometer, $1.date) }) {
            if e.missedPrevious { start = nil; liters = 0 }
            if start != nil { liters += e.liters }
            guard e.isFull else { continue }
            if let s = start, e.odometer > s, liters > 0 {
                result.append(.init(id: e.id, date: e.date, distance: e.odometer - s, liters: liters))
            }
            start = e.odometer
            liters = 0
        }
        return result
    }

    static func averageEconomy(_ segments: [EconomySegment]) -> Double? {
        let liters = segments.reduce(0) { $0 + $1.liters }
        guard liters > 0 else { return nil }
        return segments.reduce(0) { $0 + $1.distance } / liters
    }

    static func distance(_ records: [LogRecord], initial: Double) -> Double {
        max(0, (records.compactMap(\.odometer).max() ?? initial) - initial)
    }

    static func monthly(_ records: [LogRecord], months: Int, now: Date = Date(),
                        calendar: Calendar = .current) -> [MonthlyCost] {
        guard let thisMonth = calendar.dateInterval(of: .month, for: now)?.start else { return [] }
        var result: [MonthlyCost] = []
        for offset in stride(from: months - 1, through: 0, by: -1) {
            guard let month = calendar.date(byAdding: .month, value: -offset, to: thisMonth) else { continue }
            var fuel = 0.0, other = 0.0
            for r in records where calendar.isDate(r.date, equalTo: month, toGranularity: .month) {
                if case .fuel = r { fuel += r.amount } else { other += r.amount }
            }
            result.append(.init(month: month, kind: "加油", amount: fuel))
            result.append(.init(month: month, kind: "其他支出", amount: other))
        }
        return result
    }

    /// 里程與前後日期的紀錄矛盾時回傳提示
    static func odometerWarning(_ value: Double, date: Date, others: [LogRecord]) -> String? {
        if let before = others.filter({ $0.date < date }).compactMap(\.odometer).max(), value < before {
            return "里程低於較早的紀錄（\(Format.number(before)) km），請確認。"
        }
        if let after = others.filter({ $0.date > date }).compactMap(\.odometer).min(), value > after {
            return "里程高於較晚的紀錄（\(Format.number(after)) km），請確認。"
        }
        return nil
    }
}

enum FuelField: Hashable, CaseIterable { case liters, price, total }

enum FuelCalculator {
    /// 由最近編輯的兩個欄位推算第三個。`recent` 由新到舊。
    static func derive(recent: [FuelField], liters: Double?, price: Double?, total: Double?) -> (FuelField, Double)? {
        guard recent.count >= 2,
              let target = FuelField.allCases.first(where: { !recent.prefix(2).contains($0) }) else { return nil }
        switch target {
        case .liters:
            guard let price, let total, price > 0 else { return nil }
            return (.liters, total / price)
        case .price:
            guard let liters, let total, liters > 0 else { return nil }
            return (.price, total / liters)
        case .total:
            guard let liters, let price else { return nil }
            return (.total, liters * price)
        }
    }
}

enum Format {
    static func number(_ v: Double, digits: Int = 0) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "zh_TW")
        f.numberStyle = .decimal
        f.minimumFractionDigits = digits
        f.maximumFractionDigits = digits
        return f.string(from: NSNumber(value: v)) ?? "\(v)"
    }
    static func money(_ v: Double, digits: Int = 0) -> String { "NT$ " + number(v, digits: digits) }

    /// 輸入欄位用：無千分位，最多兩位小數並去除尾端的 0
    static func input(_ v: Double) -> String {
        var s = String(format: "%.2f", v)
        while s.hasSuffix("0") { s.removeLast() }
        if s.hasSuffix(".") { s.removeLast() }
        return s
    }
    /// 只接受有限的非負數
    static func parse(_ s: String, decimalSeparator: String? = Locale.current.decimalSeparator) -> Double? {
        let t = s.trimmingCharacters(in: .whitespaces)
            .replacingOccurrences(of: ",", with: decimalSeparator == "," ? "." : "")
        guard let v = Double(t), v.isFinite, v >= 0 else { return nil }
        return v
    }
}
