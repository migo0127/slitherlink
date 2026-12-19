/**
 * 可重現的亂數產生器
 * 同一個 seed 一定產生同一串亂數 → 同樣的「盤面＋等級＋seed」一定得到同一盤題目。
 */

/** 亂數函式：每次呼叫回傳 [0, 1) 之間的數 */
export type Rng = () => number

/** mulberry32 演算法：速度快、品質足夠遊戲使用 */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fisher–Yates 洗牌（會修改原陣列並回傳它） */
export function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/** 從陣列中隨機挑一個元素 */
export function pick<T>(arr: T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length)]
}

/** 產生一個隨機 seed（給「新題目」按鈕使用；不需可重現） */
export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000)
}
