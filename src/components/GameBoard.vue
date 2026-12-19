<!--
  SVG 盤面與操作
  - 左鍵點擊邊：空白 → 畫線 → 打 × → 空白
  - 右鍵點擊邊：反向循環
  - 每條邊的點擊判定區是以邊為中心的菱形，比畫出來的線粗很多，手機上也好點
  - 某格的線數剛好等於數字時，數字變淡
  - 提示：在指定的邊上畫一條會閃爍的粗色帶（黃色＝推理提示，紅色＝和答案不同）
-->
<script setup lang="ts">
import { computed } from 'vue'
import { EdgeState, type Puzzle } from '../core/types'
import { getGeometry } from '../core/geometry'

const props = defineProps<{
  puzzle: Puzzle
  /** 每條邊的狀態，索引為邊的編號 */
  edges: EdgeState[]
  /** 每一格的數字是否已滿足 */
  satisfied: boolean[]
  /** 已過關（改變線的顏色） */
  solved: boolean
  /** 已按「顯示答案」（線改用另一種顏色，和自己解出的區分） */
  revealed?: boolean
  /** 提示要標記的邊；hint＝推理提示，mismatch＝和答案不同 */
  hintMark?: { edge: number; kind: 'hint' | 'mismatch' } | null
}>()

const emit = defineEmits<{
  /** 玩家點了一條邊；reverse 為右鍵 */
  toggle: [edge: number, reverse: boolean]
}>()

/** 一格的邊長（SVG 座標單位，實際大小由 viewBox 縮放） */
const CELL = 40
/** 盤面四周留白 */
const PAD = 16

const geo = computed(() => getGeometry(props.puzzle.width, props.puzzle.height))
const viewBox = computed(
  () => `0 0 ${props.puzzle.width * CELL + PAD * 2} ${props.puzzle.height * CELL + PAD * 2}`,
)

/** 點 (x, y) 的 SVG 座標 */
const px = (x: number) => PAD + x * CELL
const py = (y: number) => PAD + y * CELL

/** 每條邊的繪圖資料：兩端點座標、中心點、菱形點擊判定區 */
const edgeShapes = computed(() => {
  const g = geo.value
  const w1 = g.w + 1
  const half = CELL / 2
  return Array.from({ length: g.edgeCount }, (_, e) => {
    const a = g.edgeVertices[e * 2]
    const b = g.edgeVertices[e * 2 + 1]
    const x1 = px(a % w1), y1 = py(Math.floor(a / w1))
    const x2 = px(b % w1), y2 = py(Math.floor(b / w1))
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2
    // 菱形：兩個端點＋垂直方向各外推半格，所有菱形剛好鋪滿整個盤面
    const isH = e < g.hCount
    const hit = isH
      ? `${x1},${y1} ${cx},${cy - half} ${x2},${y2} ${cx},${cy + half}`
      : `${x1},${y1} ${cx + half},${cy} ${x2},${y2} ${cx - half},${cy}`
    return { e, x1, y1, x2, y2, cx, cy, hit }
  })
})

/** 所有的點 */
const dots = computed(() => {
  const list: { x: number; y: number }[] = []
  for (let y = 0; y <= props.puzzle.height; y++)
    for (let x = 0; x <= props.puzzle.width; x++) list.push({ x: px(x), y: py(y) })
  return list
})

/** 有數字的格子 */
const clueCells = computed(() => {
  const list: { x: number; y: number; n: number; done: boolean }[] = []
  props.puzzle.clues.forEach((row, y) =>
    row.forEach((n, x) => {
      if (n >= 0) {
        list.push({
          x: px(x) + CELL / 2,
          y: py(y) + CELL / 2,
          n,
          done: props.satisfied[y * props.puzzle.width + x],
        })
      }
    }),
  )
  return list
})

/** × 的半徑 */
const X = 4

/** 提示標記的繪圖資料（沒有提示時為 null） */
const hintShape = computed(() => {
  const m = props.hintMark
  return m ? { ...edgeShapes.value[m.edge], kind: m.kind } : null
})
</script>

<template>
  <svg class="board" :viewBox="viewBox" :class="{ solved: solved && !revealed, revealed }" @contextmenu.prevent>
    <!-- 提示標記：畫在最底層，線與數字疊在它上面 -->
    <line
      v-if="hintShape"
      class="hint-mark"
      :class="hintShape.kind"
      :x1="hintShape.x1" :y1="hintShape.y1" :x2="hintShape.x2" :y2="hintShape.y2"
    />

    <!-- 數字 -->
    <text
      v-for="(c, i) in clueCells"
      :key="'c' + i"
      class="clue"
      :class="{ done: c.done }"
      :x="c.x"
      :y="c.y"
    >{{ c.n }}</text>

    <!-- 線與 × -->
    <template v-for="s in edgeShapes" :key="'e' + s.e">
      <line
        v-if="edges[s.e] === EdgeState.Line"
        class="line"
        :x1="s.x1" :y1="s.y1" :x2="s.x2" :y2="s.y2"
      />
      <g v-else-if="edges[s.e] === EdgeState.Cross" class="cross">
        <line :x1="s.cx - X" :y1="s.cy - X" :x2="s.cx + X" :y2="s.cy + X" />
        <line :x1="s.cx - X" :y1="s.cy + X" :x2="s.cx + X" :y2="s.cy - X" />
      </g>
    </template>

    <!-- 點 -->
    <circle v-for="(d, i) in dots" :key="'d' + i" class="dot" :cx="d.x" :cy="d.y" r="2.5" />

    <!-- 點擊判定區（透明，疊在最上層） -->
    <polygon
      v-for="s in edgeShapes"
      :key="'h' + s.e"
      class="hit"
      :points="s.hit"
      @click="emit('toggle', s.e, false)"
      @contextmenu.prevent="emit('toggle', s.e, true)"
    />
  </svg>
</template>

<style scoped>
.board {
  width: 100%;
  max-width: 640px;
  max-height: 75vh;
  user-select: none;
  touch-action: manipulation; /* 避免手機雙擊縮放 */
}
.clue {
  font-size: 22px;
  text-anchor: middle;
  dominant-baseline: central;
  fill: var(--fg);
  transition: opacity 0.15s;
}
.clue.done {
  opacity: 0.3;
}
.line {
  stroke: var(--line);
  stroke-width: 5;
  stroke-linecap: round;
}
.solved .line {
  stroke: var(--success);
}
/* 顯示答案：線改成灰色，和自己解出的綠色區分 */
.revealed .line {
  stroke: #8a8f98;
}
/* 提示標記：圓頭粗色帶，持續閃爍吸引注意 */
.hint-mark {
  stroke-width: 14;
  stroke-linecap: round;
  animation: hint-pulse 1s ease-in-out infinite alternate;
}
.hint-mark.hint {
  stroke: #f5b301; /* 黃色：推理提示 */
}
.hint-mark.mismatch {
  stroke: #e74c3c; /* 紅色：和答案不同 */
}
@keyframes hint-pulse {
  from {
    opacity: 0.25;
  }
  to {
    opacity: 0.7;
  }
}
.cross line {
  stroke: var(--cross);
  stroke-width: 1.5;
}
.dot {
  fill: var(--fg);
}
.hit {
  fill: transparent;
  cursor: pointer;
}
.hit:hover {
  fill: var(--hover);
}
</style>
