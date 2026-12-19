/**
 * 核心型別定義
 * 注意：src/core/ 底下全部是純 TypeScript，不可 import 任何 Vue 相關套件，
 * 這樣才能在 Web Worker、Node（離線產生題庫）與 Vitest 中共用。
 */

/** 圈內／圈外表：inside[y][x] 為 true 代表該格在迴圈內 */
export type Grid = boolean[][]

/** 邊的狀態 */
export enum EdgeState {
  Unknown = 0, // 未知／玩家尚未操作
  Line = 1, // 有線
  Cross = 2, // 確定無線（玩家打 ×）
}

/** 空白格（沒有數字）在 clues 中的值 */
export const BLANK = -1

/** 遊戲等級 */
export type Level = 'easy' | 'medium' | 'hard' | 'abyss'

/** 題目資料格式（與題庫 JSON 相同） */
export interface Puzzle {
  width: number
  height: number
  level: Level
  seed: number
  /** clues[y][x]：0～3 為數字，-1 為空白 */
  clues: number[][]
  /** solution[y][x]：1 為圈內、0 為圈外 */
  solution: number[][]
}
