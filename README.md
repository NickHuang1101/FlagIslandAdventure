# 旗子島勇者｜搶救版

這是從原始 ChatGPT 網頁遊戲保存下來的初始搶救版本，後續由 Claude Code 接手維護與修復。

## 如何還原原始碼

本 Repository 將原始 ZIP 以 Base64 分段方式保存，避免單次上傳截斷。請在 Repository 根目錄執行：

```bash
python tools/restore_bundle.py
```

執行後會產生：
- `FlagIslandAdventure-source-only.zip`
- `recovered-source/index.html`
- `recovered-source/game.js`
- `recovered-source/game.css`
- `recovered-source/star-island.js`
- `recovered-source/CLAUDE_開工提示詞.md`
- `recovered-source/README_交接說明.md`

## 搶救版限制與待辦

- 目前尚缺 `battle-characters.svg`，需要檢查引用並補齊或調整。
- 尚未確認所有動態載入的圖片、音效及外部服務依賴。
- `index.html` 仍含原始 ChatGPT Sites 網站平台的模組載入程式；本機獨立執行需進一步檢查並移除或替代平台依賴。
- 遊戲使用 localStorage，儲存 key 為 `flag-island-adventure-v1`。
- 本 Repository 是搶救備份，不代表遊戲已完成離線化或完整功能驗收。

## 隱私與備份

HAR 網路紀錄未放入此 Repository，以避免不必要地公開瀏覽器請求資訊。原始 HAR 請保留在私人備份中。
