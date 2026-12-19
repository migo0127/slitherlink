<!--
  遊戲畫面（由上而下，詳見 docs/design.md 第 10.9 節）
  - 設定列：寬、高、等級、seed（「seed」與輸入框之間的「?」滑鼠移上去會顯示說明泡泡）、出題、隨機新題
  - 狀態列：過關、已顯示答案、提示文字等訊息；固定兩行高，避免下方跳動
  - 盤面區：SVG 盤面；出題中時舊盤面隱藏但保留大小，中央顯示 loading
  - 操作按鈕：復原／重做／清除／顯示答案（「提示」按鈕由 SHOW_HINT_BUTTON 控制，目前隱藏）
  - 說明卡片：規則、左鍵／右鍵操作表、小提示
  題目參數同步到網址（例如 #/play?w=7&h=7&lv=medium&seed=123），方便分享與重現。
-->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GameBoard from '../components/GameBoard.vue'
import { useGameStore } from '../stores/game'
import { LEVELS, LEVEL_CONFIG, isSizeAllowed } from '../core/generator'
import { randomSeed } from '../core/rng'
import type { Level } from '../core/types'

const game = useGameStore()
const route = useRoute()
const router = useRouter()

/** 可選的盤面邊長 */
const SIZES = Array.from({ length: 11 }, (_, i) => i + 5) // 5～15

// ── 表單狀態（預設值：路線圖 MVP 的 7×7 中等） ──
const width = ref(7)
const height = ref(7)
const level = ref<Level>('medium')
const seed = ref(randomSeed())

/** seed 的說明文字（滑鼠移到「?」上時，以提示泡泡顯示） */
const SEED_HELP =
  'seed（亂數種子）決定題目的內容：同樣的「寬、高、等級、seed」一定會出同一題。' +
  '把網址傳給朋友，對方就能玩到同一題；也可以輸入日期（例如 20261219）當作每日一題。'

/** 盤面與等級互相限制：目前盤面可選的等級 */
const levelAllowed = (lv: Level) => isSizeAllowed(lv, width.value, height.value)
/** 目前等級可選的盤面邊長 */
const sizeAllowed = (n: number) => n >= LEVEL_CONFIG[level.value].minSize

const canGenerate = computed(() => levelAllowed(level.value) && !game.generating)

/**
 * 是否顯示「提示」按鈕（含操作說明中對應的說明）。
 * 功能本身保留（store 的 requestHint、core/hints.ts 都還在），只是暫時不放在畫面上；
 * 要重新開放時把這裡改成 true 即可。
 */
const SHOW_HINT_BUTTON = false

/** 提示／顯示答案可用的時機：有盤面、不在出題中、還沒完成 */
const canHelp = computed(() => !!game.puzzle && !game.generating && !game.solved)

/**
 * 顯示答案前先確認，避免誤按。
 * 使用瀏覽器內建的確認對話框：位置與外觀由瀏覽器決定，網頁的 CSS 無法控制。
 */
function confirmReveal() {
  if (window.confirm('確定要顯示答案嗎？目前畫的線會被答案取代，這一題就結束了。')) {
    game.revealSolution()
  }
}

/** 從網址讀取參數；格式不對就沿用預設值 */
function readQuery() {
  const q = route.query
  const num = (v: unknown, def: number) => {
    const n = Number(v)
    return Number.isInteger(n) && n > 0 ? n : def
  }
  width.value = Math.min(15, num(q.w, width.value))
  height.value = Math.min(15, num(q.h, height.value))
  if (typeof q.lv === 'string' && (LEVELS as string[]).includes(q.lv)) level.value = q.lv as Level
  seed.value = num(q.seed, seed.value)
}

/** 依目前設定出題，並把參數寫回網址 */
function generate() {
  if (!canGenerate.value) return
  router.replace({
    query: { w: width.value, h: height.value, lv: level.value, seed: seed.value },
  })
  game.newPuzzle(width.value, height.value, level.value, seed.value)
}

/** 換一個隨機 seed 再出題 */
function generateRandom() {
  seed.value = randomSeed()
  generate()
}

/** 鍵盤快捷鍵：Ctrl+Z 復原、Ctrl+Y／Ctrl+Shift+Z 重做 */
function onKey(ev: KeyboardEvent) {
  if (!(ev.ctrlKey || ev.metaKey)) return
  const k = ev.key.toLowerCase()
  if (k === 'z' && !ev.shiftKey) { game.undo(); ev.preventDefault() }
  else if (k === 'y' || (k === 'z' && ev.shiftKey)) { game.redo(); ev.preventDefault() }
}

onMounted(() => {
  readQuery()
  // 網址中的等級與盤面不相容時，自動調整盤面到最小允許值
  const min = LEVEL_CONFIG[level.value].minSize
  width.value = Math.max(width.value, min)
  height.value = Math.max(height.value, min)
  generate()
  window.addEventListener('keydown', onKey)
})
onUnmounted(() => window.removeEventListener('keydown', onKey))

// 換等級時，若盤面太小就自動放大到該等級的最小盤面
watch(level, (lv) => {
  const min = LEVEL_CONFIG[lv].minSize
  if (width.value < min) width.value = min
  if (height.value < min) height.value = min
})
</script>

<template>
  <main class="play">
    <h1>數迴 Slitherlink</h1>

    <!-- 出題設定 -->
    <form class="controls" @submit.prevent="generate">
      <label>
        寬
        <select v-model.number="width">
          <option v-for="n in SIZES" :key="n" :value="n" :disabled="!sizeAllowed(n)">{{ n }}</option>
        </select>
      </label>
      <label>
        高
        <select v-model.number="height">
          <option v-for="n in SIZES" :key="n" :value="n" :disabled="!sizeAllowed(n)">{{ n }}</option>
        </select>
      </label>
      <label>
        等級
        <select v-model="level">
          <option v-for="lv in LEVELS" :key="lv" :value="lv" :disabled="!levelAllowed(lv)">
            {{ LEVEL_CONFIG[lv].label }}
          </option>
        </select>
      </label>
      <!--
        seed 欄位：文字「seed」→「?」→ 輸入框。
        「?」不放進 <label> 裡，否則說明文字會被算進輸入框的名稱；改用 for/id 連結文字與輸入框。
      -->
      <span class="field">
        <label for="seed-input">seed</label>
        <!--
          seed 說明：滑鼠移到「?」上時顯示提示泡泡。
          用 CSS 的 :hover／:focus-within 控制顯示，鍵盤 Tab 到「?」或手機點一下也會出現。
        -->
        <span class="tip">
          <button type="button" class="tip-icon" aria-describedby="seed-tip" aria-label="seed 說明">?</button>
          <span id="seed-tip" role="tooltip" class="tip-bubble">{{ SEED_HELP }}</span>
        </span>
        <input id="seed-input" v-model.number="seed" type="number" min="0" class="seed" />
      </span>
      <button type="submit" :disabled="!canGenerate">出題</button>
      <button type="button" :disabled="game.generating" @click="generateRandom">隨機新題</button>
    </form>

    <!--
      狀態訊息：這一行永遠保留（內容為空時也佔著高度），訊息出現或消失時下方不會跳動。
      「出題中」改顯示在盤面區域內，不放在這裡。
    -->
    <p
      class="status"
      :class="{
        error: !!game.error,
        success: !game.error && game.solved && !game.revealed,
        hint: !!game.hintText,
      }"
    >
      <template v-if="game.generating"></template>
      <template v-else-if="game.error">{{ game.error }}</template>
      <template v-else-if="game.revealed">已顯示答案。按「隨機新題」再挑戰一題吧！</template>
      <template v-else-if="game.solved">🎉 過關！</template>
      <template v-else-if="game.hintText">{{ game.hintText }}</template>
      <template v-else-if="game.notice">{{ game.notice }}</template>
    </p>

    <!--
      盤面區域：出題中時，舊盤面以 visibility: hidden 隱藏但仍佔著原本的大小，
      再把「出題中…」疊在同一塊區域的正中央，因此下方的按鈕與說明不會移動。
    -->
    <div class="board-area" :class="{ loading: game.generating }">
      <GameBoard
        v-if="game.puzzle"
        class="board-content"
        :puzzle="game.puzzle"
        :edges="game.edges"
        :satisfied="game.satisfied"
        :solved="game.solved"
        :revealed="game.revealed"
        :hint-mark="game.hintMark"
        @toggle="game.cycleEdge"
      />
      <!-- 第一次出題前還沒有盤面：放一個依目前寬高比例的空白區塊佔位 -->
      <div v-else class="board-placeholder" :style="{ aspectRatio: `${width} / ${height}` }" />

      <!-- 出題中的覆蓋層 -->
      <div v-if="game.generating" class="loading-overlay" role="status" aria-live="polite">
        <span class="spinner" aria-hidden="true" />
        <span class="loading-text">出題中…</span>
        <span v-if="level === 'abyss'" class="loading-hint">深淵題需要較長時間，約 10～30 秒</span>
      </div>
    </div>

    <!-- 操作按鈕：永遠顯示（沒有盤面或出題中時停用），避免出現／消失造成跳動 -->
    <div class="actions">
      <button :disabled="!game.canUndo || game.generating" @click="game.undo">復原</button>
      <button :disabled="!game.canRedo || game.generating" @click="game.redo">重做</button>
      <button :disabled="!game.puzzle || game.generating" @click="game.clearBoard">清除</button>
      <button v-if="SHOW_HINT_BUTTON" :disabled="!canHelp" @click="game.requestHint">提示</button>
      <button :disabled="!canHelp" @click="confirmReveal">顯示答案</button>
    </div>

    <!-- 遊戲規則與操作說明：固定顯示在最下方 -->
    <section class="guide" aria-label="遊戲規則與操作說明">
      <h2>規則</h2>
      <p>把點連成<strong>一條封閉迴圈</strong>，不分岔、不交叉。數字＝該格四邊中有幾條線。</p>

      <h2>操作</h2>
      <table>
        <thead>
          <tr><th>邊的狀態</th><th>左鍵</th><th>右鍵</th></tr>
        </thead>
        <tbody>
          <tr><td>空白</td><td>畫線</td><td>打 ×</td></tr>
          <tr><td>有線</td><td>改成 ×</td><td>收回</td></tr>
          <tr><td>×</td><td>清除</td><td>畫線</td></tr>
        </tbody>
      </table>

      <h2>小提示</h2>
      <ul>
        <li>點兩點之間任何位置即可。</li>
        <li>線數等於數字時，數字變淡（0 需四邊打 ×）。</li>
        <li>Ctrl+Z 復原、Ctrl+Y 重做。</li>
        <li v-if="SHOW_HINT_BUTTON">「提示」會在盤面上標出一條邊並說明原因：黃色是可以推出的下一步，紅色是和答案不同的地方。</li>
        <li>「顯示答案」會直接畫出整條迴圈，這一題就結束了。</li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.play {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 16px;
}
h1 {
  margin: 0;
  font-size: 1.6rem;
}
.controls,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: center;
}
.seed {
  width: 9em;
}
/* seed 欄位：文字、「?」、輸入框排成一列，間距略小於欄位之間 */
.field {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
/* 狀態訊息：固定兩行高，提示文字較長換行時，下方的盤面也不會跳動 */
.status {
  margin: 0;
  max-width: 640px;
  min-height: 3em;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}
/* 提示文字：黃色底的圓角標籤，和盤面上的黃色標記呼應 */
.status.hint {
  padding: 0 12px;
  border-radius: 6px;
  background: rgba(245, 179, 1, 0.14);
}

/* ── 盤面區域與出題中的覆蓋層 ─────────────────── */
/* 盤面區域：覆蓋層以它為定位基準 */
.board-area {
  position: relative;
  width: 100%;
  max-width: 640px;
  display: flex;
  justify-content: center;
}
/* 出題中：盤面隱藏但保留佔位（visibility 不影響版面，display: none 才會） */
.board-area.loading .board-content {
  visibility: hidden;
}
/* 還沒有盤面時的佔位區塊，大小與盤面的上限一致 */
.board-placeholder {
  width: 100%;
  max-height: 75vh;
}
/* 覆蓋層：鋪滿整個盤面區域，內容置中 */
.loading-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--fg);
}
/* 旋轉的圓圈 */
.spinner {
  width: 36px;
  height: 36px;
  border: 4px solid var(--hover);
  border-top-color: var(--line);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.loading-text {
  font-size: 1.1rem;
}
.loading-hint {
  font-size: 0.85rem;
  opacity: 0.7;
}
.error {
  color: var(--error);
}
.success {
  color: var(--success);
  font-weight: bold;
}
/* ── seed 說明的提示泡泡 ───────────────────────── */
/* 外層容器：作為提示泡泡的定位基準 */
.tip {
  position: relative;
  display: inline-flex;
  align-items: center;
}
/* 「?」圖示：主題藍色的細框小圓，滑鼠移上去時填滿 */
.tip-icon {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 1.5px solid var(--line);
  border-radius: 50%;
  background: transparent;
  color: var(--line);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  cursor: help;
  transition: background-color 0.15s, color 0.15s;
}
.tip:hover .tip-icon,
.tip-icon:focus-visible {
  background: var(--line);
  color: #fff;
  outline: none;
}
/* 提示泡泡：深色圓角卡片，出現在「?」正下方，平常隱藏 */
.tip-bubble {
  position: absolute;
  top: calc(100% + 10px);
  left: 50%;
  z-index: 10;
  width: 280px;
  padding: 10px 14px;
  border-radius: 8px;
  background: #2b2f36;
  color: #f5f5f5;
  font-size: 0.85rem;
  line-height: 1.6;
  text-align: left;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
  opacity: 0;
  visibility: hidden;
  transform: translate(-50%, -4px);
  transition: opacity 0.15s, transform 0.15s, visibility 0.15s;
  pointer-events: none;
}
/* 泡泡上方的小三角形箭頭，指向「?」 */
.tip-bubble::before {
  content: '';
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 6px solid transparent;
  border-bottom-color: #2b2f36;
}
/* 滑鼠移入、或以鍵盤／點擊取得焦點時，淡入並往下滑出 */
.tip:hover .tip-bubble,
.tip:focus-within .tip-bubble {
  opacity: 1;
  visibility: visible;
  transform: translate(-50%, 0);
}
/* ── 操作說明 ─────────────────────────────────── */
/* 說明區塊：盤面下方的白底圓角卡片，寬度與盤面一致 */
.guide {
  box-sizing: border-box;
  width: 100%;
  max-width: 640px;
  padding: 14px 18px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06);
  font-size: 0.9rem;
  line-height: 1.6;
  text-align: left;
}
.guide h2 {
  margin: 10px 0 4px;
  font-size: 0.95rem;
  color: var(--line);
}
.guide h2:first-of-type {
  margin-top: 0;
}
.guide p,
.guide ul {
  margin: 0;
}
.guide ul {
  padding-left: 1.2em;
}
.guide table {
  width: 100%;
  max-width: 360px;
  border-collapse: collapse;
}
.guide th,
.guide td {
  padding: 3px 6px;
  border-bottom: 1px solid #eee;
  text-align: center;
}
.guide th {
  font-weight: 600;
  color: #666;
}
</style>
