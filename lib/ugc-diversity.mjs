// Creative diversity for /api/ugc (owner, 5 Dec 2026). The approved master prompt (IMAGE_PROMPT) is never edited:
// every request gets its own VARIATION block appended after it, built here:
//   1 · a fresh creative seed (crypto.randomUUID) — a text input only: the OpenAI images API has no seed parameter,
//       so it is never treated as a deterministic model seed
//   2 · one randomly drawn direction per dimension (camera, framing, pose, environment, wardrobe, palette, absurdity),
//       given as loose inspiration, never a template
//   3 · an exclusion list of recent generations' characteristics, so consecutive images don't repeat combinations
// The history is lightweight: a ring buffer in this server instance (shared by everyone hitting it, lost on a cold start)
// plus the last few entries the page sends back for its own visitor. Nothing else carries over between requests: each
// image request is a fresh API call with only the original photo and the prompt, no earlier images or conversation.

import { randomUUID } from 'node:crypto';

// Broad pools, deliberately varied. They steer away from defaults; they are not a closed list of allowed choices
export const DIMENSIONS = {
  camera: [
    'low angle looking up', 'high angle looking down', 'eye level but off-centre', 'dramatic side profile with face clearly visible',
    'three-quarter view from the left', 'three-quarter view from the right', 'over-the-shoulder towards the face', 'tilted Dutch angle',
    'very low ground-level angle', 'slightly elevated three-quarter', 'frontal but from a distance', 'close diagonal perspective',
  ],
  framing: [
    'tight waist-up', 'medium shot with generous space on one side', 'three-quarter body', 'full body small in a large quiet space',
    'off-centre subject on a strong horizontal line', 'symmetrical centred composition', 'strong diagonal composition',
    'subject framed by a single large shape', 'subject in the lower third with open space above', 'layered foreground and subject',
  ],
  pose: [
    'mid-stride, walking past the camera', 'seated with relaxed confidence', 'leaning against something unexpected', 'reaching towards the viewer',
    'looking away to the side, calm', 'looking up', 'glancing over the shoulder', 'arms crossed, composed', 'caught mid-gesture',
    'lying or reclining', 'balancing on something', 'interacting closely with the central object', 'still and statuesque',
  ],
  environment: [
    'seamless coloured studio paper', 'empty salt flat', 'bare concrete room with one window', 'empty tennis court',
    'single-colour painted wall', 'open sand dune with a clean horizon', 'empty rooftop against a plain sky', 'minimal staircase',
    'pale desert road', 'snowfield', 'long empty corridor', 'flat field of one crop under a cloudless sky', 'monochrome tiled space',
    'inside a giant plain geometric shape',
  ],
  wardrobe: [
    'sculptural oversized tailoring', 'liquid metallic fabric', 'stiff paper-like folded garment', 'knitwear with exaggerated volume',
    'monochrome suit in an unexpected colour', 'transparent layered material', 'rubber or latex sheen', 'felted wool with architectural shape',
    'pleated column silhouette', 'quilted padded coat', 'sharp asymmetric cut', 'soft draped single-piece garment', 'patent leather with clean lines',
  ],
  palette: [
    'saturated primary colours on a pale ground', 'tonal monochrome in one hue', 'pastel with one strong accent', 'deep jewel tones',
    'black, white and one colour', 'warm terracotta and sand', 'cool blues and silver', 'acid green accent on neutral grey',
    'soft morning light', 'hard midday sun with crisp shadows', 'diffused overcast light', 'single coloured spotlight', 'golden backlight',
  ],
  absurdity: [
    'an everyday tool doing an impossible job', 'gravity behaving differently', 'a familiar task moved to the wrong place',
    'an object made of an unexpected material', 'scale of one thing quietly wrong', 'two unrelated worlds merged', 'a calm reaction to chaos',
    'a poetic visual pun on the profession', 'nature taking over a man-made routine', 'time or sequence reversed', 'an impossible but elegant ritual',
  ],
};

const RECENT = 12;            // how many recent generations the exclusion list looks at
const ring = [];              // this instance's recent generations (all visitors)

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// One direction per dimension, avoiding values used in recent generations when possible
export function drawDirections(recent) {
  const used = Object.fromEntries(Object.keys(DIMENSIONS).map((k) => [k, new Set(recent.map((r) => r.directions?.[k]).filter(Boolean))]));
  const out = {};
  for (const [k, list] of Object.entries(DIMENSIONS)) {
    const fresh = list.filter((v) => !used[k].has(v));
    out[k] = pick(fresh.length ? fresh : list);
  }
  return out;
}

// Server ring + the page's own entries (JSON strings it sent back), newest last, de-duplicated by seed
export function recentHistory(clientEntries) {
  const fromClient = [];
  for (const raw of clientEntries || []) {
    try { const e = JSON.parse(raw); if (e && typeof e === 'object') fromClient.push(e); } catch { /* ignore */ }
  }
  const seen = new Set(), all = [];
  for (const e of [...ring, ...fromClient]) { if (e.seed && seen.has(e.seed)) continue; seen.add(e.seed); all.push(e); }
  return all.slice(-RECENT);
}

export function remember(entry) {
  ring.push(entry);
  if (ring.length > RECENT * 2) ring.splice(0, ring.length - RECENT * 2);
}

// Short exclusion text: what was used recently (directions drawn + what the picture actually showed)
export function exclusionText(recent) {
  if (!recent.length) return 'none';
  return recent.slice(-6).map((r, i) => {
    const d = r.directions || {}, s = r.seen || {};
    return `${i + 1}. concept: ${s.concept || '—'}; camera: ${s.camera || d.camera || '—'}; pose: ${s.pose || d.pose || '—'}; background: ${s.background || d.environment || '—'}; wardrobe: ${s.wardrobe || d.wardrobe || '—'}; palette: ${s.palette || d.palette || '—'}`;
  }).join('\n');
}

// The block appended after the approved master prompt for this one request
export function variationBlock(seed, directions, exclusion) {
  return `

CREATIVE VARIATION FOR THIS GENERATION
Creative seed: ${seed}
Use these as loose inspiration for this image only, not as a template. Follow the approved prompt above first; if a direction conflicts with it (identity, proportions, minimalist background, no text), the approved prompt wins.
- Camera and perspective: ${directions.camera}
- Composition and framing: ${directions.framing}
- Pose and gaze: ${directions.pose}
- Environment and background: ${directions.environment}
- Clothing, silhouette and materials: ${directions.wardrobe}
- Colour palette and lighting: ${directions.palette}
- Type of absurdity: ${directions.absurdity}
Do not default to water, reflections or a person partly submerged; use them only if this concept truly needs them.

RECENTLY USED (exclusion only; do not use as inspiration, do not repeat these combinations of camera, pose, background, wardrobe or concept):
${exclusion}`;
}

export const newSeed = () => randomUUID();
