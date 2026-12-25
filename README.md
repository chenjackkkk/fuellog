# 油跡（FuelLog）

記錄加油、保養和其他車輛支出的 iPhone 網頁 App。可以離線使用，免費、沒有廣告。

**立即使用：https://chenjackkkk.github.io/fuellog/**

## 功能

- **紀錄**：加油時填單價、金額、公升其中兩項，自動算出第三項和油耗。
- **統計**：每月支出（可全選或複選類別）、油耗趨勢、油價波動，可以自己選區間。
- **愛車**：大地名流 2.0 的 3D 模型，點零件看更換紀錄。車名含「大地名流」才會顯示。
- **提醒**：依日期或里程提醒保養、驗車和保險。
- **資料**：GitHub 同步、車輛管理、備份還原、CSV 匯入與匯出。

## 安裝到 iPhone

1. 用 Safari 打開上面的網址。
2. 按「分享」→「加入主畫面」。
3. 從主畫面打開再開始記錄。Safari 分頁和主畫面 App 的資料是分開的。

有新版時會自動換上。

## 同步紀錄（選用）

紀錄會存到你自己的 GitHub **私人**儲存庫，換手機也能找回來。

1. 在 GitHub 建立一個私人儲存庫，例如 `fuellog-data`。
2. 建立 [Fine-grained token](https://github.com/settings/personal-access-tokens/new)：只選這個儲存庫，權限只開 Contents 的 Read and write。
3. 在油跡按「連接 GitHub 同步」，填入儲存庫和金鑰。

金鑰只存在你的裝置，只會傳給 GitHub。公開儲存庫會被拒絕，避免紀錄外流。每台裝置要各自連接一次。

## 油耗怎麼算

兩次加滿之間的里程 ÷ 期間加入的公升數。沒加滿的油量會累計到下次加滿；漏記時勾選「上次加油漏記了」，會重新起算。

## 開發

網頁版在 `web/`，沒有第三方套件，也不需要編譯。

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory web   # 預覽：http://localhost:8765
node --test Checks/web.test.mjs                                # 測試
```

- 推送到 `main` 會先跑測試，再自動發佈到 GitHub Pages。改檔後要把 `web/sw.js` 的 `VERSION` 加一，手機才會更新。
- CSV 匯入需要 `日期`、`類型`、`金額`；加油另需 `里程`，以及 `油量`、`單價` 至少一項。
- `FuelLog/` 是較早的 SwiftUI 原生版（iOS 16 以上，用 Xcode 開啟 `FuelLog.xcodeproj`），備份檔和網頁版互通，但沒有同步、3D 模型和新的統計圖。

本專案是個人作品，與 KYMCO 光陽、Drivvo 無關。
