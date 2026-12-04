// POST /api/generate-comic — the 4-panel comic on ugc.html (script.js · 17, request()).
//   multipart: photo (an image ≤ 4 MB; the page sends a JPEG ≤ 1280px), who (the job, ≤ 60 chars), time (what eats their
//   time, ≤ 300 chars), style (the picked style id, unused until the master prompt has styles)
//   → 200 { image: "data:image/jpeg;base64,…", source: "openai" | "gemini" }   the comic, no logo (the page draws it on)
//   → 200 { mock: true, source: "mock" }   no key, or ?mock=1: the page shows its sample comic (assets/ugc/comic.jpg)
//   → 4xx / 5xx { error }   the page shows the sample comic and logs the error in the console
// The prompt is built here (lib/comic-prompt.mjs), never sent by the page. Hand-off: docs/ugc-handoff.md → "Comic generation".
// Env (Vercel → Settings → Environment Variables; never in git):
//   OPENAI_API_KEY        the OpenAI key: when set, OpenAI makes the comic (Image API, POST /v1/images/edits, the photo as reference)
//   OPENAI_IMAGE_MODEL    optional, default below (check the current ID at developers.openai.com/api/docs/models)
//   OPENAI_IMAGE_QUALITY  optional: low | medium | high | auto (default medium: about 20–60 s)
//   GEMINI_API_KEY        the alternative: used when there is no OpenAI key, or when COMIC_PROVIDER=gemini
//   GEMINI_IMAGE_MODEL    optional, as in api/stylize.js
//   COMIC_PROMPT          optional: live = the earlier prompt (lib/comic-prompt.mjs) for every comic; unset = v2 (lib/comic-prompt-v2.mjs)
//   (a form field prompt=live, sent by ugc.html after a link's ?prompt=live, does the same for that one comic)
import sharp from 'sharp';
import { comicPrompt } from '../lib/comic-prompt.mjs';
import { comicPromptV2 } from '../lib/comic-prompt-v2.mjs';   // the comic prompt in use (owner, 4 Dec 2026)

const MAX_PHOTO = 4 * 1024 * 1024;   // Vercel refuses bodies over 4.5 MB; the page's downscale keeps far under
const OPENAI_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst';
const GEMINI_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1';
const TIMEOUT = 110_000;   // vercel.json gives the function 120 s

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function provider() {
  const want = (process.env.COMIC_PROVIDER || '').toLowerCase();
  if (want === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  return '';
}

// 4:5 like the file the page makes (1024 × 1280); a model that refuses a custom size gets 2:3 (1024 × 1536), the nearest standard one
const SIZES = ['1024x1280', '1024x1536'];
async function openai(photo, prompt, size = SIZES[0]) {
  const form = new FormData();
  form.append('model', OPENAI_MODEL);
  form.append('image[]', new Blob([photo], { type: 'image/jpeg' }), 'photo.jpg');
  form.append('prompt', prompt);
  form.append('size', size);
  form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');
  form.append('output_format', 'jpeg');
  form.append('n', '1');
  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) {
    const why = (await res.text()).slice(0, 300);
    if (res.status === 400 && size === SIZES[0] && /size/i.test(why)) return openai(photo, prompt, SIZES[1]);
    throw new Error(`openai ${res.status}: ${why}`);
  }
  const data = await res.json();
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error('openai: no image');
  return Buffer.from(b64, 'base64');
}

async function gemini(photo, prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: photo.toString('base64') } }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:5', imageSize: '1K' } },
    }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const part = data.candidates?.[0]?.content?.parts?.find((p) => (p.inlineData || p.inline_data)?.data);
  if (!part) throw new Error(`gemini: no image (${data.candidates?.[0]?.finishReason || data.promptFeedback?.blockReason || 'empty'})`);
  return Buffer.from((part.inlineData || part.inline_data).data, 'base64');
}

// Only the site itself may post (each call costs an image); a browser sends Origin on every cross-site POST
function allowed(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

export async function POST(request) {
  if (!allowed(request)) return reply(403, { error: 'origin' });
  let form;
  try { form = await request.formData(); } catch { return reply(400, { error: 'form' }); }
  const photo = form.get('photo');
  const who = String(form.get('who') || ''), time = String(form.get('time') || '');
  if (!photo || typeof photo === 'string' || !/^image\/(jpeg|png|webp|heic|heif)$/.test(photo.type)) return reply(400, { error: 'photo' });
  if (photo.size > MAX_PHOTO) return reply(413, { error: 'big' });

  const use = new URL(request.url).searchParams.get('mock') === '1' ? '' : provider();
  if (!use) {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return reply(200, { mock: true, source: 'mock' });
  }
  try {
    // Re-encode first: checks it is an image, applies the EXIF rotation, drops the rest of the metadata (location…)
    const clean = await sharp(Buffer.from(await photo.arrayBuffer())).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer()
      .catch(() => null);
    if (!clean) return reply(400, { error: 'photo' });
    const v2 = process.env.COMIC_PROMPT !== 'live' && form.get('prompt') !== 'live';   // v2 for everyone (owner, 4 Dec 2026); 'live' = the earlier prompt
    const prompt = v2 ? comicPromptV2({ who, time }) : comicPrompt({ who, time });
    const picture = await (use === 'openai' ? openai(clean, prompt) : gemini(clean, prompt));
    const jpeg = await sharp(picture).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    return reply(200, { image: `data:image/jpeg;base64,${jpeg.toString('base64')}`, source: use, ...(v2 && { prompt: 'v2' }) });   // tells the page to add the panel 1 and 3 bubbles
  } catch (err) {
    console.error('generate-comic failed', use, err.message);   // the error only: never the photo or the answers
    return reply(502, { error: 'failed' });
  }
}
