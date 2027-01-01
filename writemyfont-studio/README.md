# WriteMyFont Studio

> Create Your Own Handwriting Font — 以 [ButTaiwan/writemyfont](https://github.com/ButTaiwan/writemyfont) 為基礎改造的 TeFont 風格、離線優先 PWA 手寫字型製作平台。

## 專案特色

- **完整保留原版字型引擎**：`Canvas 手寫 → Potrace 向量化 → SVG Path → opentype.js Glyph → OpenType (.otf)`，完全於瀏覽器本機執行。
- **零外部 CDN 依賴**：核心依賴（`potrace.js`、`opentype.module.js`、`cglyphlist.js`、參考字型與筆刷）全部打包進專案，離線也能完整使用。
- **TeFont 風格極簡介面**：白色/淺色卡片式介面（另支援深色與系統主題）、桌面左側導覽欄、手機/平板底部導覽列，專為 **iPad Safari 與 Apple Pencil** 最佳化。
- **雙層本機儲存**：
  - `LocalStorage`（`js/storage.js`）：使用者設定、主題、專案索引、最後編輯狀態、PWA 偏好，含 JSON 錯誤處理與版本遷移。
  - `IndexedDB`（`js/database.js`，資料庫 `WriteMyFontStudio`）：`projects`、`glyphs`、`strokes`、`thumbnails`、`backups` 五個 Object Stores，以 `projectId` 嚴格隔離不同專案。
- **可靠自動保存**（`js/autosave.js`）：筆畫結束後防抖合併保存、切換字元/專案前立即保存、`visibilitychange` 與 `pagehide` 生命週期保存，並顯示保存狀態。
- **完整 PWA 體驗**：`manifest.webmanifest`、版本化 `sw.js`、`offline.html`、離線狀態提示、更新通知、Android/Desktop `beforeinstallprompt` 與 iPad/iPhone Safari 安裝教學。
- **完整 JSON 備份與還原**：支援單一專案/全部專案匯出（含筆跡與縮圖）、匯入前驗證與摘要預覽、重複專案處理，並相容匯入原版 WriteMyFont `.txt` 備份檔。

## 目錄結構

```text
writemyfont-studio/
├── index.html                 # 主應用程式外殼（SPA）
├── offline.html               # 離線備援頁
├── manifest.webmanifest       # PWA 清單
├── sw.js                      # 版本化離線快取 Service Worker
├── _headers                   # Cloudflare Pages 快取與安全標頭
├── _redirects                 # Cloudflare Pages SPA 路由回退
├── package.json               # ES module 標示與本地開發指令
├── LICENSE                    # 保留原作者 MIT License (Copyright (c) 2025 But Ko)
├── css/app.css                # TeFont 風格極簡 RWD 樣式系統（含深淺主題）
├── js/
│   ├── app.js                 # SPA 路由與 10 大頁面控制器
│   ├── storage.js             # LocalStorage 管理模組
│   ├── database.js            # IndexedDB 管理模組 (WriteMyFontStudio)
│   ├── charsets.js            # 字元集與 Unicode 映射模組
│   ├── brushes-data.js        # 從原版 fontdrawer.js 擷取的 6 種筆刷
│   ├── canvas-engine.js       # Pointer Events / Apple Pencil 手寫引擎
│   ├── font-engine.js         # Potrace + opentype.js OTF 生成引擎
│   ├── autosave.js            # 自動保存協調器
│   ├── backup.js              # JSON / 原版 .txt 備份還原模組
│   └── pwa.js                 # Service Worker 與跨平台安裝引導
├── vendor/
│   ├── potrace.js             # 原版 Potrace JS（GPL-2.0）
│   └── opentype.module.js     # opentype.js v1.3.4 本機打包（MIT）
├── data/
│   ├── cglyphlist.js          # 原版繁體中文字表
│   └── jglyphlist.js          # 原版日文字表
├── fonts/
│   ├── GenYoExt3-R.woff       # 原版擴展參考字型
│   └── LessonOne-Regular.woff # 原版參考字型
├── icons/                     # PWA 圖示（192 / 512 / maskable / apple-touch / svg）
├── brushes/                   # 原版筆刷 PNG 素材
├── glist/                     # 原版字表原始文字檔與 Ruby 腳本
└── legacy/                    # 保留原版 WriteMyFont 網頁與程式碼供參考
```

## 部署至 Cloudflare Pages

本專案為**純靜態網站**，不依賴 Node.js 伺服器常駐、付費資料庫或 Workers。

### 方法一：連接 GitHub Repository（推薦）
1. 將本資料夾內容推送到您的 GitHub Repository。
2. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
3. 選擇您的 Repository，設定如下：
   - **Framework preset**：`None`
   - **Build command**：（留白）
   - **Build output directory**：`/`（或 `.`）
4. 點擊 **Save and Deploy**。`_headers` 與 `_redirects` 會自動生效。

### 方法二：直接上傳（Direct Upload）
1. 解壓縮本專案 ZIP。
2. 在 Cloudflare Pages 選擇 **Upload assets**，直接上傳整個資料夾即可。

## 本地開發與測試

```bash
python3 -m http.server 8080
# 開啟 http://localhost:8080
```

## 測試報告（實際執行結果）

以下為於本機沙盒環境（Node.js v18.20.4 + FontTools 4.61.1）實際執行之驗證結果：

| 測試項目 | 狀態 | 備註 |
| --- | --- | --- |
| 所有 JS 模組語法檢查（`node --check`） | 通過 | 10 個 `js/*.js`、`sw.js`、`vendor/potrace.js` 全數通過 |
| `manifest.webmanifest` JSON 驗證 | 通過 | `WriteMyFont Studio` / `standalone` / 3 組圖示 |
| `sw.js` 離線快取清單檔案完整性 | 通過 | 28 項核心資源全數存在，0 項遺失 |
| 字元集建置（`charsets.js`）與 Unicode 映射 | 通過 | 繁/簡/英/數/標點/自訂去重共 561 字測試通過 |
| JSON 備份結構驗證（`backup.js`） | 通過 | `parseAndValidateBackupJSON` 通過 |
| OTF 字型生成（`font-engine.js`） | 通過 | 成功產生 `TestHandwriting.otf`（1,736 bytes、11 glyphs） |
| FontTools `.otf` 解析驗證 | 通過 | 成功讀取 `CFF `、`OS/2`、`cmap`、`head`、`hhea`、`hmtx`、`name`、`post`；`UPM=1000`、`ascender=880`、`descender=-120`、`achVendID=WMFS` |
| 真機瀏覽器互動、IndexedDB、Service Worker 離線開啟、iPad Apple Pencil 筆壓與 PWA 安裝 | 尚未在實機驗證 | 沙盒無實機瀏覽器與 iPad Safari，請部署至 Cloudflare Pages 或本機 HTTPS 環境後實測 |

## 授權與致謝

- 本專案完整保留原作者 **But Ko (@ButTaiwan)** 之 `MIT License`（詳見 `LICENSE`）。
- 向量化引擎使用 [potrace.js](https://github.com/kilobtye/potrace)（GPL-2.0）。
- 字型編譯引擎使用 [opentype.js](https://github.com/opentypejs/opentype.js)（MIT）。
- 尊重原作者註冊商標「字嗨」與微軟字型廠商代碼 `ZIHI`，本改造版預設將 OTF 的 `OS/2 achVendID` 改設為 `WMFS`。
