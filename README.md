# EML Christmas Quiz 2027

A projector-friendly advent calendar with 25 questions across three rounds of 10, 8, and 7. Round I opens with seven multiple-choice questions followed by three two-minute ranking questions (Questions 8–10). Rounds II and III are open-ended. The quiz mixes pub trivia, local TUM history, research anecdotes, and two visual questions.

## Launch

Install Node.js 20.19+ or 22.12+, then run:

```sh
npm ci
npm run build
npm run preview
```

Open the localhost URL printed by Vite (normally http://localhost:4173). For editing, use `npm run dev` for live reload.

For the event, build once before going offline. The preview server serves the bundled app, fonts, and images from the local machine. You can also deploy `dist/` to a static HTTPS host. After the first successful load completes and its service worker caches the files, that hosted copy can be reopened offline in the same browser. Linked references and original images can be consulted when online.

## Run the quiz

1. Print one [A4 answer sheet](print/answer-sheet.pdf) per team and keep the [quizmaster key](print/quizmaster-key.pdf) at hand.
2. Open **Fullscreen**, then select an envelope. Press **Space** or click **Start** when the teams have read the question.
3. Press **Space** again to pause or resume, **R** to restart the minute, or **Esc** to close the question. Closing early leaves an unopened envelope eligible to play again.
4. When time runs out, the envelope closes and is marked complete. Completed envelopes can still be reopened. Progress is saved in this browser for this URL. **Reset progress** clears it after confirmation.
5. Open **Answer slides** to present the answers and facts full-screen to the room (`Space` / `→` to reveal and advance, `←` to go back, `A` to toggle an answer, `Esc` to exit), or open **Answer review** for a collapsible quizmaster sheet with source links.

Each correct answer is worth one point. Questions 8–10 are ranking questions with two minutes on the clock; award one point for the exact full order. For Question 18, give one point to every team whose estimate is closest by absolute difference. Follow the historical note in the key when scoring the Sparta question (Question 25).

## Edit and print

Edit [data/quiz.json](data/quiz.json) for questions, answers, accepted alternatives, scoring, sources, and image credits. Keep the three rounds at 10, 8, and 7 questions, numbered in order. For Round I Questions 1–7, use four `choices` labelled A through D and set `correctChoice` to the winning letter. Ranking questions (Questions 8–10) list their options in `items` and set `durationSeconds` (default 60). Store images in `public/images/` and set their relative file paths, alt text, original source, creator and usage terms in the data. The build validates the question structure and image files.

The [answer sheet LaTeX source](print/answer-sheet.tex) is independently editable. When changing round names, update its section labels to match the JSON. The [quizmaster key LaTeX source](print/quizmaster-key.tex) is generated from the JSON. To regenerate the key and both PDFs, install XeLaTeX with `geometry` and `fontspec`, then run:

```sh
npm run print
```

If using Tectonic, run `LATEX_ENGINE=tectonic npm run print`. The shipped PDFs are already compiled.
