// swift-tools-version:5.9
// 계산·파일 읽기 로직만 따로 테스트하기 위한 패키지입니다. 앱은 SalesDashboard.xcodeproj로 엽니다.
import PackageDescription

let package = Package(
    name: "SalesCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    targets: [
        .target(name: "SalesCore", path: "SalesDashboard/Core"),
        .testTarget(name: "CoreTests", dependencies: ["SalesCore"], path: "Tests/CoreTests", exclude: ["Fixtures"]),
    ]
)
