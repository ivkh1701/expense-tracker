// Parsing runs off the main thread so a few thousand emails never freeze the UI.
import { parseBatch } from '../lib/parser.js';

self.onmessage = (e) => {
  const { id, messages } = e.data;
  try {
    self.postMessage({ id, result: parseBatch(messages) });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
