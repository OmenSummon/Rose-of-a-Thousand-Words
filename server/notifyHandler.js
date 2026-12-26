const ALLOWED_ANSWERS = new Set(['yes', 'no']);
const HOW_MUCH_LABELS = {
  a_lot: 'A lot',
  a_little: 'A little',
  no_love: 'No love for you',
};
const ALLOWED_KEYS = new Set([
  'type',
  'answer',
  'howMuch',
  'wishText',
  'sessionId',
  'clientTime',
]);
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const MAX_WISH_LENGTH = 320;

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const ipBuckets = new Map();
const seenSessions = new Set();

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getClientIp(headers) {
  const xff = headers['x-forwarded-for'] || headers['X-Forwarded-For'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  const realIp = headers['x-real-ip'] || headers['X-Real-IP'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim().slice(0, 64);
  }
  return 'unknown';
}

function checkRateLimit(ip, now = Date.now()) {
  // Prune expired buckets periodically
  if (ipBuckets.size > 500) {
    for (const [key, timestamps] of ipBuckets.entries()) {
      const recent = timestamps.filter((t) => now - t < RATE_WINDOW_MS);
      if (recent.length === 0) ipBuckets.delete(key);
      else ipBuckets.set(key, recent);
    }
  }

  const timestamps = (ipBuckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    return false;
  }
  timestamps.push(now);
  ipBuckets.set(ip, timestamps);
  return true;
}

function formatIstTimestamp(date = new Date()) {
  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

  return {
    shortTime: `${timePart} IST`,
    fullDateTime: `${datePart}, ${timePart} IST`,
  };
}

export function validateNotifyPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid request body.' };
  }

  for (const key of Object.keys(body)) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, error: 'Unexpected payload field.' };
    }
  }

  const { type, answer, howMuch, wishText, sessionId } = body;

  if (sessionId !== undefined && (typeof sessionId !== 'string' || !SESSION_ID_RE.test(sessionId))) {
    return { ok: false, error: 'Invalid session identifier.' };
  }

  if (type === 'wish') {
    if (answer !== undefined || howMuch !== undefined) {
      return { ok: false, error: 'Unexpected fields for wish payload.' };
    }
    if (typeof wishText !== 'string') {
      return { ok: false, error: 'Invalid wish text.' };
    }
    const cleaned = wishText.replace(/[\x00-\x1f\x7f]/g, ' ').trim();
    if (!cleaned || cleaned.length > MAX_WISH_LENGTH) {
      return { ok: false, error: 'Wish text must be between 1 and 320 characters.' };
    }
    return {
      ok: true,
      value: {
        type: 'wish',
        wishText: cleaned,
        sessionId: sessionId || null,
      },
    };
  }

  if (type !== undefined && type !== 'answer') {
    return { ok: false, error: 'Invalid payload type.' };
  }
  if (wishText !== undefined) {
    return { ok: false, error: 'Unexpected wish field.' };
  }

  if (typeof answer !== 'string' || !ALLOWED_ANSWERS.has(answer)) {
    return { ok: false, error: 'Invalid answer.' };
  }

  if (answer === 'yes') {
    if (typeof howMuch !== 'string' || !Object.hasOwn(HOW_MUCH_LABELS, howMuch)) {
      return { ok: false, error: 'Invalid follow-up answer.' };
    }
  } else if (howMuch !== undefined && howMuch !== null) {
    return { ok: false, error: 'Unexpected follow-up answer for "no".' };
  }

  return {
    ok: true,
    value: {
      type: 'answer',
      answer,
      howMuch: answer === 'yes' ? howMuch : null,
      sessionId: sessionId || null,
    },
  };
}

export function buildWishNotificationMessage({ wishText, now = new Date() }) {
  const { shortTime, fullDateTime } = formatIstTimestamp(now);
  const summary = `Srijita released a 2027 Wish | Time: ${shortTime}`;
  const subject = '🏮 Srijita released a 2027 Sky Lantern Wish ✨';
  const text = [
    summary,
    '',
    `Wish: "${wishText}"`,
    `Time: ${fullDateTime}`,
  ].join('\n');
  const html = `
    <div style="font-family: Georgia, serif; background: #071024; color: #f8fafc; padding: 24px; border-radius: 12px; border: 1px solid rgba(253,224,155,0.35); max-width: 520px;">
      <p style="margin: 0 0 8px; font-size: 12px; letter-spacing: 0.15em; text-transform: uppercase; color: #fcd34d;">New Year Sky Lantern</p>
      <h2 style="margin: 0 0 14px; color: #fef3c7; font-weight: 600;">Srijita released a wish for 2027 🏮</h2>
      <blockquote style="margin: 0 0 16px; padding: 12px 16px; background: rgba(253,224,155,0.08); border-left: 3px solid #f59e0b; border-radius: 6px; font-style: italic; font-size: 16px; color: #fffbeb;">
        “${escapeHtml(wishText)}”
      </blockquote>
      <p style="margin: 0; font-size: 13px; color: rgba(248,250,252,0.72);">Released at ${escapeHtml(fullDateTime)}</p>
    </div>
  `.trim();
  return { summary, subject, text, html };
}

export function buildNotificationMessage({ type = 'answer', answer, howMuch, wishText, now = new Date() }) {
  if (type === 'wish') {
    return buildWishNotificationMessage({ wishText, now });
  }
  const { shortTime, fullDateTime } = formatIstTimestamp(now);

  if (answer === 'yes') {
    const howMuchLabel = HOW_MUCH_LABELS[howMuch];
    const summary = `Srijita answered: YES ❤️ | How much: ${howMuchLabel} | Time: ${shortTime}`;
    const subject = `🌹 Srijita answered YES ❤️ (${howMuchLabel})`;
    const text = [
      summary,
      '',
      `Question 1: Do you love me? -> Yes`,
      `Question 2: How much do you love me? -> ${howMuchLabel}`,
      `Time: ${fullDateTime}`,
    ].join('\n');
    const html = `
      <div style="font-family: Georgia, serif; background: #0c060c; color: #fdf2f4; padding: 24px; border-radius: 12px; border: 1px solid rgba(253,164,175,0.25); max-width: 520px;">
        <p style="margin: 0 0 8px; font-size: 12px; letter-spacing: 0.15em; text-transform: uppercase; color: #fda4af;">Rose of a Thousand Words</p>
        <h2 style="margin: 0 0 16px; color: #ffe4e6; font-weight: 600;">${escapeHtml(summary)}</h2>
        <p style="margin: 6px 0; font-size: 15px;"><strong>Do you love me?</strong> Yes ❤️</p>
        <p style="margin: 6px 0; font-size: 15px;"><strong>How much?</strong> ${escapeHtml(howMuchLabel)}</p>
        <p style="margin: 14px 0 0; font-size: 13px; color: rgba(253,242,244,0.7);">Submitted at ${escapeHtml(fullDateTime)}</p>
      </div>
    `.trim();
    return { summary, subject, text, html };
  }

  const summary = `Srijita answered: NO | Time: ${shortTime}`;
  const subject = '🌹 Srijita answered NO (after the playful check)';
  const text = [
    summary,
    '',
    'Question 1: Do you love me? -> No (she still unlocked the 3D rose!)',
    `Time: ${fullDateTime}`,
  ].join('\n');
  const html = `
    <div style="font-family: Georgia, serif; background: #0c060c; color: #fdf2f4; padding: 24px; border-radius: 12px; border: 1px solid rgba(253,164,175,0.25); max-width: 520px;">
      <p style="margin: 0 0 8px; font-size: 12px; letter-spacing: 0.15em; text-transform: uppercase; color: #fda4af;">Rose of a Thousand Words</p>
      <h2 style="margin: 0 0 16px; color: #ffe4e6; font-weight: 600;">${escapeHtml(summary)}</h2>
      <p style="margin: 6px 0; font-size: 15px;"><strong>Do you love me?</strong> No</p>
      <p style="margin: 14px 0 0; font-size: 13px; color: rgba(253,242,244,0.7);">Submitted at ${escapeHtml(fullDateTime)}</p>
    </div>
  `.trim();
  return { summary, subject, text, html };
}

/**
 * Platform-agnostic handler for /api/notify (used by Vercel & Netlify functions).
 */
export async function handleNotifyRequest({
  method,
  headers = {},
  rawBody,
  parsedBody,
  env = process.env,
  fetchImpl = globalThis.fetch,
}) {
  const responseHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (method !== 'POST') {
    return {
      status: 405,
      headers: { ...responseHeaders, Allow: 'POST' },
      body: { ok: false, error: 'Method not allowed.' },
    };
  }

  const ip = getClientIp(headers);
  if (!checkRateLimit(ip)) {
    return {
      status: 429,
      headers: responseHeaders,
      body: { ok: false, error: 'Too many requests.' },
    };
  }

  let payload = parsedBody;
  if (payload === undefined) {
    if (typeof rawBody !== 'string' || rawBody.length > 1024) {
      return {
        status: 400,
        headers: responseHeaders,
        body: { ok: false, error: 'Invalid payload size.' },
      };
    }
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return {
        status: 400,
        headers: responseHeaders,
        body: { ok: false, error: 'Malformed JSON.' },
      };
    }
  } else if (JSON.stringify(payload).length > 1024) {
    return {
      status: 400,
      headers: responseHeaders,
      body: { ok: false, error: 'Payload too large.' },
    };
  }

  const validation = validateNotifyPayload(payload);
  if (!validation.ok) {
    return {
      status: 400,
      headers: responseHeaders,
      body: { ok: false, error: validation.error },
    };
  }

  const { type, answer, howMuch, wishText, sessionId } = validation.value;

  // Deduplicate single intro answers per sessionId, while allowing multiple sky-lantern wishes (still IP rate-limited)
  if (type === 'answer' && sessionId) {
    if (seenSessions.has(sessionId)) {
      return {
        status: 200,
        headers: responseHeaders,
        body: { ok: true, deduplicated: true },
      };
    }
    if (seenSessions.size >= 500) {
      seenSessions.clear();
    }
    seenSessions.add(sessionId);
  }

  const apiKey = env.RESEND_API_KEY;
  const toEmail = env.NOTIFY_TO_EMAIL;
  const fromEmail = env.NOTIFY_FROM_EMAIL || 'Rose for Srijita <onboarding@resend.dev>';

  if (!apiKey || !toEmail) {
    return {
      status: 500,
      headers: responseHeaders,
      body: { ok: false, error: 'Notification service not configured.' },
    };
  }

  const { subject, text, html } = buildNotificationMessage({ type, answer, howMuch, wishText });

  try {
    const resendRes = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        text,
        html,
      }),
    });

    if (!resendRes.ok) {
      return {
        status: 502,
        headers: responseHeaders,
        body: { ok: false, error: 'Upstream email delivery failed.' },
      };
    }

    return {
      status: 200,
      headers: responseHeaders,
      body: { ok: true },
    };
  } catch {
    return {
      status: 502,
      headers: responseHeaders,
      body: { ok: false, error: 'Upstream email request error.' },
    };
  }
}

export function __resetRateLimiterForTest() {
  ipBuckets.clear();
  seenSessions.clear();
}
