// Index order follows NAMES in prepare.py. Keep unsupported classes distinct
// through inference so they compete with the five possible suggestions.
export const labels = ['A4C', 'PLAX', 'PSAX', 'SC4', 'A5C', 'PASA', 'PMPALA', 'A2C']
const supported = new Set(['A4C', 'PLAX', 'PSAX', 'SC4', 'A2C'])
export const frames = 6, side = 64
const pixels = side * side
const unknown = reason => ({view: 'unknown', reason})

export function checkInput(data) {
  if (!(data instanceof Uint8Array) || data.length !== frames * pixels)
    return unknown('Incomplete clip')
  let moving = 0
  for (let i = 0; i < data.length; i += pixels) {
    let sum = 0, squares = 0, changed = 0
    for (let j = i; j < i + pixels; j++) {
      const v = data[j]
      sum += v
      squares += v * v
      if (i && Math.abs(v - data[j - pixels]) >= 6) changed++
    }
    if (squares / pixels - (sum / pixels) ** 2 < 100)
      return unknown('Low contrast or blank frame')
    if (changed >= pixels * .02) moving++
  }
  return moving < 3 ? unknown('Too little motion') : null
}

export function suggest(rows) {
  const sums = labels.map(() => 0), votes = labels.map(() => 0)
  if (!Array.isArray(rows) || rows.length !== frames) return unknown('Missing scores')
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== labels.length ||
        !row.every(v => Number.isFinite(v) && v >= 0 && v <= 1) ||
        Math.abs(row.reduce((a, b) => a + b, 0) - 1) > 1e-4)
      return unknown('Invalid scores')
    votes[row.indexOf(Math.max(...row))]++
    row.forEach((p, i) => { sums[i] += p })
  }
  const winner = sums.indexOf(Math.max(...sums))
  if (!supported.has(labels[winner])) return unknown('Outside the five supported views')
  if (votes[winner] < 5 || sums[winner] / frames < .85)
    return unknown('Weak or inconsistent evidence')
  return {view: labels[winner], votes: votes[winner]}
}

export async function recognize(data, infer) {
  const rejected = checkInput(data)
  if (rejected) return rejected
  const logits = await infer(Float32Array.from(data, n => n / 255))
  const width = labels.length
  if (!(logits instanceof Float32Array) || logits.length !== frames * width)
    return unknown('Unexpected model output')
  return suggest(Array.from({length: frames}, (_, i) => {
    const row = logits.subarray(i * width, (i + 1) * width)
    const max = Math.max(...row)
    const exp = Array.from(row, v => Math.exp(v - max))
    const sum = exp.reduce((a, b) => a + b, 0)
    return exp.map(v => v / sum)
  }))
}
