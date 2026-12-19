/**
 * 盤面幾何：把格子、點、邊編上流水號，並預先算好它們之間的對應關係。
 *
 * 盤面寬 W 格、高 H 格時：
 *   - 格子 (x, y)        編號 y * W + x                  共 W × H 個
 *   - 點   (x, y)        編號 y * (W+1) + x              共 (W+1) × (H+1) 個
 *   - 橫邊 hEdge[y][x]   編號 y * W + x                  共 W × (H+1) 條，點 (x,y) → (x+1,y)
 *   - 直邊 vEdge[y][x]   編號 W*(H+1) + y*(W+1) + x      共 (W+1) × H 條，點 (x,y) → (x,y+1)
 *
 * 解題器、技巧解題器、過關判定和畫面都共用這套編號，邊的狀態可以用一個扁平陣列存放。
 */

export interface Geometry {
  w: number
  h: number
  cellCount: number
  vertexCount: number
  edgeCount: number
  /** 橫邊數量（編號 < hCount 的是橫邊，其餘是直邊） */
  hCount: number
  /** 每格的四條邊，依序為 上、右、下、左；cellEdges[c * 4 + k] */
  cellEdges: Int32Array
  /** 每個點連出去的邊（2～4 條）；好讀的版本，給一般程式使用 */
  vertexEdges: number[][]
  /**
   * 同上的扁平版本（CSR 格式），給效能敏感的推理規則使用：
   * 點 v 的邊為 vertexEdgeList[vertexEdgeStart[v] .. vertexEdgeStart[v+1]-1]
   */
  vertexEdgeStart: Int32Array
  vertexEdgeList: Int32Array
  /** 每條邊的兩個端點；edgeVertices[e * 2]、edgeVertices[e * 2 + 1] */
  edgeVertices: Int32Array
  /**
   * 每條邊兩側的格子；盤面外為 -1。
   * 橫邊：[上方格, 下方格]；直邊：[左方格, 右方格]
   */
  edgeCells: Int32Array
}

/** 快取：同樣大小的盤面只建立一次 */
const cache = new Map<string, Geometry>()

/** 橫邊 hEdge[y][x] 的編號 */
export function hEdgeId(w: number, x: number, y: number): number {
  return y * w + x
}

/** 直邊 vEdge[y][x] 的編號 */
export function vEdgeId(w: number, h: number, x: number, y: number): number {
  return w * (h + 1) + y * (w + 1) + x
}

/** 取得（或建立）W×H 盤面的幾何資料 */
export function getGeometry(w: number, h: number): Geometry {
  const key = `${w}x${h}`
  const hit = cache.get(key)
  if (hit) return hit

  const cellCount = w * h
  const vertexCount = (w + 1) * (h + 1)
  const hCount = w * (h + 1)
  const edgeCount = hCount + (w + 1) * h

  const cellEdges = new Int32Array(cellCount * 4)
  const edgeVertices = new Int32Array(edgeCount * 2)
  const edgeCells = new Int32Array(edgeCount * 2)
  const vertexEdges: number[][] = Array.from({ length: vertexCount }, () => [])

  const vId = (x: number, y: number) => y * (w + 1) + x
  // 盤面外的格子回傳 -1
  const cId = (x: number, y: number) => (x >= 0 && x < w && y >= 0 && y < h ? y * w + x : -1)

  // 橫邊
  for (let y = 0; y <= h; y++) {
    for (let x = 0; x < w; x++) {
      const e = hEdgeId(w, x, y)
      edgeVertices[e * 2] = vId(x, y)
      edgeVertices[e * 2 + 1] = vId(x + 1, y)
      edgeCells[e * 2] = cId(x, y - 1)
      edgeCells[e * 2 + 1] = cId(x, y)
    }
  }
  // 直邊
  for (let y = 0; y < h; y++) {
    for (let x = 0; x <= w; x++) {
      const e = vEdgeId(w, h, x, y)
      edgeVertices[e * 2] = vId(x, y)
      edgeVertices[e * 2 + 1] = vId(x, y + 1)
      edgeCells[e * 2] = cId(x - 1, y)
      edgeCells[e * 2 + 1] = cId(x, y)
    }
  }
  // 格子的四條邊：上、右、下、左
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = y * w + x
      cellEdges[c * 4] = hEdgeId(w, x, y)
      cellEdges[c * 4 + 1] = vEdgeId(w, h, x + 1, y)
      cellEdges[c * 4 + 2] = hEdgeId(w, x, y + 1)
      cellEdges[c * 4 + 3] = vEdgeId(w, h, x, y)
    }
  }
  // 點連出去的邊
  for (let e = 0; e < edgeCount; e++) {
    vertexEdges[edgeVertices[e * 2]].push(e)
    vertexEdges[edgeVertices[e * 2 + 1]].push(e)
  }

  // 扁平版本：把每個點的邊依序排在一個大陣列裡，另外記錄每個點的起始位置
  const vertexEdgeStart = new Int32Array(vertexCount + 1)
  const vertexEdgeList = new Int32Array(edgeCount * 2)
  let pos = 0
  for (let v = 0; v < vertexCount; v++) {
    vertexEdgeStart[v] = pos
    for (const e of vertexEdges[v]) vertexEdgeList[pos++] = e
  }
  vertexEdgeStart[vertexCount] = pos

  const geo: Geometry = {
    w, h, cellCount, vertexCount, edgeCount, hCount,
    cellEdges, vertexEdges, vertexEdgeStart, vertexEdgeList, edgeVertices, edgeCells,
  }
  cache.set(key, geo)
  return geo
}

/** 把二維的 clues[y][x] 攤平成一維陣列（索引＝格子編號） */
export function flattenClues(clues: number[][]): Int8Array {
  const h = clues.length
  const w = h > 0 ? clues[0].length : 0
  const flat = new Int8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) flat[y * w + x] = clues[y][x]
  return flat
}
