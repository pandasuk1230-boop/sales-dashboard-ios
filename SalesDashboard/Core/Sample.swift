import Foundation

/// 처음 실행했을 때 보여주는 예시 데이터. 실제 매장이나 상품이 아니다.
enum Sample {
    static let products: [(code: String, cat: String, name: String, price: Double, color: UInt32)] = [
        ("TS26-101", "상의", "풋볼 긴팔 티", 89000, 0x24408A), ("TS26-102", "상의", "박스 로고 티", 59000, 0x7D8A86),
        ("TS26-103", "상의", "페인트 로고 긴팔 티", 99000, 0xD79AA5), ("TS26-104", "상의", "아치 로고 티", 59000, 0xC33D35),
        ("PT26-105", "하의", "루즈핏 데님 팬츠", 189000, 0x3B5470), ("KN26-106", "니트", "램스울 카디건", 109000, 0xA9A384),
        ("CP26-107", "모자", "로고 캡", 59000, 0x5A7EA8), ("PT26-108", "하의", "카고 팬츠", 169000, 0x75704F),
        ("KN26-109", "니트", "케이블 니트 베스트", 129000, 0x8D4A3C), ("TS26-110", "상의", "스트라이프 피케", 79000, 0x2F7A63),
        ("CP26-111", "모자", "울 비니", 45000, 0x5B636A), ("TS26-112", "상의", "워시드 후디", 139000, 0x9A9EA1),
    ]
    static func dashboard() -> Dashboard {
        var z: UInt64 = 7
        func rnd() -> Double { z = z * 16807 % 2_147_483_647; return Double(z) / 2_147_483_647 }
        let stores: [(String, Double)] = [("온라인몰 A", 0.48), ("온라인몰 B", 0.7), ("편집숍 C", 0.85), ("성수점", 0.94), ("한남점", 1)]
        var g: Grid = [["판매일자", "매장명", "품목코드", "스타일명", "카테고리", "판매구분", "수량", "정상가금액", "실판가금액"].map { .text($0) }]
        let from = Day.from(2026, 4, 10), to = Day.from(2026, 10, 20)
        for d in from...to {
            let wave = sin(Double(d - from) / 26), weekend = Day.weekday(d) > 4 ? 3.0 : 0
            let n = Int((4 + 4 * wave * wave + weekend) * (0.5 + rnd()))
            for _ in 0..<n {
                let k = (Int(Double(products.count) * pow(rnd(), 1.5)) + (d - from) / 50) % products.count, p = products[k]
                let u = rnd(), store = stores.first { u < $0.1 }?.0 ?? stores[0].0
                let q = rnd() < 0.12 ? 2.0 : 1, off = [0, 0, 0, 0.05, 0.1, 0.15][Int(rnd() * 6)]
                func line(_ day: Int, _ type: String) {
                    g.append([.text(Day.full(day)), .text(store), .text(p.code), .text(p.name), .text(p.cat), .text(type), .number(q), .number(p.price * q), .number((p.price * q * (1 - off) / 100).rounded() * 100)])
                }
                line(d, "판매")
                if rnd() < 0.13 { let b = d + 3 + Int(rnd() * 8); if b <= to { line(b, "환입") } }
            }
        }
        return Dashboard(id: "sample", name: "예시 판매 실적", file: "예시 데이터", grid: g, d1904: false, map: Engine.guess(g, head: 0), layout: Layout(), imgs: [:], sample: 1)
    }
}
