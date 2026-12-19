/**
 * 階段一：生成迴圈（區域成長法）＋拐點計算
 *
 * 核心概念：把每一格標成「圈內」或「圈外」（盤面外一律視為圈外），
 * 只要圈內區域同時滿足以下三點，它的邊界就剛好是一條合法迴圈：
 *   1. 連通：圈內格子之間以「邊」相連
 *   2. 無洞：圈內不能包住任何圈外格子（否則會多出第二條迴圈）
 *   3. 無角點接觸：不能出現 ■□/□■ 這種斜對角排列（否則中間的點會接 4 條線）
 * 每次加入／移除一格前都用 canAdd／canRemove 檢查，就能一路維持這三個條件。
 */
import type { Grid } from './types'
import { type Rng, pick } from './rng'

/** 順時針 8 方向：偶數索引為上下左右，奇數索引為斜角 */
const DIRS8: ReadonlyArray<[number, number]> = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1],
]
/** 上、右、下、左 */
export const DIRS4: ReadonlyArray<[number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]]

/** (x, y) 是否為圈內格；盤面外一律回傳 false（圈外） */
export function isIn(g: Grid, x: number, y: number): boolean {
  return y >= 0 && y < g.length && x >= 0 && x < g[0].length && g[y][x]
}

/**
 * 檢查候選格周圍 8 格的排列是否允許改變狀態。
 * ring 為 8 個布林值（順時針），true 必須剛好連成「一段」連續區塊（頭尾相接也算），
 * 而且這段區塊不能只有一個斜角格。
 *   - 不只一段 → 加入後會讓區域產生洞，或把兩塊區域在角點黏起來
 *   - 只有一個斜角 → 會形成角點接觸
 */
function ringOk(ring: boolean[]): boolean {
  let blocks = 0 // 連續區塊數：計算「自己是 true、前一個是 false」的位置數
  let total = 0
  for (let i = 0; i < 8; i++) {
    if (ring[i]) total++
    if (ring[i] && !ring[(i + 7) % 8]) blocks++
  }
  if (blocks !== 1) return false
  if (total === 1 && ring.indexOf(true) % 2 === 1) return false
  return true
}

/** 把圈外格 (x, y) 加入圈內是否合法：看周圍的「圈內格」 */
function canAdd(g: Grid, x: number, y: number): boolean {
  return ringOk(DIRS8.map(([dx, dy]) => isIn(g, x + dx, y + dy)))
}

/** 把圈內格 (x, y) 移出圈內是否合法：規則相同，改看周圍的「圈外格」 */
function canRemove(g: Grid, x: number, y: number): boolean {
  return ringOk(DIRS8.map(([dx, dy]) => !isIn(g, x + dx, y + dy)))
}

export interface LoopOptions {
  /** 圈內格數比例，預設 0.5；太低迴圈太短，太高會貼著邊框繞 */
  fillRatio?: number
  /** 每一步選擇「成長」的機率（其餘為「移除」），預設 0.75；越低迴圈越曲折 */
  pGrow?: number
}

/**
 * 區域成長法：回傳 inside[y][x]，其邊界保證是單一合法迴圈。
 * 流程：
 *   1. 隨機選一格設為圈內
 *   2. 重複直到圈內格數達到目標（或連續失敗太多次）：
 *        以機率 pGrow 隨機挑一個與圈內相鄰的圈外格，canAdd 通過就加入；
 *        否則隨機挑一個與圈外相鄰的圈內格，canRemove 通過就移除。
 *
 * 效能提示：為了好讀，每一步都重新掃描候選格；大盤面可改為維護「邊界格集合」。
 */
export function generateLoop(w: number, h: number, rng: Rng, opt: LoopOptions = {}): Grid {
  const fillRatio = opt.fillRatio ?? 0.5
  const pGrow = opt.pGrow ?? 0.75
  const g: Grid = Array.from({ length: h }, () => Array<boolean>(w).fill(false))

  g[Math.floor(rng() * h)][Math.floor(rng() * w)] = true
  let count = 1
  const target = Math.max(1, Math.floor(w * h * fillRatio))
  let fails = 0

  while (count < target && fails < 5000) {
    // 圈內只剩 1～2 格時強制成長，避免整個區域被移光
    const grow = rng() < pGrow || count <= 2
    // 候選格：狀態和 grow 相反，且上下左右至少有一格的狀態等於 grow
    const cands: [number, number][] = []
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const touches = DIRS4.some(([dx, dy]) => isIn(g, x + dx, y + dy) === grow)
        if (g[y][x] !== grow && touches) cands.push([x, y])
      }
    }
    if (cands.length === 0) { fails++; continue }
    const [x, y] = pick(cands, rng)
    if (grow ? canAdd(g, x, y) : canRemove(g, x, y)) {
      g[y][x] = grow
      count += grow ? 1 : -1
      fails = 0
    } else {
      fails++
    }
  }
  return g
}

/**
 * 計算拐點數。
 * 對每個點看它周圍的 2×2 格子：圈內格剛好 1 或 3 個時，該點是拐點；
 * 2 個（並排）代表直線經過，0 或 4 個代表沒有線經過。
 * （合法迴圈不會出現 2 個斜對角的情況。）
 */
export function countTurns(g: Grid): number {
  const h = g.length
  const w = g[0].length
  let turns = 0
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x <= w; x++) {
      const n = [isIn(g, x - 1, y - 1), isIn(g, x, y - 1), isIn(g, x - 1, y), isIn(g, x, y)]
        .filter(Boolean).length
      if (n === 1 || n === 3) turns++
    }
  }
  return turns
}

/** 拐點密度＝拐點數 ÷ 總格數（不同大小的盤面才能互相比較） */
export function turnDensity(g: Grid): number {
  return countTurns(g) / (g.length * g[0].length)
}

/**
 * 生成符合拐點密度下限的迴圈。
 * 密度不足就丟掉重來；超過重試次數則回傳過程中密度最高的一條。
 */
export function generateLoopWithTurns(
  w: number, h: number, rng: Rng, minTurnDensity: number, maxTries = 50, opt: LoopOptions = {},
): Grid {
  let best: Grid | null = null
  let bestDensity = -1
  for (let i = 0; i < maxTries; i++) {
    const g = generateLoop(w, h, rng, opt)
    const density = turnDensity(g)
    if (density >= minTurnDensity) return g
    if (density > bestDensity) { best = g; bestDensity = density }
  }
  return best!
}
