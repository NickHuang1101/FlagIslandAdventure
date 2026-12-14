# 旗子島勇者｜Claude 接手包

## 目前救回的內容
- `index.html`：從 Chrome「網頁，完整」保存的遊戲 HTML，已改成引用本資料夾中的本地檔名。
- `game.js`：主要遊戲邏輯，約 102 KB。
- `game.css`：遊戲樣式，約 40 KB。
- `star-island.js`：星光跳跳島邏輯，約 8.7 KB。
- `diagnostics/original-site.har`：原網站一次開啟時的 HAR 網路紀錄，供追查資源使用。

## 已從主要程式碼確認的內容
- 遊戲名稱：旗子島勇者。
- 旗子島：雲、風、火、水、花、夜、音、甜、果等元素島。
- 特殊島嶼程式定義包含：星光跳跳島、蝴蝶島、蜜蜂島、露營島、海洋任務島、賽車島、餅乾島、小老闆市集島、尋寶島。
- 另有海域戰鬥、訓練妖怪與大妖怪等內容。
- 遊戲進度使用 `localStorage`，key 為 `flag-island-adventure-v1`。
- `game.js` 引用 `battle-characters.svg`（含 `#${hero}`、`#${character}` symbol）；目前交接包未找到這個檔案，屬於已知缺漏。

## HAR 檢查摘要
- 共 13 筆請求，主要包含 HTML、`game.css`、`star-island.js`、`game.js`，以及 ChatGPT Sites 平台資源與 Cloudflare 驗證資源。
- HAR 是一次載入首頁時的紀錄，沒有逐島遊玩的操作紀錄；不能據此認定所有動態資源都已取得。
- HAR 回應中 game.css、star-island.js、game.js 都有內容，與保存的檔案大小吻合。

## 重要限制／待確認
1. 尚未取得 `battle-characters.svg`，需從原網站或其他備份補回，或由 Claude 分析後重建。
2. 尚未逐一進入島嶼，因此 lazy-load 資源、特殊音效、圖片、遠端資料或後端依賴可能遺漏。
3. `index.html` 是完整網頁保存結果，請檢查是否含平台包裝層或不必要 DOM；以本地執行結果為準，不要假設已完全脫離 ChatGPT Sites。
4. 不要直接覆蓋或刪除原始四個檔案。先建立可回復的版本，再逐項修正。
5. `localStorage` 只在同一瀏覽器／同一網站來源中保存；若改成本機或新網域，舊進度不會自動搬過去。請設計匯入／匯出存檔功能，並保留舊 key 的相容讀取策略。

## 建議 Claude 接手順序
1. 先檢查所有檔案、HTML 引用、JS 語法、DOM 依賴與資源路徑。
2. 建立本機可執行版本，列出 console errors、404 資源及不可用功能；不要先大改玩法。
3. 找出並處理 `battle-characters.svg` 缺漏。
4. 檢查每座島的程式碼、任務、隨機題目／答案、獎勵與進度保存是否仍存在。
5. 加入存檔匯出／匯入與版本備份，避免進度遺失。
6. 最後才整理 UI、修復 bug 或擴充功能。

## 原始遊戲網址
https://iphone-connection-mwq5nd83.authenticstarling1.chatgpt.site/?v=36

## 本機測試
可先嘗試直接用 Chrome 開啟 `index.html`。若瀏覽器因本機檔案安全限制阻擋資源，請在資料夾啟動簡易靜態伺服器後再測試；不要把這個限制誤判為遊戲邏輯損壞。
