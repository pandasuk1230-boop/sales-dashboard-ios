import Charts
import SwiftUI

struct KpiGrid: View {
    @Environment(Store.self) private var store
    var body: some View {
        let list = Kpi.allCases.filter { store.dash.layout.kpi.contains($0.rawValue) && (!$0.needsNormal || store.dash.map.has(.normal)) }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 145), spacing: 18, alignment: .topLeading)], alignment: .leading, spacing: 20) {
            ForEach(list) { k in
                VStack(alignment: .leading, spacing: 2) {
                    Text(k.title).font(.subheadline).foregroundStyle(.secondary)
                    Text(k.text(store.now)).font(.title.bold()).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    ChangeText(change: k.change(store.now, store.before), lowerIsBetter: k.lowerIsBetter)
                    if let n = k.note(store.now) { Text(n).font(.footnote).foregroundStyle(.secondary) }
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

enum Metric: String, CaseIterable, Identifiable {
    case a, n, q
    var id: String { rawValue }
    var title: String { self == .a ? "실판가금액" : self == .n ? "정상가금액" : "판매수량 (순)" }
    func value(_ g: Agg) -> Double { self == .a ? g.a : self == .n ? g.n : g.q }
    func axis(_ x: Double) -> String { self == .q ? Fmt.int(x) : Fmt.won(x) }
    func text(_ g: Agg) -> String { Fmt.int(value(g)) + (self == .q ? "개" : "원") }
}

/// 기간별 막대. 누르면 그 기간으로 이동한다.
struct PeriodBars: View {
    let periods: [Period]
    let values: [Double]
    let selected: Int
    let axis: (Double) -> String
    var onTap: ((Int) -> Void)?

    var body: some View {
        Chart {
            ForEach(Array(periods.enumerated()), id: \.element.id) { i, p in
                BarMark(x: .value("기간", p.key), y: .value("값", values[i]))
                    .foregroundStyle(i == selected ? Color.brand : Color.pale)
                    .cornerRadius(3)
                    .accessibilityLabel(p.title)
                    .accessibilityValue(axis(values[i]))
            }
        }
        .chartXScale(domain: periods.map(\.key))
        .chartXAxis {
            AxisMarks(values: ticks) { v in
                AxisValueLabel { if let k = v.as(String.self) { Text(label(k)).font(.caption2) } }
            }
        }
        .chartYAxis { valueAxis(axis) }
        .chartOverlay { proxy in
            GeometryReader { geo in
                Rectangle().fill(.clear).contentShape(Rectangle())
                    .onTapGesture(coordinateSpace: .local) { point in tap(point, proxy, geo) }
            }
        }
        .frame(height: 180)
    }
    private func tap(_ point: CGPoint, _ proxy: ChartProxy, _ geo: GeometryProxy) {
        guard let anchor = proxy.plotFrame else { return }
        let x = point.x - geo[anchor].origin.x
        guard let k = proxy.value(atX: x, as: String.self), let i = periods.firstIndex(where: { $0.key == k }) else { return }
        onTap?(i)
    }
    private var ticks: [String] {
        let step = max(1, Int((Double(periods.count) / 7).rounded(.up)))
        return periods.indices.filter { (selected - $0) % step == 0 }.map { periods[$0].key }
    }
    private func label(_ key: String) -> String { periods.first { $0.key == key }?.short ?? "" }
}

/// 위아래 차트의 가로 위치가 맞도록 세로축 글자 폭을 고정한다.
@AxisContentBuilder func valueAxis(_ f: @escaping (Double) -> String) -> some AxisContent {
    AxisMarks(position: .leading, values: .automatic(desiredCount: 3)) { v in
        AxisGridLine()
        AxisValueLabel {
            if let x = v.as(Double.self) { Text(f(x)).font(.caption2).monospacedDigit().frame(width: 44, alignment: .trailing) }
        }
    }
}

struct TrendView: View {
    @Environment(Store.self) private var store
    @State private var metric = Metric.a
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                SectionTitle(title: (store.unit == .week ? "주차별" : "월별") + " 추이", note: "막대를 누르면 그 기간으로 이동합니다.")
                Spacer()
                Picker("지표", selection: $metric) {
                    ForEach(Metric.allCases.filter { $0 != .n || store.dash.map.has(.normal) }) { Text($0.title).tag($0) }
                }
                .labelsHidden()
            }
            PeriodBars(periods: store.periods, values: store.series.map(metric.value), selected: store.at, axis: metric.axis) { store.go($0) }
            if store.series.indices.contains(store.at) {
                Text("\(store.period?.title ?? "") · \(metric.text(store.series[store.at]))").font(.footnote).monospacedDigit().foregroundStyle(.secondary)
            }
            Text("환입율").font(.subheadline.weight(.semibold)).padding(.top, 4)
            RateLine(periods: store.periods, rates: store.series.map(\.rate), selected: store.at)
        }
    }
}

struct RateLine: View {
    let periods: [Period]
    let rates: [Double?]
    let selected: Int
    private struct Dot: Identifiable { let id: String; let rate: Double; let run: Int }
    /// 판매가 없는 기간에서는 선을 끊는다.
    private var dots: [Dot] {
        var run = 0, out: [Dot] = []
        for (i, r) in rates.enumerated() { if let r { out.append(Dot(id: periods[i].key, rate: r, run: run)) } else { run += 1 } }
        return out
    }
    var body: some View {
        Chart {
            ForEach(dots) { d in
                LineMark(x: .value("기간", d.id), y: .value("환입율", d.rate), series: .value("구간", d.run))
                    .foregroundStyle(Color.clay)
                    .lineStyle(StrokeStyle(lineWidth: 2, lineJoin: .round))
            }
            if periods.indices.contains(selected), let r = rates[selected] {
                PointMark(x: .value("기간", periods[selected].key), y: .value("환입율", r))
                    .foregroundStyle(Color.clay)
                    .symbolSize(70)
                    .annotation(position: .top) { Text(Fmt.pct(r)).font(.caption.bold()).monospacedDigit() }
            }
        }
        .chartXScale(domain: periods.map(\.key))
        .chartXAxis(.hidden)
        .chartYAxis { valueAxis { Fmt.int($0 * 100) + "%" } }
        .frame(height: 96)
    }
}

struct BreakdownView: View {
    @Environment(Store.self) private var store
    let title: String
    let key: (Rec) -> String
    var body: some View {
        let list = Engine.ranked(store.current, by: .a, key)
        let old = Dictionary(uniqueKeysWithValues: Engine.ranked(store.previous, by: .a, key).map { ($0.id, $0.agg) })
        let top = max(1, list.map { abs($0.agg.a) }.max() ?? 1)
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(title: title, note: "\(store.scope) · 실판가금액, 증감은 \(store.versus)").padding(.bottom, 6)
            if list.isEmpty { Text("이 기간에는 판매 기록이 없습니다.").foregroundStyle(.secondary).padding(.vertical, 20) }
            ForEach(list) { g in
                BreakdownRow(name: g.id, agg: g.agg, before: old[g.id] ?? Agg(), share: abs(g.agg.a) / top, normal: store.dash.map.has(.normal))
                Divider()
            }
            if !list.isEmpty { BreakdownRow(name: "합계", agg: store.now, before: store.before, share: nil, normal: store.dash.map.has(.normal)) }
        }
    }
}

struct BreakdownRow: View {
    let name: String
    let agg: Agg
    let before: Agg
    let share: Double?
    let normal: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline) {
                Text(name).font(.body.weight(.semibold))
                Spacer()
                Text(Fmt.int(agg.a) + "원").font(.body.weight(.semibold)).monospacedDigit()
                ChangeText(change: .ratio(agg.a, before.a, hadPrevious: before.count > 0))
            }
            if let share {
                GeometryReader { g in
                    UnevenRoundedRectangle(bottomTrailingRadius: 4, topTrailingRadius: 4)
                        .fill(agg.a < 0 ? Color.clay : Color.brand)
                        .frame(width: max(2, g.size.width * share))
                }
                .frame(height: 8)
                .accessibilityHidden(true)
            }
            Text(detail).font(.footnote).monospacedDigit().foregroundStyle(.secondary)
        }
        .padding(.vertical, 12)
        .accessibilityElement(children: .combine)
    }
    private var detail: String {
        var s = "순판매 \(Fmt.int(agg.q))개 (판매 \(Fmt.int(agg.s)) · 환입 \(Fmt.int(agg.r)))"
        if normal { s += "\n정상가 \(Fmt.int(agg.n)) · 할인율 \(Fmt.pct(agg.disc))" }
        return s + (normal ? " · " : "\n") + "환입율 \(Fmt.pct(agg.rate))"
    }
}

struct BestView: View {
    @Environment(Store.self) private var store
    let open: (String) -> Void
    @State private var place = ""
    @State private var sort = SortKey.q
    @State private var limit = 20
    @State private var find = ""

    var body: some View {
        let now = store.current.filter(inPlace), past = store.previous.filter(inPlace)
        let old = Dictionary(uniqueKeysWithValues: Engine.ranked(past, by: sort) { $0.id }.map { ($0.id, $0) })
        let all = Engine.ranked(now, by: sort) { $0.id }.filter(matches)
        VStack(alignment: .leading, spacing: 0) {
            SectionTitle(title: "판매 베스트", note: "\(store.scope) · 증감과 순위 변동은 \(store.versus)")
            filters.padding(.vertical, 12)
            if all.isEmpty { Text(find.isEmpty ? "이 기간에는 판매 기록이 없습니다." : "찾는 상품이 없습니다.").foregroundStyle(.secondary).padding(.vertical, 20) }
            ForEach(all.prefix(limit)) { g in
                Button { open(g.id) } label: { BestRow(row: g, old: old[g.id], sort: sort, normal: store.dash.map.has(.normal)) }
                    .buttonStyle(.plain)
                Divider()
            }
            if all.count > limit { Text("전체 \(all.count)개 상품 중 \(limit)개 표시").font(.footnote).foregroundStyle(.secondary).padding(.top, 10) }
        }
        .onChange(of: store.dash.id) { place = ""; find = "" }
    }
    private func inPlace(_ r: Rec) -> Bool { place.isEmpty || r.store == place }
    private func matches(_ g: GroupRow) -> Bool {
        if sort == .r && g.agg.r == 0 { return false }
        let s = find.trimmingCharacters(in: .whitespaces)
        return s.isEmpty || g.name.localizedCaseInsensitiveContains(s) || g.code.localizedCaseInsensitiveContains(s)
    }
    private var filters: some View {
        VStack(spacing: 6) {
            TextField("상품명·품목코드 찾기", text: $find)
                .textFieldStyle(.roundedBorder).autocorrectionDisabled().submitLabel(.done)
            HStack {
                Picker("매장", selection: $place) {
                    Text("전체 매장").tag("")
                    ForEach(Set(store.rows.map(\.store)).sorted(), id: \.self) { Text($0).tag($0) }
                }
                Spacer(minLength: 0)
                Picker("정렬", selection: $sort) { ForEach(SortKey.allCases, id: \.self) { Text($0.title).tag($0) } }
                Spacer(minLength: 0)
                Picker("표시", selection: $limit) {
                    ForEach([10, 20, 50], id: \.self) { Text("TOP \($0)").tag($0) }
                    Text("전체").tag(Int.max)
                }
            }
            .labelsHidden()
        }
    }
}

struct BestRow: View {
    let row: GroupRow
    let old: GroupRow?
    let sort: SortKey
    let normal: Bool
    var body: some View {
        HStack(spacing: 11) {
            VStack(spacing: 1) {
                Text("\(row.rank)").font(.headline).monospacedDigit()
                Text(move.text).font(.caption.weight(.semibold)).foregroundStyle(move.color).lineLimit(1).fixedSize()
            }
            .frame(width: 34)
            Thumb(id: row.id)
            VStack(alignment: .leading, spacing: 2) {
                Text(row.name).font(.subheadline.weight(.semibold)).lineLimit(2)
                if !row.code.isEmpty { Text(row.code).font(.footnote).foregroundStyle(.secondary) }
                Text((normal ? "할인 \(Fmt.pct(row.agg.disc)) · " : "") + "환입 \(Fmt.pct(row.agg.rate))").font(.footnote).monospacedDigit().foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            VStack(alignment: .trailing, spacing: 2) {
                HStack(spacing: 4) {
                    Text(count).font(.headline)
                    Text(diffText).font(.footnote.weight(.semibold)).foregroundStyle(diffColor)
                }
                Text(Fmt.int(row.agg.a) + "원").font(.footnote).foregroundStyle(.secondary)
                ChangeText(change: old == nil ? .new : .ratio(row.agg.a, old!.agg.a, hadPrevious: true))
            }
            .monospacedDigit().lineLimit(1).fixedSize()
        }
        .padding(.vertical, 10)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
    private var move: (text: String, color: Color) {
        guard let old else { return ("NEW", .up) }
        let d = old.rank - row.rank
        return d == 0 ? ("–", .secondary) : d > 0 ? ("▲\(d)", .up) : ("▼\(-d)", .down)
    }
    private func amount(_ g: Agg) -> Double { sort == .r ? g.r : g.q }
    private var diff: Double { amount(row.agg) - (old.map { amount($0.agg) } ?? 0) }
    private var count: String { (sort == .r ? "환입 " : "") + Fmt.int(amount(row.agg)) + "개" }
    private var diffText: String { diff == 0 ? "±0" : (diff > 0 ? "+" : "") + Fmt.int(diff) }
    private var diffColor: Color { diff == 0 ? .secondary : (diff > 0) == (sort != .r) ? .up : .down }
}

/// 메신저로 보내기 좋은 한 장짜리 요약 이미지.
struct SummaryImage: View {
    @Environment(Store.self) private var store
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 2) {
                Text(store.dash.name).font(.title3.bold())
                Text(store.scope).font(.subheadline).opacity(0.85)
            }
            .foregroundStyle(.white).padding(18).frame(maxWidth: .infinity, alignment: .leading).background(Color.header)
            Hero()
            VStack(alignment: .leading, spacing: 22) {
                KpiGrid()
                if store.dash.map.has(.store) { BreakdownView(title: "매장별 실적") { $0.store } }
                VStack(alignment: .leading, spacing: 0) {
                    Text("판매 베스트 10").font(.title2.bold())
                    let old = Dictionary(uniqueKeysWithValues: Engine.ranked(store.previous, by: .q) { $0.id }.map { ($0.id, $0) })
                    ForEach(Engine.ranked(store.current, by: .q) { $0.id }.prefix(10)) { g in
                        BestRow(row: g, old: old[g.id], sort: .q, normal: store.dash.map.has(.normal))
                    }
                }
            }
            .padding(18)
        }
        .frame(width: 430)
        .background(Color.white)
    }
}
