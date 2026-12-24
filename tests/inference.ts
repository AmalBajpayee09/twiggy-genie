import { test } from "node:test";
import assert from "node:assert/strict";
import { inferenceQueue } from "../src/inference.ts";
test("CPU admission is FIFO, bounded, abortable and releases once", async () => {
  const acquire = inferenceQueue(3),
    signal = AbortSignal.timeout(2000);
  const first = await acquire(signal),
    cancel = new AbortController(),
    order: number[] = [];
  const second = acquire(signal).then((done) => {
    order.push(2);
    return done;
  });
  const skipped = acquire(cancel.signal);
  const third = acquire(signal).then((done) => {
    order.push(3);
    done();
  });
  await assert.rejects(acquire(signal), /INFERENCE_BUSY/);
  cancel.abort();
  await assert.rejects(skipped, /abort/i);
  await assert.rejects(acquire(AbortSignal.abort()), /abort/i);
  first();
  first();
  const release = await second;
  assert.deepEqual(order, [2]);
  release();
  await third;
  assert.deepEqual(order, [2, 3]);
  const last = await acquire(signal);
  last();
});
