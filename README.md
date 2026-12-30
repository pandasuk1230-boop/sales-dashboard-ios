# 판매 대시보드 (아이폰 앱)

판매 엑셀을 올리면 주차별·월별 대시보드를 만드는 SwiftUI 앱입니다. 외부 라이브러리와 서버를 쓰지 않으며, 데이터는 아이폰 안에만 저장됩니다.

## 필요한 것

- Mac과 Xcode 16 이상
- iOS 17 이상 아이폰
- Apple 계정 (본인 아이폰 설치는 무료 계정으로 가능하고 7일마다 다시 설치해야 합니다. TestFlight와 App Store 배포에는 유료 개발자 계정이 필요합니다.)

## 아이폰에 설치하기

1. `SalesDashboard.xcodeproj`를 더블클릭합니다.
2. 왼쪽 맨 위 파란 아이콘 → **Signing & Capabilities** → **Team**에서 본인 계정을 고릅니다.
3. **Bundle Identifier** `com.example.SalesDashboard`를 본인만의 값으로 바꿉니다. 예: `com.회사영문명.salesdashboard`
4. 아이폰을 연결하고 위쪽에서 기기를 고른 뒤 ▶을 누릅니다.
5. 처음이면 아이폰에서 개발자 모드(설정 → 개인정보 보호 및 보안)를 켜고, 설정 → 일반 → VPN 및 기기 관리에서 본인 계정을 신뢰합니다.

## Mac이 없을 때

이 폴더를 GitHub 저장소에 올리면 `.github/workflows/build.yml`이 GitHub의 Mac 서버에서 앱을 빌드합니다. Actions 탭의 실행 기록에서 화면 캡처와 서명 전 설치 파일(`.ipa`)을 받을 수 있습니다. 이 파일은 서명을 해야 아이폰에 설치됩니다.

## TestFlight에 올리기

유료 Apple 개발자 계정이 필요합니다. 저장소의 Settings → Secrets and variables → Actions에 아래 값을 등록한 뒤, Actions 탭에서 **TestFlight 업로드**를 실행합니다.

| 종류 | 이름 | 값 |
|---|---|---|
| Variables | `BUNDLE_ID` | Apple 개발자 사이트에 등록한 앱 식별자 |
| Variables | `TEAM_ID` | 개발자 계정의 팀 ID (10자리) |
| Secrets | `ASC_KEY_ID` | App Store Connect API 키의 키 ID |
| Secrets | `ASC_ISSUER_ID` | App Store Connect API의 Issuer ID |
| Secrets | `ASC_KEY_P8` | 내려받은 `.p8` 파일의 내용 전체 |

이 저장소는 공개되어 있으니 `.p8` 파일을 저장소에 올리지 마세요. Secrets에 등록한 값은 공개되지 않습니다.

## 구조

- `SalesDashboard/Core`: 엑셀·CSV 읽기, 기간·할인율·환입율 계산. 화면과 무관합니다.
- `SalesDashboard/Views`: 화면
- `SalesDashboard/Store.swift`: 상태, 저장, 가져오기, 내보내기
- `Tests/CoreTests`: 핵심 로직 테스트. `swift test`로 실행합니다. 시험 파일은 모두 만들어 낸 데이터입니다.

## 계산 기준

- 순판매수량 = 판매 − 환입
- 할인율 = 1 − 실판가금액 ÷ 정상가금액 (환입을 뺀 금액 기준)
- 환입율 = 환입수량 ÷ 판매수량
- 주차는 월요일에 시작하는 ISO 주차입니다.
- 수량이 음수이거나 구분 열에 환입·반품·취소·환불·회수가 들어 있으면 환입으로 봅니다.

## 지원하지 않는 것

- 구형 `.xls`와 암호가 걸린 엑셀. `.xlsx`로 다시 저장해서 올려 주세요. (이름만 .xls인 HTML 표는 읽습니다.)
