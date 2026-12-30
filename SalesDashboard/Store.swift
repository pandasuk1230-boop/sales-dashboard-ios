import Observation
import SwiftUI
import UIKit

/// 화면 상태와 저장. 대시보드는 앱 안의 파일로만 저장하고 외부로 보내지 않는다.
@MainActor @Observable
final class Store {
    private(set) var saved: [Dashboard] = []
    private(set) var dash: Dashboard = Sample.dashboard()
    private(set) var rows: [Rec] = []
    private(set) var skipped = 0
    private(set) var periods: [Period] = []
    private(set) var series: [Agg] = []
    private(set) var current: [Rec] = []
    private(set) var previous: [Rec] = []
    private(set) var now = Agg()
    private(set) var before = Agg()
    private(set) var at = 0
    var unit: PeriodUnit = .week { didSet { if unit != oldValue { rebuildPeriods(keeping: periods.indices.contains(at) ? min(periods[at].b, lastDay) : nil) } } }
    var cumulative = false { didSet { refresh() } }

    var draft: Draft?
    var busy = false
    var alert: String?

    /// 열 지정 화면에 넘기는 값
    struct Draft: Identifiable {
        let id = UUID()
        var book: Book
        var replacing: String?
        var sheet: Int
        var map: ColumnMap
    }

    private let folder: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let u = base.appendingPathComponent("dashboards", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }()
    private let images = NSCache<NSString, UIImage>()

    init() {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        saved = files.filter { $0.pathExtension == "json" }
            .compactMap { u in (try? Data(contentsOf: u)).flatMap { try? JSONDecoder().decode(Dashboard.self, from: $0) } }
            .sorted { $0.name < $1.name }
        let last = UserDefaults.standard.string(forKey: "last")
        if let d = saved.first(where: { $0.id == last }) ?? (last == "sample" ? nil : saved.first) { dash = d }
        load()
    }

    // MARK: 기간

    var lastDay: Int { rows.map(\.d).max() ?? 0 }
    var firstDay: Int { rows.map(\.d).min() ?? 0 }
    var period: Period? { periods.indices.contains(at) ? periods[at] : nil }
    var previousName: String { unit == .week ? "전주" : "전월" }
    var versus: String { cumulative ? previousName + "까지 누적 대비" : previousName + " 대비" }
    var scope: String { (period?.title ?? "") + (cumulative ? "까지 누적" : "") }

    func select(_ d: Dashboard) {
        dash = d
        UserDefaults.standard.set(d.id, forKey: "last")
        load()
    }
    private func load() {
        images.removeAllObjects()
        let b = Engine.build(dash.grid, dash.map, d1904: dash.d1904 ?? false)
        rows = b.rows; skipped = b.skipped
        rebuildPeriods(keeping: nil)
    }
    private func rebuildPeriods(keeping day: Int?) {
        periods = Engine.periods(rows, unit)
        series = Engine.series(rows, periods)
        if let day { at = periods.firstIndex { day <= $0.b } ?? max(0, periods.count - 1) }
        else {
            at = max(0, periods.count - 1)
            // 아직 끝나지 않은 기간은 비교가 어려우니 마지막으로 끝난 기간부터 보여준다.
            if periods.count > 1, lastDay < periods[at].b { at -= 1 }
        }
        refresh()
    }
    func go(_ i: Int) {
        guard periods.indices.contains(i), i != at else { return }
        at = i
        refresh()
    }
    private func refresh() {
        current = Engine.slice(rows, periods, at, cumulative: cumulative)
        previous = Engine.slice(rows, periods, at - 1, cumulative: cumulative)
        now = Agg(current); before = Agg(previous)
    }

    // MARK: 저장

    private func url(_ id: String) -> URL { folder.appendingPathComponent(id + ".json") }
    private func persist(_ d: Dashboard) {
        guard !d.isSample else { return }
        if let i = saved.firstIndex(where: { $0.id == d.id }) { saved[i] = d } else { saved.append(d) }
        do { try JSONEncoder().encode(d).write(to: url(d.id), options: [.atomic, .completeFileProtectionUnlessOpen]) }
        catch { alert = "대시보드를 저장하지 못했습니다. 아이폰 저장 공간을 확인해 주세요." }
    }
    func edit(_ change: (inout Dashboard) -> Void) { change(&dash); persist(dash) }
    func delete(_ d: Dashboard) {
        try? FileManager.default.removeItem(at: url(d.id))
        saved.removeAll { $0.id == d.id }
        if dash.id == d.id { select(saved.first ?? Sample.dashboard()) }
    }

    // MARK: 파일 열기

    func importFile(_ url: URL, replace: Bool) {
        let target = replace && !dash.isSample ? dash : nil
        busy = true
        Task {
            defer { busy = false }
            do {
                let name = url.lastPathComponent
                let data = try await Task.detached(priority: .userInitiated) { () throws -> Data in
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    return try Data(contentsOf: url)
                }.value
                if name.lowercased().hasSuffix(".json") { return try restore(data) }
                let book = try await Task.detached(priority: .userInitiated) { try Reader.open(data, name: name) }.value
                if let old = target, let i = book.sheets.firstIndex(where: { Engine.signature($0.grid, old.map) == Engine.signature(old.grid, old.map) }),
                   !Engine.build(book.sheets[i].grid, old.map, d1904: book.d1904).rows.isEmpty {
                    // 양식이 같으면 지정해 둔 열을 그대로 쓴다.
                    await finish(book, sheet: i, map: old.map, replacing: old.id)
                    return
                }
                let heads = book.sheets.map { Engine.findHead($0.grid) }
                let best = heads.indices.max { heads[$0].score < heads[$1].score } ?? 0
                draft = Draft(book: book, replacing: target?.id, sheet: best, map: Engine.guess(book.sheets[best].grid, head: heads[best].row))
            } catch { alert = error.localizedDescription }
        }
    }
    private func restore(_ data: Data) throws {
        guard let b = try? JSONDecoder().decode(Backup.self, from: data), b.app == "sales-dash" else { throw AppError("이 앱에서 받은 백업 파일이 아닙니다.") }
        var d = b.dash
        d.id = UUID().uuidString; d.sample = nil
        persist(d); select(d)
    }
    func remap() {
        let book = Book(file: dash.file, sheets: [Sheet(name: "", grid: dash.grid)], d1904: dash.d1904 ?? false)
        draft = Draft(book: book, replacing: dash.id, sheet: 0, map: dash.map)
    }
    func finish(_ d: Draft) {
        draft = nil; busy = true
        Task { await finish(d.book, sheet: d.sheet, map: d.map, replacing: d.replacing); busy = false }
    }
    private func finish(_ book: Book, sheet: Int, map: ColumnMap, replacing: String?) async {
        let grid = book.sheets[sheet].grid
        let found = await Task.detached(priority: .userInitiated) { () -> [String: String] in
            let ids = Set(Engine.build(grid, map, d1904: book.d1904).rows.map(\.id))
            var made: [String: String] = [:], out: [String: String] = [:]
            for (id, path) in Reader.pictureLinks(book, ids: ids) {
                if made[path] == nil { made[path] = book.zip?.read(path).flatMap(Photo.encode) }
                out[id] = made[path]
            }
            return out
        }.value
        let title = (book.file as NSString).deletingPathExtension.replacingOccurrences(of: "_", with: " ")
        var d = saved.first { $0.id == replacing }
            ?? Dashboard(id: UUID().uuidString, name: title, file: "", grid: [], d1904: nil, map: map, layout: Layout(), imgs: [:], sample: nil)
        d.file = book.file; d.grid = grid; d.d1904 = book.d1904; d.map = map
        d.imgs.merge(found) { _, new in new }
        persist(d); select(d)
    }

    // MARK: 사진

    func image(_ id: String) -> UIImage? {
        if let hit = images.object(forKey: id as NSString) { return hit }
        guard let s = dash.imgs[id], let comma = s.firstIndex(of: ","), let d = Data(base64Encoded: String(s[s.index(after: comma)...])), let i = UIImage(data: d) else { return nil }
        images.setObject(i, forKey: id as NSString)
        return i
    }
    func setPhoto(_ data: Data, for id: String) {
        guard let s = Photo.encode(data) else { alert = "이 사진은 열 수 없습니다."; return }
        images.removeObject(forKey: id as NSString)
        edit { $0.imgs[id] = s }
    }
    /// 파일 이름에 품목코드가 들어 있는 사진을 한 번에 연결한다.
    func addPhotos(_ urls: [URL]) {
        let ids = Set(rows.map(\.id)).sorted { $0.count > $1.count }
        var found: [String: String] = [:]
        for u in urls {
            let scoped = u.startAccessingSecurityScopedResource()
            defer { if scoped { u.stopAccessingSecurityScopedResource() } }
            guard let id = ids.first(where: { u.lastPathComponent.localizedCaseInsensitiveContains($0) }),
                  let s = (try? Data(contentsOf: u)).flatMap(Photo.encode) else { continue }
            found[id] = s
        }
        images.removeAllObjects()
        if !found.isEmpty { edit { $0.imgs.merge(found) { _, new in new } } }
        alert = found.isEmpty ? "연결할 상품을 찾지 못했습니다. 사진 파일 이름에 품목코드를 넣어 주세요." : "사진 \(found.count)장을 연결했습니다."
    }

    // MARK: 내보내기

    private func temp(_ name: String, _ data: Data) -> URL? {
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "\\/:*?\"<>|")).joined(separator: "-")
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(safe)
        do { try data.write(to: u); return u } catch { alert = "파일을 만들지 못했습니다."; return nil }
    }
    func backupFile() -> URL? { (try? JSONEncoder().encode(Backup(dash: dash))).flatMap { temp(dash.name + " 백업.json", $0) } }
    func csvFile() -> URL? { temp("\(dash.name) \(scope).csv", Data(Export.csv(Engine.ranked(current, by: .q) { $0.id }).utf8)) }
    func imageFile() -> URL? {
        let r = ImageRenderer(content: SummaryImage().environment(self).environment(\.colorScheme, .light))
        r.scale = 3
        return r.uiImage?.pngData().flatMap { temp("\(dash.name) \(scope).png", $0) }
    }
}

enum Photo {
    /// 목록에 쓸 크기로 줄여 data URL로 만든다.
    static func encode(_ d: Data) -> String? {
        guard let i = UIImage(data: d), i.size.width > 0, i.size.height > 0 else { return nil }
        let size = CGSize(width: 240, height: min(400, (240 * i.size.height / i.size.width).rounded()))
        let f = UIGraphicsImageRendererFormat()
        f.scale = 1; f.opaque = true
        let k = max(size.width / i.size.width, size.height / i.size.height)
        let w = i.size.width * k, h = i.size.height * k
        let jpg = UIGraphicsImageRenderer(size: size, format: f).jpegData(withCompressionQuality: 0.8) { c in
            UIColor.white.setFill()
            c.fill(CGRect(origin: .zero, size: size))
            i.draw(in: CGRect(x: (size.width - w) / 2, y: (size.height - h) / 2, width: w, height: h))
        }
        return "data:image/jpeg;base64," + jpg.base64EncodedString()
    }
}
