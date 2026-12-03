import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import quizData from '../data/quiz.json'
import './styles.css'

type Question = {
  id: number
  prompt: string
  answer: string
  accept: string[]
  explanation: string
  note?: string
  sources: { label: string; url: string }[]
  choices?: Record<'A' | 'B' | 'C' | 'D', string>
  correctChoice?: string
  items?: string[]
  durationSeconds?: number
  image?: { file: string; alt: string; url: string; credit: string; licenseUrl: string; changes: string }
}
type Clock = { mode: 'ready' | 'paused'; remaining: number } | { mode: 'running'; deadline: number }

const quiz: { title: string; rounds: { name: string; questions: Question[] }[] } = quizData
const questionCount = quiz.rounds.reduce((sum, round) => sum + round.questions.length, 0)
const originalStorageKey = 'eml-christmas-quiz-2027:completed'
const roundFormatStorageKey = originalStorageKey + ':v2'
const previousStorageKey = originalStorageKey + ':v3'
const fullQuizStorageKey = originalStorageKey + ':v4'
const shortQuizStorageKey = originalStorageKey + ':v5'
const storageKey = originalStorageKey + ':v6'
const roundNumbers = ['I', 'II', 'III']
const movedQuestions = new Map([[6, 21], [21, 6], [26, 8]])
const replacedQuestions = new Set([8, 16])
const replacedRoundThreeQuestions = new Set([22, 23, 24, 25])
const removedQuestions = new Set([3, 6, 7, 16, 20, 22, 29, 30])
const shortenedQuestionNumbers = new Map(Array.from({ length: 30 }, (_, index) => index + 1)
  .filter(id => !removedQuestions.has(id))
  .map((id, index) => [id, index + 1]))

function revisedQuestionNumber(id: number) {
  if (id === 1) return 28
  if (id === 28) return 10
  return id <= 10 ? id - 1 : id
}

function readProgress(): number[] {
  try {
    const current = localStorage.getItem(storageKey)
    const shortQuiz = localStorage.getItem(shortQuizStorageKey)
    const fullQuiz = localStorage.getItem(fullQuizStorageKey)
    const previous = localStorage.getItem(previousStorageKey)
    const roundFormat = localStorage.getItem(roundFormatStorageKey)
    const saved: unknown = JSON.parse(current ?? shortQuiz ?? fullQuiz ?? previous ?? roundFormat ?? localStorage.getItem(originalStorageKey) ?? '[]')
    if (Array.isArray(saved)) {
      const maxId = current !== null ? questionCount : shortQuiz !== null ? 22 : 30
      const ids = saved.filter((id): id is number => Number.isInteger(id) && id >= 1 && id <= maxId)
      if (current !== null) return [...new Set(ids)]
      const roundFormatIds = previous === null && roundFormat === null ? ids.map(revisedQuestionNumber) : ids
      const previousIds = previous !== null ? ids : roundFormatIds
        .filter(id => !replacedQuestions.has(id))
        .map(id => movedQuestions.get(id) ?? id)
      const fullQuizIds = fullQuiz !== null ? ids : previousIds
        .filter(id => !replacedRoundThreeQuestions.has(id))
        .map(id => id === 6 ? 22 : id)
      const shortQuizIds = shortQuiz !== null
        ? ids
        : fullQuizIds.map(id => shortenedQuestionNumbers.get(id)).filter((id): id is number => id !== undefined)
      return [...new Set(shortQuizIds.map(id => id >= 8 ? id + 3 : id))]
    }
  } catch {
    // The board still works in browsers that disable local storage.
  }
  return []
}

function Envelope({ id, completed = false }: { id: number; completed?: boolean }) {
  return (
    <span className={`envelope ${completed ? 'envelope--completed' : ''}`} aria-hidden="true">
      <span className="envelope-flap" />
      <span className="envelope-seal">{completed ? '✓' : id}</span>
    </span>
  )
}

function Photo({ image }: { image: NonNullable<Question['image']> }) {
  return <img src={import.meta.env.BASE_URL + image.file} alt={image.alt} />
}

function Choices({ choices }: { choices: NonNullable<Question['choices']> }) {
  return (
    <ol className="question-choices" type="A" aria-label="Answer choices">
      {Object.entries(choices).map(([letter, choice]) => <li key={letter}>{choice}</li>)}
    </ol>
  )
}

function RankingItems({ items }: { items: NonNullable<Question['items']> }) {
  return (
    <ul className="question-items" aria-label="Items to rank">
      {items.map(item => <li key={item}>{item}</li>)}
    </ul>
  )
}

function formatClock(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

function QuestionDialog({ question, round, origin, onClose, onComplete }: {
  question: Question
  round: number
  origin: DOMRect
  onClose: () => void
  onComplete: (id: number) => void
}) {
  const durationMs = (question.durationSeconds ?? 60) * 1000
  const dialog = useRef<HTMLDialogElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const closingRef = useRef(false)
  const [closing, setClosing] = useState(false)
  const [clock, setClock] = useState<Clock>({ mode: 'ready', remaining: durationMs })
  const [now, setNow] = useState(Date.now)
  const ms = clock.mode === 'running' ? Math.max(0, clock.deadline - now) : clock.remaining
  const seconds = Math.ceil(ms / 1000)

  useLayoutEffect(() => {
    dialog.current?.showModal()
    start.current?.focus({ preventScroll: true })
    return () => window.clearTimeout(closeTimer.current)
  }, [])

  function dismiss(finished: boolean) {
    if (closingRef.current) return
    closingRef.current = true
    if (finished) onComplete(question.id)
    setClosing(true)
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 700
    closeTimer.current = window.setTimeout(() => {
      dialog.current?.close()
      onClose()
    }, duration)
  }

  useEffect(() => {
    if (clock.mode !== 'running' || closing) return
    const deadline = clock.deadline
    const interval = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= deadline) {
        window.clearInterval(interval)
        dismiss(true)
      }
    }, 40)
    return () => window.clearInterval(interval)
  }, [clock, closing])

  function toggle() {
    if (closingRef.current) return
    const time = Date.now()
    setNow(time)
    if (clock.mode === 'running') {
      if (clock.deadline <= time) dismiss(true)
      else setClock({ mode: 'paused', remaining: clock.deadline - time })
    } else {
      setClock({ mode: 'running', deadline: time + clock.remaining })
    }
  }

  function restart() {
    if (closingRef.current) return
    const time = Date.now()
    setNow(time)
    setClock(clock.mode === 'ready'
      ? { mode: 'ready', remaining: durationMs }
      : { mode: 'running', deadline: time + durationMs })
  }

  const motion = {
    '--from-x': `${origin.left + origin.width / 2 - window.innerWidth / 2}px`,
    '--from-y': `${origin.top + origin.height / 2 - window.innerHeight * .74}px`,
    '--from-scale': origin.width / 300,
  } as CSSProperties

  return (
    <dialog
      ref={dialog}
      className={`question-dialog tone-${round} ${closing ? 'is-closing' : ''}`}
      aria-labelledby="question-text"
      style={motion}
      onCancel={event => {
        event.preventDefault()
        dismiss(false)
      }}
      onKeyDown={event => {
        if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.code === 'Space') {
          event.preventDefault()
          toggle()
        } else if (event.key.toLowerCase() === 'r') {
          event.preventDefault()
          restart()
        }
      }}
    >
      <div className="fly-envelope"><Envelope id={question.id} /></div>
      <article className={`question-card ${question.image ? 'question-card--visual' : ''} ${question.choices ? 'question-card--choice' : ''} ${question.items ? 'question-card--ranking' : ''}`}>
        <header className="card-header">
          <span>Round {roundNumbers[round]} <span className="card-divider">/</span> Question {question.id}</span>
          <button type="button" className="close-button" onClick={() => dismiss(false)}>Close <kbd>Esc</kbd></button>
        </header>
        <div className="question-content">
          {question.image && <figure className="question-photo"><Photo image={question.image} /></figure>}
          <h2 id="question-text" className={question.prompt.length > 220 ? 'question-text--long' : undefined}>{question.prompt}</h2>
          {question.choices && <Choices choices={question.choices} />}
          {question.items && <RankingItems items={question.items} />}
        </div>
        <footer className="card-footer">
          <div className="timer-block">
            <span className={`clock ${seconds <= 10 ? 'clock--low' : ''}`} role="timer" aria-label={`${seconds} seconds remaining`}>
              {formatClock(seconds)}
            </span>
            <span className="clock-status" aria-live="polite">
              {closing ? (ms === 0 ? 'Time’s up' : '') : { ready: 'Ready', running: 'Counting down', paused: 'Paused' }[clock.mode]}
            </span>
          </div>
          <div className="timer-actions">
            <button type="button" className="paper-button" onClick={restart}>Restart <kbd>R</kbd></button>
            <button type="button" className="paper-button primary" ref={start} onClick={toggle}>
              {{ ready: 'Start', running: 'Pause', paused: 'Resume' }[clock.mode]} <kbd>Space</kbd>
            </button>
          </div>
          <div className="time-track" aria-hidden="true"><span style={{ transform: `scaleX(${ms / durationMs})` }} /></div>
        </footer>
      </article>
    </dialog>
  )
}

function Review() {
  return (
    <main className="review" id="main">
      <h2>Answer review</h2>
      {quiz.rounds.map((round, index) => (
        <section key={round.name} className={`review-round tone-${index}`}>
          <h3>Round {roundNumbers[index]} <span>{round.name}</span></h3>
          {round.questions.map(question => (
            <details key={question.id} className="review-item">
              <summary><span className="review-number">{question.id}</span><span>{question.prompt}</span></summary>
              <div className="review-body">
                {question.choices && <Choices choices={question.choices} />}
                {question.items && <RankingItems items={question.items} />}
                <p className="answer">{question.correctChoice && `${question.correctChoice}. `}{question.answer}</p>
                {question.accept.length > 0 && <p><strong>Also accept</strong> · {question.accept.join(' / ')}</p>}
                <p>{question.explanation}</p>
                {question.note && <p className="scoring-note">{question.note}</p>}
                {question.image && (
                  <figure>
                    <Photo image={question.image} />
                    <figcaption><a href={question.image.url} target="_blank" rel="noreferrer">{question.image.credit}</a> · <a href={question.image.licenseUrl} target="_blank" rel="noreferrer">Usage terms</a> · {question.image.changes}</figcaption>
                  </figure>
                )}
                <ul className="sources">
                  {question.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}
                </ul>
              </div>
            </details>
          ))}
        </section>
      ))}
    </main>
  )
}

function App() {
  const [completed, setCompleted] = useState(readProgress)
  const [review, setReview] = useState(false)
  const [fullscreen, setFullscreen] = useState(Boolean(document.fullscreenElement))
  const [notice, setNotice] = useState('')
  const [selection, setSelection] = useState<{ question: Question; round: number; origin: DOMRect }>()
  const trigger = useRef<HTMLButtonElement>(null)
  const reviewToggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  function save(next: number[]) {
    setCompleted(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      setNotice('Progress can only be kept in this tab.')
    }
  }

  function select(event: MouseEvent<HTMLButtonElement>, question: Question, round: number) {
    trigger.current = event.currentTarget
    setSelection({ question, round, origin: event.currentTarget.getBoundingClientRect() })
  }

  useLayoutEffect(() => {
    if (!selection) trigger.current?.focus({ preventScroll: true })
  }, [selection])

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setNotice('Fullscreen is unavailable in this browser window.')
    }
  }

  function toggleReview() {
    setReview(!review)
    window.scrollTo(0, 0)
    reviewToggle.current?.focus({ preventScroll: true })
  }

  return (
    <div className="app">
      <header className="top-bar">
        <p className="wordmark"><span aria-hidden="true">✦</span> EML <span className="brand-rule" /> Christmas 2027</p>
        <nav aria-label="Quizmaster controls">
          <button type="button" className="nav-button" onClick={toggleReview} ref={reviewToggle}>
            {review ? 'Back to calendar' : 'Answer review'}
          </button>
          <button type="button" className="nav-button" onClick={toggleFullscreen}>
            <span className="fullscreen-icon" aria-hidden="true">{fullscreen ? '⊟' : '⛶'}</span> {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          </button>
        </nav>
      </header>

      {review ? <Review /> : (
        <main className="calendar" id="main">
          <div className="hero">
            <div className="ornament" aria-hidden="true"><span />✦<span /></div>
            <h1>{quiz.title}</h1>
            <p>Three rounds · {questionCount} questions · One minute per envelope (two for rankings)</p>
          </div>

          <div className="rounds">
            {quiz.rounds.map((round, index) => (
              <section key={round.name} className={`round tone-${index}`} aria-labelledby={`round-${index}`}>
                <div className="round-heading">
                  <h2 id={`round-${index}`}><span>Round {roundNumbers[index]}</span>{round.name}</h2>
                  <span className="round-line" />
                </div>
                <div className="envelopes" style={{ '--columns': round.questions.length } as CSSProperties}>
                  {round.questions.map(question => {
                    const done = completed.includes(question.id)
                    return (
                      <button key={question.id} type="button" className="envelope-button"
                        aria-label={`Question ${question.id}${done ? ', completed' : ''}`}
                        onClick={event => select(event, question, index)}
                      >
                        <Envelope id={question.id} completed={done} />
                        {done && <span className="replay-number" aria-hidden="true">{question.id}</span>}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        </main>
      )}

      <footer className="bottom-bar">
        <p className="progress" aria-live="polite"><span aria-hidden="true" />{completed.length} of {questionCount} completed</p>
        <button type="button" className="reset-button" onClick={() => {
          if (window.confirm(`Reset quiz progress? All ${questionCount} envelopes will be marked unopened.`)) save([])
        }}>Reset progress</button>
      </footer>
      {notice && <p className="notice" role="status">{notice}</p>}

      {selection && (
        <QuestionDialog {...selection} onClose={() => setSelection(undefined)} onComplete={id => {
          if (!completed.includes(id)) save([...completed, id])
        }} />
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      // The local production server works without a service worker.
    })
  })
}
