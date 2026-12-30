import Foundation
#if canImport(FoundationXML)
import FoundationXML
#endif

struct Picture: Sendable { let row: Int; let path: String }
struct Sheet: Sendable { var name: String; var grid: Grid; var pics: [Picture] = [] }
struct Book: Sendable {
    var file = ""
    var sheets: [Sheet]
    var d1904 = false
    var zip: Zip?
}

/// 필요한 파일만 풀어 읽는 작은 ZIP 리더.
struct Zip: Sendable {
    struct Entry: Sendable { let method: Int, packed: Int, size: Int, offset: Int }
    let data: [UInt8]
    private(set) var entries: [String: Entry] = [:]
    /// Apple 기기에서는 시스템의 압축 해제를 쓴다. 리눅스 테스트에서만 바꿔 끼운다.
    nonisolated(unsafe) static var inflate: (Data, Int) -> Data? = { d, _ in
        #if canImport(Darwin)
        return try? (d as NSData).decompressed(using: .zlib) as Data
        #else
        return nil
        #endif
    }

    init?(_ d: Data) {
        data = [UInt8](d)
        guard data.count > 22 else { return nil }
        var e = data.count - 22
        let stop = max(0, data.count - 65_557)
        while e >= stop && !(data[e] == 0x50 && data[e + 1] == 0x4b && data[e + 2] == 5 && data[e + 3] == 6) { e -= 1 }
        guard e >= stop else { return nil }
        let count = u16(e + 10)
        var p = u32(e + 16)
        for _ in 0..<count {
            guard p + 46 <= data.count, u32(p) == 0x0201_4b50 else { break }
            let n = u16(p + 28), x = u16(p + 30), c = u16(p + 32)
            guard p + 46 + n <= data.count else { break }
            let name = String(decoding: data[(p + 46)..<(p + 46 + n)], as: UTF8.self)
            entries[name] = Entry(method: u16(p + 10), packed: u32(p + 20), size: u32(p + 24), offset: u32(p + 42))
            p += 46 + n + x + c
        }
    }
    private func u16(_ i: Int) -> Int { i + 1 < data.count ? Int(data[i]) | Int(data[i + 1]) << 8 : 0 }
    private func u32(_ i: Int) -> Int { u16(i) | u16(i + 2) << 16 }

    func read(_ path: String) -> Data? {
        // 비정상적으로 큰 파일(압축 폭탄)은 열지 않는다.
        guard let e = entries[path], e.size < 400_000_000, e.offset + 30 <= data.count else { return nil }
        let s = e.offset + 30 + u16(e.offset + 26) + u16(e.offset + 28)
        guard s + e.packed <= data.count else { return nil }
        let raw = Data(data[s..<(s + e.packed)])
        if e.method == 0 { return raw }
        return e.method == 8 ? Zip.inflate(raw, e.size) : nil
    }
}

private func local(_ s: String) -> String { s.contains(":") ? String(s.split(separator: ":").last ?? "") : s }

/// 작은 XML용 트리.
private final class Node {
    let name: String, attrs: [String: String]
    var kids: [Node] = [], text = ""
    init(_ n: String, _ a: [String: String]) { name = n; attrs = a }
    func all(_ n: String) -> [Node] { kids.flatMap { ($0.name == n ? [$0] : []) + $0.all(n) } }
    /// r:id, r:embed처럼 접두사가 붙은 속성
    func ref(_ n: String) -> String? { attrs.first { $0.key.hasSuffix(":" + n) }?.value }
}

private final class Sax: NSObject, XMLParserDelegate {
    var start: (String, [String: String]) -> Void = { _, _ in }
    var end: (String) -> Void = { _ in }
    var chars: (String) -> Void = { _ in }
    func parser(_ p: XMLParser, didStartElement e: String, namespaceURI: String?, qualifiedName: String?, attributes a: [String: String] = [:]) { start(local(e), a) }
    func parser(_ p: XMLParser, didEndElement e: String, namespaceURI: String?, qualifiedName: String?) { end(local(e)) }
    func parser(_ p: XMLParser, foundCharacters s: String) { chars(s) }
    func parser(_ p: XMLParser, foundCDATA d: Data) { chars(String(decoding: d, as: UTF8.self)) }
    func run(_ d: Data) { let p = XMLParser(data: d); p.delegate = self; _ = p.parse() }

    static func tree(_ d: Data?) -> Node? {
        guard let d else { return nil }
        let root = Node("", [:]), s = Sax()
        var stack = [root]
        s.start = { n, a in let k = Node(n, a); stack.last!.kids.append(k); stack.append(k) }
        s.end = { _ in if stack.count > 1 { stack.removeLast() } }
        s.chars = { stack.last!.text += $0 }
        s.run(d)
        return root
    }
}

enum Reader {
    static func open(_ data: Data, name: String) throws -> Book {
        var book: Book
        let b = [UInt8](data.prefix(4))
        if b.starts(with: [0x50, 0x4b]) { book = try xlsx(data) }
        else if b.starts(with: [0xd0, 0xcf]) {
            throw AppError("구형 엑셀(.xls)이거나 암호가 걸린 파일입니다. 엑셀에서 암호 없이 .xlsx로 다시 저장한 뒤 올려 주세요.")
        } else {
            let t = decode(data), lower = t.prefix(4000).lowercased()
            book = Book(sheets: [Sheet(name: "", grid: lower.contains("<table") || lower.contains("<html") ? html(t) : csv(t))])
        }
        book.file = name
        book.sheets = book.sheets.filter { $0.grid.count > 1 }
        if book.sheets.isEmpty { throw AppError("내용이 있는 시트를 찾지 못했습니다.") }
        return book
    }

    /// UTF-8이 아니면 한글 윈도우 인코딩(CP949)으로 읽는다.
    static func decode(_ d: Data) -> String {
        if let s = String(data: d, encoding: .utf8) { return s.hasPrefix("\u{FEFF}") ? String(s.dropFirst()) : s }
        #if canImport(Darwin)
        let korean = CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(CFStringEncodings.dosKorean.rawValue))
        if let s = String(data: d, encoding: String.Encoding(rawValue: korean)) { return s }
        #endif
        return String(decoding: d, as: UTF8.self)
    }

    static func csv(_ t: String) -> Grid {
        let first = t.prefix { $0 != "\n" && $0 != "\r\n" }
        let sep: Character = first.filter { $0 == "\t" }.count > first.filter { $0 == "," }.count ? "\t" : ","
        var grid: Grid = [], row: [Cell] = [], cur = "", quoted = false, prevQuote = false
        func flush() { row.append(.text(cur)); cur = "" }
        for ch in t {
            if quoted {
                if ch == "\"" { quoted = false; prevQuote = true } else { cur.append(ch) }
                continue
            }
            if ch == "\"" {
                if prevQuote { cur.append(ch) }
                quoted = true; prevQuote = false
                continue
            }
            prevQuote = false
            if ch == sep { flush() }
            else if ch == "\n" || ch == "\r\n" || ch == "\r" { flush(); grid.append(row); row = [] }
            else { cur.append(ch) }
        }
        if !cur.isEmpty || !row.isEmpty { flush(); grid.append(row) }
        return grid
    }

    /// 쇼핑몰·ERP가 .xls 이름으로 내려주는 HTML 표.
    static func html(_ t: String) -> Grid {
        func parts(_ s: String, _ tag: String) -> [String] {
            var out: [String] = [], from = s.startIndex
            while let a = s.range(of: "<\(tag)[ >\\r\\n\\t]", options: [.regularExpression, .caseInsensitive], range: from..<s.endIndex),
                  let g = s.range(of: ">", range: s.index(before: a.upperBound)..<s.endIndex) {
                let rest = g.upperBound..<s.endIndex
                let z = s.range(of: "</\(tag)\\s*>", options: [.regularExpression, .caseInsensitive], range: rest)
                out.append(String(s[g.upperBound..<(z?.lowerBound ?? s.endIndex)]))
                from = z?.upperBound ?? s.endIndex
            }
            return out
        }
        return parts(t, "tr").map { r in
            parts(r, "t[dh]").map { c in
                var x = c.replacingOccurrences(of: "<[^>]*>", with: "", options: .regularExpression)
                for (k, v) in [("&nbsp;", " "), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", "\""), ("&#39;", "'"), ("&amp;", "&")] { x = x.replacingOccurrences(of: k, with: v) }
                return .text(x.trimmingCharacters(in: .whitespacesAndNewlines))
            }
        }
    }

    // MARK: xlsx

    private static func resolve(_ from: String, _ to: String) -> String {
        if to.hasPrefix("/") { return String(to.dropFirst()) }
        var s = from.split(separator: "/").dropLast().map(String.init)
        for p in to.split(separator: "/") { if p == ".." { _ = s.popLast() } else if p != "." { s.append(String(p)) } }
        return s.joined(separator: "/")
    }
    private static func rels(_ zip: Zip, _ path: String) -> [String: (type: String, path: String)] {
        var p = path.split(separator: "/").map(String.init)
        let last = p.popLast() ?? ""
        let t = Sax.tree(zip.read((p + ["_rels", last + ".rels"]).joined(separator: "/")))
        var out: [String: (type: String, path: String)] = [:]
        for r in t?.all("Relationship") ?? [] where r.attrs["TargetMode"] != "External" {
            out[r.attrs["Id"] ?? ""] = (r.attrs["Type"] ?? "", resolve(path, r.attrs["Target"] ?? ""))
        }
        return out
    }
    private static func column(_ ref: String) -> Int {
        var n = 0
        for c in ref.utf8 { if c < 65 { break }; n = n * 26 + Int(c) - 64 }
        return n - 1
    }
    private static func shared(_ d: Data?) -> [String] {
        guard let d else { return [] }
        var out: [String] = [], cur = "", inText = false, phonetic = false
        let s = Sax()
        s.start = { n, _ in if n == "si" { cur = "" } else if n == "rPh" { phonetic = true } else if n == "t" { inText = !phonetic } }
        s.end = { n in if n == "si" { out.append(cur) } else if n == "rPh" { phonetic = false } else if n == "t" { inText = false } }
        s.chars = { if inText { cur += $0 } }
        s.run(d)
        return out
    }

    /// Excel 365의 '셀에 배치' 그림: 셀의 vm 번호 → 그림 파일
    private static func cellPictures(_ zip: Zip) -> (Int) -> String? {
        guard let meta = Sax.tree(zip.read("xl/metadata.xml")), let rv = Sax.tree(zip.read("xl/richData/rdrichvalue.xml")),
              let rr = Sax.tree(zip.read("xl/richData/richValueRel.xml")) else { return { _ in nil } }
        let vm = (meta.all("valueMetadata").first?.all("rc") ?? []).map { Int($0.attrs["v"] ?? "") ?? -1 }
        let fut = meta.all("rvb").map { Int($0.attrs["i"] ?? "") ?? -1 }
        let vals = rv.all("rv").map { Int($0.all("v").first?.text ?? "") ?? -1 }
        let ids = rr.all("rel").map { $0.ref("id") ?? "" }, map = rels(zip, "xl/richData/richValueRel.xml")
        func at<T>(_ a: [T], _ i: Int) -> T? { a.indices.contains(i) ? a[i] : nil }
        return { v in
            guard let a = at(vm, v - 1), let b = at(fut, a), let c = at(vals, b), let d = at(ids, c) else { return nil }
            return map[d]?.path
        }
    }

    static func xlsx(_ data: Data) throws -> Book {
        guard let zip = Zip(data), let wb = Sax.tree(zip.read("xl/workbook.xml")) else { throw AppError("엑셀 파일 구조를 읽을 수 없습니다.") }
        let wr = rels(zip, "xl/workbook.xml"), sst = shared(zip.read("xl/sharedStrings.xml")), pic = cellPictures(zip)
        let d1904 = ["1", "true"].contains(wb.all("workbookPr").first?.attrs["date1904"] ?? "")
        let sheets = wb.all("sheet").map { s -> Sheet in
            var out = Sheet(name: s.attrs["name"] ?? "", grid: [])
            guard let path = wr[s.ref("id") ?? ""]?.path, let d = zip.read(path) else { return out }
            var grid: Grid = [], pics: [Picture] = []
            var ri = -1, ci = -1, type = "", vm = 0, value = "", inValue = false, inCell = false
            let x = Sax()
            x.start = { n, a in
                switch n {
                case "row":
                    ri = a["r"].flatMap { Int($0) }.map { $0 - 1 } ?? ri + 1
                    ci = -1
                    if ri >= 0 && ri < 1_048_576 { while grid.count <= ri { grid.append([]) } }
                case "c":
                    ci = a["r"].map(column) ?? ci + 1
                    type = a["t"] ?? ""; vm = Int(a["vm"] ?? "") ?? 0; value = ""; inCell = true
                case "v": inValue = inCell; value = ""
                case "t": inValue = inCell && type == "inlineStr"
                default: break
                }
            }
            x.chars = { if inValue { value += $0 } }
            x.end = { n in
                if n == "v" || n == "t" { inValue = false }
                guard n == "c" else { return }
                inCell = false
                if vm > 0, let p = pic(vm) { pics.append(Picture(row: ri, path: p)); return }
                guard !value.isEmpty, grid.indices.contains(ri), ci >= 0, ci < 16_384 else { return }
                let cell: Cell
                switch type {
                case "s": let i = Int(value) ?? -1; cell = .text(sst.indices.contains(i) ? sst[i] : "")
                case "inlineStr", "str", "d": cell = .text(value)
                case "b": cell = .bool(value == "1")
                case "e": return
                default: cell = Double(value).map { .number($0) } ?? .text(value)
                }
                while grid[ri].count <= ci { grid[ri].append(.empty) }
                grid[ri][ci] = cell
            }
            x.run(d)
            for r in rels(zip, path).values where r.type.hasSuffix("/drawing") {
                guard let t = Sax.tree(zip.read(r.path)) else { continue }
                let dr = rels(zip, r.path)
                for an in t.all("twoCellAnchor") + t.all("oneCellAnchor") {
                    let rows = an.all("row").compactMap { Int($0.text.trimmingCharacters(in: .whitespacesAndNewlines)) }
                    // 그림이 행 경계에 걸쳐 있을 때를 위해 가운데 행을 쓴다.
                    guard let first = rows.first, let id = an.all("blip").first?.ref("embed"), let p = dr[id]?.path else { continue }
                    pics.append(Picture(row: rows.count > 1 ? (first + rows[1]) / 2 : first, path: p))
                }
            }
            out.grid = grid; out.pics = pics
            return out
        }
        return Book(sheets: sheets, d1904: d1904, zip: zip)
    }

    /// 그림이 놓인 행에서 품목코드를 찾아 연결한다. 품목코드 → 그림 파일
    static func pictureLinks(_ book: Book, ids: Set<String>) -> [String: String] {
        var out: [String: String] = [:]
        for s in book.sheets { for p in s.pics where s.grid.indices.contains(p.row) {
            if let id = s.grid[p.row].lazy.map(\.string).first(where: ids.contains), out[id] == nil { out[id] = p.path }
        } }
        return out
    }
}
