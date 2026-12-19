# 數迴 Slitherlink

一款在瀏覽器上遊玩的數迴（Slitherlink）邏輯謎題遊戲。

🎮 **線上遊玩：<https://migo0127.github.io/slitherlink/>**

## 專案介紹

數迴是日本 Nikoli 出版社推出的邏輯謎題：玩家把盤面上相鄰的點連起來，最後要連成一條封閉迴圈；格子裡的數字代表這一格的四條邊中，有幾條是迴圈的一部分。

本專案的特色：

- **題目即時生成**：先生成一條合法迴圈當作答案，再推出數字、逐格挖掉，保證每一題都有解，而且只有唯一解，玩家不必靠猜。
- **四種難度**：簡單、中等、困難、深淵。難度依「解題所需的推理技巧等級」判定，而不是依盤面大小。
- **可重現的題目**：同樣的「盤面＋等級＋seed」一定得到同一盤題目，可以透過網址分享給別人。
- **純前端**：以 Vite ＋ Vue 3 ＋ TypeScript 開發，出題在 Web Worker 中執行，部署於 GitHub Pages。

## 開發方式

這個專案是一次「先做系統架構規劃，再交給 AI 實作」的嘗試：

1. **系統架構規劃**：作者先規劃出基礎版本的設計，再與 AI 進行討論，最終完成《數迴遊戲設計文件》。文件涵蓋題目生成流程、資料結構、解題器與難度分級、技術選型、專案結構、部署方式、測試項目與開發路線圖。
2. **AI 實作**：以設計文件為依據，由 AI（Claude）完成專案的程式碼、註解與測試。

設計文件：[docs/design.md](docs/design.md)

## 版本資訊

| 項目 | 版本 |
|---|---|
| Node.js | 20.19.2（`.nvmrc`、`package.json` 的 `volta` 設定） |
| npm | 10.8.2 |
| Vue | 3.5.48 |
| Vite | 7.3.8 |
| TypeScript | 5.8.3 |
| Pinia | 3.0.4 |
| Vue Router | 4.6.5 |
| Vitest | 3.2.7 |

> Vite 7 需要 Node.js 20.19 以上或 22.12 以上。使用 nvm 可執行 `nvm use`；使用 Volta 時進入專案資料夾會自動切換版本。

## 指令

```bash
npm install        # 安裝套件
npm run dev        # 開發伺服器 http://localhost:5173/slitherlink/
npm test           # Vitest（監看模式）；CI 用 npm test -- --run
npm run build      # 型別檢查＋打包到 dist/
```

## 專案結構

```
src/
├── core/                 # 純 TS，不 import 任何 Vue 相關套件（可在 Worker／Node 執行）
│   ├── types.ts          # Grid、EdgeState、Puzzle、Level
│   ├── rng.ts            # 可重現亂數（mulberry32）、洗牌
│   ├── geometry.ts       # 格子／點／邊的編號與對應關係
│   ├── loop.ts           # 階段一：區域成長法生成迴圈、拐點計算
│   ├── clues.ts          # 階段二：計算數字；圈內表 ↔ 邊狀態換算
│   ├── rules.ts          # 推理規則（格子、點、迴圈、相鄰 3、奇偶）
│   ├── solver.ts         # 唯一解解題器（回溯搜尋，數到 2 就停）
│   ├── techniques.ts     # 技巧解題器（L1～L4 難度判定、推理下一步）
│   ├── hints.ts          # 提示系統、顯示答案
│   ├── generator.ts      # 串起完整出題流程、等級設定
│   └── validate.ts       # 過關判定、數字滿足判定
├── worker/generate.worker.ts   # 出題 Web Worker
├── services/generateClient.ts  # 呼叫 Worker（含逾時）
├── stores/game.ts        # Pinia：盤面、復原／重做、出題、提示、顯示答案
├── components/GameBoard.vue    # SVG 盤面與操作
├── views/PlayView.vue    # 遊戲畫面
└── router/index.ts       # Hash 模式路由
tests/                    # Vitest
docs/design.md            # 設計文件
.github/workflows/deploy.yml    # push 到 main → 測試 → 打包 → 部署
```
