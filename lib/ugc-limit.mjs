// Three pictures per person for the whole campaign, on the server (api/ugc.js; owner, 8 Dec 2026). The page keeps its own
// count too (script.js · 17, localStorage), but that is only for show: a private window or cleared site data gets round
// it. This one counts in Redis, so it holds.
//
// Two counters, both kept for UGC_LIMIT_DAYS (60) from the first picture:
//   · the browser: a random id in an HttpOnly cookie (aqb_ugc_id), UGC_DEVICE_CAP pictures (3)
//   · the network: the visitor's IP, hashed (never stored as is), UGC_IP_CAP pictures (30). Much higher, because many
//     people share one IP (mobile carriers, offices, a café's Wi-Fi). It stops a script that clears its cookie each time
// A slot is taken before the picture is made (so ten taps at once can't make ten pictures) and given back if making it
// fails (so a failure never costs the visitor a picture).
//
// Env (Vercel → Settings → Environment Variables; never in git):
//   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL + KV_REST_API_TOKEN, the names Vercel's
//   Upstash integration sets). Without them the server limit is off (the page still counts on its own).
//   UGC_LIMIT=off turns it off with Redis connected. UGC_DEVICE_CAP, UGC_IP_CAP, UGC_LIMIT_DAYS: the caps and the window.
//   UGC_LIMIT_SALT: optional, mixed into the IP hash.
// If Redis can't be reached, the request goes through (logged): a Redis outage must never stop the campaign.
// Redis is called over its REST API with fetch: no package to install.

import { createHash, randomUUID } from 'node:crypto';

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const COOKIE = 'aqb_ugc_id';
const int = (v, d) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : d);
export const DEVICE_CAP = int(process.env.UGC_DEVICE_CAP, 3);
const IP_CAP = int(process.env.UGC_IP_CAP, 30);
const WINDOW_MS = int(process.env.UGC_LIMIT_DAYS, 60) * 24 * 60 * 60 * 1000;

export const limitEnabled = () => !!(URL_ && TOKEN) && String(process.env.UGC_LIMIT || '').toLowerCase() !== 'off';

// The words for the 429 (the New Year page shows its own, script.js · 17 TEXT.limit)
export const LIMIT_MSG = {
  device: 'Քո նկարներն արդեն պատրաստ են',
  ip: 'Այստեղից արդեն շատ նկարներ են արվել',
};

// Several Redis commands in one round trip (Upstash REST /pipeline) → their results, in order
async function redis(commands) {
  const res = await fetch(`${URL_.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const out = await res.json();
  const bad = out.find((r) => r.error);
  if (bad) throw new Error(`redis: ${bad.error}`);
  return out.map((r) => r.result);
}

function readCookie(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f-]{36})(?:;|$)`));
  return m ? m[1] : '';
}
function clientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');   // Vercel: the visitor's address first
  return (fwd ? fwd.split(',')[0] : request.headers.get('x-real-ip') || '').trim();
}
const hash = (s) => createHash('sha256').update(`${process.env.UGC_LIMIT_SALT || 'aqb-ugc'}:${s}`).digest('hex').slice(0, 32);
const keys = ({ id, ip }) => ({ dev: `ugc3:dev:${id}`, net: ip ? `ugc3:ip:${hash(ip)}` : '' });

// The visitor's id: from the cookie, or a new one. `cookie` is the Set-Cookie header to send back ('' when it's already there)
export function identify(request) {
  const had = readCookie(request);
  const id = had || randomUUID();
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return { id, cookie: had ? '' : `${COOKIE}=${id}; Path=/; Max-Age=${Math.round(WINDOW_MS / 1000)}; HttpOnly; SameSite=Lax${secure}`, ip: clientIp(request) };
}

// How many pictures this browser has left (null when the limit is off or Redis can't be reached)
export async function picturesLeft(who) {
  if (!limitEnabled()) return null;
  try {
    const [n] = await redis([['GET', keys(who).dev]]);
    return Math.max(0, DEVICE_CAP - (Number(n) || 0));
  } catch (err) {
    console.warn('ugc limit: redis unreachable', err.message);
    return null;
  }
}

// Takes a slot. → { ok: true, left, release() } or { ok: false, left: 0, reason: 'device' | 'ip' }; left is null when off
export async function takeSlot(who) {
  const none = { ok: true, left: null, release: async () => {} };
  if (!limitEnabled()) return none;
  const { dev, net } = keys(who);
  try {
    const [n] = await redis([['INCR', dev], ['PEXPIRE', dev, WINDOW_MS, 'NX']]);
    if (n > DEVICE_CAP) {
      await redis([['DECR', dev]]);
      return { ok: false, left: 0, reason: 'device' };
    }
    if (net) {
      const [m] = await redis([['INCR', net], ['PEXPIRE', net, WINDOW_MS, 'NX']]);
      if (m > IP_CAP) {
        await redis([['DECR', net], ['DECR', dev]]);
        return { ok: false, left: 0, reason: 'ip' };
      }
    }
    let given = false;
    return {
      ok: true,
      left: DEVICE_CAP - n,
      // making the picture failed: give the slot back
      async release() {
        if (given) return;
        given = true;
        try { await redis([['DECR', dev], ...(net ? [['DECR', net]] : [])]); } catch (err) { console.warn('ugc limit: release failed', err.message); }
      },
    };
  } catch (err) {
    console.warn('ugc limit: redis unreachable, letting it through', err.message);
    return none;
  }
}
