// Ridgeline: three ridges under a wide sky, with mist that drifts between them.
// Dawn in light mode, a starlit night in dark. Pure vector, built as a string.
//
// The scene is built again whenever the session's state changes, and a new
// document starts its animations from zero. So every loop is given a negative
// delay worked out from the clock: the mist carries on from where it was.

const W = 1600
const H = 1000

// Seconds the working parts take to arrive, and to leave once the turn ends.
export const ARRIVE_SECONDS = 3
export const SETTLE_SECONDS = 6

// How long a tool call's flight stays in the sky: birds cross slowly by day,
// a shooting star is quick by night, and a failed call's cloud rolls past.
export const FLIGHT_SECONDS = 11
export const STAR_SECONDS = 2.6
export const CLOUD_SECONDS = 16

// Seconds the cloud deck takes to move to a new level as the context fills,
// and how long the light lasts when a compaction clears the sky.
export const WEATHER_SECONDS = 5
export const CLEARING_SECONDS = 9

// A small seeded generator, so the scene is the same every time it is built.
function seeded(seed) {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function ridgePoints(seed, base, amp, step) {
  const rnd = seeded(seed)
  const p1 = rnd() * 6.283
  const p2 = rnd() * 6.283
  const p3 = rnd() * 6.283
  const points = []

  for (let x = 0; x <= W; x += step) {
    const wave =
      0.55 * Math.sin(x * 0.0042 + p1) + 0.3 * Math.sin(x * 0.011 + p2) + 0.15 * Math.sin(x * 0.027 + p3)

    points.push([x, Math.round(base - amp * wave + (rnd() - 0.5) * amp * 0.14)])
  }

  return points
}

function ridgePath(points) {
  return `M0 ${H}${points.map(([x, y]) => `L${x} ${y}`).join('')}L${W} ${H}Z`
}

function stars(seed, count, className) {
  const rnd = seeded(seed)
  let out = `<g class="${className}">`

  for (let i = 0; i < count; i += 1) {
    const x = Math.round(rnd() * W)
    const y = Math.round(rnd() * rnd() * 640)
    const r = (0.6 + rnd() * 1.1).toFixed(1)
    const o = (0.45 + rnd() * 0.5).toFixed(2)

    out += `<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`
  }

  return `${out}</g>`
}

const FAR = ridgePoints(5, 700, 62, 40)
const MID = ridgePoints(17, 790, 54, 32)
const NEAR = ridgePoints(29, 880, 46, 32)

// The height of a ridge's line at x, held at its ends beyond the scene.
function ridgeAt(points, x) {
  const step = points[1][0] - points[0][0]
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(x / step)))
  const [x1, y1] = points[i]
  const [x2, y2] = points[i + 1]
  const part = Math.min(1, Math.max(0, (x - x1) / (x2 - x1)))

  return y1 + (y2 - y1) * part
}

// A ridge's summits, highest first, each at least `apart` from the others.
function peaks(points, apart) {
  const tops = []

  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i]

    if (x >= 80 && x <= W - 80 && y <= points[i - 1][1] && y <= points[i + 1][1]) {
      tops.push([x, y])
    }
  }
  tops.sort((a, b) => a[1] - b[1])
  const picked = []

  for (const top of tops) {
    if (picked.every(([x]) => Math.abs(x - top[0]) >= apart)) {
      picked.push(top)
    }
  }

  return picked
}

// Beacons: a cairn on the highest summits, listed from the nearest ridge to
// the farthest, which is the order their fires light and go dark in.
const beaconsOn = (points, apart, count, size, ridge) =>
  peaks(points, apart)
    .slice(0, count)
    .map(([x, y]) => ({ x, y, size, ridge }))

const BEACONS = [
  ...beaconsOn(NEAR, 500, 2, 1.5, 'near'),
  ...beaconsOn(MID, 420, 2, 1.1, 'mid'),
  ...beaconsOn(FAR, 360, 3, 0.75, 'far'),
]
const BEACON_LIGHT_STEP = 0.35
const BEACON_DARK_STEP = 0.6

// How long a beacon flares red after a failed call, and how long after the
// one before it each beacon takes the flare up.
export const FLARE_SECONDS = 6
const FLARE_STEP = 0.3

// The sides of the scene: the outer three tenths at the left and the right.
// The app lays the conversation over the middle, so what moves keeps to these.
const SIDE = 0.3 * W

// Torchlit columns: riders filing along a ridge at one side of the scene.
// Each turn draws a side, a direction and a place for each column. A rider
// crosses the side in `seconds`, riders ride `spacing` apart, and the rider
// at place i joins `first + i * every` seconds into the turn.
const COLUMNS = [
  { name: 'mm', ridge: 'mid', points: MID, size: 0.6, count: 12, seconds: 32, spacing: 17, first: 0, every: 4 },
  { name: 'mf', ridge: 'far', points: FAR, size: 0.4, count: 7, seconds: 48, spacing: 12, first: 6, every: 6 },
]
const MARCH_MARGIN = 40
const MARCH_SIDES = [
  [-MARCH_MARGIN, SIDE],
  [W - SIDE, W + MARCH_MARGIN],
]
// The part of a crossing a rider takes to come into view, and to leave it.
const MARCH_FADE = 0.1

// Where a rider stands, `part` of the way (0 to 1) across a side.
function marchAt(points, [x0, x1], dir, part) {
  const x = Math.round(dir > 0 ? x0 + part * (x1 - x0) : x1 - part * (x1 - x0))

  return [x, Math.round(ridgeAt(points, x))]
}

// A crossing of one side along a ridge, as one set of keyframes: into view at
// one end and out of it at the other, so the column never crosses the middle.
function marchKeys(name, points, side, dir) {
  const [x0, x1] = side
  const parts = new Set([0, MARCH_FADE, 1 - MARCH_FADE, 1])

  for (const [x] of points) {
    if (x > x0 && x < x1) {
      parts.add(dir > 0 ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0))
    }
  }

  return (
    `@keyframes march-${name} { ` +
    [...parts]
      .sort((p, q) => p - q)
      .map(part => {
        const [x, y] = marchAt(points, side, dir, part)
        const opacity = Math.min(1, part / MARCH_FADE, (1 - part) / MARCH_FADE)

        return `${(part * 100).toFixed(1)}% { transform: translate(${x}px, ${y}px); opacity: ${opacity.toFixed(2)}; }`
      })
      .join(' ') +
    ' }\n'
  )
}

// Where a shooting star sets off, drawn for each flight: at one side of the
// sky, and placed so that its whole fall stays on that side.
const STAR_SIDES = [
  [30, SIDE - 10],
  [W - SIDE + 10, W - 30],
]

function starStart(at, vx) {
  const rnd = seeded((Math.floor(at) + 13) % 2147483647)
  const [x0, x1] = STAR_SIDES[rnd() < 0.5 ? 0 : 1]
  const low = x0 + Math.max(0, -vx)
  const high = x1 - Math.max(0, vx)

  return [Math.round(low + rnd() * (high - low)), Math.round(50 + rnd() * 200)]
}

// A rider, drawn at the foot of the horse: one outline, the legs, tail and
// arm as strokes, and a torch. The rider at the head carries a banner.
const RIDER =
  '<path class="sil" d="M-6 -7.5Q-6 -10 0 -10Q4 -10 5 -9L8 -13.5L10.4 -12.6L9.6 -10.8L7.8 -10.6L6.4 -6.5Q5 -5 0 -5Q-6 -5 -6 -7.5Z' +
  'M-1.6 -9.5L-0.2 -15.2L1.6 -15.2L2.4 -9.5ZM-0.6 -16.8a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0Z"/>'
const RIDER_LEGS = 'M-4.5 -6L-5 0M-2.5 -5.5L-2 0M3 -5.5L2.6 0M5 -6L5.6 0M-5.8 -8.5Q-8.6 -7 -8 -3.5'

function rider(i) {
  return i === 0
    ? `${RIDER}<path class="sil-line" d="${RIDER_LEGS}M2.2 -11L2.2 -27"/><path class="pennant" d="M2.2 -27L-7.5 -25L2.2 -22.4Z"/>`
    : `${RIDER}<path class="sil-line" d="${RIDER_LEGS}M1.4 -13L5 -19.5"/>` +
        `<g transform="translate(5 -20.6)"><circle class="e${1 + (i % 3)}" r="6" fill="url(#fire)"/><circle r="1.2" fill="#ffd9a0"/></g>`
}

// One loop, picked up where the clock says it is.
function loop(name, seconds, t, { alternate = true, offset = 0 } = {}) {
  const cycle = alternate ? seconds * 2 : seconds
  const at = ((t + offset) % cycle).toFixed(2)

  return alternate
    ? `animation: ${name} ${seconds}s ease-in-out -${at}s infinite alternate;`
    : `animation: ${name} ${seconds}s linear -${at}s infinite;`
}

function style(t, work, sky, weather, company) {
  return `
:root {
  --sky-top: #dbe3ee;
  --sky-mid: #e9e9ee;
  --sky-low: #f6e7da;
  --far: #cdd6e3;
  --mid: #bfcadb;
  --near: #b1bed1;
  --mist: #ffffff;
  --mist-o: 0.6;
  --wisp: #5d769e;
  --wisp-o: 0.7;
  --day: 1;
  --bird: #2f3c54;
  --deck: #56647e;
  --break: #fff0cf;
  --break-o: 0.9;
  --cloud: #56637b;
  --cloud-o: 0.42;
  --glow: #ffdcae;
  --glow-o: 0.85;
  --fire-o: 0.9;
  --smoke: #8d99ab;
  --sil: #36435c;
  --night: 0;
}
@media (prefers-color-scheme: dark) {
  :root {
    --sky-top: #090d17;
    --sky-mid: #111829;
    --sky-low: #1d2743;
    --far: #1a2239;
    --mid: #141b2d;
    --near: #0e1321;
    --mist: #9db1d8;
    --mist-o: 0.13;
    --wisp: #c3d1f0;
    --wisp-o: 0.34;
    --day: 0;
    --bird: #9db1d8;
    --deck: #5a6a92;
    --break: #b8c8f5;
    --break-o: 0.5;
    --cloud: #03050a;
    --cloud-o: 0.7;
    --glow: #7f97cc;
    --glow-o: 0.3;
    --fire-o: 1;
    --smoke: #6f7c96;
    --sil: #05070c;
    --night: 1;
  }
}
.s1 { stop-color: var(--sky-top); }
.s2 { stop-color: var(--sky-mid); }
.s3 { stop-color: var(--sky-low); }
.g1 { stop-color: var(--glow); stop-opacity: 1; }
.g2 { stop-color: var(--glow); stop-opacity: 0; }
.f1 { stop-color: var(--mist); stop-opacity: 1; }
.f2 { stop-color: var(--mist); stop-opacity: 0; }
.v1 { stop-color: var(--wisp); stop-opacity: 1; }
.v2 { stop-color: var(--wisp); stop-opacity: 0; }
.far { fill: var(--far); }
.mid { fill: var(--mid); }
.near { fill: var(--near); }
.glow { opacity: var(--glow-o); }
.mist { opacity: var(--mist-o); }
.wisps { opacity: var(--wisp-o); }
.night { opacity: var(--night); }
.day { opacity: var(--day); }
.b1 { stop-color: var(--bird); stop-opacity: 0.4; }
.b2 { stop-color: var(--bird); stop-opacity: 0; }
.c1 { stop-color: var(--cloud); stop-opacity: 1; }
.c2 { stop-color: var(--cloud); stop-opacity: 0.85; }
.c3 { stop-color: var(--cloud); stop-opacity: 0; }
.bird { fill: none; stroke: var(--bird); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.cloud { opacity: var(--cloud-o); }
.k1 { stop-color: var(--deck); stop-opacity: 1; }
.k2 { stop-color: var(--deck); stop-opacity: 0.9; }
.k3 { stop-color: var(--deck); stop-opacity: 0; }
.r1 { stop-color: var(--break); stop-opacity: 1; }
.r2 { stop-color: var(--break); stop-opacity: 0; }
.break { opacity: var(--break-o); }
.stars { fill: #e6ecff; }
.moon { fill: #dfe7f8; }
.fireglow { opacity: var(--fire-o); }
.sil { fill: var(--sil); }
.sil-line { fill: none; stroke: var(--sil); stroke-width: 1; stroke-linecap: round; }
.pennant { fill: #b8433a; }
.thread { fill: none; stroke: var(--smoke); stroke-width: 1; stroke-linecap: round; opacity: 0.4; }
@keyframes drift-a { from { transform: translateX(-110px); } to { transform: translateX(110px); } }
@keyframes drift-b { from { transform: translateX(130px); } to { transform: translateX(-130px); } }
@keyframes twinkle { from { opacity: 1; } to { opacity: 0.6; } }
@keyframes breathe { from { opacity: 1; } to { opacity: 0.82; } }
@keyframes gust { from { transform: translateX(-1800px); } to { transform: translateX(1800px); } }
@keyframes ember { from { opacity: 1; } to { opacity: 0.55; } }
@keyframes sway { from { transform: translateX(-150px); } to { transform: translateX(150px); } }
@keyframes rise { from { transform: translateY(0px); opacity: 0.4; } to { transform: translateY(-90px); opacity: 0; } }
@keyframes arrive { from { opacity: 0; } to { opacity: 1; } }
@keyframes settle { from { opacity: 1; } to { opacity: 0; } }
.m1 { ${loop('drift-a', 110, t)} }
.m2 { ${loop('drift-b', 140, t)} }
.m3 { ${loop('drift-a', 170, t)} }
.t1 { ${loop('twinkle', 7, t)} }
.t2 { ${loop('twinkle', 9, t)} }
.t3 { ${loop('twinkle', 12, t)} }
.breathe { ${loop('breathe', 24, t)} }
.w1 { ${loop('gust', 22, t, { alternate: false })} }
.w2 { ${loop('gust', 29, t, { alternate: false, offset: 9 })} }
.w3 { ${loop('gust', 18, t, { alternate: false, offset: 5 })} }
.w4 { ${loop('gust', 35, t, { alternate: false, offset: 17 })} }
.e1 { ${loop('ember', 2.3, t)} }
.e2 { ${loop('ember', 3.1, t, { offset: 1.2 })} }
.e3 { ${loop('ember', 3.9, t, { offset: 2.5 })} }
.a1 { ${loop('sway', 26, t)} }
.a2 { ${loop('sway', 34, t, { offset: 11 })} }
.a3 { ${loop('sway', 41, t, { offset: 23 })} }
${work.css}
${company.css}
${sky.css}
${weather.css}
`
}

// How the working parts are shown: arriving while a turn runs, leaving for a
// few seconds after it ends, and otherwise not drawn at all.
function workLayer(state, nowMs) {
  if (state.changedAt === undefined) {
    return { isDrawn: false, isWorking: false, elapsed: 0, css: '', opacity: '0' }
  }
  const elapsed = Math.max(0, (nowMs - state.changedAt) / 1000)

  if (state.working) {
    const at = Math.min(elapsed, ARRIVE_SECONDS).toFixed(2)

    return {
      isDrawn: true,
      isWorking: true,
      elapsed,
      css: `.work { animation: arrive ${ARRIVE_SECONDS}s ease-out -${at}s both; }`,
      opacity: '1',
    }
  }

  if (elapsed >= SETTLE_SECONDS) {
    return { isDrawn: false, isWorking: false, elapsed, css: '', opacity: '0' }
  }

  return {
    isDrawn: true,
    isWorking: false,
    elapsed,
    css: `.work { animation: settle ${SETTLE_SECONDS}s ease-in -${elapsed.toFixed(2)}s both; }`,
    opacity: '0',
  }
}

// The working parts are drawn large and soft: the app lays frosted panels over
// the scene, and only something sky-wide still reads through them.
function aurora(opacity) {
  return (
    `<g class="night"><g class="work" opacity="${opacity}">` +
    '<ellipse class="a1" cx="480" cy="330" rx="760" ry="110" fill="url(#aur1)" transform="rotate(-6 480 330)"/>' +
    '<ellipse class="a2" cx="960" cy="250" rx="820" ry="95" fill="url(#aur2)" transform="rotate(4 960 250)"/>' +
    '<ellipse class="a3" cx="1220" cy="430" rx="640" ry="85" fill="url(#aur3)" transform="rotate(-3 1220 430)"/>' +
    '</g></g>'
  )
}

// By day the dawn itself swells while Claude works: warm light across the sky.
function sunrise(opacity) {
  return (
    `<g class="day"><g class="work" opacity="${opacity}">` +
    '<ellipse class="breathe" cx="1060" cy="620" rx="1150" ry="640" fill="url(#sun)"/>' +
    '</g></g>'
  )
}

// One working part's own arrival or leaving: it starts `wait` seconds after
// the turn started or ended, and takes `span`.
function part(name, work, wait, span) {
  const delay = (wait - work.elapsed).toFixed(2)

  return work.isWorking
    ? `.${name} { animation: arrive ${span}s ease-out ${delay}s both; }\n`
    : `.${name} { animation: settle ${span}s ease-in ${delay}s both; }\n`
}

// The company on the ridges. The cairns always stand. While Claude works
// their beacons light from the nearest peak to the farthest and riders join
// the torchlit columns one by one; when the turn ends the beacons go dark in
// the same order and the torches wink out from the rear. A failed call makes
// every beacon flare red, the nearest first.
function companyLayer(state, work, nowMs) {
  const out = { css: '', far: '', mid: '', near: '' }
  const flaredFor = state.cloudAt === undefined ? -1 : (nowMs - state.cloudAt) / 1000

  BEACONS.forEach(({ x, y, size, ridge }, i) => {
    let fire = ''

    if (work.isDrawn) {
      const wait = i * (work.isWorking ? BEACON_LIGHT_STEP : BEACON_DARK_STEP)
      let flare = ''

      if (flaredFor >= 0 && flaredFor < FLARE_SECONDS + i * FLARE_STEP) {
        out.css +=
          (i === 0 ? '@keyframes flare { 0% { opacity: 0; } 10% { opacity: 1; } 40% { opacity: 0.45; } 60% { opacity: 1; } 100% { opacity: 0; } }\n' : '') +
          `.fl${i} { animation: flare ${FLARE_SECONDS}s ease-out ${(i * FLARE_STEP - flaredFor).toFixed(2)}s both; }\n`
        flare = `<circle class="flare fl${i}" opacity="0" r="34" fill="url(#flare)"/>`
      }
      out.css += part(`bk${i}`, work, wait, work.isWorking ? 0.8 : 1.2)
      fire =
        `<g class="bk${i}" opacity="${work.isWorking && work.elapsed >= wait ? 1 : 0}"><g transform="translate(0 -9)">` +
        '<path class="thread" d="M0 -8q3 -7 0 -14q-3 -7 0 -14"/>' +
        `<circle class="e${1 + (i % 3)}" r="17" fill="url(#fire)"/>` +
        flare +
        `<path class="e${1 + ((i + 1) % 3)}" d="M0 0.5Q-2.6 -2.4 0 -7.5Q2.6 -2.4 0 0.5Z" fill="#ffcf8a"/><circle r="1.1" fill="#ffd9a0"/>` +
        '</g></g>'
    }
    out[ridge] +=
      `<g transform="translate(${x} ${y + 1}) scale(${size})"><path class="sil" d="M-4.5 0L-3 -7L-4 -7L-4 -8.2L4 -8.2L4 -7L3 -7L4.5 0Z"/>${fire}</g>`
  })

  if (!work.isDrawn) {
    return out
  }
  const startedAt = state.startedAt ?? state.changedAt
  const since = Math.max(0, (nowMs - startedAt) / 1000)
  // How long the turn ran, or has run so far: that is how many riders joined.
  const ran = work.isWorking ? work.elapsed : Math.max(0, (state.changedAt - startedAt) / 1000)

  // This turn's draw: a side, a direction and a place for each column.
  const rnd = seeded(Math.floor(startedAt) % 2147483647)

  for (const { name, ridge, points, size, count, seconds, spacing, first, every } of COLUMNS) {
    const side = MARCH_SIDES[rnd() < 0.5 ? 0 : 1]
    const dir = rnd() < 0.5 ? 1 : -1
    const lead = rnd() * seconds

    out.css += marchKeys(name, points, side, dir)
    const joined = Math.min(count, ran < first ? 0 : 1 + Math.floor((ran - first) / every))
    const gap = spacing / ((side[1] - side[0]) / seconds)
    const step = Math.min(0.35, 4 / Math.max(1, joined))

    for (let i = 0; i < (work.isWorking ? count : joined); i += 1) {
      const at = (((since + lead - i * gap) % seconds) + seconds) % seconds
      const wait = work.isWorking ? first + i * every : (joined - 1 - i) * step
      // Where the rider is now, for a surface that draws the scene still.
      const [x, y] = marchAt(points, side, dir, at / seconds)

      out.css +=
        `.${name}${i} { animation: march-${name} ${seconds}s linear -${at.toFixed(2)}s infinite; }\n` +
        part(`${name}a${i}`, work, wait, work.isWorking ? 1.5 : 1)
      out[ridge] +=
        `<g class="${name}${i}" transform="translate(${x} ${y})"><g class="${name}a${i} rider" opacity="${work.isWorking && i < joined ? 1 : 0}">` +
        `<g transform="scale(${dir * size} ${size})">${rider(i)}</g></g></g>`
    }
  }

  return out
}

// Wind: broad bands crossing the whole scene. Each rests in view, for a
// surface that draws the scene still.
function wisps(opacity) {
  return (
    `<g class="wisps"><g class="work" opacity="${opacity}">` +
    '<ellipse class="w1" cx="500" cy="300" rx="420" ry="7" fill="url(#gust)"/>' +
    '<ellipse class="w2" cx="1100" cy="480" rx="360" ry="9" fill="url(#gust)"/>' +
    '<ellipse class="w3" cx="800" cy="650" rx="460" ry="6" fill="url(#gust)"/>' +
    '<ellipse class="w4" cx="300" cy="820" rx="400" ry="10" fill="url(#gust)"/>' +
    '</g></g>'
  )
}

// What each kind of tool call sends across the sky. A star's path is how far
// its head falls, across and down; a flock is a list of birds as x, y and size.
const KINDS = {
  edit: {
    color: '#ffd27a',
    star: [300, 330],
    bird: { from: [-320, 340], to: [1920, 270], flock: [[0, 0, 1.3]] },
  },
  shell: {
    color: '#cfe0ff',
    star: [-280, 300],
    bird: {
      from: [1920, 220],
      to: [-320, 260],
      flock: [[0, 0, 0.9], [50, -24, 0.8], [50, 24, 0.8], [100, -48, 0.75], [100, 48, 0.75]],
    },
  },
  web: {
    color: '#7ef0d0',
    star: [320, 240],
    bird: { from: [-320, 170], to: [1920, 110], flock: [[0, 0, 0.75], [-60, 10, 0.7], [-120, 20, 0.65]] },
  },
  other: {
    color: '#ffffff',
    star: [-300, 260],
    bird: { from: [1920, 430], to: [-320, 400], flock: [[0, 0, 0.95], [56, 18, 0.8]] },
  },
}

// A steady small shift for one flight, so two of a kind do not retrace a path.
function jitter(at, span) {
  const rnd = seeded(Math.floor(at) % 2147483647)

  return Math.round((rnd() - 0.5) * span)
}

function once(name, seconds, elapsed, easing) {
  return `animation: ${name} ${seconds}s ${easing} -${elapsed.toFixed(2)}s both;`
}

// The flights in the air now, and the cloud of a failed call. Each is drawn
// with no opacity of its own, so a surface that holds the scene still shows a
// clear sky and not a bird stopped in the middle of it.
function skyLayer(state, nowMs) {
  let css = ''
  let defs = ''
  let body = ''
  const kinds = new Set()

  ;(state.flights ?? []).forEach((flight, i) => {
    const kind = KINDS[flight.kind]
    const elapsed = (nowMs - flight.at) / 1000

    if (kind === undefined || elapsed < 0 || elapsed >= FLIGHT_SECONDS) {
      return
    }
    kinds.add(flight.kind)
    const dx = jitter(flight.at, 240)
    const dy = jitter(flight.at + 7, 90)

    css += `.d${i} { ${once(`bird-${flight.kind}`, FLIGHT_SECONDS, elapsed, 'linear')} }\n`
    body +=
      `<g class="day"><g transform="translate(${dx} ${dy})"><g class="d${i}" opacity="0">` +
      kind.bird.flock
        .map(
          ([x, y, size]) =>
            `<g transform="translate(${x} ${y}) scale(${size})"><path class="bird flap" d="M-28 2Q-15 -15 0 0Q15 -15 28 2"/></g>`,
        )
        .join('') +
      '</g></g></g>'

    if (elapsed < STAR_SECONDS) {
      const [vx, vy] = kind.star
      const angle = Math.round((Math.atan2(vy, vx) * 180) / Math.PI)
      const [sx, sy] = starStart(flight.at, vx)

      css += `.n${i} { ${once(`star-${flight.kind}`, STAR_SECONDS, elapsed, 'ease-in')} }\n`
      body +=
        `<g class="night"><g transform="translate(${sx} ${sy})"><g class="n${i}" opacity="0"><g transform="rotate(${angle})">` +
        `<path d="M0 0L-300 -2.2L-300 2.2Z" fill="url(#tail-${flight.kind})"/>` +
        `<circle r="11" fill="url(#halo-${flight.kind})"/><circle r="2.6" fill="#ffffff"/>` +
        '</g></g></g></g>'
    }
  })

  for (const name of kinds) {
    const { color, star, bird } = KINDS[name]

    css +=
      `@keyframes bird-${name} { 0% { transform: translate(${bird.from[0]}px, ${bird.from[1]}px); opacity: 0; } 6% { opacity: 1; } 94% { opacity: 1; } 100% { transform: translate(${bird.to[0]}px, ${bird.to[1]}px); opacity: 0; } }\n` +
      `@keyframes star-${name} { 0% { transform: translate(0px, 0px); opacity: 0; } 15% { opacity: 1; } 70% { opacity: 1; } 100% { transform: translate(${star[0]}px, ${star[1]}px); opacity: 0; } }\n`
    defs +=
      `<linearGradient id="tail-${name}" x1="1" y1="0" x2="0" y2="0">` +
      `<stop offset="0" stop-color="${color}" stop-opacity="1"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>` +
      '</linearGradient>' +
      `<radialGradient id="halo-${name}" cx="0.5" cy="0.5" r="0.5">` +
      `<stop offset="0" stop-color="${color}" stop-opacity="0.8"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>` +
      '</radialGradient>'
  }

  if (kinds.size > 0) {
    css += '@keyframes flap { from { transform: scaleY(1); } to { transform: scaleY(0.5); } }\n.flap { animation: flap 0.55s ease-in-out infinite alternate; }\n'
  }

  const cloudFor = state.cloudAt === undefined ? -1 : (nowMs - state.cloudAt) / 1000

  if (cloudFor >= 0 && cloudFor < CLOUD_SECONDS) {
    css +=
      '@keyframes cloud { 0% { transform: translate(-620px, 300px); opacity: 0; } 8% { opacity: 1; } 92% { opacity: 1; } 100% { transform: translate(2220px, 330px); opacity: 0; } }\n' +
      `.roll { ${once('cloud', CLOUD_SECONDS, cloudFor, 'linear')} }\n`
    defs +=
      '<radialGradient id="cloud" cx="0.5" cy="0.5" r="0.5"><stop class="c1" offset="0"/><stop class="c2" offset="0.55"/><stop class="c3" offset="1"/></radialGradient>'
    body +=
      '<g class="cloud"><g class="roll" opacity="0">' +
      '<ellipse cx="-170" cy="20" rx="190" ry="70" fill="url(#cloud)"/>' +
      '<ellipse cx="-30" cy="-25" rx="200" ry="90" fill="url(#cloud)"/>' +
      '<ellipse cx="150" cy="-5" rx="190" ry="80" fill="url(#cloud)"/>' +
      '<ellipse cx="280" cy="30" rx="160" ry="60" fill="url(#cloud)"/>' +
      '<ellipse cx="40" cy="45" rx="300" ry="62" fill="url(#cloud)"/>' +
      '</g></g>'
  }

  return { css, defs, body }
}

// How the cloud deck looks at a level from 0 (clear) to 1 (the context is
// nearly full): thicker, and hanging lower over the ridges.
export function deckLook(level) {
  const at = Math.min(1, Math.max(0, level))

  return { opacity: at <= 0 ? 0 : 0.35 + 0.6 * at, y: Math.round(-320 * (1 - at)) }
}

// Context as weather: a deck of cloud across the top of the sky that builds as
// the context fills, moving from one level to the next, and a spell of light
// when a compaction clears it. Sky-wide, so it reads through frosted panels.
function weatherLayer(state, nowMs) {
  let css = ''
  let defs = ''
  let body = ''
  const clearedFor = state.clearedAt === undefined ? -1 : (nowMs - state.clearedAt) / 1000

  if (clearedFor >= 0 && clearedFor < CLEARING_SECONDS) {
    css +=
      '@keyframes clearing { 0% { opacity: 0; } 30% { opacity: 1; } 100% { opacity: 0; } }\n' +
      `.clearing { ${once('clearing', CLEARING_SECONDS, clearedFor, 'ease-in-out')} }\n`
    defs +=
      '<radialGradient id="break" cx="0.5" cy="0.5" r="0.5"><stop class="r1" offset="0"/><stop class="r2" offset="1"/></radialGradient>'
    body +=
      '<g class="break"><ellipse class="clearing" opacity="0" cx="800" cy="120" rx="1050" ry="480" fill="url(#break)"/></g>'
  }
  const change = state.weather

  if (change !== undefined) {
    const elapsed = Math.min(Math.max(0, (nowMs - change.at) / 1000), WEATHER_SECONDS)
    const from = deckLook(change.from)
    const to = deckLook(change.to)
    const isGone = to.opacity <= 0 && elapsed >= WEATHER_SECONDS

    if (!isGone && (from.opacity > 0 || to.opacity > 0)) {
      css +=
        `@keyframes deck { from { opacity: ${from.opacity.toFixed(2)}; transform: translateY(${from.y}px); } to { opacity: ${to.opacity.toFixed(2)}; transform: translateY(${to.y}px); } }\n` +
        `.deck { ${once('deck', WEATHER_SECONDS, elapsed, 'ease-in-out')} }\n`
      defs +=
        '<radialGradient id="deck" cx="0.5" cy="0.5" r="0.5"><stop class="k1" offset="0"/><stop class="k2" offset="0.5"/><stop class="k3" offset="1"/></radialGradient>'
      body +=
        `<g class="deck" opacity="${to.opacity.toFixed(2)}" transform="translate(0 ${to.y})"><g class="m2">` +
        '<ellipse cx="800" cy="-60" rx="1400" ry="330" fill="url(#deck)"/>' +
        '<ellipse cx="-100" cy="130" rx="560" ry="310" fill="url(#deck)"/>' +
        '<ellipse cx="300" cy="80" rx="520" ry="340" fill="url(#deck)"/>' +
        '<ellipse cx="720" cy="150" rx="600" ry="320" fill="url(#deck)"/>' +
        '<ellipse cx="1150" cy="90" rx="560" ry="350" fill="url(#deck)"/>' +
        '<ellipse cx="1640" cy="150" rx="560" ry="310" fill="url(#deck)"/>' +
        '</g></g>'
    }
  }

  return { css, defs, body }
}

/**
 * The scene as one SVG document.
 * `now` is the clock in milliseconds, `working` whether a turn is running, and
 * `changedAt` when that last changed (left out before the first turn), and
 * `startedAt` when the last turn started.
 * `flights` are the tool calls in the air, each a `kind` and the `at` it set
 * off, and `cloudAt` when the last failed call's cloud set off.
 * `weather` is the cloud deck moving `from` one level `to` another since `at`,
 * and `clearedAt` when a compaction last cleared the sky.
 */
export function buildScene(state = {}) {
  const nowMs = state.now ?? 0
  const work = workLayer(state, nowMs)
  const sky = skyLayer(state, nowMs)
  const weather = weatherLayer(state, nowMs)
  const company = companyLayer(state, work, nowMs)

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">` +
    `<style>${style(nowMs / 1000, work, sky, weather, company)}</style>` +
    '<defs>' +
    '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">' +
    '<stop class="s1" offset="0"/><stop class="s2" offset="0.45"/><stop class="s3" offset="0.72"/>' +
    '</linearGradient>' +
    '<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">' +
    '<stop class="g1" offset="0"/><stop class="g2" offset="1"/>' +
    '</radialGradient>' +
    '<radialGradient id="fog" cx="0.5" cy="0.5" r="0.5">' +
    '<stop class="f1" offset="0"/><stop class="f2" offset="1"/>' +
    '</radialGradient>' +
    '<radialGradient id="fire" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#ffb24d" stop-opacity="0.95"/><stop offset="0.4" stop-color="#ff9a45" stop-opacity="0.5"/><stop offset="1" stop-color="#ff8a3d" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="flare" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#ff4a3a" stop-opacity="0.95"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#ff8f45" stop-opacity="0.95"/><stop offset="0.5" stop-color="#ffab6b" stop-opacity="0.65"/><stop offset="1" stop-color="#ffd2a8" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="gust" cx="0.5" cy="0.5" r="0.5">' +
    '<stop class="v1" offset="0"/><stop class="v2" offset="1"/>' +
    '</radialGradient>' +
    '<radialGradient id="aur1" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#6ee7b7" stop-opacity="0.8"/><stop offset="1" stop-color="#6ee7b7" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="aur2" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#7dd3fc" stop-opacity="0.6"/><stop offset="1" stop-color="#7dd3fc" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="aur3" cx="0.5" cy="0.5" r="0.5">' +
    '<stop offset="0" stop-color="#a78bfa" stop-opacity="0.55"/><stop offset="1" stop-color="#a78bfa" stop-opacity="0"/>' +
    '</radialGradient>' +
    sky.defs +
    weather.defs +
    '</defs>' +
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
    '<g class="night"><g class="stars">' +
    stars(11, 34, 't1') +
    stars(23, 30, 't2') +
    stars(37, 26, 't3') +
    '</g>' +
    '<path class="moon" d="M1268 372A34 34 0 1 0 1310 424A27 27 0 0 1 1268 372Z"/>' +
    '</g>' +
    (work.isDrawn ? aurora(work.opacity) + sunrise(work.opacity) : '') +
    weather.body +
    sky.body +
    '<g class="glow"><ellipse class="breathe" cx="1150" cy="700" rx="520" ry="330" fill="url(#glow)"/></g>' +
    `<path class="far" d="${ridgePath(FAR)}"/>` +
    company.far +
    '<g class="mist"><ellipse class="m1" cx="620" cy="752" rx="760" ry="54" fill="url(#fog)"/></g>' +
    `<path class="mid" d="${ridgePath(MID)}"/>` +
    company.mid +
    '<g class="mist"><ellipse class="m2" cx="1040" cy="838" rx="820" ry="50" fill="url(#fog)"/></g>' +
    `<path class="near" d="${ridgePath(NEAR)}"/>` +
    company.near +
    '<g class="mist"><ellipse class="m3" cx="520" cy="952" rx="900" ry="58" fill="url(#fog)"/></g>' +
    (work.isDrawn ? wisps(work.opacity) : '') +
    '</svg>'
  )
}
