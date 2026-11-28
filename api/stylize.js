// POST /api/stylize — the stylized portrait (promo.html, script.js · 16).
//   multipart: photo (an image, ≤ 8 MB; the page sends a JPEG ≤ 1536px), style ("pop" | "mini" | "anime")
//   → 200 { image, preview }: data URLs of JPEGs. image carries the logo tag (top left) and is the file to share and
//     download; preview is the same picture without it, for the page's frame, which shows its own tag (a cropped
//     object-fit: cover frame would cut a baked-in one)
//   → 4xx / 5xx { error }: an Armenian message the page shows over the dock
// The prompt is built here (lib/style-prompts.mjs), never sent by the page. Gemini's image model ("Nano Banana", Google AI
// Studio) gets the photo + the prompt and returns a 4:5 picture at about 1K.
// Env: GEMINI_API_KEY (Vercel → Settings → Environment Variables; never in git); optional GEMINI_IMAGE_MODEL (default
// gemini-nano-banana-2.1, check the current ID in AI Studio). No key, or ?mock=1 on the request: after 2.8 s the style's
// example (assets/style-portrait/ex-*.jpg) comes back, tagged the same way, so the page can be tried before the key exists.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { STYLES, promptFor } from '../lib/style-prompts.mjs';

const MAX_PHOTO = 8 * 1024 * 1024;   // Vercel itself refuses request bodies over 4.5 MB; the page's downscale keeps far under
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1';
const ASSETS = new URL('../assets/style-portrait/', import.meta.url);   // shipped with the function (vercel.json → includeFiles)
const MSG = {
  photo: 'Նկարը չհաջողվեց կարդալ։ Ընտրիր ուրիշ նկար։',
  big: 'Նկարը շատ մեծ է։ Ընտրիր ավելի փոքր նկար։',
  style: 'Ընտրիր ոճը։',
  failed: 'Չստացվեց։ Փորձիր նորից։',
};

const reply = (status, body) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const dataUrl = (buf) => `data:image/jpeg;base64,${buf.toString('base64')}`;

async function gemini(photo, mime, style) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: promptFor(style) }, { inline_data: { mime_type: mime, data: photo.toString('base64') } }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '4:5', imageSize: '1K' } },
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const part = data.candidates?.[0]?.content?.parts?.find((p) => (p.inlineData || p.inline_data)?.data);
  if (!part) throw new Error(`gemini: no image (${data.candidates?.[0]?.finishReason || data.promptFeedback?.blockReason || 'empty'})`);
  return Buffer.from((part.inlineData || part.inline_data).data, 'base64');
}

// The Armenian logo «AI քեզ բան» (logo_bright.svg, white) on a black rounded tag in the top-left corner, sized from the picture's
// width as the page's tag is from the frame's (16px logo, 8 / 10px padding, 12px in, on a ~350px frame)
async function tag(picture) {
  const img = sharp(picture).rotate();
  const { width } = await img.metadata();
  const u = width / 350;
  const logoH = Math.round(16 * u), padY = Math.round(8 * u), padX = Math.round(10 * u), inset = Math.round(12 * u);
  const logo = await sharp(await readFile(new URL('logo_bright.svg', ASSETS)), { density: 300 }).resize({ height: logoH }).png().toBuffer();
  const { width: logoW } = await sharp(logo).metadata();
  const w = logoW + 2 * padX, h = logoH + 2 * padY;
  // Black (#000, BRAND.md → Neutral/Black): the tag the page draws with .pill--black, as a full pill
  const ground = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${h / 2}" fill="#000"/></svg>`);
  return img.composite([
    { input: ground, left: inset, top: inset },
    { input: logo, left: inset + padX, top: inset + padY },
  ]).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}

// Only the site itself may post (the browser sends Origin on every cross-site POST): each call costs a Gemini image
function allowed(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;   // same-origin navigations and server-to-server calls send none
  try { return new URL(origin).host === request.headers.get('host'); } catch { return false; }
}

export async function POST(request) {
  if (!allowed(request)) return reply(403, { error: MSG.failed });
  let form;
  try { form = await request.formData(); } catch { return reply(400, { error: MSG.photo }); }
  const style = form.get('style');
  const photo = form.get('photo');
  if (typeof style !== 'string' || !Object.hasOwn(STYLES, style)) return reply(400, { error: MSG.style });
  if (!photo || typeof photo === 'string' || !/^image\/(jpeg|png|webp|heic|heif)$/.test(photo.type)) return reply(400, { error: MSG.photo });
  if (photo.size > MAX_PHOTO) return reply(413, { error: MSG.big });

  const mock = !process.env.GEMINI_API_KEY || new URL(request.url).searchParams.get('mock') === '1';
  try {
    let picture;
    if (mock) {
      await new Promise((resolve) => setTimeout(resolve, 2800));
      picture = await readFile(new URL(STYLES[style].example, ASSETS));
    } else {
      // Re-encode to a JPEG first: checks it really is an image, applies the EXIF rotation, drops the rest of the metadata
      const clean = await sharp(Buffer.from(await photo.arrayBuffer())).rotate().resize({ width: 1536, height: 1536, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer()
        .catch(() => null);
      if (!clean) return reply(400, { error: MSG.photo });
      picture = await gemini(clean, 'image/jpeg', style);
    }
    const preview = await sharp(picture).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    return reply(200, { image: dataUrl(await tag(picture)), preview: dataUrl(preview), ...(mock && { mock: true }) });
  } catch (err) {
    console.error('stylize failed', style, err.message);   // never logs the photo
    return reply(502, { error: MSG.failed });
  }
}
