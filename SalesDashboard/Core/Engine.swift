import Foundation

/// 날짜는 시간대 영향을 받지 않도록 모두 '1970-01-01 이후 일수'로 다룬다.
enum Day {
    static func from(_ y: Int, _ m: Int, _ d: Int) -> Int {
        let y = m <= 2 ? y - 1 : y, era = (y >= 0 ? y : y - 399) / 400, yoe = y - era * 400
        let doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1
        return era * 146097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719468
    }
    static func parts(_ day: Int) -> (y: Int, m: Int, d: Int) {
        let z = day + 719468, era = (z >= 0 ? z : z - 146096) / 146097, doe = z - era * 146097
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100), mp = (5 * doy + 2) / 153
        let m = mp + (mp < 10 ? 3 : -9)
        return (yoe + era * 400 + (m <= 2 ? 1 : 0), m, doy - (153 * mp + 2) / 5 + 1)
    }
    /// 월요일 = 0
    static func weekday(_ day: Int) -> Int { ((day + 3) % 7 + 7) % 7 }
    static func monday(_ day: Int) -> Int { day - weekday(day) }
    static func isoWeek(monday: Int) -> (y: Int, w: Int) {
        let y = parts(monday + 3).y
        return (y, (monday + 3 - from(y, 1, 1)) / 7 + 1)
    }
    static func short(_ d: Int) -> String { let p = parts(d); return "\(p.m).\(p.d)" }
    static func full(_ d: Int) -> String {
        let p = parts(d)
        return "\(p.y)." + (p.m < 10 ? "0" : "") + "\(p.m)." + (p.d < 10 ? "0" : "") + "\(p.d)"
    }
    private static func checked(_ y: Int, _ m: Int, _ d: Int) -> Int? {
        let y = y < 100 ? y + 2000 : y
        guard (1...12).contains(m), (1...31).contains(d), (1990...2100).contains(y) else { return nil }
        return from(y, m, d)
    }
    static func parse(_ cell: Cell, d1904: Bool = false) -> Int? {
        let s = cell.string
        if s.isEmpty { return nil }
        if s.allSatisfy({ $0.isASCII && ($0.isNumber || $0 == ".") }), let n = Double(s) {
            if s.count == 8, !s.contains("."), let k = Int(s) { return checked(k / 10000, k / 100 % 100, k % 100) }
            if n > 20000 && n < 80000 { return Int(n) - 25569 + (d1904 ? 1462 : 0) }
        }
        // 앞에서부터 숫자 묶음 세 개를 읽는다. (2026-04-10, 26.4.10, 2026년 4월 10일, 4/10/2026)
        var nums: [String] = [], cur = "", sep = ""
        for ch in s {
            if ch.isASCII && ch.isNumber { cur.append(ch); continue }
            if !cur.isEmpty {
                nums.append(cur); cur = ""
                if nums.count == 3 { break }
            }
            guard " .-/년월일".contains(ch) else { return nil }
            if ch != " " && sep.isEmpty { sep = String(ch) }
        }
        if !cur.isEmpty && nums.count < 3 { nums.append(cur) }
        guard nums.count == 3, !sep.isEmpty, nums.allSatisfy({ $0.count <= 4 }) else { return nil }
        let v = nums.compactMap { Int($0) }
        if sep == "/" && nums[2].count == 4 { return checked(v[2], v[0], v[1]) }
        guard nums[0].count == 4 || nums[0].count == 2 else { return nil }
        return checked(v[0], v[1], v[2])
    }
}

/// 판매 기록 한 줄. s 판매, r 환입, n 정상가금액(순), a 실판가금액(순)
struct Rec: Sendable {
    var d: Int, store: String, id: String, code: String, name: String, cat: String
    var s: Double, r: Double, n: Double, a: Double
}

struct Agg: Sendable {
    var s = 0.0, r = 0.0, n = 0.0, a = 0.0, count = 0
    mutating func add(_ x: Rec) { s += x.s; r += x.r; n += x.n; a += x.a; count += 1 }
    init() {}
    init<S: Sequence>(_ rows: S) where S.Element == Rec { for x in rows { add(x) } }
    var q: Double { s - r }
    var disc: Double? { n == 0 ? nil : 1 - a / n }
    var rate: Double? { s == 0 ? nil : r / s }
    var avg: Double? { q > 0 ? a / q : nil }
}

struct GroupRow: Identifiable, Sendable {
    let id: String
    var name: String, code: String
    var agg = Agg()
    var rank = 0
}

struct Period: Identifiable, Equatable, Sendable {
    let a: Int, b: Int, year: Int
    let short: String
    var title: String
    var id: Int { a }
    /// 차트 가로축에 쓰는 고유 키
    var key: String { String(a) }
}

enum PeriodUnit: String, CaseIterable, Sendable { case week = "w", month = "m" }
enum SortKey: String, CaseIterable, Sendable {
    case q, a, r
    var title: String { self == .q ? "판매수량순" : self == .a ? "실판가순" : "환입 많은 순" }
    func value(_ g: Agg) -> Double { self == .q ? g.q : self == .a ? g.a : g.r }
}

enum Engine {
    static let returnWords = ["환입", "반품", "취소", "환불", "회수", "return", "refund"]
    static func isReturn(_ s: String) -> Bool { let l = s.lowercased(); return returnWords.contains { l.contains($0) } }

    static func normalize(_ s: String) -> String {
        String(s.lowercased().filter { !$0.isWhitespace && !"_()[]/·.-".contains($0) })
    }
    static func number(_ c: Cell) -> Double {
        if case .number(let n) = c { return n }
        let s = c.string
        if s.isEmpty { return 0 }
        let neg = "-−△▲".contains(s.first!) || (s.hasPrefix("(") && s.hasSuffix(")"))
        let n = Double(s.filter { $0.isASCII && ($0.isNumber || $0 == ".") }) ?? 0
        return neg ? -n : n
    }

    static func findHead(_ grid: Grid) -> (row: Int, score: Int) {
        var best = (row: 0, score: -1)
        for (i, row) in grid.prefix(30).enumerated() {
            let h = row.map { normalize($0.string) }.filter { !$0.isEmpty && $0.count < 20 }
            let score = Field.allCases.filter { f in h.contains { c in f.words.contains { c.contains($0) } } }.count
            if score > best.score { best = (i, score) }
        }
        return best
    }

    static func guess(_ grid: Grid, head: Int) -> ColumnMap {
        guard grid.indices.contains(head) else { return ColumnMap() }
        let h = grid[head].map { normalize($0.string) }
        let body = grid.dropFirst(head + 1).prefix(400)
        var map = ColumnMap(head: head), used = Set<Int>()
        for f in Field.allCases {
            map[f] = -1
            search: for exact in [true, false] {
                for w in f.words {
                    let hit = h.indices.first { i in
                        !h[i].isEmpty && !used.contains(i) && (exact ? h[i] == w : h[i].contains(w)) && !f.excluded.contains { h[i].contains($0) }
                    }
                    guard let i = hit else { continue }
                    if f == .type && !body.contains(where: { i < $0.count && isReturn($0[i].string) }) { continue }
                    map[f] = i; used.insert(i)
                    break search
                }
            }
        }
        // 제목에 '금액' 같은 말이 없으면 1개 가격으로 추정한다. 사용자가 화면에서 바꿀 수 있다.
        let totals = ["금액", "매출", "액", "amount", "sales", "합계", "총"]
        for f in [Field.normal, .sale] { map.unit[f.rawValue] = map.has(f) && !totals.contains { h[map[f]].contains($0) } }
        return map
    }
    static func signature(_ grid: Grid, _ map: ColumnMap) -> String {
        grid.indices.contains(map.head) ? grid[map.head].map { normalize($0.string) }.joined(separator: "|") : ""
    }

    static func build(_ grid: Grid, _ map: ColumnMap, d1904: Bool = false) -> (rows: [Rec], skipped: Int) {
        var out: [Rec] = [], skipped = 0
        for row in grid.dropFirst(map.head + 1) {
            if row.allSatisfy(\.isEmpty) { continue }
            func cell(_ f: Field) -> Cell { let i = map[f]; return i >= 0 && i < row.count ? row[i] : .empty }
            guard let d = Day.parse(cell(.date), d1904: d1904) else { skipped += 1; continue }
            let q = number(cell(.qty))
            var n = number(cell(.normal)), a = number(cell(.sale)), s: Double, r: Double
            if map.has(.ret) {
                s = q; r = abs(number(cell(.ret)))
                if map.isUnit(.normal) { n *= s - r }
                if map.isUnit(.sale) { a *= s - r }
            } else {
                let back = q < 0 || isReturn(cell(.type).string)
                if map.isUnit(.normal) { n = abs(n) * abs(q) }
                if map.isUnit(.sale) { a = abs(a) * abs(q) }
                s = back ? 0 : q; r = back ? abs(q) : 0
                if back { n = -abs(n); a = -abs(a) }
            }
            if s == 0 && r == 0 && n == 0 && a == 0 { skipped += 1; continue }
            let code = cell(.code).string, name = cell(.name).string
            func or(_ s: String, _ alt: String) -> String { s.isEmpty ? alt : s }
            out.append(Rec(d: d, store: or(cell(.store).string, "매장 미지정"), id: or(code, or(name, "상품 미지정")), code: code,
                           name: or(name, or(code, "상품 미지정")), cat: or(cell(.cat).string, "미분류"), s: s, r: r, n: n, a: a))
        }
        return (out, skipped)
    }

    static func periods(_ rows: [Rec], _ unit: PeriodUnit) -> [Period] {
        guard let lo = rows.map(\.d).min(), let hi = rows.map(\.d).max() else { return [] }
        var out: [Period] = []
        if unit == .week {
            for m in stride(from: Day.monday(lo), through: hi, by: 7) {
                let k = Day.isoWeek(monday: m)
                out.append(Period(a: m, b: m + 6, year: k.y, short: "\(k.w)주", title: "\(k.w)주차 (\(Day.short(m))–\(Day.short(m + 6)))"))
            }
            if out.first!.year != out.last!.year { for i in out.indices { out[i].title = "\(out[i].year)년 " + out[i].title } }
        } else {
            var (y, m, _) = Day.parts(lo)
            while Day.from(y, m, 1) <= hi {
                let next = m == 12 ? Day.from(y + 1, 1, 1) : Day.from(y, m + 1, 1)
                out.append(Period(a: Day.from(y, m, 1), b: next - 1, year: y, short: "\(m)월", title: "\(y)년 \(m)월"))
                m += 1
                if m > 12 { m = 1; y += 1 }
            }
        }
        return out
    }
    static func slice(_ rows: [Rec], _ periods: [Period], _ i: Int, cumulative: Bool) -> [Rec] {
        guard periods.indices.contains(i) else { return [] }
        let p = periods[i]
        return rows.filter { $0.d <= p.b && (cumulative || $0.d >= p.a) }
    }
    static func series(_ rows: [Rec], _ periods: [Period]) -> [Agg] {
        var out = periods.map { _ in Agg() }
        for r in rows {
            var lo = 0, hi = periods.count - 1
            while lo < hi { let mid = (lo + hi) / 2; if r.d <= periods[mid].b { hi = mid } else { lo = mid + 1 } }
            if lo < out.count { out[lo].add(r) }
        }
        return out
    }
    static func ranked(_ rows: [Rec], by key: SortKey, _ group: (Rec) -> String) -> [GroupRow] {
        var m: [String: GroupRow] = [:]
        for r in rows { let k = group(r); m[k, default: GroupRow(id: k, name: r.name, code: r.code)].agg.add(r) }
        var l = m.values.sorted { x, y in
            let p = key.value(x.agg), q = key.value(y.agg)
            if p != q { return p > q }
            return x.agg.a != y.agg.a ? x.agg.a > y.agg.a : x.id < y.id
        }
        for i in l.indices { l[i].rank = i + 1 }
        return l
    }
}

/// 이전 기간과 견준 결과.
enum Change: Equatable, Sendable {
    case none, new, flat
    case ratio(Double)
    case points(Double)

    static func ratio(_ c: Double, _ p: Double, hadPrevious: Bool) -> Change {
        if !hadPrevious { return .none }
        if p == 0 { return c == 0 ? .none : .new }
        let x = (c - p) / abs(p)
        return abs(x) < 0.0005 ? .flat : .ratio(x)
    }
    static func points(_ c: Double?, _ p: Double?) -> Change {
        guard let c, let p else { return .none }
        return abs(c - p) < 0.0005 ? .flat : .points(c - p)
    }
    var value: Double? {
        switch self { case .ratio(let x), .points(let x): return x; default: return nil }
    }
    var text: String {
        switch self {
        case .none: return "비교 없음"
        case .new: return "신규"
        case .flat: return "변동 없음"
        case .ratio(let x): return (x > 0 ? "▲ " : "▼ ") + Fmt.fixed(abs(x) * 100, 1) + "%"
        case .points(let x): return (x > 0 ? "▲ " : "▼ ") + Fmt.fixed(abs(x) * 100, 1) + "%p"
        }
    }
}

enum Kpi: String, CaseIterable, Identifiable, Sendable {
    case q, n, disc, rate, avg, s, r
    var id: String { rawValue }
    var title: String {
        switch self {
        case .q: return "판매수량 (순)"
        case .n: return "정상가금액"
        case .disc: return "할인율"
        case .rate: return "환입율"
        case .avg: return "개당 평균 실판가"
        case .s: return "판매수량 (환입 전)"
        case .r: return "환입수량"
        }
    }
    var needsNormal: Bool { self == .n || self == .disc }
    /// 오를수록 나쁜 지표
    var lowerIsBetter: Bool { self == .disc || self == .rate || self == .r }
    func text(_ g: Agg) -> String {
        switch self {
        case .q: return Fmt.int(g.q) + "개"
        case .n: return Fmt.won(g.n) + "원"
        case .disc: return Fmt.pct(g.disc)
        case .rate: return Fmt.pct(g.rate)
        case .avg: return g.avg.map { Fmt.int($0) + "원" } ?? "–"
        case .s: return Fmt.int(g.s) + "개"
        case .r: return Fmt.int(g.r) + "개"
        }
    }
    func note(_ g: Agg) -> String? {
        self == .q ? "판매 \(Fmt.int(g.s)) · 환입 \(Fmt.int(g.r))" : self == .rate ? "환입 \(Fmt.int(g.r)) / 판매 \(Fmt.int(g.s))" : nil
    }
    func change(_ c: Agg, _ p: Agg) -> Change {
        let had = p.count > 0
        switch self {
        case .q: return .ratio(c.q, p.q, hadPrevious: had)
        case .n: return .ratio(c.n, p.n, hadPrevious: had)
        case .disc: return .points(c.disc, p.disc)
        case .rate: return .points(c.rate, p.rate)
        case .avg: return c.avg == nil || p.avg == nil ? .none : .ratio(c.avg!, p.avg!, hadPrevious: had)
        case .s: return .ratio(c.s, p.s, hadPrevious: had)
        case .r: return .ratio(c.r, p.r, hadPrevious: had)
        }
    }
}

enum Fmt {
    static func int(_ x: Double) -> String {
        let n = Int64(x.rounded()), s = String(n.magnitude)
        var out = ""
        for (i, c) in s.enumerated() { if i > 0 && (s.count - i) % 3 == 0 { out.append(",") }; out.append(c) }
        return (n < 0 ? "-" : "") + out
    }
    static func fixed(_ x: Double, _ digits: Int) -> String {
        let s = String(format: "%.\(digits)f", abs(x)), p = s.split(separator: ".")
        return (x < 0 && Double(s) != 0 ? "-" : "") + int(Double(p[0]) ?? 0) + (p.count > 1 ? "." + p[1] : "")
    }
    /// 682만, 1.33억
    static func won(_ x: Double) -> String {
        let a = abs(x)
        if a >= 1e8 { return fixed(x / 1e8, a >= 1e9 ? 1 : 2) + "억" }
        return a >= 1e4 ? int(x / 1e4) + "만" : int(x)
    }
    static func pct(_ x: Double?) -> String { x.map { fixed($0 * 100, 1) + "%" } ?? "–" }
}

enum Export {
    static func csv(_ rows: [GroupRow]) -> String {
        func q(_ s: String) -> String {
            // 엑셀에서 수식으로 실행되지 않게 막는다.
            let safe = s.first.map { "=+@\t".contains($0) } == true ? "'" + s : s
            return "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        func n(_ x: Double) -> String { Cell.number(x).string }
        let head = ["순위", "품목코드", "상품명", "순판매수량", "판매", "환입", "정상가금액", "실판가금액", "할인율", "환입율"]
        let body = rows.map { g in ["\(g.rank)", g.code, g.name, n(g.agg.q), n(g.agg.s), n(g.agg.r), n(g.agg.n), n(g.agg.a), Fmt.pct(g.agg.disc), Fmt.pct(g.agg.rate)] }
        return "\u{FEFF}" + ([head] + body).map { $0.map(q).joined(separator: ",") }.joined(separator: "\r\n")
    }
}
