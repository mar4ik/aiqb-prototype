// Creative diversity for /api/ugc (owner, 5 Dec 2026). The approved master prompt (IMAGE_PROMPT) is never edited:
// every request gets its own block appended after it, built here, driven by lib/ugc-seed-config.mjs.
//
// A UUID makes a request unique, not its idea. So every request also gets its own creative directions, invented and
// checked before the image model sees them:
//   1 · INVENT: a text model writes one short direction per creative dimension of the config ("unrestricted" ones; a
//       fixed text is used as given), from scratch, reading the approved brief and the config's constraints so they fit,
//       with the recent generations given strictly as exclusion. No preset lists, categories or finite combinations
//   2 · CHECK: a separate call compares them with what recent pictures actually showed (`seen`, from DESCRIBE: concept,
//       camera, pose, background, wardrobe, palette; each direction against its matching field, ABOUT) by meaning,
//       not wording, and names the directions that substantially repeat
//   3 · REPLACE only those directions (the rejected values are excluded too) and check again: at most MAX_FIXES times,
//       within the time budget. Whatever is left unresolved is logged and sent anyway: a picture is never held back
// If inventing fails, the request goes on without directions (the image model invents them, as before).
// History: a ring buffer in this server instance (everyone hitting it, lost on a cold start) plus the last few entries
// the page sends back for its own visitor, used only as exclusion. The image model only ever gets the visitor's photo.

import { randomUUID } from 'node:crypto';
import { CREATIVE_SEED_CONFIG as CONFIG } from './ugc-seed-config.mjs';

const DIMENSIONS = CONFIG.creative_dimensions || {};
const KEYS = Object.keys(DIMENSIONS);
const FREE = KEYS.filter((k) => String(DIMENSIONS[k]).toLowerCase() === 'unrestricted');   // invented every time
const FIXED = Object.fromEntries(KEYS.filter((k) => !FREE.includes(k)).map((k) => [k, String(DIMENSIONS[k])]));   // used as given
const DIVERSITY = CONFIG.diversity || {};
const CHECKING = DIVERSITY.enabled !== false && DIVERSITY.avoid_semantic_repetition !== false && DIVERSITY.regenerate_on_similarity !== false;

// What each dimension asks for, and which field of `seen` (DESCRIBE's account of a finished picture) it is compared with
const ABOUT = {
  scenario: ['the scene: what is happening, in one line', 'concept'],
  camera_angle: ['the camera angle', 'camera'],
  perspective: ['the perspective and lens feel', 'camera'],
  framing: ['the composition and how close the frame is', 'camera'],
  pose: ['the body position and the action', 'pose'],
  environment: ['the place, minimalist and quiet', 'background'],
  wardrobe: ['the avant-garde outfit and its silhouette', 'wardrobe'],
  materials: ['the materials of the outfit and the key objects', 'wardrobe'],
  colour_palette: ['the main colours, named', 'palette'],
  lighting: ['the light: source, direction, quality', 'palette'],
  conceptual_absurdity: ['the conceptual mechanism: the one impossible physical situation through which this profession is recognisable, specific to it', 'concept'],
};
const about = (k) => (ABOUT[k] || [k.replace(/_/g, ' ')])[0];
const seenField = (k) => (ABOUT[k] || [])[1] || 'concept';
const SEEN_KEYS = ['concept', 'camera', 'pose', 'background', 'wardrobe', 'palette'];
const label = (k) => k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

// The config's constraints, as rules for the generator (true ones only)
const RULE = {
  preserve_facial_identity: 'the person stays clearly recognisable: never hide, cover or turn away the face',
  natural_body_proportions: 'natural human anatomy and proportions',
  minimalist_background: 'a clean, minimalist, visually quiet environment',
  extraordinary_fashion: 'extraordinary avant-garde fashion, never a uniform or a profession costume',
  physical_absurdity: 'the absurdity is physical and real, not digital: no holograms, screens, interfaces or sci-fi effects',
  photorealistic: 'photorealistic photography, never illustration, painting or 3D render',
  no_decorative_clutter: 'no decorative clutter',
  no_small_unnecessary_objects: 'no small or unnecessary objects',
  no_text: 'no text, letters, numbers or logos anywhere',
};
const RULES = Object.entries(CONFIG.constraints || {}).filter(([, on]) => on === true).map(([k]) => `- ${RULE[k] || k.replace(/_/g, ' ')}`).join('\n');

const RECENT = 12;      // how many recent generations are kept for a request
const COMPARE = 8;      // how many of them the check and the exclusion list look at
const MAX_FIXES = 2;    // replace-and-check rounds after the first check
const ring = [];        // this instance's recent generations (all visitors)

export const newSeed = () => randomUUID();   // unique_seed, regenerate_on_every_request: a new one per request
export const directionsEnabled = CONFIG.enabled !== false && CONFIG.mode === 'dynamic' && KEYS.length > 0;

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

// The recent generations, numbered: what each picture actually showed (`seen`); the planned directions where it's missing
export function exclusionText(recent) {
  const list = recent.slice(-COMPARE);
  if (!list.length) return 'none';
  return list.map((r, i) => {
    const d = r.directions || {}, s = r.seen || {};
    const planned = (f) => Object.keys(d).filter((k) => k === f || seenField(k) === f).map((k) => d[k]).join(', ');
    return `${i + 1}. ` + SEEN_KEYS.map((f) => `${f}: ${s[f] || planned(f) || '—'}`).join('; ');
  }).join('\n');
}

const DIRECTIONS_PROMPT = `You are the creative director of ONE new image commission. Invent its creative directions.

THE APPROVED BRIEF (the image model receives it unchanged; your directions must fit it and never contradict it)
<<<
{{brief}}
>>>

THIS COMMISSION
- Profession: {{profession}}
- Personal challenge: {{challenge}}
- Creative seed: {{seed}} (a random token: a reminder that this commission is new and unrelated to any other)

EVERY DIRECTION MUST RESPECT
{{rules}}

RECENT GENERATIONS: EXCLUSION ONLY
Never use them as inspiration, never vary or answer them. Every direction you write must be clearly different from every one of them, by meaning, not just by wording.
Avoid their families of ideas too, not only their objects: if a recent one made an everyday object enormous, or bent, rolled, looped or folded it into a structure, do not do that again with another object or shape. The profession and the challenge stay the same from one commission to the next; what must change is how the image shows them.
{{recent}}
{{task}}
Invent from scratch. Do not start from a list, a category, a template or the most obvious idea for this profession: discard your first idea and go further. The directions must work together as one image.
Return JSON only. Each value is one short, concrete phrase of at most 15 words.`;

const CHECK_PROMPT = `You check one new image's creative directions against recent generations for repetition.

GIVEN, SO NEVER A REPEAT
Every image shows this profession facing this challenge: profession «{{profession}}», challenge «{{challenge}}». So the task itself (for a teacher and homework: a teacher checking homework) and the tool it needs are never a repeat. Judge only how it is shown: the mechanism, the staging, the camera, the setting, the clothes, the colours and the light.

Judge meaning, not wording. Synonyms, paraphrases and the same idea in other words count as the same: "worm's-eye view" = "very low angle looking up"; "metallic pleated gown" = "silver pleated dress"; "endless salt flat" = "empty white desert plain"; "a giant book as a boat" and "floating on a huge open notebook" are the same mechanism.

A direction REPEATS when its new value is substantially the same choice as the matching field of any recent generation:
{{pairs}}
That means the same camera angle, perspective or framing, the same body position, the same kind of environment, the same garment idea or material, the same dominant colours or light, or the same conceptual mechanism (the same kind of impossible physical trick, even with different objects). A repeated recipe counts too, even in new words or colours: the same kind of plain studio or empty room, the same garment formula (e.g. a sculptural jacket or coat over fluid trousers), the same staging of the task (e.g. the same way of holding and using the same tool, in the same position), the same framing (e.g. a medium-wide frame), the same light set-up (e.g. a large soft source from the side). Only small incidental details do not count. When in doubt, flag it: a false alarm costs one rewrite, a missed repeat costs the picture.

Judge the conceptual mechanism (and the scenario) by its family, not its objects. The same family of physical trick is a repeat even with a different object or shape, for example: an everyday object made enormous; an object bent, rolled, looped or folded into a structure (a loop, an arch, a wave and a hammock of paper are one family); objects floating or defying gravity; an object turned into a vehicle, a building or furniture; the person made tiny among ordinary things.

NEW DIRECTIONS
{{candidate}}

RECENT GENERATIONS
{{recent}}

Return JSON only: {"repeats": {"<key>": "<number of the recent generation>: why, in at most 12 words"}}, listing only the keys that repeat, or {"repeats": {}}. Keys: {{keys}}.`;

const fill = (t, v) => t.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in v ? String(v[k]) : m));

// The model's JSON, even inside ``` fences or with words around it
function parseJson(raw) {
  const s = String(raw || '').replace(/^```(json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(s); } catch { /* fall through */ }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* fall through */ } }
  return null;
}
const only = (obj, keys) => Object.fromEntries(keys.filter((k) => typeof obj?.[k] === 'string' && obj[k].trim()).map((k) => [k, obj[k].trim().slice(0, 300)]));
const asText = (d) => KEYS.filter((k) => d[k]).map((k) => `${k}: ${d[k]}`).join('\n');
const schema = (keys) => `{\n${keys.map((k) => `  "${k}": "${about(k)}"`).join(',\n')}\n}`;

// ask(text, { json, temperature, thinking, timeout }) → the model's answer as text (api/ugc.js · chat). Returns
// { directions, log }; throws only if the first invention fails (the caller then goes on without directions)
// Time (live, 5 Dec 2026: inventing 11 directions takes 10–15 s, a check ~2.5 s). 40 s in all: the first check and a
// replace start only if their full limit fits; the check after a replace gets what is left (at least CHECK_MIN)
const T = { invent: 15_000, check: 12_000, replace: 15_000 };
const CHECK_MIN = 4_000;
export async function makeDirections({ ask, brief, profession, challenge, seed, recent, extraRules = '', budgetMs = 40_000 }) {
  const started = Date.now(), left = () => budgetMs - (Date.now() - started);
  const history = exclusionText(recent);
  const base = { brief, profession, challenge, seed, recent: history, rules: [RULES, extraRules].filter(Boolean).join('\n') || '- (none)' };   // extraRules: a theme's own must-haves (the winter pages: api/ugc.js)
  const log = { checks: 0, replaced: [], unresolved: [], ms: 0, steps: [] };
  const timed = async (name, fn) => { const t = Date.now(); try { return await fn(); } finally { log.steps.push(`${name} ${Date.now() - t}ms`); } };

  let directions = { ...FIXED };
  if (FREE.length) {
    const fixedNote = Object.keys(FIXED).length ? ` (these are fixed and not yours to change:\n${asText(FIXED)})` : '';
    const task = `\nWrite these directions${fixedNote}:\n${schema(FREE)}`;
    const first = only(parseJson(await timed('invent', () => ask(fill(DIRECTIONS_PROMPT, { ...base, task }), { json: true, temperature: 1.2, thinking: 'low', timeout: T.invent }))), FREE);
    if (FREE.some((k) => !first[k])) throw new Error(`directions: incomplete answer (missing ${FREE.filter((k) => !first[k]).join(', ')})`);
    directions = { ...directions, ...first };
  }
  if (!recent.length || !CHECKING || !FREE.length) { log.ms = Date.now() - started; return { directions, log }; }

  const pairs = FREE.map((k) => `- ${k} against "${seenField(k)}"`).join('\n');
  const rejected = Object.fromEntries(FREE.map((k) => [k, []]));
  for (let round = 0; round <= MAX_FIXES; round++) {
    if (left() < (round ? CHECK_MIN : T.check)) { log.stopped = 'time'; break; }
    let repeats;
    try {
      const raw = await timed('check', () => ask(fill(CHECK_PROMPT, { profession, challenge, pairs, candidate: asText(only(directions, FREE)), recent: history, keys: FREE.join(', ') }), { json: true, temperature: 0, thinking: 'low', timeout: Math.min(T.check, left()) }));
      repeats = parseJson(raw)?.repeats || {};
    } catch (err) { log.stopped = `check failed: ${err.message.slice(0, 80)}`; break; }
    log.checks++;
    const keys = FREE.filter((k) => repeats[k]);
    log.unresolved = keys.map((k) => `${k} (${String(repeats[k]).slice(0, 80)})`);
    if (!keys.length || round === MAX_FIXES) break;
    if (left() < T.replace) { log.stopped = 'time'; break; }
    // Replace only what repeats: the rest stays, the rejected values join the exclusion
    keys.forEach((k) => rejected[k].push(directions[k]));
    const keep = KEYS.filter((k) => !keys.includes(k));
    const task = `
KEEP these directions exactly as they are; your new values must work with them:
${asText(only(directions, keep)) || '(none)'}

REPLACE only these keys, because they repeat recent generations:
${keys.map((k) => `- ${k} (${about(k)}): «${directions[k]}» repeats ${repeats[k]}. Rejected before: ${rejected[k].slice(0, -1).map((v) => `«${v}»`).join(', ') || 'nothing'}`).join('\n')}
Write values that are clearly different from all recent generations and from every rejected value.
Return JSON with only these keys: ${keys.join(', ')}.`;
    try {
      const fresh = only(parseJson(await timed('replace', () => ask(fill(DIRECTIONS_PROMPT, { ...base, task }), { json: true, temperature: 1.2, thinking: 'low', timeout: T.replace }))), keys);
      if (!Object.keys(fresh).length) { log.stopped = 'replace: empty answer'; break; }
      directions = { ...directions, ...fresh };
      log.replaced.push(...Object.keys(fresh));
    } catch (err) { log.stopped = `replace failed: ${err.message.slice(0, 80)}`; break; }
  }
  log.ms = Date.now() - started;
  return { directions, log };
}

// The block appended after the approved master prompt for this one request
export function variationBlock(seed, directions, exclusion) {
  const has = directions && KEYS.some((k) => directions[k]);
  const plan = has
    ? `These directions were invented for this commission alone and checked against recent generations. Build the image from them, within the approved prompt above; interpret them freely, but keep each one recognisably its own.
${KEYS.filter((k) => directions[k]).map((k) => `- ${label(k)}: ${directions[k]}`).join('\n')}`
    : 'Treat this as a completely new creative commission. Invent the scenario, camera angle, pose, environment, wardrobe, palette and lighting yourself. Follow the approved prompt above.';
  return `

CREATIVE DIRECTION FOR THIS GENERATION
Creative seed: ${seed}
${plan}

RECENTLY USED (exclusion only; do not use as inspiration, do not repeat these concepts or combinations of camera, pose, background, wardrobe or palette):
${exclusion}`;
}
