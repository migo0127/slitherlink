/**
 * 過關判定
 *
 * 只檢查「所有數字都滿足，而且所有線剛好連成一條迴圈」，
 * 不拿玩家的線去和存好的答案比對。萬一解題器有 bug 導致某題出現第二個解，
 * 玩家解出另一個合法答案時也不會被誤判。
 */
import { EdgeState } from './types'
import { type Geometry, getGeometry, flattenClues } from './geometry'

/**
 * 檢查邊的狀態是否構成合法解（Cross 與 Unknown 都視為無線）。
 * @param geo   盤面幾何
 * @param clues 攤平後的數字（-1 為空白）
 * @param edges 每條邊的狀態
 */
export function isSolvedEdges(geo: Geometry, clues: ArrayLike<number>, edges: ArrayLike<number>): boolean {
  // 1. 每個數字都剛好滿足
  for (let c = 0; c < geo.cellCount; c++) {
    const n = clues[c]
    if (n < 0) continue
    let L = 0
    for (let k = 0; k < 4; k++) if (edges[geo.cellEdges[c * 4 + k]] === EdgeState.Line) L++
    if (L !== n) return false
  }

  // 2. 每個點的度數只能是 0 或 2（不分岔、不斷頭）
  let start = -1
  for (let v = 0; v < geo.vertexCount; v++) {
    let deg = 0
    for (const e of geo.vertexEdges[v]) if (edges[e] === EdgeState.Line) deg++
    if (deg !== 0 && deg !== 2) return false
    if (deg === 2 && start === -1) start = v
  }
  if (start === -1) return false // 一條線都沒有

  // 3. 從任一點沿著線走，必須走遍所有的線（只有一個迴圈）
  let totalLines = 0
  for (let e = 0; e < geo.edgeCount; e++) if (edges[e] === EdgeState.Line) totalLines++
  const visited = new Uint8Array(geo.edgeCount)
  const stack = [start]
  let seen = 0
  while (stack.length > 0) {
    const v = stack.pop()!
    for (const e of geo.vertexEdges[v]) {
      if (edges[e] !== EdgeState.Line || visited[e]) continue
      visited[e] = 1
      seen++
      const a = geo.edgeVertices[e * 2]
      stack.push(a === v ? geo.edgeVertices[e * 2 + 1] : a)
    }
  }
  return seen === totalLines
}

/** 方便介面使用的版本：clues 為二維陣列 */
export function isSolved(clues: number[][], edges: ArrayLike<number>): boolean {
  const h = clues.length
  const w = clues[0].length
  return isSolvedEdges(getGeometry(w, h), flattenClues(clues), edges)
}

/**
 * 某一格目前的線數是否剛好等於它的數字（用於「數字滿足時變淡」）。
 * 回傳陣列索引為格子編號；空白格一律為 false。
 * 0 比較特別：一開始就是「0 條線」，所以要等四邊都打 × 才算滿足，否則一開局就全部變淡。
 */
export function satisfiedCells(clues: number[][], edges: ArrayLike<number>): boolean[] {
  const h = clues.length
  const w = clues[0].length
  const geo = getGeometry(w, h)
  const result: boolean[] = []
  for (let c = 0; c < geo.cellCount; c++) {
    const n = clues[Math.floor(c / w)][c % w]
    let L = 0
    let X = 0
    for (let k = 0; k < 4; k++) {
      const s = edges[geo.cellEdges[c * 4 + k]]
      if (s === EdgeState.Line) L++
      else if (s === EdgeState.Cross) X++
    }
    result.push(n === 0 ? X === 4 : n > 0 && L === n)
  }
  return result
}
