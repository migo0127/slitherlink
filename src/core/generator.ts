/**
 * 題目生成器：串起完整流程
 *
 *   輸入：盤面 W×H、等級、seed
 *     │
 *     ├─ 階段一：生成迴圈（依拐點密度下限篩選形狀）       loop.ts
 *     ├─ 階段二：填滿數字（此時一定有解）                 clues.ts
 *     ├─ 階段三＋四：挖數字，每挖一格檢查                  本檔 digClues()
 *     │     1. 仍為唯一解？      ┐ 合併成一次 techniqueLevel()：
 *     │     2. 難度未超過目標？  ┘ 技巧能完全解出 ⇒ 必定唯一解
 *     └─ 最終檢查：難度低於目標 → 換一條新迴圈重來
 *     │
 *   輸出：題目（clues）＋答案（solution）
 */
import { BLANK, type Level, type Puzzle } from './types'
import { type Rng, createRng, shuffle } from './rng'
import { generateLoopWithTurns } from './loop'
import { computeClues, gridToSolution } from './clues'
import { countSolutions } from './solver'
import { techniqueLevel } from './techniques'

/** 每個等級的設定（初始建議值，之後依壓力測試結果調整） */
export interface LevelConfig {
  /** 顯示名稱 */
  label: string
  /** 允許的最高技巧等級（同時也是目標等級） */
  rank: 1 | 2 | 3 | 4
  /** 最小盤面（寬、高都不能小於這個值） */
  minSize: number
  /** 拐點密度下限 */
  minTurnDensity: number
}

export const LEVEL_CONFIG: Record<Level, LevelConfig> = {
  easy: { label: '簡單', rank: 1, minSize: 5, minTurnDensity: 0.2 },
  medium: { label: '中等', rank: 2, minSize: 7, minTurnDensity: 0.28 },
  hard: { label: '困難', rank: 3, minSize: 10, minTurnDensity: 0.35 },
  abyss: { label: '深淵', rank: 4, minSize: 12, minTurnDensity: 0.4 },
}

export const LEVELS: Level[] = ['easy', 'medium', 'hard', 'abyss']

/** 盤面大小是否符合該等級的最小盤面限制 */
export function isSizeAllowed(level: Level, w: number, h: number): boolean {
  const min = LEVEL_CONFIG[level].minSize
  return w >= min && h >= min
}

export interface GenerateOptions {
  width: number
  height: number
  level: Level
  seed: number
  /** 目標難度出不來時，換新迴圈重試的次數（預設 30） */
  maxBoardTries?: number
  /** 達不到拐點密度下限時，迴圈的重試次數（預設 50） */
  maxLoopTries?: number
}

export interface GenerateResult {
  puzzle: Puzzle
  /** 實際達到的技巧等級（1～4） */
  achievedRank: number
  /** 是否剛好達到目標等級；false 代表重試次數用完，回傳的是最接近的題目 */
  exact: boolean
  /** 實際用了幾條迴圈 */
  tries: number
}

/**
 * 階段三＋四：挖數字。
 * 依隨機順序逐格嘗試拿掉數字，拿掉後必須「仍是唯一解」且「難度不超過目標」，
 * 否則放回去。（實作上兩道檢查合併成一次技巧判定，原因見迴圈內的註解。）
 *
 * TODO（設計文件 8.3）：依等級調整挖的順序
 *   - 簡單題優先保留 0 和角落的 3；困難題優先挖掉 0 和角落的數字
 *   - 對稱挖法（每次挖一對中心對稱的格子）
 *
 * @returns 挖好的題目與它的技巧等級；完整數字本身就不唯一時回傳 null。
 *          完整數字已經超過目標難度時（小盤面常見），不挖直接回傳完整數字與它的實際等級。
 */
export function digClues(
  fullClues: number[][], rank: number, rng: Rng,
): { clues: number[][]; rank: number } | null {
  const clues = fullClues.map((row) => row.slice())
  // 完整數字也可能有多解（極少見），這條迴圈不能用
  if (countSolutions(clues, 2) !== 1) return null
  // 完整數字本身就需要比目標更難的技巧：任何挖法都只會更難，直接回傳
  if (techniqueLevel(clues, rank) > rank) return { clues, rank: techniqueLevel(clues) }

  const cells: [number, number][] = []
  clues.forEach((row, y) => row.forEach((_, x) => cells.push([x, y])))
  shuffle(cells, rng)

  for (const [x, y] of cells) {
    const backup = clues[y][x]
    clues[y][x] = BLANK
    // 檢查一＋檢查二合併：用 ≤ 目標等級的技巧能不能完全解出？
    //   技巧都是「一定正確」的推理，能完全解出代表盤面被唯一決定 → 必定是唯一解；
    //   解不出來則代表「需要更難的技巧」或「不只一個解」，兩種情況都要放回去。
    // 這樣就不必每挖一格都跑回溯搜尋（12×12 以上時回溯搜尋一次可能要好幾秒）。
    if (techniqueLevel(clues, rank) > rank) clues[y][x] = backup
  }
  return { clues, rank: techniqueLevel(clues, rank) }
}

/**
 * 生成一盤題目。同樣的「盤面＋等級＋seed」一定得到同一盤題目。
 * 若重試次數用完仍達不到目標等級，回傳等級最接近（不超過目標）的一盤，並標記 exact = false。
 */
export function generatePuzzle(opt: GenerateOptions): GenerateResult {
  const { width, height, level, seed } = opt
  const maxBoardTries = opt.maxBoardTries ?? 30
  const maxLoopTries = opt.maxLoopTries ?? 50
  const cfg = LEVEL_CONFIG[level]
  const rng = createRng(seed)

  let best: GenerateResult | null = null
  for (let tries = 1; tries <= maxBoardTries; tries++) {
    // 階段一：生成迴圈
    const inside = generateLoopWithTurns(width, height, rng, cfg.minTurnDensity, maxLoopTries)
    // 階段二：填滿數字
    const full = computeClues(inside)
    // 階段三＋四：挖數字
    const dug = digClues(full, cfg.rank, rng)
    if (!dug) continue

    const result: GenerateResult = {
      puzzle: { width, height, level, seed, clues: dug.clues, solution: gridToSolution(inside) },
      achievedRank: dug.rank,
      exact: dug.rank === cfg.rank,
      tries,
    }
    if (result.exact) return result
    // 最終檢查：難度不符合目標 → 記下來當備案，換一條新迴圈重來
    if (!best || isCloser(result.achievedRank, best.achievedRank, cfg.rank)) best = result
  }
  if (!best) throw new Error(`無法生成 ${width}×${height} 的題目`)
  return best
}

/**
 * 備案的優先順序：等級 a 是否比 b 更接近目標 target。
 * 距離相同時偏好較簡單的（玩家至少解得出來）。
 */
function isCloser(a: number, b: number, target: number): boolean {
  const da = Math.abs(a - target)
  const db = Math.abs(b - target)
  return da < db || (da === db && a < b)
}
