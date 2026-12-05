// POST /api/ugc — the UGC story card (ugc.html, script.js · 17).
//   multipart: photo (an image, ≤ 8 MB; the page sends a JPEG ≤ 1536px), who (the role), time (what takes their time),
//              history (optional: short notes on earlier concepts, so a retry is a new idea)
//   → 200 { image, question, concept }: image is a data URL of the text-free 4:5 picture; question is line 1 of the
//     footer; the page draws the card (picture + footer) itself, as it draws the logo
//   → 4xx / 5xx { error }: an Armenian message
// Three calls, prompts in lib/ugc-prompts.mjs: IMAGE by OpenAI (photo + prompt → picture, /v1/images/edits); DESCRIBE
// (picture → the AI capability it shows, in words) and FOOTER (role + time + description → the Armenian question) by
// Gemini, which writes Armenian better (owner, 5 Dec 2026). No GEMINI_API_KEY: the text falls back to OpenAI chat.
// If DESCRIBE or FOOTER fail, the card still comes back, with FALLBACK_QUESTION.
// Env (Vercel → Settings → Environment Variables; never in git): OPENAI_API_KEY (the image); GEMINI_API_KEY (the text,
// the same key /promo uses); optional OPENAI_IMAGE_MODEL, GEMINI_TEXT_MODEL, OPENAI_TEXT_MODEL (check the current IDs). No key, or ?mock=1: after 2.8 s the sample comic
// comes back with a sample question.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { IMAGE_PROMPT, DESCRIBE_PROMPT, FOOTER_PROMPT, FALLBACK_QUESTION, fill } from '../lib/ugc-prompts.mjs';

const MAX_PHOTO = 8 * 1024 * 1024;
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1';
const GEMINI_TEXT = process.env.GEMINI_TEXT_MODEL || 'gemini-flash-latest';
const OPENAI_TEXT = process.env.OPENAI_TEXT_MODEL || 'gpt-4.1-mini';
const SAMPLE = new URL('../assets/ugc/comic.jpg', import.meta.url);   // shipped with the function (vercel.json → includeFiles)
const MSG = {
  photo: 'Նկարը չհաջողվեց կարդալ։ Ընտրիր ուրիշ նկար։',
  big: 'Նկարը շատ մեծ է։ Ընտրիր ավելի փոքր նկար։',
  who: 'Գրիր, թե ինչով ես զբաղվում։',
  failed: 'Չստացվեց։ Փորձիր նորից։',
};

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const dataUrl = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;

const AUTH = () => ({ authorization: `Bearer ${process.env.OPENAI_API_KEY}` });

// The photo + the prompt → the picture. The images API has no 4:5: it makes 1024 × 1536 (2:3) and the page crops
async function makeImage(photo, vars) {
  const form = new FormData();
  form.append('model', IMAGE_MODEL);
  form.append('prompt', fill(IMAGE_PROMPT, vars));
  form.append('image', new Blob([photo], { type: 'image/jpeg' }), 'photo.jpg');
  form.append('size', '1536x1024');   // wide: the card's picture area is 6:5 (1080 × 900)
  form.append('output_format', 'jpeg');   // smaller than PNG: a faster answer, and the card is a JPEG anyway
  form.append('output_compression', '85');
  form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');   // web sharing: medium is faster; set high in env to compare
  const res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: AUTH(), body: form, signal: AbortSignal.timeout(85_000) });
  if (!res.ok) throw new Error(`openai image ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const b64 = (await res.json()).data?.[0]?.b64_json;
  if (!b64) throw new Error('openai: no image');
  return Buffer.from(b64, 'base64');
}

async function chat(text, picture) {
  return process.env.GEMINI_API_KEY ? geminiText(text, picture) : openaiText(text, picture);
}

async function geminiText(text, picture) {
  const parts = [{ text }];
  if (picture) parts.push({ inline_data: { mime_type: 'image/jpeg', data: picture.toString('base64') } });
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ role: 'user', parts }] }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`gemini text ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}

async function openaiText(text, picture) {
  const content = [{ type: 'text', text }];
  if (picture) content.push({ type: 'image_url', image_url: { url: dataUrl(picture) } });
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { ...AUTH(), 'content-type': 'application/json' },
    body: JSON.stringify({ model: OPENAI_TEXT, messages: [{ role: 'user', content }] }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`openai chat ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()).choices?.[0]?.message?.content || '').trim();
}

// A question that breaks the footer's rules (too long, no ՞, a banned word) falls back rather than spoil the card
function valid(q) {
  return q && q.length <= 60 && /՞/.test(q) && !/ձեռքով|աշխատանք|գործ|AI|[A-Za-z]/.test(q);
}

async function makeQuestion(picture, vars) {
  try {
    const concept = await chat(fill(DESCRIBE_PROMPT, vars), picture);
    let q = await chat(fill(FOOTER_PROMPT, { ...vars, image_concept: concept }));
    q = q.replace(/^["«»“”']+|["«»“”']+$/g, '').split('\n')[0].trim();
    if (q && !/[։:]$/.test(q)) q += '։';
    q = q.replace(/:$/, '։');
    q = q.charAt(0).toLocaleLowerCase('hy') + q.slice(1);   // it follows «AI քեզ բա՜ն,»
    return { question: valid(q) ? q : FALLBACK_QUESTION, concept };
  } catch (err) {
    console.error('ugc question failed', err.message);
    return { question: FALLBACK_QUESTION, concept: '' };
  }
}

function allowed(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

export async function POST(request) {
  if (!allowed(request)) return reply(403, { error: MSG.failed });
  let form;
  try { form = await request.formData(); } catch { return reply(400, { error: MSG.photo }); }
  const photo = form.get('photo');
  const who = String(form.get('who') || '').slice(0, 120).trim();
  const time = String(form.get('time') || '').slice(0, 400).trim();
  const history = String(form.get('history') || '').slice(0, 1200).trim();
  if (!who) return reply(400, { error: MSG.who });
  if (!photo || typeof photo === 'string' || !/^image\/(jpeg|png|webp|heic|heif)$/.test(photo.type)) return reply(400, { error: MSG.photo });
  if (photo.size > MAX_PHOTO) return reply(413, { error: MSG.big });

  const mock = !process.env.OPENAI_API_KEY || new URL(request.url).searchParams.get('mock') === '1';
  try {
    if (mock) {
      await new Promise((resolve) => setTimeout(resolve, 2800));
      return reply(200, { image: dataUrl(await readFile(SAMPLE)), question: 'նոր ուտեստի գաղափա՞ր ես փնտրում։', concept: 'mock', mock: true });
    }
    const clean = await sharp(Buffer.from(await photo.arrayBuffer())).rotate().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
      .catch(() => null);
    if (!clean) return reply(400, { error: MSG.photo });
    const seed = Math.random().toString(36).slice(2, 10);
    // the image prompt's inputs ({{user_image}}, {{user_challenge}}, {{creative_seed}}) and the text prompts' ({{challenges}}, {{seed}})
    const vars = { profession: who, challenges: time, user_challenge: time, seed, creative_seed: seed, generation_history: history, user_image: 'the attached photograph' };
    // The card's picture area is 1080 × 900 (6:5). OpenAI's closest size is 1536 × 1024 (3:2): trim the sides to 6:5
    const raw = sharp(await makeImage(clean, vars)).rotate();
    const { width: rw, height: rh } = await raw.metadata();
    const cw = Math.min(rw, Math.round(rh * 6 / 5));
    const picture = await raw.extract({ left: Math.round((rw - cw) / 2), top: 0, width: cw, height: rh }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    const { question, concept } = await makeQuestion(picture, vars);
    return reply(200, { image: dataUrl(picture), question, concept });
  } catch (err) {
    console.error('ugc failed', err.message);   // never logs the photo
    return reply(502, { error: MSG.failed });
  }
}
