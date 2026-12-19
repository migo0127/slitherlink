// 完整出題流程的測試：唯一解、數字一致、難度符合、seed 可重現
import { describe, it, expect } from 'vitest'
import { generatePuzzle, isSizeAllowed } from '../src/core/generator'
import { countSolutions } from '../src/core/solver'
import { techniqueLevel } from '../src/core/techniques'
import { computeClues, gridToEdges, solutionToGrid } from '../src/core/clues'
import { isSolved } from '../src/core/validate'
import type { Level } from '../src/core/types'

const cases: [number, number, Level][] = [
  [5, 5, 'easy'],
  [7, 7, 'medium'],
]

describe.each(cases)('generatePuzzle %i×%i %s', (w, h, level) => {
  const seeds = [1, 2, 3]

  it.each(seeds)('seed %i：唯一解、數字一致、答案能過關', (seed) => {
    const { puzzle } = generatePuzzle({ width: w, height: h, level, seed })
    const grid = solutionToGrid(puzzle.solution)
    const full = computeClues(grid)

    // 數字一致性：留下的每個數字都和答案相符
    puzzle.clues.forEach((row, y) => row.forEach((n, x) => {
      if (n >= 0) expect(n).toBe(full[y][x])
    }))
    // 唯一解
    expect(countSolutions(puzzle.clues)).toBe(1)
    // 答案本身能通過過關判定
    expect(isSolved(puzzle.clues, gridToEdges(grid))).toBe(true)
  })

  it.each(seeds)('seed %i：回報的等級與實際判定一致，exact 時等於目標', (seed) => {
    const result = generatePuzzle({ width: w, height: h, level, seed })
    const lv = techniqueLevel(result.puzzle.clues)
    expect(lv).toBe(result.achievedRank)
    if (result.exact) expect(lv).toBe({ easy: 1, medium: 2, hard: 3, abyss: 4 }[level])
  })
})

describe('generatePuzzle 其他', () => {
  it('同樣的盤面＋等級＋seed 一定得到同一盤題目', () => {
    const a = generatePuzzle({ width: 6, height: 5, level: 'easy', seed: 123456 })
    const b = generatePuzzle({ width: 6, height: 5, level: 'easy', seed: 123456 })
    expect(a.puzzle).toEqual(b.puzzle)
  })

  it('極小盤面不會當機', () => {
    for (const [w, h] of [[1, 1], [1, 5], [2, 2]]) {
      const { puzzle } = generatePuzzle({ width: w, height: h, level: 'easy', seed: 7 })
      expect(countSolutions(puzzle.clues)).toBe(1)
    }
  })

  it('盤面與等級的互相限制', () => {
    expect(isSizeAllowed('easy', 5, 5)).toBe(true)
    expect(isSizeAllowed('medium', 6, 9)).toBe(false)
    expect(isSizeAllowed('hard', 10, 12)).toBe(true)
    expect(isSizeAllowed('abyss', 11, 12)).toBe(false)
  })
})
