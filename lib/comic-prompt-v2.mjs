// TEST (Dec 2026): a second comic prompt to compare with the live one (lib/comic-prompt.mjs), for more of a "wow".
// Runs only where COMIC_PROMPT=v2 is set (a local .env.local for `vercel dev`); the live site keeps the live prompt.
// It is the live prompt with some panel texts swapped, so everything else stays word for word: the style, the identity
// lock, the 2 × 2 grid, the reserved top third of panels 2 and 4 and the words of their bubbles.
//   Panel 1: the workload exaggerated the comic way.
//   Panel 3: learning at the laptop (owner, 4 Dec 2026: «he is learning»), the screen turned to them, and the task doing itself
//            in the room as he works: the AI moment as action, not only two people looking at a screen.
//   Panel 4: a payoff that is this person's own (what the time won back means), drawn a little smaller and lower so the
//            bubble stays above the head (owner, 4 Dec 2026).
//   Dialogue in all four panels (owner, 4 Dec 2026): panels 1 and 3 get a plain top third too, for the page's two new bubbles
//   (script.js · 17, BUBBLES_V2, drawn only when the server says it used this prompt); panels 2 and 4 keep theirs as they are.
// Not tried here: a bigger panel 4 (three small panels over a large one). It would move where the page draws the bubbles
// (script.js · 17, drawBubbles assumes an equal 2 × 2 grid), so it waits until the bubbles may change.
import { comicPrompt } from './comic-prompt.mjs';

const SWAPS = [
  [
    'Show relevant professional tools and objects that communicate the workload.',
    'Show relevant professional tools and objects that communicate the workload, exaggerated the comic-book way: the pile of work piles up high beside them, below the top third.',
  ],
  [
    'Both versions of the same person sit or work together.\n\n' +
    'The future self demonstrates a specific useful AI-assisted workflow, helping the present self complete the exact same task introduced in Panel 1.\n\n' +
    'Show meaningful action and natural interaction, not just two people posing at a laptop.\n\n' +
    'Any laptop or screen faces the two characters, never the viewer. They sit behind it facing the viewer, so the viewer sees only the plain back of the lid while they look down into the screen and the future self points at it.\n\n' +
    'The present self watches with curiosity and growing excitement.',
    'Both versions of the same person sit together at the laptop: the present self is learning. The future self, beside them, shows them how to do the task from Panel 1 with AI, pointing at the screen, and the present self tries it with their own hands on the keyboard.\n\n' +
    'THE AI MOMENT, SHOWN AS ACTION: as the present self works, the task visibly does itself in the room, a bold comic-book visual metaphor bursting out of the laptop that fits this person\'s job. For example: the pile of papers folds itself into paper planes and flies away neatly sorted; a spreadsheet\'s cells fill themselves and float into tidy stacks; tangled routes on a map straighten into one clean line; unanswered messages turn into ticked envelopes and fly off. Invent the one that fits the user\'s own task, with no words or numbers on it.\n\n' +
    'Motion lines, small sparkles and a dynamic diagonal composition make this the most surprising panel of the four.\n\n' +
    'The laptop faces the two characters, never the viewer: they sit behind it facing the viewer, so the viewer sees only the plain back of the lid.\n\n' +
    'The present self is learning: focused, then amazed at how fast it goes.',
  ],
  [
    'The present self independently applies the new method and reacts with genuine pleasant surprise.\n\n' +
    'An expressive close-up or medium close-up showing excitement, happiness and relief.',
    'The payoff, personal to this user: the present self, alone, the work done and the time won back, reacts with genuine joy and relief. Show one small, concrete sign of what the freed time means in this person\'s life, drawn from the user description: for example leaving work on time with a bag over the shoulder, a cup of coffee finally enjoyed, a clear desk. Believable and specific, not luxury.\n\n' +
    'A medium shot, head and shoulders with a little of the scene around them: the character is drawn a little smaller, the top of the head below the upper 40% of the panel and the face in its lower half, so the speech bubble above never touches the head. The face stays clearly recognizable.',
  ],
  [
    'Yellow Ben-Day halftone background.\n\nNo dialogue.',
    'Yellow Ben-Day halftone background.\n\nThe present self sighs to themselves about how long this takes.\n\n' +
    'RESERVED SPACE: the top third of this panel is plain yellow halftone background with nothing in it: no speech bubble, no text, no head or objects. Frame the shot wider and lower: the top of the head starts below the top third, the face sits in the middle of the panel, and the pile of work stays below the top third too. The speech bubble is added there afterwards.',
  ],
  [
    'Turquoise halftone background with yellow and red accents.\n\nNo dialogue.',
    'Turquoise halftone background with yellow and red accents.\n\nThe future self speaks to the present self.\n\n' +
    'RESERVED SPACE: the top third of this panel is plain turquoise halftone background with nothing in it: no speech bubble, no text, no heads, no flying objects. Frame the shot wider and lower: the tops of both heads start below the top third, both faces sit in the middle of the panel, and all the flying work stays below the top third too. The speech bubble is added there afterwards.',
  ],
  [
    'The Armenian dialogue is added afterwards in the reserved space of Panels 2 and 4, so keep that space plain.',
    'The Armenian dialogue is added afterwards in the reserved space of all four panels, so keep that space plain.',
  ],
  [
    'keeping the top third of Panels 2 and 4 plain.',
    'keeping the top third of all four panels plain.',
  ],
];

export function comicPromptV2(answers) {
  let prompt = comicPrompt(answers);
  for (const [from, to] of SWAPS) {
    if (!prompt.includes(from)) throw new Error('comic-prompt-v2: the live prompt changed, a panel text to swap is gone');
    prompt = prompt.replace(from, () => to);
  }
  return prompt;
}
