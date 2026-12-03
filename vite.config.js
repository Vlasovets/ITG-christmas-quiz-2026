import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const data = JSON.parse(readFileSync(new URL('./data/quiz.json', import.meta.url), 'utf8'))
const images = data.rounds.flatMap(round => round.questions.flatMap(question =>
  [question.image?.file, question.answerImage?.file].filter(Boolean)))

export default defineConfig({
  base: './',
  plugins: [{
    name: 'offline-quiz',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['index.html', ...Object.keys(bundle).filter(file => file !== 'index.html'), ...images]
      const hash = createHash('sha256').update(JSON.stringify(files))
      for (const image of images) hash.update(readFileSync(new URL('./public/' + image, import.meta.url)))
      const version = hash.digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `
const scope = self.registration.scope
const prefix = 'eml-quiz:' + scope
const cacheName = prefix + '${version}'
const files = ${JSON.stringify(files)}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(files.map(file => new URL(file, scope).href))
  ).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key))
  )).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  const relative = url.href.slice(scope.length)
  if (request.mode === 'navigate' && (url.pathname === new URL(scope).pathname || relative === 'index.html')) {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache =>
      cache.match(new URL('index.html', scope).href, { ignoreVary: true }))))
  } else if (files.includes(relative)) {
    // Precached files are the same for navigation, fonts and module requests.
    event.respondWith(caches.open(cacheName)
      .then(cache => cache.match(request.url, { ignoreVary: true }))
      .then(hit => hit || fetch(request)))
  }
})
`
      })
    }
  }]
})
