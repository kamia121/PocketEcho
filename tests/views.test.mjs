import test from 'node:test'
import assert from 'node:assert/strict'
import {recognize, suggest, labels, side, frames} from '../view-recognition/view.mjs'

const score = (id, p = .95) => labels.map((_, i) => i === id ? p : (1-p)/(labels.length-1))
const rows = id => Array.from({length:frames}, () => score(id))
const motion = Uint8Array.from({length:frames*side*side}, (_, i) => (i + 25*Math.floor(i/(side*side))) % 256)

test('supported outputs require strong multi-frame agreement', () => {
  for (let i = 0; i < 4; i++) assert.equal(suggest(rows(i)).view, ['A4C','PLAX','PSAX','SC4'][i])
  for (let i = 4; i < 7; i++) assert.equal(suggest(rows(i)).view, 'unknown')
  assert.equal(suggest(rows(0).map(() => score(0, .84))).view, 'unknown')
  assert.equal(suggest(rows(0).fill(score(1), 0, 2)).view, 'unknown')
})

test('blank, frozen, truncated and low-contrast clips skip inference', async () => {
  const frozen = motion.map((_, i) => i % 256)
  const partial = motion.slice()
  partial.fill(0, 0, side*side)
  for (const input of [new Uint8Array(motion.length), frozen, partial, motion.slice(1), motion.map(x => x % 10)]) {
    const r = await recognize(input, () => assert.fail('Unexpected inference'))
    assert.equal(r.view, 'unknown')
  }
})

test('invalid scores cannot produce a suggestion', async () => {
  for (const row of [[], [NaN, ...score(0).slice(1)], score(0, 1.2), score(0).fill(1)])
    assert.equal(suggest(rows(0).fill(row, 0, 1)).view, 'unknown')
  assert.equal((await recognize(motion, () => new Float32Array(7))).view, 'unknown')
})

test('normalization, stable softmax and class order', async () => {
  const r = await recognize(motion, data => {
    assert.equal(data[255], 1)
    assert.equal(data[0], 0)
    return Float32Array.from(rows(2).flat(), x => 1000 + Math.log(x))
  })
  assert.deepEqual(r, {view:'PSAX', votes:6})
})

test('A2C is distinct from A4C and mixed apical evidence is rejected', async () => {
  assert.deepEqual(suggest(rows(7)), {view: 'A2C', votes: 6})
  assert.equal(suggest(rows(7).fill(score(0), 0, 3)).view, 'unknown')
  const output = await recognize(motion, () => Float32Array.from(rows(7).flat(), Math.log))
  assert.equal(output.view, 'A2C')
  // A stale seven-class ONNX file must fail closed.
  const old = await recognize(motion, () => new Float32Array(7 * frames))
  assert.deepEqual(old, {view:'unknown', reason:'Unexpected model output'})
})
