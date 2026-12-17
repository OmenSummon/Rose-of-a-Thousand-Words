const STORAGE_KEY = 'rose_srijita_intro_v1';
const SESSION_DONE_KEY = 'rose_srijita_intro_done_tab';
const SESSION_ID_KEY = 'rose_srijita_session_id';

let inFlight = false;

function generateSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_ID_KEY);
    if (!id) {
      id = generateSessionId();
      sessionStorage.setItem(SESSION_ID_KEY, id);
    }
    return id;
  } catch {
    return generateSessionId();
  }
}

export function hasCompletedInCurrentTab() {
  try {
    return sessionStorage.getItem(SESSION_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCompletedInCurrentTab() {
  try {
    sessionStorage.setItem(SESSION_DONE_KEY, '1');
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function hasAlreadyNotified() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && parsed.delivered === true);
  } catch {
    return false;
  }
}

/**
 * Quietly sends Srijita's answer in the background without blocking UI or showing errors.
 * Only marks localStorage as delivered after the server confirms 2xx so transient/setup
 * failures never permanently block future notifications.
 */
export async function submitIntroAnswer({ answer, howMuch = null }) {
  markCompletedInCurrentTab();

  if (inFlight || hasAlreadyNotified()) {
    return;
  }

  inFlight = true;
  const payload = {
    answer,
    sessionId: getSessionId(),
  };
  if (answer === 'yes') {
    payload.howMuch = howMuch;
  }

  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    });

    if (res.ok) {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            delivered: true,
            answer,
            howMuch: answer === 'yes' ? howMuch : null,
            timestamp: new Date().toISOString(),
          })
        );
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    }
  } catch {
    // Never surface notification errors to the user
  } finally {
    inFlight = false;
  }
}
