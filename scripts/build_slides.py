#!/usr/bin/env python3
"""Build the Christmas quiz slide deck from data/quiz.json.

Usage (from the repository root):
    python3 scripts/build_slides.py

Reads   data/quiz.json and public/images/
Writes  slides/index.html and slides/images/ (copies of the images the deck uses)

The deck is a single HTML file (fixed 1920x1080 stage, CSS/JS inline) in the
"helix garland" style: pine-green night, snowfall, a DNA double helix strung as
fairy lights. Only the Python standard library is needed.
Edit questions in data/quiz.json, then rerun this script.
"""
import hashlib
import html
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUIZ = ROOT / "data" / "quiz.json"
IMG_SRC = ROOT / "public"
OUT_DIR = ROOT / "slides"

ROMAN = ["I", "II", "III", "IV", "V"]
FOOTER = "ITG Christmas Quiz 2026"
DEFAULT_SECONDS = 60


def esc(text):
    return html.escape(str(text), quote=True)


def size_class(text, steps):
    """Pick a font-size class from (max_len, class) steps by text length."""
    for limit, cls in steps:
        if len(text) <= limit:
            return cls
    return steps[-1][1]


def prompt_cls(q, narrow=False):
    steps = [(80, "p-xl"), (140, "p-l"), (220, "p-m"), (10**6, "p-s")]
    cls = size_class(q["prompt"], steps)
    if narrow:  # image beside the prompt: step one size down
        order = ["p-xl", "p-l", "p-m", "p-s", "p-s"]
        cls = order[order.index(cls) + 1]
    return cls


def answer_cls(text):
    return size_class(text, [(20, "a-xl"), (45, "a-l"), (10**6, "a-m")])


def kind(q):
    if "choices" in q:
        return "choice"
    if "items" in q:
        return "ranking"
    return "open"


def img_tag(img, cls):
    name = Path(img["file"]).name
    return (f'<figure class="{cls}"><img src="images/{esc(name)}" alt="{esc(img["alt"])}">'
            f'<figcaption>{esc(img["credit"])}</figcaption></figure>')


def header(kicker, number, extra=""):
    return (f'<header class="bar"><p class="kicker">{esc(kicker)}</p>{extra}'
            f'<p class="qnum">{number}</p></header>')


FOOT = f'<footer class="foot">{esc(FOOTER)}</footer>'
BULBS = ["red", "gold", "warm", "green", "red"]


# === SLIDE BUILDERS ===

def title_slide(total, rounds):
    lis = "".join(f'<div><i class="b-{BULBS[i]}"></i>{esc(r["name"])}</div>' for i, r in enumerate(rounds))
    return f'''<section class="slide hero" data-fx="hero" aria-label="Title">
  <div class="hero-text">
    <p class="kicker reveal">Institute of Translational Genomics</p>
    <h1 class="reveal">Christmas<br>Quiz <span class="red">2026</span></h1>
    <p class="lede reveal">{total} questions, {len(rounds)} rounds, one answer sheet per team.</p>
    <div class="roundlist reveal">{lis}</div>
  </div>
  <div class="snowline"></div>
</section>'''


def rules_slide(total):
    rules = [
        ("One point", f"for each correct answer, {total} points in total."),
        ("Questions 1 to 7", "multiple choice: write the letter, A to D."),
        ("Questions 8 to 10", "rankings with two minutes on the clock. One point for the exact full order."),
        ("Question 18", "a number. The closest guess wins the point."),
        ("One minute", "per question everywhere else. Answers come at the end of each round."),
    ]
    rows = "".join(f'<li class="reveal"><i class="b-{BULBS[i % 5]}"></i><span><b>{esc(a)}</b> {esc(b)}</span></li>'
                   for i, (a, b) in enumerate(rules))
    return f'''<section class="slide" data-fx="garland" aria-label="How it works">
  {header("Before we start", "")}
  <div class="body center"><h2 class="h-big reveal">How it works</h2><ul class="rules">{rows}</ul></div>
  {FOOT}
</section>'''


def round_slide(i, rnd):
    qs = rnd["questions"]
    counts = {k: sum(kind(q) == k for q in qs) for k in ("choice", "ranking", "open")}
    parts = []
    if counts["choice"]:
        parts.append(f'{counts["choice"]} multiple choice')
    if counts["ranking"]:
        parts.append(f'{counts["ranking"]} rankings')
    if counts["open"]:
        parts.append(f'{counts["open"]} open questions')
    span = f'Questions {qs[0]["id"]} to {qs[-1]["id"]}'
    return f'''<section class="slide section" data-fx="section" aria-label="Round {ROMAN[i]}">
  <div class="sec-text">
    <p class="kicker reveal">Round {ROMAN[i]}</p>
    <h2 class="h-sec reveal">{esc(rnd["name"])}</h2>
    <p class="lede reveal">{esc(span)} · {esc(", ".join(parts))}</p>
  </div>
  <div class="snowline"></div>
</section>'''


def pens_down_slide(i, rnd):
    return f'''<section class="slide section" data-fx="section" aria-label="Round {ROMAN[i]} answers">
  <div class="sec-text">
    <p class="kicker reveal">Round {ROMAN[i]} · {esc(rnd["name"])}</p>
    <h2 class="h-sec reveal">Pens down</h2>
    <p class="lede reveal">Time for the answers.</p>
  </div>
  <div class="snowline"></div>
</section>'''


def choice_cards(q, answer_mode=False):
    cards = []
    for j, (letter, text) in enumerate(q["choices"].items()):
        ok = " correct" if answer_mode and letter == q["correctChoice"] else ""
        cards.append(f'<div class="card{ok}"><i class="b-{BULBS[j]}">{esc(letter)}</i><span>{esc(text)}</span></div>')
    return f'<div class="choices">{"".join(cards)}</div>'


def dprompt(q):
    return q.get("deckPrompt", q["prompt"])


def item_rows(items, cls="items"):
    return f'<ol class="{cls}">' + "".join(
        f'<li><i class="b-{BULBS[j % 5]}"></i>{esc(t)}</li>' for j, t in enumerate(items)) + "</ol>"


def question_slide(i, rnd, q):
    k = kind(q)
    secs = q.get("durationSeconds", DEFAULT_SECONDS)
    timer = f'<button class="timer" aria-label="Start timer (T)"><svg viewBox="0 0 160 160"><circle class="track" cx="80" cy="80" r="70"/><circle class="ring" cx="80" cy="80" r="70"/></svg><span>{secs // 60}:{secs % 60:02d}</span></button>'
    listen = f'<p class="listen"><i class="b-gold">&#9834;</i>Listen</p>' if q.get("audio") else ""
    head = header(f'Round {ROMAN[i]} · {rnd["name"]}', q["id"], listen)
    audio_note = f'\n  <!-- Quizmaster: {esc(q["audio"])} -->' if q.get("audio") else ""
    rule = f'<p class="rule">{esc(q["deckRule"])}</p>' if q.get("deckRule") else ""
    if "list" in q:
        body = (f'<div class="body"><p class="prompt p-l">{esc(dprompt(q))}</p>'
                f'{item_rows(q["list"], cls="items names")}{rule}</div>')
    elif k == "choice":
        pcls = "p-m" if q.get("audio") else prompt_cls(q)
        body = f'<div class="body"><p class="prompt {pcls}">{esc(q["prompt"])}</p>{choice_cards(q)}</div>'
    elif k == "ranking":
        body = f'<div class="body"><p class="prompt p-m">{esc(q["prompt"])}</p>{item_rows(q["items"])}</div>'
    elif "image" in q:
        body = (f'<div class="body split"><p class="prompt {prompt_cls(q, narrow=True)}">{esc(q["prompt"])}</p>'
                f'{img_tag(q["image"], "pic big")}</div>')
    else:
        body = f'<div class="body center"><p class="prompt {prompt_cls(q)}">{esc(q["prompt"])}</p></div>'
    return f'''<section class="slide" data-fx="garland" data-timer="{secs}" aria-label="Question {q["id"]}">{audio_note}
  {head}
  {body}
  {timer}
  {FOOT}
</section>'''


def answer_slide(i, rnd, q):
    k = kind(q)
    head = header(f'Round {ROMAN[i]} answers', q["id"])
    accept = f'<p class="accept">Also accept: {esc("; ".join(q["accept"]))}</p>' if q.get("accept") else ""
    src = q.get("sources") or []
    source = f'<p class="src">Source: {esc(src[0]["label"])}</p>' if src else ""
    note = f'\n  <!-- Quizmaster note: {esc(q["note"])} -->' if q.get("note") else ""
    pic = img_tag(q["answerImage"], "pic after") if "answerImage" in q else ""
    split = " split" if pic else ""
    if "list" in q:
        rows = "".join(
            f'<li><b>{n}</b><span class="lab">{esc(r["label"])}</span>'
            f'<span class="val {"pk" if r["value"].startswith("Pok") else "dr"}">{esc(r["value"])}</span>'
            f'<span class="det">{esc(r["detail"])}</span></li>' for n, r in enumerate(q["listAnswer"], 1))
        main = (f'<p class="prompt small">{esc(dprompt(q))}</p>'
                f'<div class="before">{item_rows(q["list"], cls="items names")}</div>'
                f'<ol class="ranked tight after">{rows}</ol>')
    elif k == "choice":
        main = (f'<p class="prompt small">{esc(q["prompt"])}</p>{choice_cards(q, answer_mode=True)}'
                f'<div class="after"><p class="expl">{esc(q["explanation"])}</p>{source}</div>')
    elif k == "ranking":
        rows = "".join(
            f'<li><b>{n}</b><span class="lab">{esc(r["label"])}</span><span class="val">{esc(r["value"])}</span>'
            f'<span class="det">{esc(r["detail"])}</span></li>' for n, r in enumerate(q["ranking"], 1))
        main = (f'<p class="prompt small">{esc(q["prompt"])}</p>'
                f'<div class="before">{item_rows(q["items"])}</div>'
                f'<ol class="ranked after">{rows}</ol>')
    else:
        main = (f'<p class="prompt small">{esc(q["prompt"])}</p><div class="stack"><p class="qmark before">?</p>'
                f'<div class="after"><p class="answer {answer_cls(q["answer"])}">{esc(q["answer"])}</p>'
                f'<p class="expl">{esc(q["explanation"])}</p>{accept}{source}</div></div>')
    return f'''<section class="slide has-reveal" data-fx="garland" aria-label="Answer {q["id"]}">{note}
  {head}
  <div class="body ans{split}"><div class="col">{main}</div>{pic}</div>
  {FOOT}
</section>'''


def closing_slide():
    return '''<section class="slide hero" data-fx="hero" aria-label="Closing">
  <div class="hero-text">
    <p class="kicker reveal">Scores to the quizmaster</p>
    <h1 class="reveal">Merry<br><span class="red">Christmas</span></h1>
  </div>
  <div class="snowline"></div>
</section>'''


def credits_slide(questions):
    rows = []
    for q in questions:
        for key in ("image", "answerImage"):
            if key in q:
                im = q[key]
                rows.append(f'<li><b>Q{q["id"]}</b> {esc(im["credit"])} · <a href="{esc(im["url"])}">{esc(im["url"])}</a></li>')
    return f'''<section class="slide" data-fx="garland" aria-label="Credits">
  {header("Credits", "")}
  <div class="body credits-body"><h2 class="h-big">Credits</h2>
    <p class="expl">Adapted from the EML Christmas Quiz 2027 (github.com/lapalap/EML-christmas-quiz-2027). Images from Wikimedia Commons:</p>
    <ul class="credits">{"".join(rows)}</ul></div>
  {FOOT}
</section>'''


def main():
    data = json.loads(QUIZ.read_text(encoding="utf-8"))
    rounds = data["rounds"]
    questions = [q for r in rounds for q in r["questions"]]
    slides = [title_slide(len(questions), rounds), rules_slide(len(questions))]
    for i, rnd in enumerate(rounds):
        slides.append(round_slide(i, rnd))
        slides += [question_slide(i, rnd, q) for q in rnd["questions"]]
        slides.append(pens_down_slide(i, rnd))
        slides += [answer_slide(i, rnd, q) for q in rnd["questions"]]
    slides += [closing_slide(), credits_slide(questions)]
    slides[0] = slides[0].replace('class="slide hero"', 'class="slide hero active visible"', 1)

    # copy the images the deck uses
    shutil.rmtree(OUT_DIR / "images", ignore_errors=True)  # drop images no longer used
    (OUT_DIR / "images").mkdir(parents=True, exist_ok=True)
    for q in questions:
        for key in ("image", "answerImage"):
            if key in q:
                shutil.copy2(IMG_SRC / q[key]["file"], OUT_DIR / "images" / Path(q[key]["file"]).name)

    body = "\n".join(slides)
    build_id = hashlib.sha1(body.encode()).hexdigest()[:10]
    tpl = (Path(__file__).with_name("slides_template.html")).read_text(encoding="utf-8")
    out = (tpl.replace("{{TITLE}}", esc(data["title"]))
              .replace("{{BUILD_ID}}", build_id)
              .replace("{{SLIDES}}", body))
    (OUT_DIR / "index.html").write_text(out, encoding="utf-8")
    print(f"wrote {OUT_DIR / 'index.html'}: {len(slides)} slides, build {build_id}")


if __name__ == "__main__":
    main()
