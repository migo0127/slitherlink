/**
 * 唯一解解題器（回溯搜尋）
 *
 * 目的：數出題目有幾個解，最多數到 limit（預設 2）就停止。
 * 挖數字時只需要知道「是不是剛好 1 個解」，所以數到 2 就夠了。
 *
 * 搜尋流程：
 *   solve(state):
 *     propagate(state)                → 套用格子／點／迴圈約束
 *     if 矛盾: return 0
 *     if 所有邊都已決定: return 是否為合法單一迴圈 ? 1 : 0
 *     選一條未知邊 e（優先選「線段端點」上的邊）
 *     分別嘗試 e＝有線、e＝無線，加總解的數量
 *
 * 大盤面（20×20 以上）可以改用 SAT solver。
 */
import { EdgeState } from './types'
import { type Geometry, getGeometry, flattenClues } from './geometry'
import { type Rule, CONTRADICTION, applyRules, cellRule, vertexRule, loopRule, parityRule } from './rules'
import { isSolvedEdges } from './validate'

/**
 * 搜尋時使用的約束（全部都是「一定正確」的推導，不影響解的數量）。
 * 除了設計文件列的格子／點／迴圈約束，再加上奇偶推理：
 * 它能很早就發現矛盾，12×12 以上的盤面搜尋量可以少好幾個數量級。
 */
const SOLVER_RULES: readonly Rule[] = [cellRule, vertexRule, loopRule, parityRule]

/**
 * 找出最多 limit 組解（每組解是一個邊狀態陣列）。
 * @param clues 二維數字陣列，-1 為空白
 * @param limit 找到這麼多組就停止
 */
export function findSolutions(clues: number[][], limit = 2): Int8Array[] {
  const h = clues.length
  const w = clues[0].length
  const geo = getGeometry(w, h)
  const flat = flattenClues(clues)
  const solutions: Int8Array[] = []

  const solve = (edges: Int8Array): void => {
    if (applyRules(geo, flat, edges, SOLVER_RULES) === CONTRADICTION) return
    const e = chooseEdge(geo, edges)
    if (e === -1) {
      // 所有邊都已決定：確認是不是合法的單一迴圈
      if (isSolvedEdges(geo, flat, edges)) solutions.push(edges)
      return
    }
    // 分支一：e 有線
    const withLine = edges.slice()
    withLine[e] = EdgeState.Line
    solve(withLine)
    if (solutions.length >= limit) return
    // 分支二：e 無線（直接沿用目前的陣列，省一次複製）
    edges[e] = EdgeState.Cross
    solve(edges)
  }

  solve(new Int8Array(geo.edgeCount))
  return solutions.slice(0, limit)
}

/** 數出解的數量（最多數到 limit） */
export function countSolutions(clues: number[][], limit = 2): number {
  return findSolutions(clues, limit).length
}

/**
 * 選擇下一條要猜的未知邊。
 * 優先選「已經有一條線接進來的點」上的未知邊：沿著線段往下延伸，
 * 約束最緊、最容易很快推出矛盾，能大幅減少搜尋量。
 * 找不到時就選第一條未知邊；沒有未知邊時回傳 -1。
 */
function chooseEdge(geo: Geometry, edges: Int8Array): number {
  let firstUnknown = -1
  for (let v = 0; v < geo.vertexCount; v++) {
    let lines = 0
    let unknown = -1
    for (const e of geo.vertexEdges[v]) {
      if (edges[e] === EdgeState.Line) lines++
      else if (edges[e] === EdgeState.Unknown) unknown = e
    }
    if (lines === 1 && unknown !== -1) return unknown
    if (firstUnknown === -1 && unknown !== -1) firstUnknown = unknown
  }
  return firstUnknown
}
