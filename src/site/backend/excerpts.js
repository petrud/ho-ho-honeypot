/* Short excerpts copied from the live trap files. No secrets, salts, or config values. */
window.BACKEND_EXCERPTS = {
  robots: {
    file: 'src/site/robots.txt',
    lines: [
      { t: 'txt', s: 'User-agent: *' },
      { t: 'txt', s: 'Disallow: /chimney/' },
      { t: 'txt', s: 'Disallow: /santa-admin' },
    ],
  },
  floor: {
    file: 'src/worker/index.js',
    lines: [
      { t: 'cmt', s: '// A request for /chimney/{n} is one floor of the trap.' },
      { t: 'txt', s: 'const revealKey = shouldRevealKey({' },
      { t: 'txt', s: '  floor,' },
      { t: 'txt', s: '  visitedFloors: visitedBefore,' },
      { t: 'txt', s: '});' },
      { t: 'txt', s: 'await record(env, eventBase({ path: url.pathname, floor }));' },
      { t: 'txt', s: 'return html(chimneyPage({ floor, revealKey, key }), 200);' },
      { t: 'cmt', s: '// A bot that follows the next-floor link keeps falling.' },
    ],
  },
  key: {
    file: 'src/worker/limits.js',
    lines: [
      { t: 'cmt', s: '// The workshop form accepts one field: key.' },
      { t: 'cmt', s: '// Only our fake format counts as a theft attempt.' },
      { t: 'txt', s: 'export function isSantaKey(value) {' },
      { t: 'key', s: '  return /^SANTA-KEY-[A-Za-z0-9]+$/.test(value);' },
      { t: 'txt', s: '}' },
      { t: 'cmt', s: '// A matching value logs a thief event. The key is not real.' },
    ],
  },
  html: {
    file: 'src/worker/html.js',
    lines: [
      { t: 'cmt', s: '<!-- Raw HTML a crawler gets on a chimney floor. -->' },
      { t: 'txt', s: '<h1>Floor 7</h1>' },
      { t: 'txt', s: '<p>The key is a few floors further down.</p>' },
      { t: 'txt', s: '<a href="/chimney/8">Keep climbing down to floor 8</a>' },
    ],
  },
};
