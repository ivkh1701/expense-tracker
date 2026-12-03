// Main-thread side of the parse worker, with an inline fallback if Workers are unavailable.
import { parseBatch } from './parser.js';

let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (worker || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('../workers/parse.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      if (!p) return;
      pending.delete(data.id);
      data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
    };
    worker.onerror = () => {
      pending.forEach((p) => p.reject(new Error('Parser worker crashed')));
      pending.clear();
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

export function parseMessages(messages) {
  const w = getWorker();
  if (!w) return Promise.resolve(parseBatch(messages)); // -> { expenses, skipped }
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, messages });
  }).catch(() => parseBatch(messages)); // worker failure -> parse inline rather than lose the chunk
}
