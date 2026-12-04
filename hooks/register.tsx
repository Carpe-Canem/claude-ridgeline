import type { Register, ThemeSetArgs, ThemeStyle } from 'claude-code'

import { makeColors } from './make-colors.js'
import {
  buildScene,
  CLOUD_SECONDS,
  FLIGHT_SECONDS,
  WEATHER_SECONDS,
  type Flight,
  type FlightKind,
  type Weather,
} from './scene.js'

const SCENE_NAME = 'ridgeline-dawn'

// Cool mountain grays: pale dawn haze by day, deep indigo by night.
const { theme, problems } = makeColors({
  label: 'Ridgeline',
  roles: { accent: '#4a6fb5', danger: '#b8433a', success: '#3f8a5a', warning: '#b07a1c', pro: '#7a5aa8' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#e3e8ef',
        'surface-1': '#ebeff4',
        'surface-2': '#f4f6f9',
        'text-primary': '#1b2331',
        'text-secondary': '#3f4a5e',
        'text-muted': '#586375',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#10141f',
        'surface-1': '#161b29',
        'surface-2': '#1c2233',
        'surface-3': '#212839',
        'text-primary': '#e6eaf4',
        'text-secondary': '#bcc4d6',
        'text-muted': '#9aa4ba',
      },
    },
  },
})

// Colors and the backdrop: the part every build that draws themes takes.
const BASE: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 20, opacity: 0.68 } },
}

// Color names, not raw colors, so each rule follows light and dark.
const STYLE: ThemeStyle = {
  Heading: { fontFamily: ['serif'], letterSpacing: 0.2 },
  UserMessage: {
    backgroundColor: 'surface-2',
    borderColor: 'border',
    borderWidth: 1,
    radius: [18, 18, 4, 18],
    paddingX: 16,
    paddingY: 10,
    shadow: { y: 2, blur: 10, color: '#0002' },
  },
  ToolUse: { backgroundColor: 'surface-1', radius: 8, paddingX: 8 },
}

// Whether a turn of the main conversation is running, and since when. Kept in
// the module, so a reload starts calm and the scene cannot stick on windy.
let working = false
let changedAt: number | undefined
let startedAt: number | undefined

// Tool calls in the sky. A finished call asks for a flight of its kind, and the
// asks are drawn together, a few seconds apart at the closest: a busy stretch
// of calls then sends a steady few birds, not a redraw for each call.
const SWAP_GAP_MS = 2500
const RELAUNCH_MS = 5000
const MAX_FLIGHTS = 5
let flights: Flight[] = []
let cloudAt: number | undefined
const asked = new Set<FlightKind>()
let isCloudAsked = false
let isSwapWaiting = false
let lastSwapAt = 0

// The kind of flight a tool's call sends, or none for the app's own
// housekeeping (its task list and the like), which is not work to show.
function kindOf(tool: string): FlightKind | undefined {
  if (/^mcp__ccd_/.test(tool) || /^(TodoWrite|Task(Create|Update|List|Get))$/.test(tool)) {
    return undefined
  }

  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) {
    return 'edit'
  }

  if (/^(Bash|PowerShell)$/.test(tool) || /terminal/i.test(tool)) {
    return 'shell'
  }

  if (/web|browser|chrome|fetch/i.test(tool)) {
    return 'web'
  }

  return 'other'
}

type Sky = {
  clock: { now: () => Promise<number>; after: (ms: number, fn: () => void) => unknown }
  ui: { invalidate: (event: 'ui.render') => void }
}

// Draws what was asked for since the last redraw, if anything is new.
async function launch($: Sky): Promise<void> {
  const now = await $.clock.now()

  isSwapWaiting = false
  flights = flights.filter(flight => now - flight.at < FLIGHT_SECONDS * 1000)
  let isChanged = false

  for (const kind of asked) {
    const isAloft = flights.some(flight => flight.kind === kind && now - flight.at < RELAUNCH_MS)

    if (!isAloft && flights.length < MAX_FLIGHTS) {
      flights.push({ kind, at: now })
      isChanged = true
    }
  }
  asked.clear()

  if (isCloudAsked && (cloudAt === undefined || now - cloudAt >= CLOUD_SECONDS * 1000)) {
    cloudAt = now
    isChanged = true
  }
  isCloudAsked = false

  if (isChanged) {
    lastSwapAt = now
    $.ui.invalidate('ui.render')
  }
}

// One redraw for everything asked, now or once the gap since the last is up.
async function schedule($: Sky): Promise<void> {
  if (isSwapWaiting) {
    return
  }
  isSwapWaiting = true
  const wait = lastSwapAt + SWAP_GAP_MS - (await $.clock.now())

  if (wait <= 0) {
    await launch($)
  } else {
    $.clock.after(wait, () => void launch($))
  }
}

// Context as weather. The deck of cloud stands at a level from 0 to 1: clear
// while the context is under a third full, and full as it nears the point
// where the conversation is compacted. A compaction clears the sky.
const CLEAR_BELOW = 0.35
const FULL_AT = 0.95
let weather: Weather | undefined
let clearedAt: number | undefined
let fullAt: number | undefined

// In twentieths, so a turn that adds little does not redraw the sky.
function levelOf(fill: number): number {
  const level = (fill - CLEAR_BELOW) / (FULL_AT - CLEAR_BELOW)

  return Math.round(Math.min(1, Math.max(0, level)) * 20) / 20
}

// Where the deck stands now, part way through a change or at its end.
function levelAt(now: number): number {
  if (weather === undefined) {
    return 0
  }
  const part = Math.min(1, Math.max(0, (now - weather.at) / (WEATHER_SECONDS * 1000)))

  return weather.from + (weather.to - weather.from) * part
}

type Weatherman = {
  clock: { now: () => Promise<number> }
  session: {
    usage: (args?: { breakdown?: 'summary' }) => Promise<{
      context: {
        tokens?: number
        window: number
        breakdown?: { autoCompactThreshold?: number; isAutoCompactEnabled: boolean }
      }
    }>
  }
  ui: { invalidate: (event: 'ui.render') => void }
}

// Moves the deck to a level, from wherever it stands now.
async function moveDeck($: Weatherman, to: number): Promise<void> {
  if (to === (weather?.to ?? 0)) {
    return
  }
  const now = await $.clock.now()

  weather = { from: levelAt(now), to, at: now }
  $.ui.invalidate('ui.render')
}

// A compaction clears the sky: the deck lifts and light breaks through.
async function clearSky($: Weatherman): Promise<void> {
  const now = await $.clock.now()

  weather = { from: levelAt(now), to: 0, at: now }
  clearedAt = now
  $.ui.invalidate('ui.render')
}

// Moves the deck to the level the context's fill calls for.
async function readContext($: Weatherman, context: { tokens?: number; window: number }): Promise<void> {
  if (context.tokens === undefined || context.window <= 0) {
    return
  }

  // Full is where auto-compaction runs, which can be well short of the window
  // and can change in a session. Asked each time; the last answer stands when
  // an ask fails, and the whole window when auto-compaction is off.
  try {
    const breakdown = (await $.session.usage({ breakdown: 'summary' })).context.breakdown

    if (breakdown?.isAutoCompactEnabled === false) {
      fullAt = undefined
    } else if (breakdown?.autoCompactThreshold !== undefined && breakdown.autoCompactThreshold > 0) {
      fullAt = breakdown.autoCompactThreshold
    }
  } catch {
    // No breakdown this time: the last answer stands.
  }
  const full = Math.min(fullAt ?? context.window, context.window)
  const to = levelOf(context.tokens / full)

  await moveDeck($, to)
}

// The scene is decoration: a hook of it that fails never stands in the way of
// what it heard, which goes on to the rest as it came.
const passOn = <E, R>(_: unknown, e: E, next: (e: E) => R): R => next(e)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // While building: the line that would stop Desktop painting this look.
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }

    try {
      await $.theme.set({ ...BASE, style: STYLE })
    } catch (error) {
      // A build that doesn't take `style` refuses the whole set: keep the rest.
      $.ui.log(String(error))
      $.ui.toast(`Ridgeline: message styling was refused. ${String(error)}`)
      await $.theme.set(BASE)
    }

    // A resumed or reloaded session starts under the sky it had.
    try {
      await readContext($, (await $.session.usage()).context)
    } catch {
      // No figures yet: the first measurement brings them.
    }

    return next(e)
  })

  // The mountain works while Claude does: the main conversation's turns alone,
  // so a subagent finishing does not settle the scene in the middle of a turn.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      working = true
      changedAt = await $.clock.now()
      startedAt = changedAt
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      working = false
      changedAt = await $.clock.now()
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  // Heard after the call, at the classic events: a hook on the call itself
  // would take away a web fetch's move to the background.
  on('classic.PostToolUse', async ($, e, next) => {
    const kind = kindOf(e.tool_name)

    if (kind !== undefined) {
      asked.add(kind)
      await schedule($)
    }

    return next(e)
  }).catch(passOn)

  // A failed call rolls a dark cloud past; one the person stopped does not.
  on('classic.PostToolUseFailure', async ($, e, next) => {
    if (e.is_interrupt !== true) {
      isCloudAsked = true
      await schedule($)
    }

    return next(e)
  }).catch(passOn)

  // The engine's own measurement, after each turn of the main conversation.
  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('context')) {
      await readContext($, e.context)
    }

    return next(e)
  })

  // The main conversation's compaction alone: a subagent's leaves the sky be.
  on('classic.PostCompact', async ($, e, next) => {
    if (e.agent_id === undefined) {
      await clearSky($)
    }

    return next(e)
  }).catch(passOn)

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.props.scene !== SCENE_NAME) {
      return next(e)
    }

    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)
    const now = await $.clock.now()

    return (
      <Svg
        source={buildScene({ now, working, changedAt, startedAt, flights, cloudAt, weather, clearedAt })}
        alt={
          working
            ? 'Three mountain ridges in a rising wind, with beacons lit on the peaks and torchlit riders filing along the ridges while Claude works'
            : 'Three mountain ridges with mist drifting between them and unlit beacons on the peaks, under a dawn sky by day and stars by night'
        }
        isInteractive
      />
    )
  })
}
