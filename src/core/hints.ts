/**
 * 提示系統與顯示答案
 *
 * 提示的順序：
 *   1. 先檢查玩家已經畫的線與 × 是否和答案不同 → 有的話先指出那條邊
 *      （盤面一旦和答案不同，推理就可能推出矛盾，必須先處理）
 *   2. 用技巧解題器找「下一步」：用最簡單的技巧推出一條新的邊，並說明用了哪個技巧
 *   3. 萬一技巧推不出來，就直接告訴玩家一條邊的答案
 */
import { EdgeState, type Puzzle } from './types'
import { gridToEdges, solutionToGrid } from './clues'
import { type TechniqueId, type TechLevel, findDeduction } from './techniques'

/** 提示的種類 */
export type Hint =
  /** 玩家標記的邊和答案不同 */
  | { kind: 'mismatch'; edge: number; expected: EdgeState.Line | EdgeState.Cross }
  /** 用推理技巧推出的一步 */
  | { kind: 'deduction'; edge: number; state: EdgeState.Line | EdgeState.Cross; technique: TechniqueId; level: TechLevel }
  /** 推理推不出來，直接給一條邊的答案 */
  | { kind: 'reveal'; edge: number; state: EdgeState.Line | EdgeState.Cross }
  /** 沒有可以提示的邊（所有邊都已正確決定） */
  | { kind: 'none' }

/** 每個技巧的名稱與一句話說明 */
export const TECHNIQUE_INFO: Record<TechniqueId, { name: string; reason: string }> = {
  cell: { name: '格子約束', reason: '旁邊數字的線數已經滿足，或剩下的邊剛好都要畫線' },
  vertex: { name: '點約束', reason: '每個點只能接 0 條或 2 條線' },
  loop: { name: '迴圈約束', reason: '這條線畫下去會提早封閉迴圈' },
  adjacentThrees: { name: '3 的組合', reason: '相鄰或斜對角的兩個 3 有固定的畫法' },
  parity: { name: '奇偶推理', reason: '由兩側格子在圈內或圈外的關係決定' },
  trial: { name: '假設推理', reason: '假設成相反的狀態，往下推會出現矛盾' },
}

/** 由題目的 solution（圈內表）換算答案中每條邊的狀態 */
export function solutionEdges(puzzle: Puzzle): Int8Array {
  return gridToEdges(solutionToGrid(puzzle.solution))
}

/**
 * 依目前盤面產生一個提示。
 * @param puzzle 題目（含答案）
 * @param edges  玩家目前每條邊的狀態
 */
export function getHint(puzzle: Puzzle, edges: ArrayLike<number>): Hint {
  const answer = solutionEdges(puzzle)

  // 1. 玩家標記和答案不同的邊（未知的邊不算）
  for (let e = 0; e < answer.length; e++) {
    if (edges[e] !== EdgeState.Unknown && edges[e] !== answer[e]) {
      return { kind: 'mismatch', edge: e, expected: answer[e] as EdgeState.Line | EdgeState.Cross }
    }
  }

  // 2. 用推理技巧找下一步
  const d = findDeduction(puzzle.clues, edges)
  if (d) return { kind: 'deduction', ...d }

  // 3. 推不出來時，直接給第一條還沒決定、且答案為有線的邊（沒有就給任一條未知邊）
  let fallback = -1
  for (let e = 0; e < answer.length; e++) {
    if (edges[e] !== EdgeState.Unknown) continue
    if (answer[e] === EdgeState.Line) return { kind: 'reveal', edge: e, state: EdgeState.Line }
    if (fallback === -1) fallback = e
  }
  if (fallback !== -1) return { kind: 'reveal', edge: fallback, state: EdgeState.Cross }
  return { kind: 'none' }
}

/** 把提示轉成顯示給玩家的一句話 */
export function hintMessage(hint: Hint): string {
  const stateText = (s: EdgeState) => (s === EdgeState.Line ? '一定有線' : '一定沒有線')
  switch (hint.kind) {
    case 'mismatch':
      return hint.expected === EdgeState.Line
        ? '提示：標示的這條邊和答案不同，這裡其實有線。'
        : '提示：標示的這條線不在答案裡，可以把它收回。'
    case 'deduction': {
      const info = TECHNIQUE_INFO[hint.technique]
      // 格子約束分兩種方向，依推出的狀態給更明確的原因
      const reason =
        hint.technique === 'cell'
          ? hint.state === EdgeState.Cross
            ? '旁邊數字的線數已經滿足'
            : '旁邊的數字還缺線，剩下的邊都要畫上'
          : info.reason
      return `提示（L${hint.level}・${info.name}）：這條邊${stateText(hint.state)}，因為${reason}。`
    }
    case 'reveal':
      return `提示：這條邊${stateText(hint.state)}。`
    case 'none':
      return '目前所有的邊都已經正確決定了。'
  }
}
