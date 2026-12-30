import SwiftUI

@main
struct SalesDashboardApp: App {
    @State private var store = Store()
    var body: some Scene {
        WindowGroup {
            HomeView()
                .environment(store)
                .tint(Color.brand)
                .onOpenURL { url in store.importFile(url, replace: false) }
        }
    }
}
