# 油跡（FuelLog）

iPhone 加油與車輛支出紀錄 App。SwiftUI，iOS 16 以上，沒有第三方套件，資料只存在手機本機。

## 執行

1. 安裝 Xcode（macOS 13 最高可用 15.2，從 developer.apple.com/download/all 下載）。
2. 開啟 `FuelLog.xcodeproj`，選一個 iPhone 模擬器，按 ⌘R。
3. 裝到自己的 iPhone：在 Signing & Capabilities 選你的 Team，並把 `com.example.fuellog` 改成自己的 Bundle Identifier。

## 結構

- `FuelLog/Core`：資料模型、油耗計算、儲存與匯出
- `FuelLog/Views`：畫面
- `Checks/main.swift`：核心邏輯檢查，不需要 Xcode：

```bash
swiftc FuelLog/Core/*.swift Checks/main.swift -o /tmp/fuellog-checks && /tmp/fuellog-checks
```

## 油耗算法

以「加滿到加滿」計算：兩次加滿之間的里程 ÷ 期間加入的公升數。沒加滿的油量會累計到下次加滿；漏記時勾選「上次加油漏記了」，會重新起算。

## 網頁版（`web/`）

可以加到 iPhone 主畫面、離線使用的版本，沒有第三方套件，也不需要編譯。備份檔和原生版互通。

- 本機預覽：`python3 -m http.server 8765 --bind 127.0.0.1 --directory web`，再開啟 http://localhost:8765
- 檢查：`node --test Checks/web.test.mjs`
- 發佈：把 `web/` 的內容放到任何 HTTPS 靜態網站；推送到 GitHub 的 `main` 會自動發佈到 GitHub Pages（`.github/workflows/pages.yml`）。改檔後要把 `web/sw.js` 的 `VERSION` 加一，手機才會更新。
- 安裝：用 Safari 開啟網址 → 分享 → 加入主畫面。請先加到主畫面再開始記錄，因為 Safari 分頁和主畫面 App 的資料是分開的。
- 匯入：「車輛」→「匯入 CSV」。需要欄位 `日期`、`類型`、`金額`；加油列另需 `里程`，以及 `油量`、`單價` 至少一項。沒有 `加滿` 欄時，用 `油耗` 欄推斷：相鄰兩次數字相同代表後一次未加滿。
- 「愛車」分頁是大地名流 2.0 的 3D 模型，依官網照片與尺寸重建：外型在 `web/scooter-model.js`，顯示與操作在 `web/scooter.js`。零件紀錄依保養、維修的備註文字比對。
- GitHub 同步（選用）：「車輛」→「設定同步」。紀錄以備份檔格式存到使用者自己的**私人**儲存庫 `fuellog.json`，逐筆合併；公開儲存庫會被拒絕。金鑰只存在手機，不要寫進程式碼。程式在 `web/sync.js`。
- 換網址前先備份，紀錄不會跟著搬到新網址。
