// node scripts/make-style-loop.mjs — run again after replacing an ex-*.jpg
// Builds assets/style-portrait/styles-loop.webp: the three style examples in turn (Pop art → Mini-me → Anime),
// each held 1.2 s, a quick white flash between them, as the old loop did; 4:5, 720 × 900
import sharp from 'sharp';
const dir = new URL('../assets/style-portrait/', import.meta.url).pathname;
const W = 720, H = 900;
const names = ['ex-pop.jpg', 'ex-mini.jpg', 'ex-anime.jpg'];
const raw = async (img, white = 0) => {
  let p = sharp(img).resize(W, H, { fit: 'cover' });
  if (white) p = p.composite([{ input: { create: { width: W, height: H, channels: 4, background: { r: 255, g: 255, b: 255, alpha: white } } } }]);
  return p.png().toBuffer();
};
const frames = [], delay = [];
for (let i = 0; i < names.length; i++) {
  const a = dir + names[i], b = dir + names[(i + 1) % names.length];
  frames.push(await raw(a)); delay.push(1200);
  frames.push(await raw(a, 0.45)); delay.push(50);
  frames.push(await raw(a, 0.9)); delay.push(50);
  frames.push(await raw(b, 0.9)); delay.push(50);
  frames.push(await raw(b, 0.45)); delay.push(50);
}
const out = await sharp(frames, { join: { animated: true } }).webp({ loop: 0, delay, quality: 82, effort: 6 }).toFile(dir + 'styles-loop.webp');
console.log(out.width, out.height, out.size, frames.length);
