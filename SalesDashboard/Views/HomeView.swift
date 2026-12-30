import SwiftUI
import UniformTypeIdentifiers

extension UTType {
    static let sales: [UTType] = [
        UTType("org.openxmlformats.spreadsheetml.sheet"), UTType("org.openxmlformats.spreadsheetml.sheet.macroenabled"),
        UTType("com.microsoft.excel.xls"), .commaSeparatedText, .json,
    ].compactMap { $0 }
}

struct HomeView: View {
    @Environment(Store.self) private var store
    @State private var picking = false
    @State private var replacing = false
    @State private var showEditor = false
    @State private var product: ProductRef?
    @State private var share: ShareItem?
    @State private var deleting = false

    struct ProductRef: Identifiable { let id: String }

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    Hero()
                    if store.dash.isSample { sampleNote }
                    if store.periods.isEmpty {
                        ContentUnavailableView("표시할 판매 기록이 없습니다", systemImage: "tray", description: Text("구성에서 열을 다시 지정해 주세요."))
                    } else {
                        ForEach(visible) { s in
                            section(s).padding(.horizontal, 18).padding(.vertical, 24)
                            Divider().padding(.leading, 18)
                        }
                        footer
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { PeriodBar() }
            .navigationTitle(store.dash.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(Color.header, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { listMenu }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button("구성", systemImage: "slider.horizontal.3") { showEditor = true }
                    Button("엑셀 올리기", systemImage: "square.and.arrow.down") { pick(replace: !store.dash.isSample) }
                }
            }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: UTType.sales) { r in
            if case .success(let u) = r { store.importFile(u, replace: replacing) }
        }
        .sheet(isPresented: $showEditor) { EditorView() }
        .sheet(item: $store.draft) { MapperView(draft: $0) }
        .sheet(item: $product) { ProductView(id: $0.id) }
        .sheet(item: $share) { ShareSheet(url: $0.url).presentationDetents([.medium, .large]) }
        .confirmationDialog("‘\(store.dash.name)’ 대시보드를 삭제할까요?", isPresented: $deleting, titleVisibility: .visible) {
            Button("삭제", role: .destructive) { store.delete(store.dash) }
        } message: { Text("백업 파일이 없으면 되돌릴 수 없습니다.") }
        .alert("알림", isPresented: Binding(get: { store.alert != nil }, set: { if !$0 { store.alert = nil } })) {
            Button("확인", role: .cancel) {}
        } message: { Text(store.alert ?? "") }
        .overlay {
            if store.busy {
                ProgressView("파일을 정리하고 있습니다").padding(24).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
            }
        }
    }

    private func pick(replace: Bool) { replacing = replace; picking = true }
    private func send(_ url: URL?) { if let url { share = ShareItem(url: url) } }

    private var visible: [SectionKind] {
        let d = store.dash
        return d.layout.sections.filter { s in
            !d.layout.off.contains(s.rawValue) && (s != .cat || d.map.has(.cat)) && (s != .store || d.map.has(.store))
        }
    }
    @ViewBuilder private func section(_ s: SectionKind) -> some View {
        switch s {
        case .kpi: KpiGrid()
        case .trend: TrendView()
        case .store: BreakdownView(title: s.title) { $0.store }
        case .cat: BreakdownView(title: s.title) { $0.cat }
        case .best: BestView { product = ProductRef(id: $0) }
        }
    }
    private var listMenu: some View {
        Menu {
            Section("내 대시보드") {
                ForEach(store.saved) { d in
                    Button { store.select(d) } label: { Label(d.name, systemImage: d.id == store.dash.id ? "checkmark" : "chart.bar") }
                }
                Button { store.select(Sample.dashboard()) } label: { Label("예시 판매 실적", systemImage: store.dash.isSample ? "checkmark" : "sparkles") }
            }
            Section {
                Button("새 대시보드", systemImage: "plus") { pick(replace: false) }
                Button("백업 불러오기", systemImage: "arrow.counterclockwise") { pick(replace: false) }
            }
            Section("내보내기") {
                Button("이미지로 공유", systemImage: "photo") { send(store.imageFile()) }
                Button("베스트 CSV", systemImage: "tablecells") { send(store.csvFile()) }
                if !store.dash.isSample { Button("백업 파일", systemImage: "externaldrive") { send(store.backupFile()) } }
            }
            if !store.dash.isSample { Button("이 대시보드 삭제", systemImage: "trash", role: .destructive) { deleting = true } }
        } label: { Label("대시보드 목록", systemImage: "line.3.horizontal") }
    }
    private var sampleNote: some View {
        HStack(alignment: .firstTextBaseline) {
            Text("지금은 예시 데이터입니다.").font(.subheadline)
            Spacer()
            Button("내 엑셀 올리기") { pick(replace: false) }.font(.subheadline.bold())
        }
        .padding(.horizontal, 18).padding(.vertical, 12)
        .background(Color(uiColor: .secondarySystemBackground))
    }
    private var footer: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(store.dash.file) · \(Day.full(store.firstDay))–\(Day.full(store.lastDay)) · \(Fmt.int(Double(store.rows.count)))건")
            if store.skipped > 0 { Text("날짜나 값이 없어 제외한 행 \(store.skipped)개") }
            Text("데이터는 이 아이폰 안에만 저장됩니다.")
        }
        .font(.footnote).foregroundStyle(.secondary).padding(18)
    }
}

struct Hero: View {
    @Environment(Store.self) private var store
    var body: some View {
        let change = Change.ratio(store.now.a, store.before.a, hadPrevious: store.before.count > 0)
        VStack(alignment: .leading, spacing: 4) {
            Text(caption).font(.subheadline).opacity(0.85)
            Text(Fmt.won(store.now.a) + "원")
                .font(.system(size: 54, weight: .heavy)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1)
            Text(store.versus + " " + change.text).font(.headline).monospacedDigit()
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 18).padding(.top, 10).padding(.bottom, 22)
        .background(Color.header)
        .accessibilityElement(children: .combine)
    }
    private var caption: String {
        var s = "실판가금액"
        if store.cumulative { s += " · \(Day.short(store.firstDay))부터 누적" }
        if let p = store.period, store.lastDay < p.b { s += " · \(Day.short(store.lastDay))까지의 데이터" }
        return s
    }
}

/// 엄지로 누르기 쉽게 화면 아래에 두는 기간 막대.
struct PeriodBar: View {
    @Environment(Store.self) private var store
    var body: some View {
        @Bindable var store = store
        VStack(spacing: 8) {
            HStack {
                step("chevron.left", "이전 기간", -1)
                Menu {
                    Picker("기간", selection: Binding(get: { store.at }, set: { store.go($0) })) {
                        ForEach(Array(store.periods.enumerated()).reversed(), id: \.offset) { i, p in Text(p.title).tag(i) }
                    }
                } label: {
                    Text(store.period?.title ?? "기간 없음").font(.headline).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
                        .frame(maxWidth: .infinity, minHeight: 44)
                }
                step("chevron.right", "다음 기간", 1)
            }
            HStack(spacing: 10) {
                Picker("단위", selection: $store.unit) { Text("주차").tag(PeriodUnit.week); Text("월").tag(PeriodUnit.month) }
                Picker("집계", selection: $store.cumulative) { Text("해당 기간").tag(false); Text("누적").tag(true) }
            }
            .pickerStyle(.segmented)
        }
        .padding(.horizontal, 14).padding(.top, 4).padding(.bottom, 8)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
    }
    private func step(_ icon: String, _ label: String, _ d: Int) -> some View {
        Button { store.go(store.at + d) } label: { Image(systemName: icon).font(.headline).frame(width: 48, height: 44) }
            .disabled(!store.periods.indices.contains(store.at + d))
            .accessibilityLabel(label)
    }
}
