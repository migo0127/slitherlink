// 唯一解解題器、技巧解題器與過關判定的測試
import { describe, it, expect } from 'vitest'
import { countSolutions, findSolutions } from '../src/core/solver'
import { techniqueLevel, UNSOLVABLE } from '../src/core/techniques'
import { isSolved } from '../src/core/validate'
import { gridToEdges } from '../src/core/clues'
import { EdgeState } from '../src/core/types'

const _ = -1 // 空白格

describe('countSolutions', () => {
  it('1×1 空白：只有圍住那一格一種解', () => {
    expect(countSolutions([[_]])).toBe(1)
  })

  it('2×2 全部是 2：只有繞外圈一種解', () => {
    expect(countSolutions([[2, 2], [2, 2]])).toBe(1)
  })

  it('2×2 全部空白：有多個解（數到 2 就停）', () => {
    expect(countSolutions([[_, _], [_, _]])).toBe(2)
  })

  it('數字互相矛盾：0 個解', () => {
    // 左上 0 表示四邊無線，但右邊 3 需要和它共用的邊
    expect(countSolutions([[0, 3]])).toBe(0)
  })

  it('找到的解就是正確答案', () => {
    const [sol] = findSolutions([[2, 2], [2, 2]], 1)
    expect(Array.from(sol)).toEqual(Array.from(gridToEdges([[true, true], [true, true]])))
  })
})

describe('techniqueLevel', () => {
  it('1×1 的 4：格子約束一步就能解（L1）', () => {
    expect(techniqueLevel([[4]])).toBe(1)
  })

  it('設計文件 4.1 的完整數字：0 一路推下去就能解（L1）', () => {
    expect(techniqueLevel([[2, 3, 1], [3, 2, 0], [1, 0, 0]])).toBe(1)
  })

  it('2×2 全部是 2：基本技巧推不動，需要試錯（L4）', () => {
    expect(techniqueLevel([[2, 2], [2, 2]])).toBe(4)
  })

  it('maxLevel 限制：超過就提早回傳 maxLevel + 1', () => {
    expect(techniqueLevel([[2, 2], [2, 2]], 2)).toBe(3)
  })

  it('多解的題目無法用技巧解完', () => {
    expect(techniqueLevel([[_, _], [_, _]])).toBe(UNSOLVABLE)
  })
})

describe('isSolved', () => {
  it('正確答案判定為過關', () => {
    const edges = gridToEdges([[true, true], [true, true]])
    expect(isSolved([[2, 2], [2, 2]], edges)).toBe(true)
  })

  it('兩個分開的迴圈不算過關', () => {
    // 1×3 盤面：左右兩格各自圍一圈
    const edges = gridToEdges([[true, false, true]])
    expect(isSolved([[_, _, _]], edges)).toBe(false)
  })

  it('打 × 的邊視為無線，不影響判定', () => {
    const edges = gridToEdges([[true]])
    expect(isSolved([[_]], edges)).toBe(true)
    const crossed = Int8Array.from(edges, (s) => (s === EdgeState.Line ? s : EdgeState.Cross))
    expect(isSolved([[_]], crossed)).toBe(true)
  })
})
