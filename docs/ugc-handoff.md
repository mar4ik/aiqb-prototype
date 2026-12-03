# UGC flow (iPhone Duo campaign): developer hand-off

The flow is `iphone-duo.html` (the start page) → `ugc.html` (`/ugc`) → photo → «Ինչո՞վ ես զբաղվում» → «Ի՞նչն է ամենաշատը խլում ժամանակդ» → the comic → download or share. The page code is `script.js` section 17 (`ugcStory`).

Related docs:
- `docs/ugc-ai-suggestions.md`: AI suggestions for a typed profession.
- The comic's image prompt: still to come, once the owner sends the master prompt.

## 1. Analytics (required before launch)

### What exists today

- There is no GA4, GTM or Meta Pixel snippet on any page yet. Analytics stops at `window.dataLayer` pushes: `hero_variant` and `hero_cta_click` on the home pages, and `promo28_cta_click`.
- Use the same pattern here: the page pushes events to `window.dataLayer`, and GTM forwards them to GA4 and to the Meta Pixel.
- To do:
  - Add the GTM container (head and body snippets) to `iphone-duo.html` and `ugc.html`.
  - Create GA4 and Meta Pixel tags in GTM.
  - Add a consent banner if the campaign needs one.

### Helper to add (script.js, top of section 17)

```js
const track = (event, props = {}) => (window.dataLayer = window.dataLayer || []).push({ event, flow: 'ugc_duo', ...props });
```

### Funnel events

| Event | When | Properties |
|---|---|---|
| `ugc_start_view` | `iphone-duo.html` loads | `utm_*` (from the URL), `limited` (true if the daily limit is active) |
| `ugc_cta_click` | «Մասնակցի՛ր» | |
| `ugc_step_view` | each step is shown | `step`: `photo` · `about` · `time` · `result` |
| `ugc_photo_added` | a photo is chosen | `source`: `camera` · `library` (if known), `size_kb` |
| `ugc_photo_removed` | ✕ on the photo | |
| `ugc_role_set` | step 2 is left with a role | `role` (the chip's value) or `role: 'other'` + `role_text_len`. **Never send the typed text** |
| `ugc_suggest_shown` | the three chips appear on step 3 | `kind`: `preset` · `ai` · `fallback`, `ms` (time from the request to the chips, AI only) |
| `ugc_suggest_failed` | the AI call failed or timed out | `reason`: `timeout` · `http_<status>` · `network` |
| `ugc_pains_set` | «Ստեղծել» is tapped | `picked_count` (0 to 3), `typed` (true/false), `picked_ai` (true if any ticked chip came from AI) |
| `ugc_create_click` | «Ստեղծել» | `role` |
| `ugc_create_blocked` | «Ստեղծել» tapped while the daily limit is on | `hours_left` |
| `ugc_result_shown` | the comic appears | `ms` (generation time), `source`: `api` · `sample` · `saved` (reopened within 24 h) |
| `ugc_result_failed` | generation failed | `reason` |
| `ugc_download` | Download | `method`: `share_sheet` · `file` · `cancelled` |
| `ugc_share` | Share | `method`: `share_sheet` · `file` · `cancelled` |
| `ugc_contest_open` | the «Մրցույթի պայմաններ» sheet opens | `from`: `tab` · `after_share` |
| `ugc_contest_join` | the contest form is sent | |
| `ugc_limit_seen` | the yellow «Վաղը նորից արի» bubble shows | `hours_left` |
| `ugc_nav` | back or forward arrows | `dir`: `back` · `forward`, `from` (the step) |

### Conversions to mark

- In GA4, mark as key events: `ugc_cta_click`, `ugc_result_shown`, `ugc_download`, `ugc_share`, `ugc_contest_join`.
- In Meta, map `ugc_result_shown` to `Lead` and `ugc_share` to a custom `Share`, so the ads can optimise for real participants.

### Funnel report (GA4 Explorations → Funnel)

`ugc_start_view` → `ugc_cta_click` → `ugc_photo_added` → `ugc_role_set` → `ugc_create_click` → `ugc_result_shown` → `ugc_download | ugc_share`. Break it down by `role` and by `utm_campaign`.

### Privacy rules

- Never send the photo, the typed profession, or the typed pains to analytics. Send only lengths and counts.
- The AI suggestion chips' text may be sent only for the preset roles; it's our text.

## 2. The daily limit (built, prototype level)

- One picture per 24 h per browser: `localStorage` key `aqb-ugc-day` = `{ at, img }`.
  - While it runs, the result shows the yellow bubble with the time left, and «Սկսել նորից» is hidden.
  - Back stays enabled, but «Ստեղծել» on step 3 is off, and a → arrow returns to the picture.
  - Coming back within 24 h opens the saved picture straight away.
- `?reset` on the URL clears it, for testing.
- **For production, enforce it on the server**, because a private window bypasses the client limit. When the image endpoint exists, limit by a signed cookie or device id plus IP (for example Upstash Redis, 1 per 24 h), and return `429 { retryAt }`. The page should then show the same bubble from `retryAt`.

## 3. Saving to Photos

- On phones (`pointer: coarse`), Download opens the share sheet with the JPEG (`navigator.share({ files })`). That is the only way a web page can reach the gallery:
  - iOS: «Save Image» → Photos.
  - Android: «Save to device» or Gallery.
- On desktop, Download saves the file directly.
- The file is made as soon as the result shows (`state.file`), so the share sheet opens straight from the tap. iOS refuses a share that comes after a delay.
