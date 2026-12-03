import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const quiz = JSON.parse(readFileSync(new URL('../data/quiz.json', import.meta.url), 'utf8'))
const printDir = fileURLToPath(new URL('../print/', import.meta.url))
const tex = String.raw
const roman = ['I', 'II', 'III']

const escapes = {
  '\\': tex`\textbackslash{}`, '{': tex`\{`, '}': tex`\}`,
  '&': tex`\&`, '%': tex`\%`, '$': tex`\$`, '#': tex`\#`,
  '_': tex`\_`, '~': tex`\textasciitilde{}`, '^': tex`\textasciicircum{}`,
}
const text = value => value.replace(/[\\{}&%$#_~^]/g, character => escapes[character])
const link = (url, label) => tex`\href{${text(url)}}{${text(label)}}`

function entry(question) {
  const sources = question.sources.map(source => link(source.url, source.label))
  if (question.image) {
    sources.push(link(question.image.url, 'Image') + ': ' +
      link(question.image.licenseUrl, question.image.credit) + '. ' + text(question.image.changes))
  }
  const choices = question.choices && Object.entries(question.choices).map(([letter, option]) =>
    tex`\textbf{${letter}.} ${text(option)}`).join(tex`\quad `)
  const items = question.items && question.items.map(text).join(' · ')
  const answer = question.correctChoice ? `${question.correctChoice}. ${question.answer}` : question.answer
  return tex`\begin{samepage}
\noindent\textbf{${question.id}.}\enspace ${text(question.prompt)}\par
${choices ? tex`{\small\noindent ${choices}\par}` : ''}
${items ? tex`{\small\noindent\textbf{Items.} ${items}\par}` : ''}
\noindent\textbf{Answer.} ${text(answer)}\par
${question.accept.length ? tex`\noindent\textbf{Also accept.} ${text(question.accept.join(' / '))}\par` : ''}
\noindent ${text(question.explanation)}\par
${question.note ? tex`\noindent\emph{${text(question.note)}}\par` : ''}
{\small\noindent\textbf{Sources.} ${sources.join(' · ')}\par}
\end{samepage}
\vspace{2.6mm}
`
}

const pages = quiz.rounds.map(({ name, questions }, index) =>
    tex`\section*{Round ${roman[index]} \quad ${text(name)}}%
\noindent Questions ${questions[0].id}--${questions.at(-1).id}\par\vspace{2mm}
${index === 0 ? tex`\noindent Award one point per correct answer. Questions 1--7 are single-letter multiple choice. Questions 8--10 are ranking questions (two minutes each). For Question 18, award one point to every team whose guess is closest. Both parts of a multi-part answer are required.\par\medskip` : ''}
${questions.map(entry).join('\n')}`)

const key = tex`\documentclass[10pt,a4paper]{article}
\usepackage[margin=15mm]{geometry}
\usepackage{fontspec}
\usepackage[hidelinks]{hyperref}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0.6pt}
\linespread{0.92}
\setlength{\emergencystretch}{2em}
\begin{document}
{\large\bfseries ${text(quiz.title)}\par}
{\itshape Quizmaster answer key\par}
\vspace{2mm}\hrule
${pages.join('\n\\clearpage\n')}
\end{document}
`
writeFileSync(printDir + 'quizmaster-key.tex', key)
for (const name of ['answer-sheet.tex', 'quizmaster-key.tex']) {
  const command = process.env.LATEX_ENGINE || 'xelatex'
  const args = command.endsWith('tectonic')
    ? [name]
    : ['-interaction=nonstopmode', '-halt-on-error', name]
  execFileSync(command, args, { cwd: printDir, stdio: 'inherit' })
}
