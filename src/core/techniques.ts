/**
 * 技巧解題器（難度判定；findDeduction() 提供提示系統的「推理下一步」）
 *
 * 難度不是由圈的大小或拐點數決定，而是看
 * 「解完這題最少需要用到的最高推理技巧等級」。
 *
 * 技巧分級（目前實作）：
 *   L1 基本：格子約束（含 0 的四邊無線、角落規則的效果）、點約束
 *   L2 進階：L1 ＋ 避免提早封閉迴圈 ＋ 相鄰 3／斜對角 3
 *   L3 高階：L2 ＋ 奇偶（圈內／圈外）推理
 *   L4 假設：L3 ＋ 試錯推理（假設一條邊，用 L1～L3 推出矛盾就排除；深度 1）
 *
 * TODO（設計文件 9.2）：
 *   - L2「線段延伸到 1、3 格角落」的角點推理
 *   - L3「角點進出推理」、多約束組合推理
 *   - L4 依推理深度再細分
 */
import { EdgeState } from './types'
import { type Geometry, getGeometry, flattenClues } from './geometry'
import {
  type Rule, type RuleResult, CONTRADICTION, NO_CHANGE, CHANGED,
  applyRules, allDecided, cellRule, vertexRule, loopRule, adjacentThreesRule, parityRule,
} from './rules'
import { isSolvedEdges } from './validate'

/** 技巧等級：1～4；5 代表用 L4 也解不出來（視為過難或題目無效） */
export type TechLevel = 1 | 2 | 3 | 4
export const UNSOLVABLE = 5

/** 每個等級可以使用的規則（L4 另外加上試錯推理） */
const RULES_BY_LEVEL: Record<1 | 2 | 3, readonly Rule[]> = {
  1: [cellRule, vertexRule],
  2: [cellRule, vertexRule, loopRule, adjacentThreesRule],
  3: [cellRule, vertexRule, loopRule, adjacentThreesRule, parityRule],
}

/**
 * L4 試錯推理（深度 1）：
 * 對每條未知邊分別假設「有線」與「無線」，用 L1～L3 往下推；
 * 若某個假設推出矛盾，這條邊就一定是另一種狀態。
 * 每確定一條邊就再用 L1～L3 推一次，直到整輪都沒有進展。
 */
function trialRule(geo: Geometry, clues: Int8Array, edges: Int8Array): RuleResult {
  const baseRules = RULES_BY_LEVEL[3]
  let any: RuleResult = NO_CHANGE
  let progress = true
  while (progress) {
    progress = false
    for (const e of trialCandidates(geo, clues, edges)) {
      if (edges[e] !== EdgeState.Unknown) continue // 前面的推理可能已經決定了它
      for (const guess of [EdgeState.Line, EdgeState.Cross]) {
        const copy = edges.slice()
        copy[e] = guess
        if (applyRules(geo, clues, copy, baseRules) !== CONTRADICTION) continue
        // 假設推出矛盾 → 這條邊是另一種狀態
        edges[e] = guess === EdgeState.Line ? EdgeState.Cross : EdgeState.Line
        if (applyRules(geo, clues, edges, baseRules) === CONTRADICTION) return CONTRADICTION
        any = CHANGED
        progress = true
        break
      }
    }
  }
  return any
}

/**
 * 試錯推理要嘗試的未知邊，依「最可能很快推出矛盾」排序：
 *   1. 線段端點上的邊（已經有一條線接進來的點）
 *   2. 有數字的格子上的邊
 *   3. 其餘未知邊
 * 先試約束最緊的邊，通常很快就能找到突破口，不必把整盤每條邊都試過。
 */
function trialCandidates(geo: Geometry, clues: Int8Array, edges: Int8Array): number[] {
  const priority = new Uint8Array(geo.edgeCount) // 0＝已決定，數字越大越優先
  for (let e = 0; e < geo.edgeCount; e++) if (edges[e] === EdgeState.Unknown) priority[e] = 1
  for (let c = 0; c < geo.cellCount; c++) {
    if (clues[c] < 0) continue
    for (let k = 0; k < 4; k++) {
      const e = geo.cellEdges[c * 4 + k]
      if (priority[e] === 1) priority[e] = 2
    }
  }
  for (let v = 0; v < geo.vertexCount; v++) {
    const list = geo.vertexEdges[v]
    if (list.some((e) => edges[e] === EdgeState.Line)) {
      for (const e of list) if (priority[e] > 0) priority[e] = 3
    }
  }
  const result: number[] = []
  for (const p of [3, 2, 1]) for (let e = 0; e < geo.edgeCount; e++) if (priority[e] === p) result.push(e)
  return result
}

/**
 * 判定題目需要的最高技巧等級。
 * 依序用 L1、L2、L3、L4 的技巧推理（後一級沿用前一級推出的盤面），
 * 盤面一被完全解出就回傳當下的等級。
 *
 * @param clues    二維數字陣列，-1 為空白
 * @param maxLevel 只關心是否 ≤ maxLevel 時可傳入：超過就提早回傳 maxLevel + 1，節省時間
 * @returns 1～4，或 UNSOLVABLE（5）
 */
export function techniqueLevel(clues: number[][], maxLevel: number = 4): number {
  const h = clues.length
  const w = clues[0].length
  const geo = getGeometry(w, h)
  const flat = flattenClues(clues)
  const edges = new Int8Array(geo.edgeCount)

  // 盤面完全解出時，確認確實是合法解（技巧都是正確推理，正常一定成立）
  const finished = (level: number) => (isSolvedEdges(geo, flat, edges) ? level : UNSOLVABLE)

  for (const level of [1, 2, 3] as const) {
    if (level > maxLevel) return maxLevel + 1
    if (applyRules(geo, flat, edges, RULES_BY_LEVEL[level]) === CONTRADICTION) return UNSOLVABLE
    if (allDecided(edges)) return finished(level)
  }
  if (maxLevel < 4) return maxLevel + 1
  if (trialRule(geo, flat, edges) === CONTRADICTION) return UNSOLVABLE
  if (allDecided(edges)) return finished(4)
  return UNSOLVABLE
}

/** 技巧代號（提示系統用來說明「用的是哪個技巧」） */
export type TechniqueId = 'cell' | 'vertex' | 'loop' | 'adjacentThrees' | 'parity' | 'trial'

/** 推理出的一步：哪條邊、應該是什麼狀態、用了哪個技巧 */
export interface Deduction {
  edge: number
  state: EdgeState.Line | EdgeState.Cross
  technique: TechniqueId
  level: TechLevel
}

/** 提示時依序嘗試的規則：由簡單到困難，找到第一個能推出新邊的就停 */
const HINT_RULES: ReadonlyArray<[TechniqueId, TechLevel, Rule]> = [
  ['cell', 1, cellRule],
  ['vertex', 1, vertexRule],
  ['loop', 2, loopRule],
  ['adjacentThrees', 2, adjacentThreesRule],
  ['parity', 3, parityRule],
]

/**
 * 找出「下一步」：從目前盤面出發，用最簡單的技巧推出一條新的邊（提示系統使用）。
 * 依 L1 → L4 的順序嘗試，每條規則只套用一次，回傳第一條被決定的邊。
 * 盤面已經矛盾（例如玩家畫的線和答案不符）或推不出任何邊時，回傳 null。
 */
export function findDeduction(clues: number[][], edges: ArrayLike<number>): Deduction | null {
  const h = clues.length
  const w = clues[0].length
  const geo = getGeometry(w, h)
  const flat = flattenClues(clues)
  const base = Int8Array.from(edges)

  // L1～L3：每條規則在副本上套用一次，比較前後差異，取第一條新決定的邊
  for (const [technique, level, rule] of HINT_RULES) {
    const copy = base.slice()
    const r = rule(geo, flat, copy)
    if (r === CONTRADICTION) return null
    if (r !== CHANGED) continue
    for (let e = 0; e < geo.edgeCount; e++) {
      if (base[e] !== copy[e]) {
        return { edge: e, state: copy[e] as EdgeState.Line | EdgeState.Cross, technique, level }
      }
    }
  }

  // L4：假設某條邊為某狀態，用 L1～L3 推出矛盾 → 這條邊是另一種狀態
  for (const e of trialCandidates(geo, flat, base)) {
    for (const guess of [EdgeState.Line, EdgeState.Cross]) {
      const copy = base.slice()
      copy[e] = guess
      if (applyRules(geo, flat, copy, RULES_BY_LEVEL[3]) === CONTRADICTION) {
        const state = guess === EdgeState.Line ? EdgeState.Cross : EdgeState.Line
        return { edge: e, state, technique: 'trial', level: 4 }
      }
    }
  }
  return null
}

/**
 * 從目前盤面出發，用 ≤ maxLevel 的技巧推理（之後給提示系統使用）。
 * 只會「新增」決定，不會修改玩家已經決定的邊；回傳推理後的新陣列，矛盾時回傳 null。
 */
export function deduceFrom(clues: number[][], edges: ArrayLike<number>, maxLevel: TechLevel): Int8Array | null {
  const h = clues.length
  const w = clues[0].length
  const geo = getGeometry(w, h)
  const flat = flattenClues(clues)
  const work = Int8Array.from(edges)
  const rules = RULES_BY_LEVEL[Math.min(maxLevel, 3) as 1 | 2 | 3]
  if (applyRules(geo, flat, work, rules) === CONTRADICTION) return null
  if (maxLevel === 4 && trialRule(geo, flat, work) === CONTRADICTION) return null
  return work
}
