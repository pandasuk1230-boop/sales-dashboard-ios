import XCTest
@testable import SalesCore

final class CoreTests: XCTestCase {
    override class func setUp() {
        #if !canImport(Darwin)
        Zip.inflate = inflateForTests
        #endif
    }
    func fixture(_ n: String) throws -> Data { try Data(contentsOf: URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("Fixtures/" + n)) }

    func testDates() {
        let d = Day.from(2026, 9, 28)
        for s in ["2026-09-28", "2026.9.28", "20260928", "2026년 9월 28일", "26/09/28", "9/28/2026", "2026-09-28 13:20:11", "2026-09-28T00:00:00", "46293"] { XCTAssertEqual(Day.parse(.text(s)), d, s) }
        XCTAssertEqual(Day.parse(.number(46293.6)), d)
        for s in ["합계", "", "123", "2026-13-01", "010-1234-5678", "3"] { XCTAssertNil(Day.parse(.text(s)), s) }
        XCTAssertTrue(Day.isoWeek(monday: d) == (2026, 40))
        XCTAssertTrue(Day.isoWeek(monday: Day.from(2026, 12, 28)) == (2026, 53))
        for x in stride(from: -20000, to: 60000, by: 37) { let p = Day.parts(x); XCTAssertEqual(Day.from(p.y, p.m, p.d), x) }
    }

    /// 기대값은 엑셀을 만든 파이썬 스크립트가 따로 더한 값이다.
    func testWorkbook() throws {
        let b = try Reader.open(fixture("sales.xlsx"), name: "sales.xlsx")
        let s = try XCTUnwrap(b.sheets.first { $0.name == "판매리스트" })
        let head = Engine.findHead(s.grid).row
        XCTAssertEqual(head, 2)
        let m = Engine.guess(s.grid, head: head)
        XCTAssertEqual([m[.date], m[.store], m[.code], m[.name], m[.qty], m[.normal], m[.sale], m[.cat]], [1, 3, 5, 6, 8, 9, 10, -1])
        XCTAssertTrue(m.isUnit(.normal)); XCTAssertFalse(m.isUnit(.sale))
        let r = Engine.build(s.grid, m), t = Agg(r.rows)
        XCTAssertEqual(r.rows.count, 1800); XCTAssertEqual(r.skipped, 1)
        XCTAssertEqual([t.s, t.r, t.n], [1794, 186, 137_802_000]); XCTAssertEqual(t.a, 133_261_200, accuracy: 0.01)
        let p = Engine.periods(r.rows, .week), i = try XCTUnwrap(p.firstIndex { $0.short == "40주" })
        XCTAssertEqual(p[i].title, "40주차 (9.28–10.4)")
        let w = Agg(Engine.slice(r.rows, p, i, cumulative: false))
        XCTAssertEqual([w.s, w.r, w.n], [53, 4, 4_041_000]); XCTAssertEqual(w.a, 3_900_600, accuracy: 0.01)
        XCTAssertEqual(Engine.series(r.rows, p)[i].a, w.a)
        XCTAssertEqual(Engine.series(r.rows, p).reduce(0) { $0 + $1.a }, t.a, accuracy: 0.01)
        XCTAssertEqual(Agg(Engine.slice(r.rows, p, p.count - 1, cumulative: true)).a, t.a, accuracy: 0.01)
        XCTAssertEqual(Engine.periods(r.rows, .month).map(\.short), ["4월", "5월", "6월", "7월", "8월", "9월", "10월"])
        let links = Reader.pictureLinks(b, ids: Set(r.rows.map(\.id)))
        XCTAssertFalse(links.isEmpty)
        for (id, path) in links {
            XCTAssertTrue(s.pics.contains { $0.path == path && s.grid[$0.row][5].string == id })
            XCTAssertEqual(b.zip?.read(path)?.prefix(4).map { $0 }, [0x89, 0x50, 0x4e, 0x47])
        }
    }
    func testPictureInsideCell() throws {
        let b = try Reader.open(fixture("incell.xlsx"), name: "x.xlsx"), g = b.sheets[0].grid
        XCTAssertEqual(Reader.pictureLinks(b, ids: ["AB-1"]), ["AB-1": "xl/media/image1.png"])
        let r = Engine.build(g, Engine.guess(g, head: 0)).rows
        XCTAssertEqual(r.count, 1); XCTAssertEqual(r[0].a, 50000); XCTAssertEqual(r[0].s, 2)
    }
    func testKoreanCSV() throws {
        #if canImport(Darwin)
        XCTAssertEqual(Reader.decode(try fixture("cp949.csv")), Reader.decode(try fixture("utf8.csv")))
        #endif
        let g = try Reader.open(fixture("utf8.csv"), name: "k.csv").sheets[0].grid
        let t = Agg(Engine.build(g, Engine.guess(g, head: Engine.findHead(g).row)).rows)
        XCTAssertEqual([t.s, t.r, t.n], [292, 41, 21_209_000]); XCTAssertEqual(t.a, 20_621_200, accuracy: 0.01)
    }
    func testCSVQuotes() {
        XCTAssertEqual(Reader.csv("a,\"b,\"\"c\"\"\"\r\n1,\"x\ny\"\r\n"), [[.text("a"), .text("b,\"c\"")], [.text("1"), .text("x\ny")]])
    }
    func testHTMLTable() throws {
        let h = "<html><table><thead><tr><th>판매일</th><th>품번</th><th>수량</th><th>판매금액</th></tr></thead><tr><td class='x'>2026-09-28</td><td>A&amp;B</td><td>1</td><td>1,000</td></tr></table></html>"
        XCTAssertEqual(try Reader.open(Data(h.utf8), name: "a.xls").sheets[0].grid[1].map(\.string), ["2026-09-28", "A&B", "1", "1,000"])
    }
    func testErrors() {
        XCTAssertThrowsError(try Reader.open(Data([0xd0, 0xcf, 0x11, 0xe0]), name: "a.xls"))
        XCTAssertThrowsError(try Reader.open(Data("PK깨진 파일".utf8), name: "a.xlsx"))
        XCTAssertThrowsError(try Reader.open(Data(), name: "a.csv"))
    }
    func testWebBackup() throws {
        let b = try JSONDecoder().decode(Backup.self, from: fixture("web-backup.json"))
        XCTAssertEqual(b.dash.name, "판매리스트 2026"); XCTAssertFalse(b.dash.imgs.isEmpty)
        let t = Agg(Engine.build(b.dash.grid, b.dash.map).rows)
        XCTAssertEqual(t.s, 1794); XCTAssertEqual(t.a, 133_261_200, accuracy: 0.01)
        let again = try JSONDecoder().decode(Backup.self, from: JSONEncoder().encode(b))
        XCTAssertEqual(again.dash.grid, b.dash.grid); XCTAssertEqual(again.dash.layout, b.dash.layout)
    }
    func testReturnStyles() {
        func one(_ head: [String], _ row: [Cell]) -> Rec { let g: Grid = [head.map { .text($0) }, row]; return Engine.build(g, Engine.guess(g, head: 0)).rows[0] }
        let d = Cell.text("2026-09-28")
        let a = one(["판매일자", "품번", "구분", "수량", "실판가금액"], [d, .text("A"), .text("반품"), .number(2), .number(100)])
        XCTAssertEqual([a.s, a.r, a.a], [0, 2, -100])
        let b = one(["판매일자", "품번", "수량", "실판가"], [d, .text("A"), .number(-2), .number(100)])
        XCTAssertEqual([b.s, b.r, b.a], [0, 2, -200])
        let c = one(["판매일자", "품번", "판매수량", "환입수량", "실판가금액"], [d, .text("A"), .number(5), .number(1), .number(400)])
        XCTAssertEqual([c.s, c.r, c.a], [5, 1, 400])
    }
    /// 가상의 숫자로 계산식과 표시 형식을 확인한다.
    func testFormulas() {
        var g = Agg(); g.s = 80; g.r = 20; g.n = 5_000_000; g.a = 4_850_000
        XCTAssertEqual(Fmt.int(g.q), "60"); XCTAssertEqual(Fmt.pct(g.disc), "3.0%"); XCTAssertEqual(Fmt.pct(g.rate), "25.0%")
        XCTAssertEqual(Fmt.won(g.n), "500만"); XCTAssertEqual(Fmt.won(g.a), "485만")
        XCTAssertEqual(Change.ratio(-50_000, 100_000, hadPrevious: true).text, "▼ 150.0%")
        XCTAssertEqual(Change.ratio(5, 0, hadPrevious: true), .new); XCTAssertEqual(Change.ratio(5, 0, hadPrevious: false), .none)
        XCTAssertEqual(Fmt.won(133_261_200), "1.33억"); XCTAssertEqual(Fmt.int(-1234567), "-1,234,567")
        XCTAssertTrue(Export.csv([GroupRow(id: "1", name: "=1+1", code: "a\"b")]).contains("\"a\"\"b\",\"'=1+1\""))
    }
    func testSample() {
        let d = Sample.dashboard(), r = Engine.build(d.grid, d.map)
        XCTAssertGreaterThan(r.rows.count, 700); XCTAssertEqual(r.skipped, 0); XCTAssertTrue(d.map.has(.type)); XCTAssertGreaterThan(Agg(r.rows).r, 0)
    }
}
