// POST /api/ugc — the UGC story card (ugc.html, script.js · 17).
//   multipart: photo (an image, ≤ 8 MB; the page sends a JPEG ≤ 1024px), who (the role), time (what takes their time),
//              history (optional, repeated: the entries earlier answers returned, so a retry avoids them)
//   → 200 { image, question, concept, history }: history is this generation's entry for the page to send back next time; image is a data URL of the text-free 6:5 picture (1229 × 1024); question is line 1 of the
//     footer; the page draws the card (picture + footer) itself, as it draws the logo
//   → 4xx / 5xx { error }: an Armenian message
// Three calls, prompts in lib/ugc-prompts.mjs: IMAGE by OpenAI (photo + prompt → picture, /v1/images/edits); DESCRIBE
// (picture → the AI capability it shows, in words) and FOOTER (role + time + description → the Armenian question) by
// Gemini, which writes Armenian better (owner, 5 Dec 2026). No GEMINI_API_KEY: the text falls back to OpenAI chat.
// If DESCRIBE or FOOTER fail, the card still comes back, with FALLBACK_QUESTION.
// Env (Vercel → Settings → Environment Variables; never in git): OPENAI_API_KEY (the image); GEMINI_API_KEY (the text,
// the same key /promo uses); optional OPENAI_IMAGE_MODEL, GEMINI_TEXT_MODEL, OPENAI_TEXT_MODEL (check the current IDs). No key, or ?mock=1: after 2.8 s the sample picture
// (assets/ugc/comic.jpg, the old comic) comes back with a sample question.
import { identify, takeSlot, picturesLeft, DEVICE_CAP, LIMIT_MSG } from '../lib/ugc-limit.mjs';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { imagePromptFor, WINTER_DIRECTIONS_RULE, WINTER_FINAL, DESCRIBE_PROMPT, FOOTER_PROMPT, FALLBACK_QUESTION, fill } from '../lib/ugc-prompts.mjs';
import { newSeed, directionsEnabled, makeDirections, recentHistory, remember, exclusionText, variationBlock } from '../lib/ugc-diversity.mjs';

const MAX_PHOTO = 8 * 1024 * 1024;
const IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst';   // the comic's model (api/generate-comic.js); 'gpt-image-1' no longer exists (OpenAI 400, 5 Dec 2026)
const GEMINI_TEXT = process.env.GEMINI_TEXT_MODEL || 'gemini-flash-latest';
const OPENAI_TEXT = process.env.OPENAI_TEXT_MODEL || 'gpt-6-luna';   // as api/suggest-pains.js; only used without GEMINI_API_KEY
const SAMPLE = new URL('../assets/ugc/comic.jpg', import.meta.url);
const WINTER_SAMPLE = new URL('../assets/ugc/winter-sample.jpg', import.meta.url);   // the New Year pages' sample (owner, 8 Dec 2026: the pop-art comic read as the wrong prompt)   // shipped with the function (vercel.json → includeFiles)
const MSG = {
  photo: 'Նկարը չհաջողվեց կարդալ։ Ընտրիր ուրիշ նկար։',
  big: 'Նկարը շատ մեծ է։ Ընտրիր ավելի փոքր նկար։',
  who: 'Գրիր, թե ինչով ես զբաղվում։',
  failed: 'Չստացվեց։ Փորձիր նորից։',
  noFace: 'Դեմքդ չերևաց. ընտրիր սելֆի, որտեղ լավ երևում ես։',   // the Santa selfie: no face found in the photo (owner's copy, 8 Dec 2026)
};

const reply = (status, body, cookie = '') => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...(cookie ? { 'set-cookie': cookie } : {}) } });
const dataUrl = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;

const AUTH = () => ({ authorization: `Bearer ${process.env.OPENAI_API_KEY}` });

// The photo + the prompt → the picture. The images API has no 6:5: it makes 1536 × 1024 (3:2) and the server trims the sides to 6:5 (below)
async function makeImage(photo, vars, variation, prompt, tall = false, signal) {
  const form = new FormData();
  form.append('model', IMAGE_MODEL);
  form.append('prompt', fill(prompt, vars) + variation);   // the approved prompt (or its winter version) as is + this request's variation block
  // No seed parameter: the images API has none, so the UUID seed only travels as text in the prompt
  form.append('image', new Blob([photo], { type: 'image/jpeg' }), 'photo.jpg');
  form.append('size', tall ? '1024x1536' : '1536x1024');   // the Santa selfie: tall 2:3 (its prompt says so); the others: wide, trimmed to the card's 6:5
  form.append('output_format', 'jpeg');   // smaller than PNG: a faster answer, and the card is a JPEG anyway
  form.append('output_compression', '85');
  form.append('quality', process.env.OPENAI_IMAGE_QUALITY || 'medium');   // web sharing: medium is faster; set high in env to compare
  const res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: AUTH(), body: form, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(70_000)]) : AbortSignal.timeout(70_000) });   // ~25 s usually; 70 keeps directions (≤ 40) + image inside maxDuration 120
  if (!res.ok) throw new Error(`openai image ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const b64 = (await res.json()).data?.[0]?.b64_json;
  if (!b64) throw new Error('openai: no image');
  return Buffer.from(b64, 'base64');
}

// opts (the directions step, lib/ugc-diversity.mjs): json (answer in JSON), temperature (Gemini only: a reasoning model
// on OpenAI may refuse one), thinking: 'low' (Gemini only: a small thinking budget, faster), timeout (ms)
async function chat(text, picture, opts = {}) {
  return process.env.GEMINI_API_KEY ? geminiText(text, picture, opts) : openaiText(text, picture, opts);
}

let thinkingRefused = false;   // the model refused a thinking budget once: never send it again in this instance
async function geminiText(text, picture, { json = false, temperature, thinking, timeout = 25_000 } = {}) {
  const parts = [{ text }];
  if (picture) parts.push({ inline_data: { mime_type: 'image/jpeg', data: picture.toString('base64') } });
  const signal = AbortSignal.timeout(timeout);
  const send = (withThinking) => {
    const generationConfig = {
      ...(json ? { responseMimeType: 'application/json' } : {}),
      ...(typeof temperature === 'number' ? { temperature } : {}),
      ...(withThinking ? { thinkingConfig: { thinkingBudget: 512 } } : {}),
    };
    return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], ...(Object.keys(generationConfig).length ? { generationConfig } : {}) }),
      signal,
    });
  };
  const low = thinking === 'low' && !thinkingRefused;
  let res = await send(low);
  if (!res.ok && low && res.status === 400) {
    const why = await res.text();
    if (!/thinking/i.test(why)) throw new Error(`gemini text 400: ${why.slice(0, 300)}`);
    thinkingRefused = true;
    console.warn('gemini: thinking budget refused, sent without it', why.slice(0, 160));
    res = await send(false);
  }
  if (!res.ok) throw new Error(`gemini text ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
}

async function openaiText(text, picture, { json = false, timeout = 20_000 } = {}) {
  const content = [{ type: 'text', text }];
  if (picture) content.push({ type: 'image_url', image_url: { url: dataUrl(picture) } });
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { ...AUTH(), 'content-type': 'application/json' },
    body: JSON.stringify({ model: OPENAI_TEXT, messages: [{ role: 'user', content }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`openai chat ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()).choices?.[0]?.message?.content || '').trim();
}

// Is there a person's face in the photo? true / false, or null when the check itself fails (then the picture goes ahead)
async function hasFace(picture) {
  try {
    const out = await chat('Look at this photo. Is at least one human face visible in it (a real person, the face not hidden)? Be generous: a small, side-on or partly covered face still counts. Answer only JSON: {"face": true} or {"face": false}.', picture, { json: true, timeout: 12_000 });
    const face = JSON.parse(out.replace(/^```(json)?|```$/g, '').trim()).face;
    return typeof face === 'boolean' ? face : null;
  } catch (err) {
    console.warn('ugc face check skipped', err.message.slice(0, 200));
    return null;
  }
}

// A question that breaks the footer's rules (too long, no ՞, a banned word) falls back rather than spoil the card

// Why a question was rejected (for the retry and the log); '' when it passes
function problem(q) {
  if (!q) return 'empty';
  if (q.length > 60) return 'longer than 55 characters';
  if (!/՞/.test(q)) return 'no Armenian question mark ՞ on the stressed word';
  if (/աշխատանք|գործ/.test(q)) return 'uses a banned word';
  if (/AI|[A-Za-z]/.test(q)) return 'contains Latin letters or AI';
  // a fragment ending in an infinitive («…կազմե՞լ։») or with no conjugated verb is not a question
  if (/(ել|ալ|ե՞լ|ա՞լ)։$/.test(q)) return 'ends with an infinitive; write a full question with a conjugated verb (…ես …ում)';
  if (!/(^|\s)(չ?ե՞?ս|է|է՞|ենք|են)(\s|։)|ու՞?մ(\s|։)|ու՞մ/.test(q)) return 'no conjugated verb; write a full spoken question (…ես …ում or …է)';
  return '';
}
const tidy = (q) => {
  q = q.replace(/^["«»“”']+|["«»“”']+$/g, '').split('\n')[0].trim().replace(/\?$/, '։').replace(/:$/, '։');
  if (q && !/[։]$/.test(q)) q += '։';
  return q.charAt(0).toLocaleLowerCase('hy') + q.slice(1);   // it follows «AI քեզ բա՜ն,»
};

async function makeQuestion(picture, vars, { ask = true } = {}) {
  let seen = {};
  try {
    const raw = await chat(fill(DESCRIBE_PROMPT, vars), picture);
    try { seen = JSON.parse(raw.replace(/^```(json)?|```$/g, '').trim()); } catch { seen = { concept: raw.slice(0, 300) }; }
    const concept = [seen.concept, seen.ai_task && `AI helps with: ${seen.ai_task}`].filter(Boolean).join(' ');
    if (!ask) return { question: '', concept, seen };   // the New Year card has its fixed line (script.js · watermark): no question to write
    const prompt = fill(FOOTER_PROMPT, { ...vars, image_concept: concept });
    // Up to three tries: a rejected question goes back with the reason, so the fallback is rare
    let q = '', why = '';
    for (let i = 0; i < 3; i++) {
      q = tidy(await chat(i ? `${prompt}\n\nYour previous answer «${q}» was rejected: ${why}. Write a new one that follows every rule.` : prompt));
      why = problem(q);
      if (!why) return { question: q, concept, seen };
      console.warn('ugc question rejected', JSON.stringify({ q, why }));
    }
    return { question: FALLBACK_QUESTION, concept, seen };
  } catch (err) {
    console.error('ugc question failed', err.message);
    return { question: FALLBACK_QUESTION, concept: '', seen };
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
  const theme = form.get('theme') === 'winter' ? 'winter' : '';   // the New Year pages send theme=winter: the winter prompt (lib/ugc-prompts.mjs)
  const prompt = imagePromptFor(theme);
  const clientHistory = form.getAll('history').map(String).slice(-6).map((h) => h.slice(0, 4000));   // the page's own recent entries (JSON; a longer one is cut and ignored)
  if (!who && theme !== 'winter') return reply(400, { error: MSG.who });   // the Santa selfie asks only for the photo (owner, 8 Dec 2026)
  if (!photo || typeof photo === 'string' || !/^image\/(jpeg|png|webp|heic|heif)$/.test(photo.type)) return reply(400, { error: MSG.photo });
  if (photo.size > MAX_PHOTO) return reply(413, { error: MSG.big });

  const mock = !process.env.OPENAI_API_KEY || new URL(request.url).searchParams.get('mock') === '1';
  let slot = null, cookie = '';   // the visitor's slot of three (not taken for the mock: it costs nothing) and the id cookie to set
  try {
    if (mock) {
      await new Promise((resolve) => setTimeout(resolve, 2800));
      return reply(200, { image: dataUrl(await readFile(theme === 'winter' ? WINTER_SAMPLE : SAMPLE)), question: 'նոր ուտեստի գաղափա՞ր ես փնտրում։', concept: 'mock', mock: true });
    }
    const clean = await sharp(Buffer.from(await photo.arrayBuffer())).rotate().resize({ width: 1024, height: 1024, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
      .catch(() => null);
    if (!clean) return reply(400, { error: MSG.photo });
    // Three pictures per person (lib/ugc-limit.mjs): a slot is taken here, before anything is paid for, and given back
    // below if making it fails. 429: none left; `left` goes back with the picture so the page can show «2/3»
    const who_ = identify(request);
    cookie = who_.cookie;
    slot = await takeSlot(who_);
    if (!slot.ok) return reply(429, { error: LIMIT_MSG[slot.reason], left: 0, cap: DEVICE_CAP, limit: slot.reason }, cookie);
    // Every request is a new creative project: a fresh seed, an exclusion list of recent work, and directions invented
    // and checked against it before the image model sees them (lib/ugc-diversity.mjs)
    const seed = newSeed();
    const recent = recentHistory(clientHistory);
    const exclusion = exclusionText(recent);
    // the image prompt's inputs ({{user_challenge}}, {{creative_seed}}, {{generation_history}}) and the text prompts' ({{challenges}}, {{seed}})
    const challenge = time || (theme === 'winter' ? 'doing it a year from now, in 2027: the wish come true' : '');   // the New Year pages ask only what the person wants to do next year (owner, 8 Dec 2026)
    const vars = { profession: who, challenges: time, user_challenge: challenge, seed, creative_seed: seed, generation_history: exclusion, user_image: 'the attached photograph', user_aspiration: who };   // user_aspiration: the New Year prompt's name for the wish
    let directions = {};
    // the winter pages (the Santa selfie, owner 8 Dec 2026): no invented directions, they are built around a profession
    // and avant-garde fashion; the prompt alone drives the picture, with the seed and the exclusion list
    if (directionsEnabled && theme !== 'winter') try {   // lib/ugc-seed-config.mjs: enabled, mode "dynamic"
      const made = await makeDirections({ ask: (text, opts) => chat(text, null, opts), brief: fill(prompt, vars), profession: who, challenge, seed, recent, extraRules: theme === 'winter' ? WINTER_DIRECTIONS_RULE : '' });
      directions = made.directions;
      console.log('ugc directions', JSON.stringify({ seed, theme, recent: recent.length, ...made.log, directions }));
    } catch (err) {
      console.warn('ugc directions skipped', err.message.slice(0, 200));   // the image model invents them, as before
    }
    // The card's picture area is 1080 × 900 (6:5). OpenAI's closest size is 1536 × 1024 (3:2): trim the sides to 6:5
    // The Santa selfie: a quick look for a face runs beside the picture; no face → stop the picture, say so (422).
    // Any doubt or error lets the picture through (never block a real selfie on a hiccup)
    const stop = new AbortController();
    const imageJob = makeImage(clean, vars, variationBlock(seed, directions, exclusion), prompt, theme === 'winter', stop.signal);
    if (theme === 'winter') {
      const face = await hasFace(clean);
      if (face === false) { stop.abort(); imageJob.catch(() => {}); console.log('ugc no face'); await slot.release(); return reply(422, { error: MSG.noFace, left: slot.left === null ? null : slot.left + 1, cap: DEVICE_CAP }, cookie); }
    }
    const raw = sharp(await imageJob).rotate();
    const { width: rw, height: rh } = await raw.metadata();
    // the Santa selfie: the tall 2:3 as it comes (the story's picture, owner 8 Dec 2026); the others: trimmed to 6:5
    const cw = theme === 'winter' ? rw : Math.min(rw, Math.round(rh * 6 / 5));
    const picture = await raw.extract({ left: Math.round((rw - cw) / 2), top: 0, width: cw, height: rh }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
    const { question, concept, seen } = await makeQuestion(picture, vars, { ask: theme !== 'winter' });
    const entry = { seed, directions, seen: { concept: seen.concept, camera: seen.camera, pose: seen.pose, background: seen.background, wardrobe: seen.wardrobe, palette: seen.palette } };
    remember(entry);
    return reply(200, { image: dataUrl(picture), question, concept, history: JSON.stringify(entry), left: slot.left, cap: DEVICE_CAP }, cookie);
  } catch (err) {
    console.error('ugc failed', err.message);   // never logs the photo
    if (slot) await slot.release();   // no picture: the slot goes back, so trying again works
    return reply(502, { error: MSG.failed, left: slot && slot.left !== null ? slot.left + 1 : null, cap: DEVICE_CAP }, cookie);
  }
}

// GET /api/ugc → { left, cap }: how many pictures this browser has left (left null when the server limit is off: the page
// then counts on its own). The page asks once when it opens, so «2/3» is right even in a new tab
export async function GET(request) {
  const who = identify(request);
  return reply(200, { left: await picturesLeft(who), cap: DEVICE_CAP }, who.cookie);
}
