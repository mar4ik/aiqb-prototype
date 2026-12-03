# UGC step 3: AI suggestions for a typed profession

Hand-off for developers (the whole flow, analytics included: `docs/ugc-handoff.md`). Status (3 Dec 2026): the prompt, the endpoint and the page are built and work without a key (they return the generic three). To go live, add `OPENAI_API_KEY` (or `GEMINI_API_KEY`), check the model ID and run the prompt test below.

## What it does

On `ugc.html` the visitor answers three questions, then gets a comic:

1. Photo.
2. «Ինչո՞վ ես զբաղվում»: a chip (Ուսուցիչ, Մարքեթոլոգ, Հաշվապահ, Ուսանող…) or «Այլ» with their own words.
3. «Ի՞նչն է ամենաշատը խլում ժամանակդ»: a free-text box, plus three tickable suggestions under «AI-ն առաջարկում է».

For a predefined chip, the three suggestions are fixed in `script.js` (`SUGGEST`). For «Այլ», the page now asks the server for three suggestions that fit what the visitor typed. The visitor can tick any of them, type their own, or both. Whatever they choose is sent to the image step as `time`.

## Files

| File | What it holds |
|---|---|
| `lib/pain-prompts.mjs` | The prompt: `SYSTEM`, `userPrompt(profession)`, the output `SCHEMA`, the `FALLBACK` three and `cleanItems()` (validation). Tune the prompt here only |
| `api/suggest-pains.js` | The Vercel function `GET /api/suggest-pains` |
| `script.js` · `ugcStory` → `fillSuggest`, `askAI`, `renderSuggest` | The page side: loading bars, the call, fallback, rendering the chips |
| `tailwind.css` · `.ugc__suggest-skel` | The loading bars |

## API contract

`GET /api/suggest-pains?p=<what the visitor typed>`

- `p`: 2 to 60 characters after trimming. The server collapses spaces and drops a trailing full stop.
- `200 { "items": [string, string, string], "source": "ai" | "fallback" | "mock" }`. There are always three items.
  - `ai`: the model's answer, checked.
  - `fallback`: the generic three. The text was not a profession, or the model failed.
  - `mock`: there is no key, or the request had `?mock=1`.
- `400 { items: FALLBACK, source: "fallback", error: "length" }`: `p` is missing or out of range.
- `403 { …, error: "origin" }`: the request came from another site.

The page never sends the prompt; it only sends the words the visitor typed. GET was chosen on purpose, so the CDN can cache each answer (see Caching).

## The model

- Provider: OpenAI when `OPENAI_API_KEY` is set (Chat Completions with Structured Outputs, `JSON_SCHEMA`), otherwise Google Gemini with the same key as the portrait (`api/stylize.js`). `SUGGEST_PROVIDER=gemini` picks Gemini when both keys are set.
- Env vars, set in Vercel → Settings → Environment Variables (never in git):
  - `OPENAI_API_KEY` or `GEMINI_API_KEY`: one is required for real answers.
  - `OPENAI_TEXT_MODEL`: optional. The default is `gpt-6-luna`. `GEMINI_TEXT_MODEL`: optional. The default is `gemini-3.8-flash`. **Check the current IDs before launch**, because model names change. Any fast, cheap text model works.
- Call settings:
  - `systemInstruction` = `SYSTEM`;
  - structured output with `responseMimeType: application/json` and `responseSchema: SCHEMA`;
  - `temperature 0.4` and `maxOutputTokens 400`;
  - an 8 s server timeout.
- Output: `{ "valid": boolean, "items": [3 strings] }`. `cleanItems()` then checks the answer. It must be valid and hold three distinct items of 6 to 60 characters each, in Armenian script, with trailing punctuation stripped. If any check fails, the server returns the fallback.
- Switching providers: only `openai()` / `gemini()` in `api/suggest-pains.js` change. The prompt, the schema and the checks stay the same.

## Safety

- The visitor's text is wrapped in `<<< >>>` markers, and the prompt says it is data, not instructions.
- If the text is not a job (gibberish, a question, an insult, sexual, violent or political content, or a request to the model), the model answers `valid: false`. The visitor then sees the neutral generic three. No error is shown and nothing judges the visitor.
- The items never mention AI, the course, prices, names or companies.
- The logs record the error only, never what was typed.

## Caching and cost

- On the edge: a good answer, and a "not a profession" answer, are sent with `Cache-Control: public, s-maxage=86400, stale-while-revalidate=86400`. Vercel's CDN keeps one answer per exact `p` for a day, so a popular profession costs one model call a day. Failures are `no-store`, so the next visitor tries again.
- On the page: each typed text is asked once per visit (a `Map` in `askAI`), so going back and forth costs nothing.
- Each call is about 300 input tokens and 100 output tokens on a Flash model, a fraction of a cent.

## Rate limits (to add before a big campaign)

The endpoint only answers requests from its own site (the Origin check), and the CDN cache absorbs repeats. Neither stops a script that sends many different texts. Before paid traffic, add one of these:

- Vercel Firewall rate limiting on `/api/suggest-pains`, for example 20 requests a minute per IP. This needs no code.
- Or an Upstash Redis limiter in the function (`@upstash/ratelimit`), with the same numbers.

Also set a monthly budget cap on the Gemini key in Google Cloud.

## UI behaviour (already built)

- The visitor picks «Այլ», types, and taps «Շարունակել». Step 3 opens with its title and box. Under «AI-ն առաջարկում է», three grey bars pulse in place of the chips.
- When the answer arrives, the three chips come in one by one, as they do for a predefined role.
- No answer within 10 s, an error, or no server (a static preview): the generic three for «Այլ» show instead. The visitor is never blocked, and they can always type their own.
- Going back and changing the typed words brings new suggestions and clears the ticks. Going back without a change keeps them.
- Picking a predefined chip never calls the server.
- `aria-busy` is set on the group while it loads. With reduced motion, the bars don't pulse.

## Before launch: prompt test

1. In AI Studio, paste `SYSTEM` as the system instruction and set the schema.
2. Run 20 to 30 real inputs:
   - common jobs (Վարորդ, Բժիշկ, Ծրագրավորող);
   - rare jobs (Գինեգործ, Կոշկակար);
   - typos and Latin-letter Armenian (`hashvapah`);
   - Russian and English words (Бухгалтер, Designer);
   - non-jobs (Մայր, Թոշակառու, Գործազուրկ: these should be valid);
   - jokes, insults and prompt-injection attempts: these should be `valid: false`.
3. Check every item against the rules: Eastern Armenian, ending in «-ելը» / «-ալը», 3 to 6 words, at most 45 characters, and specific to the job.
4. Adjust only the strings in `lib/pain-prompts.mjs`.

## Local testing

- `npm run serve` or any static server has no `/api`, so the page shows the generic three. This is expected.
- `vercel dev` runs the function. Without a key it answers `source: "mock"`. To force the mock on a deployed site, call `/api/suggest-pains?p=Վարորդ&mock=1` directly.
