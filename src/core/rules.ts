/**
 * 推理規則（約束推導）
 *
 * 唯一解解題器（solver.ts）和技巧解題器（techniques.ts）共用這些規則：
 *   - 解題器：每填一條邊後套用 格子／點／迴圈 約束，縮小搜尋範圍
 *   - 技巧解題器：依難度分級組合不同規則，判定題目需要的最高技巧等級
 *
 * 每條規則都會直接修改 edges（扁平陣列，編號見 geometry.ts），並回傳：
 *   CONTRADICTION (-1)：推出矛盾，這個盤面不可能有解
 *   NO_CHANGE     ( 0)：沒有推出任何新的邊
 *   CHANGED       ( 1)：至少決定了一條邊
 */
import { EdgeState } from './types'
import { type Geometry, hEdgeId, vEdgeId } from './geometry'

export const CONTRADICTION = -1
export const NO_CHANGE = 0
export const CHANGED = 1
export type RuleResult = typeof CONTRADICTION | typeof NO_CHANGE | typeof CHANGED

/** 規則函式的共同簽章；clues 為攤平後的數字（-1 為空白） */
export type Rule = (geo: Geometry, clues: Int8Array, edges: Int8Array) => RuleResult

/**
 * 把邊 e 設為狀態 s。
 * 已經是 s → 不變；原本是未知 → 設定成功；原本是另一種已知狀態 → 矛盾。
 */
function setEdge(edges: Int8Array, e: number, s: EdgeState): RuleResult {
  if (edges[e] === s) return NO_CHANGE
  if (edges[e] !== EdgeState.Unknown) return CONTRADICTION
  edges[e] = s
  return CHANGED
}

/** 合併多次 setEdge 的結果：任一次矛盾即矛盾，任一次改變即改變 */
function merge(a: RuleResult, b: RuleResult): RuleResult {
  if (a === CONTRADICTION || b === CONTRADICTION) return CONTRADICTION
  return a === CHANGED || b === CHANGED ? CHANGED : NO_CHANGE
}

// ─────────────────────────────────────────────────────────────
// L1：格子約束
// ─────────────────────────────────────────────────────────────

/**
 * 格子約束：設 n＝數字、L＝有線邊數、U＝未知邊數
 *   L ＝ n      → 其餘未知邊設為無線（包含「0 的四邊全部無線」）
 *   L ＋ U ＝ n → 其餘未知邊設為有線
 *   L ＞ n 或 L ＋ U ＜ n → 矛盾
 */
export const cellRule: Rule = (geo, clues, edges) => {
  let result: RuleResult = NO_CHANGE
  for (let c = 0; c < geo.cellCount; c++) {
    const n = clues[c]
    if (n < 0) continue // 空白格不受限制
    let L = 0
    let U = 0
    for (let k = 0; k < 4; k++) {
      const s = edges[geo.cellEdges[c * 4 + k]]
      if (s === EdgeState.Line) L++
      else if (s === EdgeState.Unknown) U++
    }
    if (L > n || L + U < n) return CONTRADICTION
    if (U === 0) continue
    // 剩下的未知邊全部是同一個答案：L＝n 全部無線；L＋U＝n 全部有線
    const fill = L === n ? EdgeState.Cross : L + U === n ? EdgeState.Line : EdgeState.Unknown
    if (fill === EdgeState.Unknown) continue
    for (let k = 0; k < 4; k++) {
      const e = geo.cellEdges[c * 4 + k]
      if (edges[e] === EdgeState.Unknown) {
        edges[e] = fill
        result = CHANGED
      }
    }
  }
  return result
}

// ─────────────────────────────────────────────────────────────
// L1：點約束
// ─────────────────────────────────────────────────────────────

/**
 * 點約束：每個點的有線邊數只能是 0 或 2
 *   有線 ＞ 2              → 矛盾
 *   有線 ＝ 2              → 其餘未知邊設為無線
 *   有線 ＝ 1、未知 ＝ 1   → 那條設為有線（線不能斷在這裡）
 *   有線 ＝ 1、未知 ＝ 0   → 矛盾（線斷掉了）
 *   有線 ＝ 0、未知 ＝ 1   → 那條設為無線（只畫一條會變成死路）
 */
export const vertexRule: Rule = (geo, _clues, edges) => {
  let result: RuleResult = NO_CHANGE
  // 使用扁平（CSR）版本的點→邊對應，這條規則呼叫次數非常多
  const start = geo.vertexEdgeStart
  const list = geo.vertexEdgeList
  for (let v = 0; v < geo.vertexCount; v++) {
    const from = start[v]
    const to = start[v + 1]
    let L = 0
    let U = 0
    let lastUnknown = -1
    for (let i = from; i < to; i++) {
      const s = edges[list[i]]
      if (s === EdgeState.Line) L++
      else if (s === EdgeState.Unknown) { U++; lastUnknown = list[i] }
    }
    if (L > 2) return CONTRADICTION
    if (L === 1 && U === 0) return CONTRADICTION
    if (U === 0) continue
    if (L === 2) {
      for (let i = from; i < to; i++) if (edges[list[i]] === EdgeState.Unknown) edges[list[i]] = EdgeState.Cross
      result = CHANGED
    } else if (L === 1 && U === 1) {
      edges[lastUnknown] = EdgeState.Line
      result = CHANGED
    } else if (L === 0 && U === 1) {
      edges[lastUnknown] = EdgeState.Cross
      result = CHANGED
    }
  }
  return result
}

// ─────────────────────────────────────────────────────────────
// L2：迴圈約束（避免提早封閉迴圈）
// ─────────────────────────────────────────────────────────────

/**
 * 迴圈約束：用 Union-Find 追蹤點與點之間的連接。
 *   - 已經有一個封閉迴圈：若還有其他線段 → 矛盾；否則其餘未知邊全部設為無線。
 *   - 某條未知邊的兩端已在同一組（畫下去會封閉迴圈）：
 *       只有在「這組包含全部的線，而且封閉後所有數字都剛好滿足」時才合法，
 *       否則這條邊必須設為無線。
 */
export const loopRule: Rule = (geo, clues, edges) => {
  const parent = new Int32Array(geo.vertexCount)
  for (let i = 0; i < geo.vertexCount; i++) parent[i] = i
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]] // 路徑壓縮（折半）
      x = parent[x]
    }
    return x
  }

  // 1. 把所有有線邊的兩端合併，同時偵測是否已經形成封閉迴圈
  let totalLines = 0
  let cycleVertex = -1
  for (let e = 0; e < geo.edgeCount; e++) {
    if (edges[e] !== EdgeState.Line) continue
    totalLines++
    const ra = find(geo.edgeVertices[e * 2])
    const rb = find(geo.edgeVertices[e * 2 + 1])
    if (ra === rb) {
      if (cycleVertex !== -1) return CONTRADICTION // 第二個迴圈
      cycleVertex = ra
    } else {
      parent[ra] = rb
    }
  }

  // 2. 統計每一組（以根節點代表）有幾條線
  const lineCount = new Int32Array(geo.vertexCount)
  for (let e = 0; e < geo.edgeCount; e++) {
    if (edges[e] === EdgeState.Line) lineCount[find(geo.edgeVertices[e * 2])]++
  }

  // 3. 已經封閉：迴圈外不能再有其他線
  if (cycleVertex !== -1) {
    if (lineCount[find(cycleVertex)] !== totalLines) return CONTRADICTION
    let result: RuleResult = NO_CHANGE
    for (let e = 0; e < geo.edgeCount; e++) {
      if (edges[e] === EdgeState.Unknown) { edges[e] = EdgeState.Cross; result = CHANGED }
    }
    return result
  }

  // 4. 檢查每條「畫下去就會封閉迴圈」的未知邊
  let result: RuleResult = NO_CHANGE
  for (let e = 0; e < geo.edgeCount; e++) {
    if (edges[e] !== EdgeState.Unknown) continue
    const ra = find(geo.edgeVertices[e * 2])
    if (ra !== find(geo.edgeVertices[e * 2 + 1])) continue
    const legal = lineCount[ra] === totalLines && cluesSatisfiedIfClosedWith(geo, clues, edges, e)
    if (!legal) {
      edges[e] = EdgeState.Cross
      result = CHANGED
    }
  }
  return result
}

/** 假設「只再畫上 e、其餘未知邊都是無線」，所有數字是否剛好滿足 */
function cluesSatisfiedIfClosedWith(geo: Geometry, clues: Int8Array, edges: Int8Array, extra: number): boolean {
  for (let c = 0; c < geo.cellCount; c++) {
    const n = clues[c]
    if (n < 0) continue
    let L = 0
    for (let k = 0; k < 4; k++) {
      const e = geo.cellEdges[c * 4 + k]
      if (edges[e] === EdgeState.Line || e === extra) L++
    }
    if (L !== n) return false
  }
  return true
}

// ─────────────────────────────────────────────────────────────
// L2：相鄰 3 與斜對角 3
// ─────────────────────────────────────────────────────────────

/**
 * 經典的 3 組合規則：
 *   - 左右相鄰的兩個 3：三條直邊（左 3 的左邊、中間共用邊、右 3 的右邊）都有線
 *   - 上下相鄰的兩個 3：三條橫邊都有線
 *   - 斜對角的兩個 3：兩格「外側角落」的兩條邊都有線
 */
export const adjacentThreesRule: Rule = (geo, clues, edges) => {
  const { w, h } = geo
  const is3 = (x: number, y: number) => x >= 0 && x < w && y >= 0 && y < h && clues[y * w + x] === 3
  let result: RuleResult = NO_CHANGE
  const line = (e: number) => { result = merge(result, setEdge(edges, e, EdgeState.Line)) }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!is3(x, y)) continue
      // 右邊相鄰的 3
      if (is3(x + 1, y)) {
        line(vEdgeId(w, h, x, y)); line(vEdgeId(w, h, x + 1, y)); line(vEdgeId(w, h, x + 2, y))
      }
      // 下方相鄰的 3
      if (is3(x, y + 1)) {
        line(hEdgeId(w, x, y)); line(hEdgeId(w, x, y + 1)); line(hEdgeId(w, x, y + 2))
      }
      // 右下斜對角的 3：(x,y) 的上、左；(x+1,y+1) 的下、右
      if (is3(x + 1, y + 1)) {
        line(hEdgeId(w, x, y)); line(vEdgeId(w, h, x, y))
        line(hEdgeId(w, x + 1, y + 2)); line(vEdgeId(w, h, x + 2, y + 1))
      }
      // 左下斜對角的 3：(x,y) 的上、右；(x-1,y+1) 的下、左
      if (is3(x - 1, y + 1)) {
        line(hEdgeId(w, x, y)); line(vEdgeId(w, h, x + 1, y))
        line(hEdgeId(w, x - 1, y + 2)); line(vEdgeId(w, h, x - 1, y + 1))
      }
      // result 是在 line() 閉包裡被修改的，TS 無法追蹤，所以要明確轉型
      if ((result as RuleResult) === CONTRADICTION) return CONTRADICTION
    }
  }
  return result
}

// ─────────────────────────────────────────────────────────────
// L3：奇偶（圈內／圈外）推理
// ─────────────────────────────────────────────────────────────

/**
 * 奇偶推理：每一格不是圈內就是圈外，盤面外一律是圈外。
 *   - 有線的邊：兩側格子狀態「不同」
 *   - 無線的邊：兩側格子狀態「相同」
 * 用「帶奇偶性的 Union-Find」把已知關係串起來後，
 * 若某條未知邊兩側的格子已經能確定相同或不同，就能決定這條邊。
 * 這等價於「任一封閉區域被迴圈穿越的次數必須是偶數」的推理，
 * 可以跨越很遠的距離把資訊傳過來，是高階技巧。
 */
export const parityRule: Rule = (geo, _clues, edges) => {
  const n = geo.cellCount + 1 // 最後一個節點代表「盤面外」
  const OUT = geo.cellCount
  const parent = new Int32Array(n)
  const par = new Uint8Array(n) // 自己與父節點是否「不同」
  for (let i = 0; i < n; i++) parent[i] = i
  const node = (c: number) => (c < 0 ? OUT : c)

  // 找根節點，並把 par[x] 更新為「x 與根」是否不同
  const find = (x: number): number => {
    const p = parent[x]
    if (p === x) return x
    const r = find(p)
    par[x] ^= par[p]
    parent[x] = r
    return r
  }

  // 1. 把已決定的邊轉成「相同／不同」關係
  for (let e = 0; e < geo.edgeCount; e++) {
    const s = edges[e]
    if (s === EdgeState.Unknown) continue
    const a = node(geo.edgeCells[e * 2])
    const b = node(geo.edgeCells[e * 2 + 1])
    const diff = s === EdgeState.Line ? 1 : 0
    const ra = find(a)
    const rb = find(b)
    if (ra === rb) {
      if ((par[a] ^ par[b]) !== diff) return CONTRADICTION // 關係互相衝突
    } else {
      parent[ra] = rb
      par[ra] = par[a] ^ par[b] ^ diff
    }
  }

  // 2. 用已知關係決定未知邊
  let result: RuleResult = NO_CHANGE
  for (let e = 0; e < geo.edgeCount; e++) {
    if (edges[e] !== EdgeState.Unknown) continue
    const a = node(geo.edgeCells[e * 2])
    const b = node(geo.edgeCells[e * 2 + 1])
    if (find(a) !== find(b)) continue
    edges[e] = (par[a] ^ par[b]) === 1 ? EdgeState.Line : EdgeState.Cross
    result = CHANGED
  }
  return result
}

/**
 * 反覆套用一組規則，直到盤面不再變化。
 * 回傳 CONTRADICTION，或表示「整個過程中是否有任何改變」。
 *
 * 規則請依「便宜 → 昂貴」排列：某條規則一推出新的邊，就回到第一條規則重新開始，
 * 讓便宜的格子／點約束先推到底，昂貴的迴圈／奇偶規則只在前面都推不動時才執行。
 * 這對試錯推理（每條邊都要假設、推導一次）的速度影響很大。
 */
export function applyRules(geo: Geometry, clues: Int8Array, edges: Int8Array, rules: readonly Rule[]): RuleResult {
  let any: RuleResult = NO_CHANGE
  let i = 0
  while (i < rules.length) {
    const r = rules[i](geo, clues, edges)
    if (r === CONTRADICTION) return CONTRADICTION
    if (r === CHANGED) {
      any = CHANGED
      i = 0 // 有進展：從最便宜的規則重新開始
    } else {
      i++
    }
  }
  return any
}

/** 是否所有邊都已決定（沒有未知邊） */
export function allDecided(edges: Int8Array): boolean {
  for (let e = 0; e < edges.length; e++) if (edges[e] === EdgeState.Unknown) return false
  return true
}
