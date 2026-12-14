# 旗子島勇者｜3D 版

用 **Blender** 製作 3D 模型、**Three.js** 繪製 3D 海域地圖與戰鬥場景的《旗子島勇者》。
原本所有島嶼、小遊戲、任務、題目、獎勵與存檔都保留不變。

線上遊玩：<https://nickhuang1101.github.io/FlagIslandAdventure/>

## 這次重構了什麼

| 部分 | 以前 | 現在 |
| --- | --- | --- |
| 海域地圖 | Canvas 2D 畫的橢圓小島 + emoji | Three.js 3D 海面（會起伏）、Blender 建模的島嶼、建築、旗子、小船、魚和漩渦 |
| 戰鬥畫面 | 引用遺失的 `battle-characters.svg`（畫面是空的） | Blender 建模的勇者、小廚師勇者和 9 種妖怪，含登場、反擊、閃開、被打中、揮魔法棒動畫 |
| 平台 | ChatGPT Sites 網頁存檔，含平台載入程式 | Vite 打包的獨立靜態網站，自動部署到 GitHub Pages |

- 地圖上的島嶼按鈕仍然是原本的 HTML 按鈕（保留無障礙標籤與禮物小島），3D 模型依同一個螢幕位置放在按鈕下方；直接點 3D 島嶼也可以進入。
- 瀏覽器不支援 WebGL 時，會自動退回原本的 2D 地圖與 emoji 戰鬥角色。
- 所有小遊戲（星光跳跳島、賽車島、尋寶島……）維持原本的 DOM／Canvas 版本。
- 存檔 key 仍是 `flag-island-adventure-v1`。注意：localStorage 依網域分開，舊的 chatgpt.site 進度不會自動出現在 GitHub Pages。

## 專案結構

```
blender/build_models.py   產生所有 3D 模型的 Blender 腳本
public/models/*.glb       腳本輸出的模型（已提交，部署不需要 Blender）
src/main.js               入口
src/legacy/               原本的遊戲邏輯與樣式（只改了地圖與戰鬥的繪製部分）
src/three/                Three.js：共用渲染器、模型載入、3D 地圖、3D 戰鬥
docs/handoff/             搶救時的交接文件與原始 index.html
recovery/, tools/         原始搶救包（Base64 分段）與還原腳本
```

## 本機開發

```bash
npm install
npm run dev        # 開發伺服器
npm run build      # 輸出到 dist/
```

### 重新產生 3D 模型

修改 `blender/build_models.py` 後執行其中一種：

```bash
npm run models                                   # 需要 PATH 上有 blender（4.2 以上）
# 或使用 PyPI 的 Blender Python 模組（Python 3.13）
pip install bpy && python blender/build_models.py
```

輸出會覆蓋 `public/models/world.glb` 和 `public/models/characters.glb`。

## 部署

推送到 `main` 後，`.github/workflows/deploy.yml` 會自動建置並發布到 GitHub Pages
（Repository Settings → Pages → Source 需設為 **GitHub Actions**）。

## 搶救版原始碼

原始 ZIP 以 Base64 分段保存在 `recovery/`，可用 `python tools/restore_bundle.py` 還原。
`src/legacy/` 的第一個 commit 是未修改的原始檔，之後的 diff 就是這次重構的全部改動。
