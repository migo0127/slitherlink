// 階段一、二的測試：迴圈合法性、拐點、數字一致性、seed 可重現、極小盤面
import { describe, it, expect } from 'vitest'
import { createRng } from '../src/core/rng'
import { generateLoop, generateLoopWithTurns, countTurns } from '../src/core/loop'
import { computeClues, gridToEdges } from '../src/core/clues'
import { getGeometry, flattenClues } from '../src/core/geometry'
import { isSolvedEdges } from '../src/core/validate'
import { EdgeState } from '../src/core/types'

describe('generateLoop', () => {
  it('隨機盤面（2×2～15×15）都產生剛好一條合法封閉迴圈', () => {
    const rng = createRng(1)
    for (let i = 0; i < 200; i++) {
      const w = 2 + Math.floor(rng() * 14)
      const h = 2 + Math.floor(rng() * 14)
      const g = generateLoop(w, h, createRng(i))
      const geo = getGeometry(w, h)
      const edges = gridToEdges(g)
      // 用完整數字檢查：度數 0 或 2、單一迴圈、數字全部滿足
      expect(isSolvedEdges(geo, flattenClues(computeClues(g)), edges)).toBe(true)
    }
  })

  it('拐點數為偶數、至少 4，且與由邊計算的結果一致', () => {
    for (let i = 0; i < 100; i++) {
      const g = generateLoop(8, 6, createRng(i))
      const turns = countTurns(g)
      expect(turns % 2).toBe(0)
      expect(turns).toBeGreaterThanOrEqual(4)

      // 由邊計算：一個點接了一條橫線和一條直線就是拐點
      const geo = getGeometry(8, 6)
      const edges = gridToEdges(g)
      let byEdges = 0
      for (let v = 0; v < geo.vertexCount; v++) {
        const lines = geo.vertexEdges[v].filter((e) => edges[e] === EdgeState.Line)
        if (lines.length === 2 && (lines[0] < geo.hCount) !== (lines[1] < geo.hCount)) byEdges++
      }
      expect(byEdges).toBe(turns)
    }
  })

  it('同一個 seed 生成兩次，結果完全相同', () => {
    const a = generateLoopWithTurns(10, 10, createRng(20261120), 0.35)
    const b = generateLoopWithTurns(10, 10, createRng(20261120), 0.35)
    expect(a).toEqual(b)
  })

  it('1×1、1×N、2×2 等極小盤面不會當機', () => {
    for (const [w, h] of [[1, 1], [1, 7], [7, 1], [2, 2]]) {
      const g = generateLoop(w, h, createRng(42))
      const geo = getGeometry(w, h)
      expect(isSolvedEdges(geo, flattenClues(computeClues(g)), gridToEdges(g))).toBe(true)
    }
  })
})

describe('computeClues', () => {
  it('設計文件 4.1 的 3×3 範例', () => {
    const g = [
      [true, true, false],
      [true, false, false],
      [false, false, false],
    ]
    expect(computeClues(g)).toEqual([
      [2, 3, 1],
      [3, 2, 0],
      [1, 0, 0],
    ])
  })
})
