/**
 * 階段二：填滿數字，以及圈內／圈外表與邊狀態之間的換算
 */
import { EdgeState, type Grid } from './types'
import { DIRS4, isIn } from './loop'
import { getGeometry } from './geometry'

/**
 * 由迴圈計算全盤數字。
 * 格子的數字＝上下左右四個鄰格中，圈內／圈外狀態和自己「不同」的格數（盤面外算圈外）。
 * 狀態不同代表兩格之間的那條邊在迴圈上。
 */
export function computeClues(g: Grid): number[][] {
  return g.map((row, y) =>
    row.map((_, x) => DIRS4.filter(([dx, dy]) => isIn(g, x, y) !== isIn(g, x + dx, y + dy)).length),
  )
}

/** Grid（布林）→ 題庫格式的 solution（1／0） */
export function gridToSolution(g: Grid): number[][] {
  return g.map((row) => row.map((v) => (v ? 1 : 0)))
}

/** 題庫格式的 solution（1／0）→ Grid（布林） */
export function solutionToGrid(solution: number[][]): Grid {
  return solution.map((row) => row.map((v) => v === 1))
}

/**
 * 由圈內／圈外表換算每條邊的狀態（扁平陣列，編號見 geometry.ts）。
 *   hEdge[y][x] = isIn(x, y-1) !== isIn(x, y)
 *   vEdge[y][x] = isIn(x-1, y) !== isIn(x, y)
 * 迴圈上的邊為 Line，其餘為 Cross。
 */
export function gridToEdges(g: Grid): Int8Array {
  const h = g.length
  const w = g[0].length
  const geo = getGeometry(w, h)
  const edges = new Int8Array(geo.edgeCount)
  const inside = (c: number) => c >= 0 && g[Math.floor(c / w)][c % w]
  for (let e = 0; e < geo.edgeCount; e++) {
    const differs = inside(geo.edgeCells[e * 2]) !== inside(geo.edgeCells[e * 2 + 1])
    edges[e] = differs ? EdgeState.Line : EdgeState.Cross
  }
  return edges
}
