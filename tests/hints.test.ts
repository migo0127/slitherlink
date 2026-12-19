// 提示系統的測試：提示一定和答案一致、會先指出和答案不同的標記、一路照提示走可以解完
import { describe, it, expect } from 'vitest'
import { generatePuzzle } from '../src/core/generator'
import { getHint, hintMessage, solutionEdges } from '../src/core/hints'
import { getGeometry } from '../src/core/geometry'
import { isSolved } from '../src/core/validate'
import { EdgeState, type Level } from '../src/core/types'

const cases: [number, number, Level][] = [
  [5, 5, 'easy'],
  [7, 7, 'medium'],
  [10, 10, 'hard'],
]

describe.each(cases)('getHint %i×%i %s', (w, h, level) => {
  it('從空白盤面一路照著提示走，每一步都和答案一致，最後能過關', () => {
    const { puzzle } = generatePuzzle({ width: w, height: h, level, seed: 11 })
    const answer = solutionEdges(puzzle)
    const edges = new Int8Array(getGeometry(w, h).edgeCount)
    let steps = 0
    while (!isSolved(puzzle.clues, edges)) {
      const hint = getHint(puzzle, edges)
      expect(hint.kind === 'deduction' || hint.kind === 'reveal').toBe(true)
      if (hint.kind !== 'deduction' && hint.kind !== 'reveal') break
      // 提示的狀態一定等於答案
      expect(hint.state).toBe(answer[hint.edge])
      expect(edges[hint.edge]).toBe(EdgeState.Unknown)
      edges[hint.edge] = hint.state
      expect(++steps).toBeLessThanOrEqual(edges.length) // 不會無窮迴圈
    }
    expect(isSolved(puzzle.clues, edges)).toBe(true)
  })
})

describe('getHint 其他情況', () => {
  const { puzzle } = generatePuzzle({ width: 5, height: 5, level: 'easy', seed: 3 })
  const answer = solutionEdges(puzzle)

  it('畫了答案裡沒有的線：先指出那條邊', () => {
    const edges = new Int8Array(answer.length)
    const wrong = answer.findIndex((s) => s === EdgeState.Cross)
    edges[wrong] = EdgeState.Line
    const hint = getHint(puzzle, edges)
    expect(hint).toEqual({ kind: 'mismatch', edge: wrong, expected: EdgeState.Cross })
    expect(hintMessage(hint)).toContain('不在答案裡')
  })

  it('在答案有線的地方打 ×：先指出那條邊', () => {
    const edges = new Int8Array(answer.length)
    const wrong = answer.findIndex((s) => s === EdgeState.Line)
    edges[wrong] = EdgeState.Cross
    expect(getHint(puzzle, edges)).toEqual({ kind: 'mismatch', edge: wrong, expected: EdgeState.Line })
  })

  it('所有邊都已正確決定：沒有提示', () => {
    expect(getHint(puzzle, answer).kind).toBe('none')
  })

  it('推理提示的訊息包含等級與技巧名稱', () => {
    const hint = getHint(puzzle, new Int8Array(answer.length))
    expect(hint.kind).toBe('deduction')
    expect(hintMessage(hint)).toMatch(/^提示（L\d・/)
  })
})
