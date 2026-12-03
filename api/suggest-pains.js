// GET /api/suggest-pains?p=<profession> — step 3's «AI-ն առաջարկում է» for a profession typed on step 2 («Այլ»), ugc.html
//   p: what the visitor typed, 2–60 characters after trimming
//   → 200 { items: [3 strings], source: "ai" | "fallback" | "mock" }   always three chips; "fallback" = the generic three
//   → 400 { items: FALLBACK, source: "fallback", error }   p missing or out of range (the page still shows the three)
// The prompt lives in lib/pain-prompts.mjs, never in the page. Hand-off notes: docs/ugc-ai-suggestions.md.
// Env: GEMINI_API_KEY (the same key as api/stylize.js; Vercel → Settings → Environment Variables, never in git); optional
// GEMINI_TEXT_MODEL (default below: check the current Flash ID in AI Studio). No key, or ?mock=1: the generic three after
// 0.6 s, source "mock", so the page works before the key exists.
// Cached: a GET, so Vercel's CDN keeps each profession's answer for a day (s-maxage) and a popular one costs one call.
import { SYSTEM, userPrompt, SCHEMA, FALLBACK, cleanItems } from '../lib/pain-prompts.mjs';

const MODEL = process.env.GEMINI_TEXT_MODEL || 'gemini-3.8-flash';
const DAY = 60 * 60 * 24;

const reply = (status, body, cache = 'no-store') => Response.json(body, { status, headers: { 'cache-control': cache } });

async function gemini(profession) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt(profession) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0.4, maxOutputTokens: 400 },
    }),
    signal: AbortSignal.timeout(8_000),   // the page gives up at 10 s and shows the generic three
  });
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return JSON.parse(text);
}

// Only the site itself may ask (each call costs a model call); a browser sends Origin on cross-site requests
function allowed(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

export async function GET(request) {
  const url = new URL(request.url);
  // One profession, one cache entry: case, spaces and trailing dots don't make a new call
  const p = (url.searchParams.get('p') || '').normalize('NFC').replace(/\s+/g, ' ').replace(/[.։]+$/u, '').trim();
  if (!allowed(request)) return reply(403, { items: FALLBACK, source: 'fallback', error: 'origin' });
  if (p.length < 2 || p.length > 60) return reply(400, { items: FALLBACK, source: 'fallback', error: 'length' });

  if (!process.env.GEMINI_API_KEY || url.searchParams.get('mock') === '1') {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return reply(200, { items: FALLBACK, source: 'mock' });
  }
  try {
    const items = cleanItems(await gemini(p));
    // A good answer is kept a day at the edge; "not a profession" too (the same text gets the same answer)
    return reply(200, items ? { items, source: 'ai' } : { items: FALLBACK, source: 'fallback' }, `public, s-maxage=${DAY}, stale-while-revalidate=${DAY}`);
  } catch (err) {
    console.error('suggest-pains failed', err.message);   // logs the error only, never what was typed
    return reply(200, { items: FALLBACK, source: 'fallback' });   // not cached: the next visitor tries again
  }
}
