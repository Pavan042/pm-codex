# Volume I lesson review (v5, October 2026)

A learning-design and story-editing pass over all 26 lessons, read in full from the live
database. AI-assisted: review every change before running the SQL.

**Audience** (from the homepage FAQ): new PMs, engineers and designers moving into product,
and experienced PMs who want the reasoning behind the frameworks. Readers worldwide, on
phones, in about five minutes.

## Verdict

The writing is strong and mostly stays as it is. Every lesson has a real turn that is not
just the concept restated, the numbers add up, the four characters are consistent, and the
principles are short and quotable. The problems are **structural**, and they work against
the product's main promise ("Halfway through, you make the call").

## What was wrong, and the fix

| # | Problem | Why it matters | Fix |
|---|---|---|---|
| 1 | **The decision came after the answer.** In every lesson the quiz sat after the reveal, the principle and usually the framework (frame 11 to 14 of 13 to 16). Lesson 1 asks "whose answers could the banner never collect?" two frames after Dev says it out loud. | It tested recall, not judgment. Committing to a prediction *before* the explanation is what makes a principle stick (the generation effect), and it is the rule in BUILD.md. | The decision moves to just before the turn in all 26 lessons, now 30 to 70 percent of the way through (frame 4 to 11). The reader has the evidence and has not yet been told. |
| 2 | **The right answer was B in 25 of 26 lessons.** | Readers learn "pick B", not judgment. | Right answers are now spread A 10, B 8, C 8. Option keys don't change, so saved answers and analytics stay valid. |
| 3 | **Questions referred to things not yet shown.** Moving the decision exposed this. Lesson 3 asked why the holdout failed, lesson 9 why complaints stopped. | A fair question can only use what the reader has seen. | 15 questions rewritten and ~40 feedback lines changed so each is answerable at its new position. Wrong answers still get the reasoning, never blame. |
| 4 | **The cover and library tile gave the twist away.** The cover showed `premise_situation` ("...and learns the people who could have answered had already left") and the tile showed the decision question. | Spoils the prediction before the lesson opens. | A spoiler-free hook per lesson (`standfirst` on the title frame), used on the cover and the tile. The premise still serves SEO and the transcript. |
| 5 | **Lesson 26 contradicted lesson 1.** Lesson 1: Maya builds bulk export. Lesson 26: she "killed bulk export, never built". | A continuity break in a curriculum built on a recurring cast. | The decision she revisits is now dropping **export v2**. The thread she rereads is dated *four days before* the cancelled-account calls she later credits. That keeps lesson 1 intact and makes the hindsight-bias point sharper. |
| 6 | **Two broken teasers.** Lesson 1 promised "how many is enough" (lesson 2 is about leading questions). Lesson 4 had no "Next:". | Breaks the thread between lessons. | Both rewritten. |
| 7 | **Words international readers trip on.** "Rota", "nought point nought seven", "twenty pounds" (prices elsewhere have no currency). | Small friction for the audience. | Replaced with "shift schedule", "zero point zero seven", "the price". |
| 8 | **Three reading times, all too high.** Data said 5 min, the cover 8, the tile 9. Measured: ~575 words, about 3 minutes of reading plus the decision. | Overstating effort costs starts. | One shared, honest estimate in code (`lessonMinutes`): 5 to 6 minutes. Site copy now says "about five minutes". |

Not changed, on purpose: the stories, principles, frameworks, numbers and endings. The
meter's story values only moved for the decision frame, which now holds the value of the
frame before it (the reader's bonus does the moving, as before).

## Where the decision now sits

| Lesson | Decision after | New question in short |
|---|---|---|
| 01 The Users Who Aren't There | "In the app. A banner after login." | Whose answers could it never collect? (unchanged) |
| 02 You Asked Until You Heard Yes | the 6/6 tally | What did six yeses establish? |
| 03 The Feature That Caused Nothing | Maya's plan to push Boards | Strongest reason to hold off? (rewritten) |
| 04 Three Angry Emails | the 0.07% rate | What is the right conclusion? |
| 05 The Faster Tool Nobody Switched To | 41 of 1,240 switched | Which explanation fits? (rewritten) |
| 06 Everyone Loved It For Nine Days | "Nothing changed." | What went wrong? |
| 07 Eighty-Nine Percent Chose Nothing | before the reversal test | Predict what happens to the 89% (rewritten) |
| 08 Seven Ways To Say No | the split by first visit | What does the split rule out? |
| 09 It Says Two Minutes | the two options on the table | Which fixes what they complain about? (rewritten) |
| 10 The Third Apology | "So was the one in March..." | What is she telling Maya? (rewritten) |
| 11 Same Rows, Different Question | the flat size segments | Most useful conclusion? (rewritten) |
| 12 The Competitor With No Website | the closed-lost table | What is the matrix missing? |
| 13 The Tip That Worked And Cost Us | "But it helps. I measured it." | Which measurement is wrong? |
| 14 Forty Percent More Time | sessions unchanged | What would you check first? (rewritten) |
| 15 Nobody Turns On Beginner Mode | "Is it hidden?" | What is the barrier? |
| 16 The Tier That Would Work | the knowable/unknowable table | What settles it? |
| 17 Six Weeks For Three Accounts | the ledger numbers | What would you want to know? (rewritten) |
| 18 Forty-Nine Compared To What | the exit surveys | Better first test? (rewritten) |
| 19 The Tickets That Moved | "The ones in your help article." | What happened to the problem? (rewritten) |
| 20 Three Ships Behind | how the metric is built | What is the cause? |
| 21 Nobody Cheated | the rep's arithmetic | What should change? |
| 22 Three Date Pickers | "no room where two teams..." | What is the fix? |
| 23 Three Stories, One Month | three competing explanations | Most useful next step? |
| 24 One More Cut Of The Data | week three, fifteen days in | What went wrong? |
| 25 Everything At Once | four instruments, four directions | What decides the order? |
| 26 Right For The Wrong Reason | "It still worked." | Why does that matter? |

The full after-state, frame by frame, is in `lesson-pass-after.json`.

## What has and has not been validated

**Checked (October 2026):**

- Every lesson read in full by the reviewer, with the per-lesson changes above.
- Automated by `tools/lesson_pass_v5.py`: each lesson's new order is complete, the decision
  never follows its own explanation, no semicolons (house rule), narration stays within 200
  characters, exactly one right answer per decision.
- Readability, measured over the edited text: median Flesch reading ease **75** ("fairly
  easy"), US grade **5.6**, **12** words per sentence. Hardest: lesson 23 (grade 7.7). This is
  plain English for a native or fluent reader, including readers in India.

**Not validated:**

- **No real reader has seen these lessons.** Nobody from the audience has confirmed they
  are easy to follow, that the decision is neither obvious nor unfair, or that the point lands.
- **The edited lessons have not been viewed in the player**, because the SQL has not been run.
- **Jargon is used without a definition** in places: churn (lessons 1, 10, 21, 23, 26),
  retention, cohort, proxy, activation, 90th percentile. Fine for working PMs, a hurdle for
  engineers and designers new to product. A one-line gloss or a tap-to-define glossary
  would fix it. Not done in this pass.
- The data cards rely on reading small tables of numbers. Clear on desktop, untested on
  phones with real readers.

**How to validate (cheap):**

1. Five people from the audience (two new PMs, two engineers or designers, one senior PM),
   three lessons each, thinking aloud. Afterwards ask: what was the point? Would you have
   chosen differently? Which words stopped you?
2. After the SQL runs, watch the decision in analytics: the share of right answers per
   lesson should sit roughly between 40 and 75 percent. Near 100 means the question gives
   itself away. Under 30 means it is unfair or unclear. Also watch completion after the
   decision.

## Running it

1. Read `db/migrations/007-v5-lesson-pass.sql` (or the JSON above).
2. Run it in the Supabase SQL editor. It is one transaction and stops itself if any frame
   ends up out of place.
3. To undo, run `007-v5-lesson-pass-ROLLBACK.sql`. It restores every value the forward
   file changed.
4. Live pages refresh within an hour (ISR), or on the next deploy.

Side effect: a reader halfway through a lesson resumes at the same frame number, and a
decision they already answered shows as unanswered once, because the decision has moved.

Regenerate both files from a fresh export with `python tools/lesson_pass_v5.py <live.json>`.
The `content/lessons/*.json` files are the original seed and are not updated by this pass.

*This output is AI-generated and must be reviewed and approved before business use.*
