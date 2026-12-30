import Foundation

/// 엑셀 셀 값 하나.
enum Cell: Codable, Equatable, Sendable {
    case number(Double), text(String), bool(Bool)
    static let empty = Cell.text("")

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .empty }
        else if let b = try? c.decode(Bool.self) { self = .bool(b) }
        else if let n = try? c.decode(Double.self) { self = .number(n) }
        else { self = .text(try c.decode(String.self)) }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .number(let n): try c.encode(n)
        case .text(let s): try c.encode(s)
        case .bool(let b): try c.encode(b)
        }
    }
    var string: String {
        switch self {
        case .text(let s): return s.trimmingCharacters(in: .whitespacesAndNewlines)
        case .bool(let b): return b ? "TRUE" : "FALSE"
        case .number(let n):
            return n == n.rounded() && abs(n) < 1e15 ? String(Int64(n)) : String(n)
        }
    }
    var isEmpty: Bool { string.isEmpty }
}

typealias Grid = [[Cell]]

enum Field: String, CaseIterable, Identifiable, Sendable {
    case date, store, code, name, cat, ret, qty, normal, sale, type
    var id: String { rawValue }
    var title: String {
        switch self {
        case .date: return "판매일자"
        case .store: return "매장"
        case .code: return "품목코드"
        case .name: return "상품명"
        case .cat: return "분류"
        case .ret: return "환입수량"
        case .qty: return "판매수량"
        case .normal: return "정상가"
        case .sale: return "실판가"
        case .type: return "판매/환입 구분"
        }
    }
    var required: Bool { self == .date || self == .qty || self == .sale }
    /// 자동 인식에 쓰는 제목 단어. 앞에 있을수록 우선한다.
    var words: [String] {
        switch self {
        case .date: return ["판매일자", "판매일", "매출일", "주문일", "일자", "날짜", "date"]
        case .store: return ["매장명", "판매처명", "거래처명", "채널명", "매장", "판매처", "채널", "쇼핑몰", "거래처", "store", "channel"]
        case .code: return ["품목코드", "스타일코드", "상품코드", "제품코드", "품번", "styleno", "sku", "바코드", "코드", "code"]
        case .name: return ["스타일명", "상품명", "제품명", "품목명", "품명", "stylename", "product", "name"]
        case .cat: return ["카테고리", "복종", "품종", "대분류", "분류", "아이템", "category"]
        case .ret: return ["환입수량", "반품수량", "환입", "반품"]
        case .qty: return ["판매수량", "주문수량", "수량", "qty", "quantity"]
        case .normal: return ["정상가금액", "정상금액", "정상판매금액", "정상가", "정가", "소비자가", "택가", "tag"]
        case .sale: return ["실판가금액", "실판매금액", "실판금액", "실판매가", "실판가", "실매출", "결제금액", "판매금액", "매출금액", "매출액", "판매가", "매출", "sales", "amount"]
        case .type: return ["판매구분", "매출구분", "거래구분", "구분", "유형", "상태", "type"]
        }
    }
    /// 이 단어가 들어 있으면 해당 열이 아니다.
    var excluded: [String] {
        switch self {
        case .store: return ["코드", "code"]
        case .code: return ["매장", "거래처", "판매처", "채널", "store"]
        case .name: return ["매장", "거래처", "판매처", "코드"]
        case .cat: return ["코드"]
        case .ret: return ["금액", "일", "율", "률", "사유"]
        case .qty: return ["금액", "환입", "반품"]
        case .normal: return ["율", "률"]
        case .sale: return ["율", "률", "일", "정상"]
        default: return []
        }
    }
}

/// 어느 열이 무엇인지. 웹앱 백업 파일과 같은 구조라서 서로 불러올 수 있다.
struct ColumnMap: Codable, Equatable, Sendable {
    var head = 0
    var col: [String: Int] = [:]
    var unit: [String: Bool] = [:]
    subscript(_ f: Field) -> Int {
        get { col[f.rawValue] ?? -1 }
        set { col[f.rawValue] = newValue }
    }
    func has(_ f: Field) -> Bool { self[f] >= 0 }
    func isUnit(_ f: Field) -> Bool { unit[f.rawValue] ?? false }
}

enum SectionKind: String, CaseIterable, Identifiable, Sendable {
    case kpi, trend, store, best, cat
    var id: String { rawValue }
    var title: String {
        switch self {
        case .kpi: return "핵심 지표"
        case .trend: return "기간별 추이"
        case .store: return "매장별 실적"
        case .best: return "판매 베스트"
        case .cat: return "분류별 실적"
        }
    }
}

struct Layout: Codable, Equatable, Sendable {
    var order = SectionKind.allCases.map(\.rawValue)
    var off: [String] = []
    var kpi = ["q", "n", "disc", "rate"]
    var sections: [SectionKind] {
        let known = order.compactMap(SectionKind.init(rawValue:))
        return known + SectionKind.allCases.filter { !known.contains($0) }
    }
}

struct Dashboard: Codable, Identifiable, Sendable {
    var id: String
    var name: String
    var file: String
    var grid: Grid
    var d1904: Bool?
    var map: ColumnMap
    var layout: Layout
    /// 품목코드 → "data:image/jpeg;base64,…"
    var imgs: [String: String]
    var sample: Int?
    var isSample: Bool { sample != nil }
}

struct Backup: Codable { var app = "sales-dash"; var v = 1; var dash: Dashboard }

struct AppError: LocalizedError, Sendable {
    let message: String
    init(_ m: String) { message = m }
    var errorDescription: String? { message }
}
