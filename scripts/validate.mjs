import { readFileSync, statSync } from 'node:fs'

const quiz = JSON.parse(readFileSync(new URL('../data/quiz.json', import.meta.url), 'utf8'))
function require(condition, message) {
  if (!condition) throw new Error(message)
}

require(quiz.rounds.length === 3, 'Expected exactly three rounds')
const expectedRoundSizes = [10, 8, 7]
let id = 0
quiz.rounds.forEach((round, index) => {
  const expectedSize = expectedRoundSizes[index]
  require(round.name && round.questions.length === expectedSize, `Round ${index + 1} requires ${expectedSize} questions`)
  round.questions.forEach((question, offset) => {
    id += 1
    require(question.id === id, `Expected question ${id}`)
    require(question.prompt && question.answer && question.explanation, `Missing copy on question ${id}`)
    require(Array.isArray(question.accept), `Missing accepted-alternatives array on question ${id}`)
    require(['exact', 'closest'].includes(question.scoring), `Invalid scoring on question ${id}`)
    require(question.scoring !== 'closest' || question.note, `Missing scoring note on question ${id}`)
    if (question.durationSeconds !== undefined) {
      require(Number.isInteger(question.durationSeconds) && question.durationSeconds > 0, `Invalid duration on question ${id}`)
    }
    if (index === 0 && offset < 7) {
      const { choices, correctChoice } = question
      require(choices && Object.keys(choices).join('') === 'ABCD' &&
        Object.values(choices).every(choice => typeof choice === 'string' && choice.trim()) &&
        new Set(Object.values(choices)).size === 4 &&
        Object.hasOwn(choices, correctChoice) && question.scoring === 'exact' && !question.items,
      `Question ${id} requires four distinct choices and one correct letter`)
    } else if (index === 0) {
      require(!question.choices && !question.correctChoice && question.scoring === 'exact',
        `Question ${id} must be a ranking question`)
      require(Array.isArray(question.items) && question.items.length >= 2 &&
        question.items.every(item => typeof item === 'string' && item.trim()) &&
        new Set(question.items).size === question.items.length,
      `Invalid ranking items on question ${id}`)
    } else {
      require(!question.choices && !question.correctChoice, `Question ${id} must be open-ended`)
      if (question.items !== undefined) {
        require(Array.isArray(question.items) && question.items.length >= 2 &&
          question.items.every(item => typeof item === 'string' && item.trim()) &&
          new Set(question.items).size === question.items.length,
        `Invalid ranking items on question ${id}`)
      }
    }
    require(question.sources.length && question.sources.every(source =>
      source.label && new URL(source.url).protocol === 'https:'), `Missing source on question ${id}`)
    if (question.image) {
      const { file, alt, credit, url, licenseUrl, changes } = question.image
      require(file.startsWith('images/') && !file.includes('..') &&
        alt && credit && url && licenseUrl && changes &&
        statSync(new URL('../public/' + file, import.meta.url)).size > 0, `Invalid image on question ${id}`)
    }
  })
})
console.log(`Validated ${id} questions, sources, scoring, and local images.`)
