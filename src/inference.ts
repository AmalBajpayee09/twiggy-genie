// One process owns one llama.cpp slot. Hold the permit until the response body
// has been consumed, not just until fetch returns headers.
export function inferenceQueue(capacity: number) {
  const waiting = new Set<() => void>();
  let running = false;
  function permit() {
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      const next = waiting.values().next().value;
      if (next) next();
      else running = false;
    };
  }
  return async function acquire(signal: AbortSignal) {
    signal.throwIfAborted();
    if (!running) {
      running = true;
      return permit();
    }
    if (waiting.size >= capacity) throw Error("INFERENCE_BUSY");
    return new Promise<() => void>((resolve, reject) => {
      function abort() {
        waiting.delete(grant);
        reject(signal.reason);
      }
      function grant() {
        waiting.delete(grant);
        signal.removeEventListener("abort", abort);
        resolve(permit());
      }
      waiting.add(grant);
      signal.addEventListener("abort", abort, { once: true });
    });
  };
}
