import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// 엑셀의 어느 열이 무엇인지 확인하는 화면.
struct MapperView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State var draft: Store.Draft

    private var sheet: Sheet { draft.book.sheets[draft.sheet] }
    private var heads: [Cell] { sheet.grid.indices.contains(draft.map.head) ? sheet.grid[draft.map.head] : [] }
    private var missing: [String] {
        var m = Field.allCases.filter { $0.required && !draft.map.has($0) }.map(\.title)
        if !draft.map.has(.code) && !draft.map.has(.name) { m.append("품목코드 또는 상품명") }
        return m
    }

    var body: some View {
        let built = missing.isEmpty ? Engine.build(sheet.grid, draft.map, d1904: draft.book.d1904) : (rows: [], skipped: 0)
        NavigationStack {
            Form {
                Section { preview(built.rows, built.skipped) } header: { Text("이렇게 읽힙니다") }
                Section {
                    if draft.book.sheets.count > 1 {
                        Picker("시트", selection: Binding(get: { draft.sheet }, set: changeSheet)) {
                            ForEach(draft.book.sheets.indices, id: \.self) { Text(draft.book.sheets[$0].name).tag($0) }
                        }
                    }
                    Picker("제목 행", selection: Binding(get: { draft.map.head }, set: { draft.map = Engine.guess(sheet.grid, head: $0) })) {
                        ForEach(0..<min(30, sheet.grid.count), id: \.self) { Text(rowTitle($0)).tag($0) }
                    }
                }
                Section {
                    ForEach(Field.allCases) { f in
                        fieldPicker(f)
                        if (f == .normal || f == .sale) && draft.map.has(f) {
                            Toggle("1개 가격 (수량을 곱해 계산)", isOn: Binding(get: { draft.map.isUnit(f) }, set: { draft.map.unit[f.rawValue] = $0 })).font(.subheadline)
                        }
                    }
                } header: { Text("열 지정") } footer: { Text("자동으로 찾은 값이 먼저 들어가 있습니다. * 표시는 꼭 필요한 열입니다.") }
            }
            .navigationTitle("엑셀 확인")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("취소") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("만들기") { store.finish(draft) }.disabled(built.rows.isEmpty) }
            }
        }
        .interactiveDismissDisabled()
    }

    private func changeSheet(_ i: Int) {
        let g = draft.book.sheets[i].grid
        draft.sheet = i
        draft.map = Engine.guess(g, head: Engine.findHead(g).row)
    }
    private func rowTitle(_ i: Int) -> String {
        let t = sheet.grid[i].map(\.string).filter { !$0.isEmpty }.prefix(3).joined(separator: ", ")
        return "\(i + 1)행 " + String(t.prefix(24))
    }
    private func fieldPicker(_ f: Field) -> some View {
        Picker(f.title + (f.required ? " *" : ""), selection: Binding(get: { draft.map[f] }, set: { draft.map[f] = $0 })) {
            Text("없음").tag(-1)
            ForEach(heads.indices, id: \.self) { i in Text(columnTitle(i, f)).tag(i) }
        }
    }
    private func columnTitle(_ i: Int, _ f: Field) -> String {
        let name = heads[i].isEmpty ? "\(i + 1)번째 열" : heads[i].string
        guard let c = sheet.grid.dropFirst(draft.map.head + 1).prefix(30).first(where: { i < $0.count && !$0[i].isEmpty })?[i] else { return name }
        let day = f == .date ? Day.parse(c, d1904: draft.book.d1904).map(Day.full) : nil
        return "\(name) (\(day ?? String(c.string.prefix(14))))"
    }
    @ViewBuilder private func preview(_ rows: [Rec], _ skipped: Int) -> some View {
        if !missing.isEmpty {
            Label(missing.joined(separator: ", ") + " 열을 지정해 주세요.", systemImage: "exclamationmark.circle").foregroundStyle(Color.down)
        } else if rows.isEmpty {
            Label("날짜를 읽을 수 있는 행이 없습니다. 판매일자 열과 제목 행을 확인해 주세요.", systemImage: "exclamationmark.circle").foregroundStyle(Color.down)
        } else {
            let t = Agg(rows), days = rows.map(\.d)
            LabeledContent("기간", value: Day.full(days.min() ?? 0) + "–" + Day.full(days.max() ?? 0))
            LabeledContent("기록", value: "\(Fmt.int(Double(rows.count)))건" + (skipped > 0 ? " (제외 \(skipped)행)" : ""))
            LabeledContent("수량", value: "판매 \(Fmt.int(t.s)) · 환입 \(Fmt.int(t.r))")
            if draft.map.has(.normal) { LabeledContent("정상가금액", value: Fmt.int(t.n) + "원") }
            LabeledContent("실판가금액", value: Fmt.int(t.a) + "원")
            if let x = t.disc, x < 0 || x > 0.8 {
                Label("할인율이 \(Fmt.pct(x))로 나옵니다. 가격 열과 ‘1개 가격’ 설정을 확인해 주세요.", systemImage: "exclamationmark.triangle").foregroundStyle(Color.down)
            }
        }
    }
}

/// 섹션 순서와 지표를 고르는 화면.
struct EditorView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var picking = false

    var body: some View {
        NavigationStack {
            List {
                Section("이름") { TextField("대시보드 이름", text: $name).submitLabel(.done) }
                Section {
                    ForEach(store.dash.layout.sections) { s in
                        Toggle(s.title + (locked(s) ? " (열 지정 필요)" : ""), isOn: sectionOn(s)).disabled(locked(s))
                    }
                    .onMove { from, to in
                        store.edit { d in
                            var l = d.layout.sections.map(\.rawValue)
                            l.move(fromOffsets: from, toOffset: to)
                            d.layout.order = l
                        }
                    }
                } header: { Text("섹션") } footer: { Text("길게 눌러 끌면 순서가 바뀝니다.") }
                Section("핵심 지표") {
                    ForEach(Kpi.allCases) { k in
                        let off = k.needsNormal && !store.dash.map.has(.normal)
                        Toggle(k.title + (off ? " (정상가 열 필요)" : ""), isOn: kpiOn(k)).disabled(off)
                    }
                }
                if !store.dash.isSample {
                    Section {
                        Button("열 다시 지정") { dismiss(); Task { try? await Task.sleep(for: .seconds(0.6)); store.remap() } }
                        Button("상품 사진 추가") { picking = true }
                    } footer: { Text("사진은 파일 이름에 품목코드가 들어 있으면 자동으로 연결됩니다.") }
                }
            }
            .navigationTitle("대시보드 구성")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("완료") { dismiss() } } }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.image], allowsMultipleSelection: true) { r in
                guard case .success(let u) = r else { return }
                dismiss()
                // 이 화면이 닫힌 뒤에 결과 알림이 뜨도록 잠시 기다린다.
                Task { try? await Task.sleep(for: .seconds(0.6)); store.addPhotos(u) }
            }
        }
        .onAppear { name = store.dash.name }
        .onDisappear {
            let n = name.trimmingCharacters(in: .whitespacesAndNewlines)
            if !n.isEmpty && n != store.dash.name { store.edit { $0.name = n } }
        }
    }
    private func locked(_ s: SectionKind) -> Bool { (s == .cat && !store.dash.map.has(.cat)) || (s == .store && !store.dash.map.has(.store)) }
    private func sectionOn(_ s: SectionKind) -> Binding<Bool> {
        Binding(get: { !locked(s) && !store.dash.layout.off.contains(s.rawValue) }, set: { on in
            store.edit { d in d.layout.off.removeAll { $0 == s.rawValue }; if !on { d.layout.off.append(s.rawValue) } }
        })
    }
    private func kpiOn(_ k: Kpi) -> Binding<Bool> {
        Binding(get: { store.dash.layout.kpi.contains(k.rawValue) }, set: { on in
            store.edit { d in d.layout.kpi.removeAll { $0 == k.rawValue }; if on { d.layout.kpi.append(k.rawValue) } }
        })
    }
}

struct ProductView: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    let id: String
    @State private var photo: PhotosPickerItem?

    var body: some View {
        let mine = store.rows.filter { $0.id == id }
        let now = Engine.slice(mine, store.periods, store.at, cumulative: store.cumulative), total = Agg(now)
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 14) {
                        Thumb(id: id, width: 84)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(mine.first?.name ?? "").font(.headline)
                            Text(mine.first?.code ?? "").font(.subheadline).foregroundStyle(.secondary)
                            if !store.dash.isSample { PhotosPicker("사진 바꾸기", selection: $photo, matching: .images).font(.subheadline) }
                        }
                    }
                }
                Section(store.scope) {
                    LabeledContent("판매수량 (순)", value: Fmt.int(total.q) + "개")
                    LabeledContent("실판가금액", value: Fmt.int(total.a) + "원")
                    if store.dash.map.has(.normal) { LabeledContent("할인율", value: Fmt.pct(total.disc)) }
                    LabeledContent("환입율", value: Fmt.pct(total.rate))
                }
                Section((store.unit == .week ? "주차별" : "월별") + " 순판매수량") {
                    PeriodBars(periods: store.periods, values: Engine.series(mine, store.periods).map(\.q), selected: store.at, axis: { Fmt.int($0) }) { store.go($0) }
                        .padding(.vertical, 8)
                }
                Section("매장별") {
                    ForEach(Engine.ranked(now, by: .q) { $0.store }) { g in
                        LabeledContent(g.id, value: "\(Fmt.int(g.agg.q))개 · \(Fmt.int(g.agg.a))원")
                    }
                }
            }
            .monospacedDigit()
            .navigationTitle("상품 상세")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("완료") { dismiss() } } }
        }
        .presentationDetents([.large])
        .onChange(of: photo) { _, item in
            guard let item else { return }
            Task { if let d = try? await item.loadTransferable(type: Data.self) { store.setPhoto(d, for: id) } }
        }
    }
}
