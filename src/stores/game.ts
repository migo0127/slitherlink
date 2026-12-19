/**
 * 遊戲狀態（Pinia store）
 * 負責：目前題目、玩家畫的邊、復原／重做紀錄、過關判定、出題流程、提示與顯示答案。
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { EdgeState, type Level, type Puzzle } from '../core/types'
import { getGeometry } from '../core/geometry'
import { isSolved, satisfiedCells } from '../core/validate'
import { type Hint, getHint, hintMessage, solutionEdges } from '../core/hints'
import { requestPuzzle } from '../services/generateClient'

/** 一筆操作紀錄：哪條邊從什麼狀態變成什麼狀態 */
interface Move {
  edge: number
  from: EdgeState
  to: EdgeState
}

export const useGameStore = defineStore('game', () => {
  // ── 狀態 ───────────────────────────────────────────
  /** 目前題目（題目本身不會變動，用 shallowRef 避免深層追蹤） */
  const puzzle = shallowRef<Puzzle | null>(null)
  /** 玩家畫的每條邊的狀態，索引為邊的編號（見 core/geometry.ts） */
  const edges = ref<EdgeState[]>([])
  /** 復原堆疊（無限次） */
  const undoStack = ref<Move[]>([])
  /** 重做堆疊；做了新的操作就清空 */
  const redoStack = ref<Move[]>([])
  /** 是否正在出題 */
  const generating = ref(false)
  /** 出題錯誤訊息 */
  const error = ref<string | null>(null)
  /** 實際達到的技巧等級沒有剛好等於目標時，提示玩家 */
  const notice = ref<string | null>(null)
  /** 目前顯示中的提示；玩家做了任何操作就清除 */
  const hint = ref<Hint | null>(null)
  /** 是否已按「顯示答案」：顯示答案後不算過關，盤面也會鎖定 */
  const revealed = ref(false)
  /** 出題請求的流水號：只採用最後一次請求的結果 */
  let requestId = 0

  // ── 衍生狀態 ────────────────────────────────────────
  /** 盤面是否已完成（玩家自己解出，或按了顯示答案） */
  const solved = computed(() => (puzzle.value ? isSolved(puzzle.value.clues, edges.value) : false))
  /** 提示標記的邊與種類（給盤面畫標記用）；沒有提示時為 null */
  const hintMark = computed(() => {
    const h = hint.value
    if (!h || h.kind === 'none') return null
    return { edge: h.edge, kind: h.kind === 'mismatch' ? ('mismatch' as const) : ('hint' as const) }
  })
  /** 提示的文字 */
  const hintText = computed(() => (hint.value ? hintMessage(hint.value) : null))
  /** 每一格的數字是否已滿足（用於讓數字變淡） */
  const satisfied = computed(() => (puzzle.value ? satisfiedCells(puzzle.value.clues, edges.value) : []))
  const canUndo = computed(() => undoStack.value.length > 0)
  const canRedo = computed(() => redoStack.value.length > 0)

  // ── 操作 ───────────────────────────────────────────
  /** 載入一盤題目並清空盤面 */
  function load(p: Puzzle) {
    puzzle.value = p
    edges.value = Array(getGeometry(p.width, p.height).edgeCount).fill(EdgeState.Unknown)
    undoStack.value = []
    redoStack.value = []
    hint.value = null
    revealed.value = false
  }

  /** 設定一條邊的狀態，並記錄到復原堆疊 */
  function setEdge(edge: number, to: EdgeState) {
    const from = edges.value[edge]
    if (from === to || solved.value) return // 過關（或顯示答案）後鎖定盤面
    edges.value[edge] = to
    undoStack.value.push({ edge, from, to })
    redoStack.value = []
    hint.value = null // 盤面變了，舊的提示不再適用
  }

  /**
   * 點擊邊時的三態循環：空白 → 畫線 → 打 × → 空白
   * reverse 為 true（右鍵）時反向循環：空白 → 打 × → 畫線 → 空白
   */
  function cycleEdge(edge: number, reverse = false) {
    const order = reverse
      ? [EdgeState.Unknown, EdgeState.Cross, EdgeState.Line]
      : [EdgeState.Unknown, EdgeState.Line, EdgeState.Cross]
    const i = order.indexOf(edges.value[edge])
    setEdge(edge, order[(i + 1) % 3])
  }

  function undo() {
    const m = undoStack.value.pop()
    if (!m) return
    edges.value[m.edge] = m.from
    redoStack.value.push(m)
    hint.value = null
  }

  function redo() {
    const m = redoStack.value.pop()
    if (!m) return
    edges.value[m.edge] = m.to
    undoStack.value.push(m)
    hint.value = null
  }

  /**
   * 提示：在盤面上標出一條邊並說明原因。
   * 會先指出和答案不同的標記，再用推理技巧找下一步（見 core/hints.ts）。
   * 畫面上的「提示」按鈕目前由 PlayView.vue 的 SHOW_HINT_BUTTON 隱藏，功能本身保留。
   */
  function requestHint() {
    if (!puzzle.value || solved.value) return
    hint.value = getHint(puzzle.value, edges.value)
  }

  /**
   * 顯示答案：把盤面換成正確答案並鎖定盤面。
   * 只畫出答案的線，其餘的邊留白（全部打 × 會讓盤面很雜亂）。
   * 清空復原紀錄，避免復原到一半又能繼續作答。
   */
  function revealSolution() {
    if (!puzzle.value) return
    edges.value = Array.from(solutionEdges(puzzle.value), (s) =>
      s === EdgeState.Line ? EdgeState.Line : EdgeState.Unknown,
    )
    undoStack.value = []
    redoStack.value = []
    hint.value = null
    revealed.value = true
  }

  /** 清除盤面上所有的線與 ×（可以用復原救回來：逐條記錄） */
  function clearBoard() {
    edges.value.forEach((s, e) => {
      if (s !== EdgeState.Unknown) setEdge(e, EdgeState.Unknown)
    })
  }

  /** 透過 Web Worker 出一盤新題目 */
  async function newPuzzle(width: number, height: number, level: Level, seed: number) {
    const id = ++requestId
    generating.value = true
    error.value = null
    notice.value = null
    try {
      const result = await requestPuzzle({ width, height, level, seed })
      if (id !== requestId) return // 已經有更新的請求，丟掉這次的結果
      load(result.puzzle)
      if (!result.exact) {
        notice.value = `這個 seed 沒有生成剛好符合目標難度的題目，目前題目需要的技巧等級為 L${result.achievedRank}`
      }
    } catch (err) {
      if (id !== requestId) return
      error.value = err instanceof Error ? err.message : String(err)
    } finally {
      if (id === requestId) generating.value = false
    }
  }

  return {
    puzzle, edges, generating, error, notice, hint, revealed,
    solved, satisfied, canUndo, canRedo, hintMark, hintText,
    load, setEdge, cycleEdge, undo, redo, clearBoard, newPuzzle, requestHint, revealSolution,
  }
})
