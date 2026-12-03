// localStorage cache, one entry per Google account. Only parsed records are stored
// (merchant, amount, subject, 200-char snippet) — never full email bodies.
// Bump the version whenever parsing rules change: forces a clean re-fetch and re-parse of old mail
// (otherwise already-processed message IDs are skipped and keep their old classification).
const key = (email) => `expense-tracker:v9:${email.toLowerCase()}`;

export function loadCache(email) {
  try {
    return JSON.parse(localStorage.getItem(key(email)) || 'null');
  } catch {
    return null;
  }
}

/** Returns false if the browser refused (quota / private mode). */
export function saveCache(email, data) {
  try {
    localStorage.setItem(key(email), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearCache(email) {
  try {
    localStorage.removeItem(key(email));
  } catch {
    /* ignore */
  }
}
