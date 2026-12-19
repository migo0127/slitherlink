/**
 * 主執行緒呼叫出題 Worker 的封裝
 * 每次出題開一個新的 Worker，完成或逾時就關掉，避免殘留的運算佔用 CPU。
 */
import type { GenerateOptions, GenerateResult } from '../core/generator'
import type { Level } from '../core/types'
import type { WorkerResponse } from '../worker/generate.worker'

/**
 * 各等級的生成逾時（毫秒）。
 * 設計文件建議 5 秒後改從預先產生的題庫取題；題庫尚未建立（路線圖第四步），所以暫時放寬：
 *   - 簡單～困難：實測 0.1 秒左右，10 秒綽綽有餘
 *   - 深淵：L4 試錯推理很花時間，12×12 實測約 10 秒，先給 40 秒
 * 題庫完成後應改回 5 秒，逾時就從題庫取題。
 */
export const GENERATE_TIMEOUT_MS: Record<Level, number> = {
  easy: 10_000,
  medium: 10_000,
  hard: 10_000,
  abyss: 40_000,
}

export function requestPuzzle(
  opt: GenerateOptions, timeoutMs = GENERATE_TIMEOUT_MS[opt.level],
): Promise<GenerateResult> {
  return new Promise((resolve, reject) => {
    // Vite 會自動把這個 Worker 檔案另外打包
    const worker = new Worker(new URL('../worker/generate.worker.ts', import.meta.url), { type: 'module' })

    const timer = setTimeout(() => {
      worker.terminate()
      reject(new Error('出題逾時，請換一個 seed 或較小的盤面再試一次'))
    }, timeoutMs)

    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      clearTimeout(timer)
      worker.terminate()
      if (ev.data.ok) resolve(ev.data.result)
      else reject(new Error(ev.data.error))
    }
    worker.onerror = (ev) => {
      clearTimeout(timer)
      worker.terminate()
      reject(new Error(ev.message || '出題時發生錯誤'))
    }

    worker.postMessage(opt)
  })
}
