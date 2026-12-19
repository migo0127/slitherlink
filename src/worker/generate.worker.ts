/**
 * 出題用的 Web Worker
 * 生成題目可能要花上幾百毫秒到數秒，放在 Worker 執行才不會卡住畫面。
 * 主執行緒送來 GenerateOptions，Worker 回傳 GenerateResult 或錯誤訊息。
 */
import { generatePuzzle, type GenerateOptions, type GenerateResult } from '../core/generator'

export type WorkerResponse =
  | { ok: true; result: GenerateResult }
  | { ok: false; error: string }

self.onmessage = (ev: MessageEvent<GenerateOptions>) => {
  let res: WorkerResponse
  try {
    res = { ok: true, result: generatePuzzle(ev.data) }
  } catch (err) {
    res = { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
  self.postMessage(res)
}
