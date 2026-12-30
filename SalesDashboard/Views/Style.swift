import SwiftUI
import UIKit

extension Color {
    init(hex: UInt32) {
        self.init(red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }
    static func pair(_ light: UInt32, _ dark: UInt32) -> Color {
        Color(uiColor: UIColor { t in UIColor(Color(hex: t.userInterfaceStyle == .dark ? dark : light)) })
    }
    static let brand = pair(0x1F7A5C, 0x3AA17E)
    static let header = pair(0x14463A, 0x0F352C)
    static let pale = pair(0xB9D3C8, 0x2C4F43)
    static let clay = pair(0xB34D22, 0xE58457)
    static let up = pair(0x16704F, 0x5CC49D)
    static let down = pair(0xB3341F, 0xF08A72)
}

struct ChangeText: View {
    let change: Change
    var lowerIsBetter = false
    var body: some View {
        Text(change.text).font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(color)
    }
    private var color: Color {
        guard let x = change.value else { return .secondary }
        return (x > 0) != lowerIsBetter ? .up : .down
    }
}

struct SectionTitle: View {
    let title: String
    let note: String
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.title2.bold())
            Text(note).font(.subheadline).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

struct Thumb: View {
    @Environment(Store.self) private var store
    let id: String
    var width: CGFloat = 52
    var body: some View {
        ZStack {
            Color(uiColor: .secondarySystemBackground)
            if let i = store.image(id) { Image(uiImage: i).resizable().scaledToFill() }
            else { Image(systemName: "tshirt.fill").font(.system(size: width * 0.44)).foregroundStyle(tint) }
        }
        .frame(width: width, height: width * 1.22)
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .accessibilityHidden(true)
    }
    private var tint: Color {
        guard store.dash.isSample, let p = Sample.products.first(where: { $0.code == id }) else { return Color.secondary.opacity(0.35) }
        return Color(hex: p.color)
    }
}

struct ShareItem: Identifiable { let id = UUID(); let url: URL }
struct ShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }
    func updateUIViewController(_ c: UIActivityViewController, context: Context) {}
}
