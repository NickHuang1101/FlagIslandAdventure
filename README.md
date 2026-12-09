# 旗子島勇者｜搶救版

這是從原始 ChatGPT 網頁遊戲保存下來的初始搶救版本，後續由 Claude Code 接手維護與修復。

## 專案檔案
- `index.html`：遊戲入口
- `game.js`：主要遊戲邏輯
- `game.css`：遊戲樣式
- `star-island.js`：星光跳跳島小遊戲
- `docs/README_交接說明.md`：目前搶救狀況與注意事項
- `docs/CLAUDE_開工提示詞.md`：Claude Code 開發提示詞

## 本版本限制
- 目前尚缺 `battle-characters.svg`，需要 Claude 檢查並補齊或調整引用。
- 尚未確認所有動態載入的圖片、音效及外部服務依賴。
- `index.html` 仍含原始 ChatGPT Sites 網站平台的模組載入程式；本機獨立執行需進一步檢查與移除／替代平台依賴。
- 遊戲使用 localStorage，儲存 key 為 `flag-island-adventure-v1`。

## 執行
以本機靜態伺服器開啟此資料夾（例如 VS Code Live Server），不要直接假設雙擊 HTML 就能完整執行。若瀏覽器出現平台模組載入或素材錯誤，請依交接文件檢查。

## 備份
HAR 網路紀錄未放入此 Repository，以免不必要地公開瀏覽器請求資訊。原始 HAR 請留在私人備份中。
