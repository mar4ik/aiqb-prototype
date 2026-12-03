// GET /api/suggest-pains?p=<profession> — step 3's «AI-ն առաջարկում է» for a profession typed on step 2 («Այլ»), ugc.html
//   p: what the visitor typed, 2–60 characters after trimming
//   → 200 { items: [3 strings], source: "ai" | "fallback" | "mock" }   always three chips; "fallback" = the generic three
//   → 400 { items: FALLBACK, source: "fallback", error }   p missing or out of range (the page still shows the three)
// The prompt lives in lib/pain-prompts.mjs, never in the page. Hand-off notes: docs/ugc-ai-suggestions.md.
// Env (Vercel → Settings → Environment Variables, never in git): OPENAI_API_KEY first (optional OPENAI_TEXT_MODEL, default
// below: check the current ID at developers.openai.com/api/docs/models); else GEMINI_API_KEY (the same key as api/stylize.js;
// optional GEMINI_TEXT_MODEL). SUGGEST_PROVIDER=gemini picks Gemini when both keys are set. No key, or ?mock=1: the generic
// three after 0.6 s, source "mock", so the page works before the key exists.
// Cached: a GET, so Vercel's CDN keeps each profession's answer for a day (s-maxage) and a popular one costs one call.
import { SYSTEM, userPrompt, SCHEMA, JSON_SCHEMA, FALLBACK, cleanItems } from '../lib/pain-prompts.mjs';

const MODEL = process.env.GEMINI_TEXT_MODEL || 'gemini-3.8-flash';
const OPENAI_MODEL = process.env.OPENAI_TEXT_MODEL || 'gpt-6-luna';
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

// OpenAI Chat Completions with Structured Outputs: the answer is JSON matching JSON_SCHEMA
async function openai(profession) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userPrompt(profession) }],
      response_format: { type: 'json_schema', json_schema: { name: 'pains', strict: true, schema: JSON_SCHEMA } },
      max_completion_tokens: 2000,   // room for a reasoning model's thinking; the answer itself is ~100 tokens
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`openai ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return JSON.parse(data.choices?.[0]?.message?.content || '');
}

function provider() {
  if (process.env.SUGGEST_PROVIDER === 'gemini' && process.env.GEMINI_API_KEY) return gemini;
  if (process.env.OPENAI_API_KEY) return openai;
  if (process.env.GEMINI_API_KEY) return gemini;
  return null;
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

  const ask = url.searchParams.get('mock') === '1' ? null : provider();
  if (!ask) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return reply(200, { items: FALLBACK, source: 'mock' });
  }
  try {
    const items = cleanItems(await ask(p));
    // A good answer is kept a day at the edge; "not a profession" too (the same text gets the same answer)
    return reply(200, items ? { items, source: 'ai' } : { items: FALLBACK, source: 'fallback' }, `public, s-maxage=${DAY}, stale-while-revalidate=${DAY}`);
  } catch (err) {
    console.error('suggest-pains failed', err.message);   // logs the error only, never what was typed
    return reply(200, { items: FALLBACK, source: 'fallback' });   // not cached: the next visitor tries again
  }
}
