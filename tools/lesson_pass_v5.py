"""
v5 lesson pass: the learning-design and story edit of all 26 Volume I lessons.

Reads a live export of `lessons` + `lesson_frames` (tools: see LESSON-REVIEW.md),
applies the edits below, validates them, and writes two SQL files:

  db/migrations/007-v5-lesson-pass.sql           forward, one transaction
  db/migrations/007-v5-lesson-pass-ROLLBACK.sql  restores every touched value

Usage:  python tools/lesson_pass_v5.py <live.json>

Every edit is data in this file, keyed by lesson id and the frame's CURRENT
ordinal, so the review document and the SQL can never disagree.

The four kinds of change (reasons in design/redesign/LESSON-REVIEW.md):

  ORDER    the decision moves to before the turn, so the reader predicts
           instead of recalling what the previous frame just told them
  QUIZ     question / options / feedback rewritten so they are answerable
           from what has been shown so far, and the right answer is no
           longer always "B"
  HOOK     a spoiler-free standfirst on the title frame (cover + tiles)
  TEXT     continuity fix (lesson 26), broken "Next:" teasers, and a few
           words an international reader would trip on
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# --------------------------------------------------------------------------
# ORDER: the new sequence of CURRENT ordinals. The decision (quiz) moves up.
# --------------------------------------------------------------------------
ORDER = {
    1:  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 11, 12, 13, 15, 16],
    2:  [1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13, 14],
    3:  [1, 2, 3, 4, 12, 5, 6, 7, 8, 9, 10, 11, 13, 14],
    4:  [1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13, 14],
    13: [1, 2, 3, 4, 5, 6, 12, 7, 8, 9, 10, 11, 13, 14],
    14: [1, 2, 3, 4, 5, 6, 12, 7, 8, 9, 10, 11, 13, 14],
    15: [1, 2, 3, 4, 5, 6, 11, 7, 8, 9, 10, 12, 13],
    16: [1, 2, 3, 4, 5, 6, 7, 11, 8, 9, 10, 12, 13, 14],
    17: [1, 2, 3, 4, 5, 6, 7, 8, 11, 9, 10, 12, 13],
    18: [1, 2, 3, 4, 5, 6, 7, 12, 8, 9, 10, 11, 13, 14, 15],
    19: [1, 2, 3, 4, 11, 5, 6, 7, 8, 9, 10, 12, 13],
    20: [1, 2, 3, 11, 4, 5, 6, 7, 8, 9, 10, 12, 13],
    21: [1, 2, 3, 4, 5, 11, 6, 7, 8, 9, 10, 12, 13],
    22: [1, 2, 3, 4, 11, 5, 6, 7, 8, 9, 10, 12, 13],
    23: [1, 2, 3, 4, 11, 5, 6, 7, 8, 9, 10, 12, 13],
    24: [1, 2, 3, 4, 5, 6, 7, 12, 8, 9, 10, 11, 13, 14],
    25: [1, 2, 3, 11, 4, 5, 6, 7, 8, 9, 10, 12, 13],
    26: [1, 2, 3, 4, 12, 5, 6, 7, 8, 9, 10, 11, 13, 14],
    27: [1, 2, 3, 4, 5, 11, 6, 7, 8, 9, 10, 12, 13],
    28: [1, 2, 3, 4, 5, 6, 12, 7, 8, 9, 10, 11, 13, 14],
    29: [1, 2, 3, 4, 5, 6, 11, 7, 8, 9, 10, 12, 13],
    30: [1, 2, 3, 4, 5, 6, 7, 11, 8, 9, 10, 12, 13, 14],
    31: [1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11, 13, 14],
    32: [1, 2, 3, 4, 5, 6, 13, 7, 8, 9, 10, 11, 12, 14, 15],
    33: [1, 2, 3, 4, 5, 6, 13, 7, 8, 9, 10, 11, 12, 14, 15, 16],
    34: [1, 2, 3, 4, 5, 6, 7, 8, 12, 9, 10, 11, 13, 14, 15],
}

# --------------------------------------------------------------------------
# Where the right answer sits in the list (0 = A). Before this pass it was B
# in 25 of 26 lessons, which teaches "pick B" rather than judgment.
# Option KEYS are never changed, so saved answers and analytics stay valid.
# --------------------------------------------------------------------------
CORRECT_AT = {
    1: 0, 2: 2, 3: 1, 4: 0, 13: 2, 14: 1, 15: 0, 16: 0, 17: 2, 18: 1, 19: 0,
    20: 2, 21: 1, 22: 0, 23: 2, 24: 1, 25: 0, 26: 2, 27: 1, 28: 0, 29: 2,
    30: 1, 31: 0, 32: 2, 33: 1, 34: 0,
}

# --------------------------------------------------------------------------
# QUIZ: rewrites. Only the fields given are replaced; option entries are
# matched by key. `question` is replaced when present.
# --------------------------------------------------------------------------
QUIZ = {
    2: {
        'options': {
            'B': {'feedback': "Right, and that is all. Saying something would help costs nothing, so a yes from everyone is what almost any idea gets. The signal would be in what they would give up for it, and nobody was asked."},
        },
    },
    3: {
        'question': "Teams that use Boards retain at 71 percent against 24. Maya wants Boards in onboarding. What is the strongest reason to hold off?",
        'options': {
            'A': {'label': "8,940 accounts is too few to trust a gap that size", 'feedback': "Nearly nine thousand accounts is ample for a gap this big. A bigger sample would measure the same split more precisely without saying what caused it."},
            'B': {'label': "Teams chose Boards themselves, so the gap may describe them rather than the feature", 'feedback': "Right. Nobody assigned these accounts. Whatever makes a team organised enough to find Boards could also keep them around, and this chart cannot tell those apart. Only assigning it at random can."},
            'C': {'label': "Ninety days is too short, retention should be measured over a year", 'feedback': "A longer window would measure the same self-sorted groups for longer. Time does not turn a description of who chose something into evidence of what it did."},
        },
    },
    4: {
        'options': {
            'A': {'feedback': "The rate is right and the conclusion overreaches. A rate tells you how widespread a problem is. It says nothing about how bad it is for these three, or who they are."},
            'B': {'feedback': "Right. The denominator stopped a panic. It cannot tell you how bad this is for the three, or whether they are three accounts you can afford to lose. Those are separate questions, and they still need asking."},
            'C': {'feedback': "Three in a week would justify this at any volume, which is the problem. A count with nothing to divide it by cannot tell a trend from a bad Tuesday."},
        },
    },
    13: {
        'question': "The new importer is four times faster, every account was offered it, and 1,199 of 1,240 stayed on the old one. Which explanation fits best?",
        'options': {
            'A': {'feedback': "Six minutes down to ninety seconds is very noticeable. When people can see a gain and still decline it, something is costing them more than the gain is worth."},
            'B': {'label': "Switching costs them something the team cannot see from inside the product", 'feedback': "Right. The team compared the old tool with the new one. A customer compares staying put with whatever moving would cost, and most of that cost lives outside your product. The next calls find out what it is."},
        },
    },
    14: {
        'options': {
            'A': {'feedback': "Worth suspecting, and the numbers argue against it. Week one hit 3.1 opens per user, and people who did not want it would not have opened it three times in its first week."},
        },
    },
    15: {
        'question': "Same page, same prices, but compact is pre-selected for half the traffic. What do you expect to happen to the 89 percent?",
        'options': {
            'A': {'label': "It holds near 89 percent on standard, because customers know what they want", 'feedback': "If it were a preference it would survive the reversal. It did not. With compact ticked, 71 percent took compact."},
            'B': {'label': "Most move to compact, and a minority still go and find standard", 'feedback': "Right, and that is what happened. 71 percent took compact and 22 percent went and found standard anyway. Most of the 89 was the position on the page. The 22 is the real preference."},
            'C': {'label': "It splits roughly evenly across the three plans", 'feedback': "An even split is what you might expect with no default at all. Here a default still exists, it has only moved, and most people move with it."},
        },
    },
    17: {
        'question': "Dev can maybe halve the 38-minute tail this quarter, or the same weeks can make the export screen honest. Which fixes what customers are actually complaining about?",
        'options': {
            'A': {'label': "Halve the tail, because the wait is the problem", 'feedback': "Twenty minutes still breaks a two-minute promise. The support notes are about being told it would be over, and a faster tail keeps telling them that."},
            'B': {'label': "Make it honest, because the broken promise is the problem", 'feedback': "Right. Nobody complained about waiting. They complained about being told it would be over. Show where it actually is, promise nothing you cannot keep, and the same wait stops looking like a fault."},
            'C': {'label': "Keep the two-minute estimate and add a progress bar", 'feedback': "A progress bar on a promise you still break buys a few seconds of patience, then costs the same trust the moment it passes two minutes."},
        },
    },
    18: {
        'question': "Two thirds read a genuinely good postmortem and churn stayed high. One customer who left says it was a good note, and so were the ones in March and November. What is she telling Maya?",
        'options': {
            'A': {'feedback': "Four hours is survivable, and she had survived outages twice before. That history is exactly what she is pointing at."},
            'B': {'feedback': "Right. She is not scoring this note. She is scoring the record: a third outage, and whether anything changed after the first two. The archive is where Maya can check."},
        },
    },
    19: {
        'question': "Retention is 42, 44 and 41 percent across company sizes. What is the most useful conclusion?",
        'options': {
            'A': {'label': "Something common to every customer drives retention, so segmenting is pointless", 'feedback': "Too strong. A flat cut rules out that one cut. Two companies of very different sizes can still be doing very different things on their first day."},
            'B': {'label': "Size does not predict retention here, and a different cut of the same rows might", 'feedback': "Right. A flat result is a real finding about that cut, not proof that nothing differs. The rows have not changed. The question you ask of them can."},
            'C': {'label': "Collect more profile data, such as industry and region", 'feedback': "More profile columns ask the same kind of question again. The cut that worked used data they already had: what each account did first."},
        },
    },
    20: {
        'options': {
            'B': {'feedback': "Right. No decision is a decision to keep doing whatever they do today, and it takes most of the deals. It has no website to benchmark, which is exactly why it is missing from the matrix."},
            'C': {'feedback': "Price against the rival is a comparison inside the 9 percent. The price that matters is what it costs them to keep doing it the current way, which is usually nothing new."},
        },
    },
    21: {
        'options': {
            'C': {'feedback': "Worth checking, but nothing else shipped that week, and a four-point fall is a lot to blame on noise. It is more likely that both numbers are right."},
        },
    },
    22: {
        'question': "Time in app is up 40 percent and sessions per user have not changed. Sam is calling it engagement. What would you check before agreeing?",
        'options': {
            'B': {'label': "Which screens the extra time is on, and whether their outcomes moved", 'feedback': "Right. More time is good on a screen built for reading and bad on a screen built for one click. Until you know where it went and what happened there, the number cannot tell you which."},
        },
    },
    23: {
        'options': {
            'B': {'label': "Switching it on says something the user would rather not say", 'feedback': "Right. When Maya asks, it turns out the workspace shows who has it on, so switching it on is a public statement. The cost is set by who can see, not by the feature, which is why it tested fine with nine people on their own."},
            'C': {'feedback': "The name may not help, but the 61 percent who switched it on and off within a day had already got past the name. Something happened after they switched it on."},
        },
    },
    25: {
        'question': "Six weeks of work for an integration that 3 of 2,840 accounts use. Sam calls it the worst ratio on the page. What would you want to know before agreeing?",
        'options': {
            'A': {'label': "How many more accounts might adopt it next year", 'feedback': "Possible, and a guess. The decision is about the three who use it now, and what they are worth can be checked today."},
            'B': {'label': "What those three accounts are worth, and what happens to them without it", 'feedback': "Right. Effort over users measures how common something is. Whether six weeks was worth it depends on what you would lose without it, and that is a question about these three accounts, not the other 2,837."},
            'C': {'label': "Whether the six weeks could have been four", 'feedback': "Shaving the cost does not tell you whether it was worth paying. The question is which number belongs under the line, not how small the top one could have been."},
        },
    },
    26: {
        'question': "Sam wants to cut 49 to 29. The exit surveys rarely say expensive. They say people are not sure what it would replace. What is the better first test?",
        'options': {
            'A': {'label': "Drop the price to 29 for half the traffic", 'feedback': "It might lift conversion, and it would cost 40 percent of every sale to find out. The surveys point at a missing comparison, not a high price."},
            'B': {'label': "Keep 49 and show it beside what these teams already spend", 'feedback': "Right. The surveys say the number means nothing to them yet, not that it is too high. Give them the comparison they are making on their own, and test that before giving away forty percent of the price."},
            'C': {'label': "Shorten the checkout flow", 'feedback': "People drop between seeing the price and starting checkout, so a shorter checkout fixes a step most of them never reach."},
        },
    },
    27: {
        'question': "Settings tickets fell 91 percent after the help article. Now Sam is answering the same three questions in demos. What happened to the problem?",
        'options': {
            'A': {'label': "The article stopped working", 'feedback': "Tickets are still down and Sam sends the article to prospects. It works, which is exactly what let it move the problem instead of ending it."},
            'B': {'label': "It moved to a place nobody was counting", 'feedback': "Right. The settings page never changed, so new people still meet the same three questions. Support stopped seeing them and sales was not counting them. The problem crossed a boundary and looked solved."},
            'C': {'label': "It is a new, unrelated problem in sales", 'feedback': "The same three questions, about the same unchanged page. A coincidence that precise is not unrelated."},
        },
    },
    29: {
        'options': {
            'B': {'feedback': "Right. Deals closed stands in for revenue that stays, and the behaviour lives in the gap between the two. Change what is counted and the sensible move for every rep changes with it."},
        },
    },
    30: {
        'options': {
            'B': {'feedback': "Right. Duplication is created the moment someone decides they need a date picker. Redirecting it then costs a conversation. Catching it after the build costs someone their finished work."},
        },
    },
    31: {
        'options': {
            'A': {'feedback': "Plausibility is exactly what all three already share, so weighing it picks the most confident advocate rather than the true cause."},
            'B': {'feedback': "Right. Plausibility is what all three share, so arguing about it cannot settle anything. Asking what each one predicts that the others do not turns opinions into claims you can check."},
        },
    },
    32: {
        'options': {
            'A': {'feedback': "Too broad, and it would be wrong advice on a decision you cannot undo. What was missing is a comparison between the cost of more analysis and the cost of being wrong."},
        },
    },
    33: {
        'options': {
            'A': {'feedback': "That is the survey, and it would rank this fourth of eleven and move on. A large sample makes you surer of the answer to its own question, not that its question is the one to ask first."},
            'B': {'feedback': "Right. If the error spike means something broke, the escalations, the survey and the deadline may all be reacting to a bug, and every other argument changes. So it goes first, whoever is loudest."},
            'C': {'feedback': "Urgency is not the same as order. If something else on the table could change what the escalations even mean, acting on them first risks building the wrong thing quickly."},
        },
    },
}

# --------------------------------------------------------------------------
# HOOK: a spoiler-free standfirst for the cover and the library tile.
# The old cover showed premise_situation, which states each story's twist
# before the reader has begun.
# --------------------------------------------------------------------------
HOOK = {
    1:  "Churn is up four points and nobody can say why. Maya decides to ask the users.",
    2:  "Maya is sure teams want a shared inbox. Six interviews should settle it.",
    3:  "Teams that use Boards stay three times longer. Maya has found the biggest number of her career.",
    4:  "Three furious emails in one week, all about the same flow. Sam wants it on the roadmap by Friday.",
    13: "The new importer is four times faster than the old one. It should sell itself.",
    14: "Eleven interviews asked for the same feature. Maya builds exactly what they described.",
    15: "Eighty-nine percent of new accounts pick the standard plan. Sam says the market has spoken.",
    16: "Three pricing tiers fit nobody well. So Maya builds seven, one for every kind of team.",
    17: "The export says about two minutes. For the biggest accounts it is closer to forty, and there is one quarter to fix it.",
    18: "After a four-hour outage Maya writes the best postmortem the company has published. Customers even write in to say thanks.",
    19: "A week of segmenting three thousand accounts by company size, and every segment looks the same.",
    20: "The team beats its main rival on eleven of fourteen features. So why is the quarter short?",
    21: "Priya's onboarding tip is short, accurate and measurably helpful. Then it ships.",
    22: "A month after the redesign, time in app is up forty percent. Sam is telling everyone.",
    23: "Beginner mode cuts three weeks of struggle down to four days. Almost nobody switches it on.",
    24: "A cheaper tier would clear its revenue target within a year. Four thousand teams have asked for it.",
    25: "Six weeks of engineering for an integration three accounts use. It is the worst ratio in the quarterly review.",
    26: "The new plan costs forty-nine a month and almost nobody buys it. Sam wants to cut the price.",
    27: "A help article ends two years of the same three support tickets in a single week.",
    28: "The team ships every week, reads activation every Monday, and has changed direction four times in six weeks.",
    29: "Every sales rep hit target for the first time in two years. Then the retention numbers arrive.",
    30: "A support ticket says the calendar behaves differently on one screen. Maya opens all three to check.",
    31: "Churn more than doubles in a month when three things changed at once. Three colleagues each know which one did it.",
    32: "Three templates or one? Dev can build either in a day. Maya just wants one more look at the data first.",
    33: "Four days until the roadmap locks, and four people with four reasons it should change.",
    34: "A year on, Maya's best decision is still paying off. Then a colleague asks her why she made it.",
}

# --------------------------------------------------------------------------
# TEXT: frame text edits, (lesson id, current ordinal) -> fields.
# `bubbles` entries replace the text of the bubble at that index.
# `rows` entries replace the row at that index.
# --------------------------------------------------------------------------
TEXT = {
    # Broken teasers: lesson 2 is about leading questions, not sample size,
    # and lesson 4 was the only lesson with no "Next:" at all.
    (1, 16): {'payload.text': "Nine people changed her roadmap. Next: six interviews, six yeses, and why that told her nothing."},
    (4, 14): {'payload.text': "Get the denominator before the opinion, then ask how bad, and for whom. Volume and severity are two questions, and the loud ones are sometimes right. Next: a tool four times faster that nobody switched to."},
    # Words an international reader trips on.
    (4, 7):  {'bubbles': {0: "Zero point zero seven percent. It's noise."}},
    (13, 8): {'bubbles': {0: "Then a shift schedule depends on that. Then a report. Changing the importer means changing three things I did not build."}},
    (13, 9): {'rows': {4: ["Re-testing the schedule", "half a day"]}},
    (26, 13): {'bubbles': {0: "A month arguing about the price, and the answer was one sentence."}},
    # Lesson 26 contradicted lesson 1: Maya DID build bulk export in lesson 1.
    # The decision she revisits is now dropping export v2, and the thread is
    # dated before the cancelled-account calls that she later credits.
    (34, 2): {'bubbles': {0: "Dropped export v2, put the team on onboarding. Churn down four points. Best call I made."}},
    (34, 3): {'rows': {2: ["Export v2, still not built", "correct call"]}},
    (34, 5): {'bubbles': {0: "Because the cancelled accounts all said onboarding. That is what I remember. Is that what I thought at the time?"}},
    (34, 6): {'narration': "The thread from that week is still there. It is dated four days before she emailed a single cancelled account.",
              'bubbles': {0: "I dropped it because engineering said six more weeks. The calls had not even happened yet."}},
    (34, 7): {'rows': {0: ["Reason given at the time", "cost, six more weeks"],
                       1: ["Cancelled-account calls", "four days later"],
                       2: ["Reason remembered a year later", "what the calls said"]}},
}

PREMISE = {
    34: "Maya revisits a decision that worked, finds the reason she gave at the time is not the one she remembers, and realises nothing in her process would ever have told her",
}


# ==========================================================================
def sql_str(s):
    return "'" + s.replace("'", "''") + "'"


def sql_json(v):
    return sql_str(json.dumps(v, ensure_ascii=False)) + '::jsonb'


def prose(frame):
    """Every reader-facing string in a frame, for the house-style checks."""
    out = [frame.get('narration') or '']
    out += [b.get('text') or '' for b in frame.get('bubbles') or []]
    p = frame.get('payload') or {}
    for k in ('text', 'question', 'title', 'standfirst'):
        if isinstance(p.get(k), str):
            out.append(p[k])
    for o in p.get('options') or []:
        out += [o.get('label') or '', o.get('feedback') or '']
    return out


def main(src):
    data = json.load(open(src, encoding='utf8'))
    frames = {}
    for f in data['frames']:
        frames.setdefault(f['lesson_id'], {})[f['ordinal']] = f
    lessons = {l['id']: l for l in data['lessons']}

    new = {lid: {o: json.loads(json.dumps(f)) for o, f in fs.items()} for lid, fs in frames.items()}
    problems = []

    # ---- TEXT ----
    for (lid, o), edit in TEXT.items():
        f = new[lid][o]
        if 'narration' in edit:
            f['narration'] = edit['narration']
        if 'payload.text' in edit:
            f['payload']['text'] = edit['payload.text']
        for i, t in edit.get('bubbles', {}).items():
            f['bubbles'][i]['text'] = t
        for i, row in edit.get('rows', {}).items():
            f['payload']['rows'][i] = row

    # ---- HOOK ----
    for lid, hook in HOOK.items():
        title = new[lid][1]
        assert title['kind'] == 'title', (lid, title['kind'])
        title['payload']['standfirst'] = hook

    # ---- QUIZ text, then option order ----
    for lid in lessons:
        quiz = [f for f in new[lid].values() if f['kind'] == 'quiz']
        assert len(quiz) == 1, (lid, len(quiz))
        q = quiz[0]['payload']
        edit = QUIZ.get(lid, {})
        if 'question' in edit:
            q['question'] = edit['question']
        by_key = {o['key']: o for o in q['options']}
        for key, fields in edit.get('options', {}).items():
            by_key[key].update(fields)
        right = [o for o in q['options'] if o['correct']]
        wrong = [o for o in q['options'] if not o['correct']]
        assert len(right) == 1, lid
        at = CORRECT_AT[lid]
        q['options'] = wrong[:at] + right + wrong[at:]

    # ---- ORDER, and the decision's meter ----
    final = {}
    for lid, fs in new.items():
        seq = ORDER[lid]
        if sorted(seq) != sorted(fs):
            problems.append(f'lesson {lid}: ORDER is not a permutation of {sorted(fs)}')
            continue
        for n, old in enumerate(seq, 1):
            fs[old]['ordinal'] = n
        qi = next(i for i, old in enumerate(seq) if fs[old]['kind'] == 'quiz')
        if qi == 0 or fs[seq[qi - 1]]['kind'] in ('principle', 'framework'):
            problems.append(f'lesson {lid}: decision still follows the explanation')
        # The story is held at the call: the decision reads where the frame
        # before it stood, and the reader's bonus does the moving.
        fs[seq[qi]]['meter'] = fs[seq[qi - 1]]['meter']
        final[lid] = fs

    # ---- checks ----
    for lid, fs in final.items():
        for f in fs.values():
            for s in prose(f):
                if ';' in s:
                    problems.append(f'lesson {lid} frame {f["ordinal"]}: semicolon in "{s[:60]}"')
            if f.get('narration') and len(f['narration']) > 200:
                problems.append(f'lesson {lid} frame {f["ordinal"]}: narration over 200 chars')
    for lid, p in PREMISE.items():
        if ';' in p:
            problems.append(f'premise {lid}: semicolon')
    if problems:
        print('\n'.join(problems))
        sys.exit(1)

    # ---- SQL ----
    fwd, back = [], []
    head = ('-- {kind} for the v5 lesson pass. Generated by tools/lesson_pass_v5.py\n'
            '-- from a live export. Run the whole file in the Supabase SQL editor.\n'
            '-- See design/redesign/LESSON-REVIEW.md for what changed and why.\n\nbegin;\n')
    fwd.append(head.format(kind='Forward migration'))
    back.append(head.format(kind='ROLLBACK') + '-- Restores every value the forward file changed.\n')

    ids = ', '.join(str(i) for i in sorted(final))
    # Ordinals are unique per lesson, so move them all out of the way first.
    fwd.append(f'update lesson_frames set ordinal = ordinal + 1000 where lesson_id in ({ids});\n')
    back.append(f'update lesson_frames set ordinal = ordinal + 1000 where lesson_id in ({ids});\n')

    for lid in sorted(final):
        fwd.append(f'\n-- lesson {lid}: {lessons[lid]["title"]}')
        back.append(f'\n-- lesson {lid}: {lessons[lid]["title"]}')
        for old_ord in sorted(frames[lid]):
            a, b = frames[lid][old_ord], final[lid][old_ord]
            sets_f = [f'ordinal = {b["ordinal"]}']
            sets_b = [f'ordinal = {a["ordinal"]}']
            if a['meter'] != b['meter']:
                sets_f.append(f'meter = {b["meter"]}')
                sets_b.append(f'meter = {a["meter"]}')
            if a.get('narration') != b.get('narration'):
                sets_f.append(f'narration = {sql_str(b["narration"])}')
                sets_b.append(f'narration = {sql_str(a["narration"]) if a.get("narration") else "null"}')
            if a['bubbles'] != b['bubbles']:
                sets_f.append(f'bubbles = {sql_json(b["bubbles"])}')
                sets_b.append(f'bubbles = {sql_json(a["bubbles"])}')
            if a['payload'] != b['payload']:
                sets_f.append(f'payload = {sql_json(b["payload"])}')
                sets_b.append(f'payload = {sql_json(a["payload"])}')
            fwd.append(f"update lesson_frames set {', '.join(sets_f)} where id = '{a['id']}';")
            back.append(f"update lesson_frames set {', '.join(sets_b)} where id = '{a['id']}';")

    for lid, p in PREMISE.items():
        fwd.append(f'\nupdate lessons set premise_situation = {sql_str(p)} where id = {lid};')
        back.append(f'\nupdate lessons set premise_situation = {sql_str(lessons[lid]["premise_situation"])} where id = {lid};')

    # Fail loudly if any lesson was left with a gap or a stray offset ordinal.
    check = ('\ndo $$ begin\n'
             f'  if exists (select 1 from lesson_frames where lesson_id in ({ids}) and ordinal > 900) then\n'
             "    raise exception 'v5 lesson pass: a frame kept its temporary ordinal';\n"
             '  end if;\nend $$;\n\ncommit;\n')
    fwd.append(check)
    back.append(check)

    out = ROOT / 'db' / 'migrations'
    (out / '007-v5-lesson-pass.sql').write_text('\n'.join(fwd), encoding='utf8')
    (out / '007-v5-lesson-pass-ROLLBACK.sql').write_text('\n'.join(back), encoding='utf8')

    # A readable after-image, for the review document.
    (ROOT / 'design' / 'redesign' / 'lesson-pass-after.json').write_text(
        json.dumps({lid: [final[lid][o] for o in ORDER[lid]] for lid in sorted(final)},
                   ensure_ascii=False, indent=1), encoding='utf8')
    print(f'ok: {len(final)} lessons, files written to {out}')


if __name__ == '__main__':
    main(sys.argv[1])
