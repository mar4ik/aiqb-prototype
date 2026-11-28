// The stylized-portrait prompts (promo.html → POST /api/stylize). The page sends only a style id; the server sends
// Gemini the photo + COMMON + "\n\n" + that style's prompt. Source: "Claude outputs/style-portrait/style-prompts.md".
// Tune them in AI Studio with 4–5 different people (with and without glasses, ages, hair and skin tones) before going live;
// change only these strings if a style drifts, the page doesn't need to change.

export const COMMON = 'Restyle the person in the attached photo. The result must clearly be the same person: keep their face shape, eye shape and colour, nose, mouth, expression, skin tone, hairstyle, hair colour and length, facial hair, and glasses if they wear any. Keep their clothing and its colours. Do not change their age, body shape or gender. Exactly one person, head-and-shoulders, centred, looking at the camera, vertical portrait. No text, no letters, no logos, no watermark, no extra people or hands.';

export const STYLES = {
  pop: {
    name: 'Pop art',
    example: 'ex-pop.jpg',
    prompt: 'Style: bold comic-book Pop art. Thick clean black outlines, flat saturated colours, Ben-Day halftone dots on skin and clothes, strong graphic shadows. Background: a bright solid yellow with red and blue comic burst rays and halftone patterns. Punchy, vivid, poster-like.',
  },
  // Overrides COMMON's "head-and-shoulders" with "full body standing" on purpose: a toy figure reads better whole
  mini: {
    name: 'Mini-me',
    example: 'ex-mini.jpg',
    prompt: 'Style: a cute 3D collectible toy figurine of this person, chibi proportions (big head, small body), shown full body standing. Smooth glossy vinyl material, soft rounded shapes, simplified friendly features while keeping their glasses, hairstyle, hair colour and outfit colours. Soft studio lighting, gentle shadow under the feet, plain pastel seamless background. Looks like a premium designer toy photographed in a studio.',
  },
  anime: {
    name: 'Anime',
    example: 'ex-anime.jpg',
    prompt: 'Style: modern Japanese anime illustration, clean cel shading, crisp line art, expressive eyes drawn in anime style but keeping their real eye colour and glasses. Soft glossy highlights in the hair. Background: a soft pastel gradient with subtle light bokeh. Polished, like a key visual from a TV anime.',
  },
};

export const promptFor = (style) => `${COMMON}\n\n${STYLES[style].prompt}`;
