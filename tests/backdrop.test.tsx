import type { SessionUsage } from 'claude-code'
import { expect, mock, test, type TestBody } from 'claude-code/testing'

const BACKDROP = {
  plugin: 'ridgeline',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: {
    scene: 'ridgeline-dawn',
    plugin: 'ridgeline',
    glass: { blur: 20, opacity: 0.68 },
  },
} as const

// The scene's markup as the desktop app would be handed it now.
async function sceneNow($: Parameters<TestBody>[0]): Promise<string> {
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  const svg = await ui.find({ type: 'Svg' })

  await ui.unmount()

  return String(svg?.props.source ?? '')
}

test('the look is set with colors, the scene and message styling', async ($, on) => {
  const sets: unknown[] = []

  on('theme.set', (_, e) => {
    sets.push(e)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(sets.length).toBe(1)
  const text = JSON.stringify(sets[0])

  expect(text).toContain('ridgeline-dawn')
  expect(text).toContain('UserMessage')
  expect(text).toContain('"label":"Ridgeline"')
})

test('the scene draws on desktop and mobile', async ($, on) => {
  mock.clock(on, { now: 1_000_000 })

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface })
    const svg = await ui.find({ type: 'Svg' })

    expect(svg === undefined || svg === null).toBe(false)
    await ui.unmount()
  }
})

test("another mod's scene is left alone", async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({
    ...BACKDROP,
    props: { ...BACKDROP.props, scene: 'someone-else', plugin: 'other' },
    surface: 'desktop',
  })

  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
})

test('the mountain works through a main turn and settles after it', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })

  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  // Before any turn: calm, the beacons unlit and no riders out.
  const calm = await sceneNow($)

  expect(calm).not.toContain('class="work"')
  expect(calm).not.toContain('class="bk0"')
  expect(calm).not.toContain('rider')

  await $.turn.start({ text: 'go', turnId: 'main-1' })
  await clock.advance(10_000)

  const busy = await sceneNow($)

  expect(busy).toContain('class="work" opacity="1"')
  expect(busy).toContain('animation: arrive')

  // Every beacon is lit, and the riders who have joined so far are out:
  // three on the middle ridge (one every 4 s) and one on the far ridge.
  expect(busy.split(/class="bk[0-9]+" opacity="1"/).length - 1).toBe(7)
  expect(busy.split('rider" opacity="1"').length - 1).toBe(4)
  expect(busy.split('rider" opacity="0"').length - 1).toBe(15)

  // Drawn still, every rider stands on a ridge at one side of the scene,
  // clear of the middle, where the conversation lies.
  const riders = [...busy.matchAll(/class="m[mf][0-9]+" transform="translate[(](-?[0-9]+) ([0-9]+)[)]"/g)]

  expect(riders.length).toBe(19)

  for (const [, x, y] of riders) {
    expect(Number(x) <= 480 || Number(x) >= 1120).toBe(true)
    expect(Number(y)).toBeGreaterThan(600)
    expect(Number(y)).toBeLessThan(880)
  }

  // A subagent starting and finishing leaves the mountain at work.
  await $.turn.start({ text: 'side', turnId: 'sub-1', agentId: 'agent-1' })
  await $.turn.complete({ answer: '', durationMs: 5, isAborted: false, turnId: 'sub-1', agentId: 'agent-1', reason: 'answer' })
  expect(await sceneNow($)).toContain('animation: arrive')

  // The main turn ending settles it: the fires fade, then are gone.
  await $.turn.complete({ answer: '', durationMs: 5, isAborted: false, turnId: 'main-1', reason: 'answer' })
  await clock.advance(1_000)

  const settling = await sceneNow($)

  expect(settling).toContain('class="work" opacity="0"')
  expect(settling).toContain('animation: settle')
  // Only the riders who had joined are left to wink out.
  expect(settling.split('rider" opacity=').length - 1).toBe(4)

  await clock.advance(10_000)
  const after = await sceneNow($)

  expect(after).not.toContain('class="work"')
  expect(after).not.toContain('rider')
})

test('the mist carries on from the clock, not from zero', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const atStart = await sceneNow($)

  await clock.advance(30_000)
  const later = await sceneNow($)

  expect(atStart).toContain('drift-a 110s ease-in-out -0.00s')
  expect(later).toContain('drift-a 110s ease-in-out -30.00s')
})

test('a tool call sends a flight of its kind, and a busy stretch is drawn together', async ($, on) => {
  const clock = mock.clock(on, { now: 5_000_000 })

  on('classic.PostToolUse', () => ({}))
  const call = (tool_name: string, id: string) =>
    $.classic.PostToolUse({ tool_name, tool_input: {}, tool_response: '', tool_use_id: id })

  expect(await sceneNow($)).not.toContain('bird-')

  // The app's own housekeeping sends nothing.
  await call('mcp__ccd_turn__update_plan', 't0')
  expect(await sceneNow($)).not.toContain('bird-')

  await call('Edit', 't1')
  const first = await sceneNow($)

  expect(first).toContain('@keyframes bird-edit')
  expect(first).toContain('@keyframes star-edit')

  // The star falls at one side of the sky, and stays on it.
  const star = /class="night"><g transform="translate[(]([0-9]+) ([0-9]+)[)]"><g class="n0"/.exec(first)
  const from = Number(star?.[1])

  expect((from >= 30 && from + 300 <= 470) || (from >= 1130 && from + 300 <= 1570)).toBe(true)

  // Calls inside the gap wait for one redraw, and a kind already aloft is not sent twice.
  await clock.advance(500)
  await call('Bash', 't2')
  await call('WebFetch', 't3')
  await call('Write', 't4')
  expect(await sceneNow($)).not.toContain('bird-shell')

  await clock.advance(3_000)
  const busy = await sceneNow($)

  expect(busy).toContain('@keyframes bird-shell')
  expect(busy).toContain('@keyframes bird-web')
  expect(busy.split('class="bird flap"').length - 1).toBe(1 + 5 + 3)

  // The star is over in a few seconds; the birds are gone once they have crossed.
  expect(busy).not.toContain('class="n0"')
  await clock.advance(20_000)
  expect(await sceneNow($)).not.toContain('bird-')
})

test('a failed call rolls a cloud past, and a stopped one does not', async ($, on) => {
  const clock = mock.clock(on, { now: 9_000_000 })

  on('classic.PostToolUseFailure', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const fail = (is_interrupt: boolean) =>
    $.classic.PostToolUseFailure({ tool_name: 'Bash', tool_input: {}, tool_use_id: 'f', error: 'exit 1', is_interrupt })

  await fail(true)
  expect(await sceneNow($)).not.toContain('class="roll"')

  await fail(false)
  expect(await sceneNow($)).toContain('class="roll"')
  // No beacon is lit outside a turn, so none flares.
  expect(await sceneNow($)).not.toContain('class="flare')

  await clock.advance(20_000)
  expect(await sceneNow($)).not.toContain('class="roll"')

  // In a turn the beacons are lit, and each flares red for a moment.
  await $.turn.start({ text: 'go', turnId: 'main-1' })
  await clock.advance(5_000)
  await fail(false)
  expect((await sceneNow($)).split('class="flare fl').length - 1).toBe(7)
  await clock.advance(9_000)
  expect(await sceneNow($)).not.toContain('class="flare')
})

test('cloud builds as the context fills, and a compaction clears the sky', async ($, on) => {
  const clock = mock.clock(on, { now: 12_000_000 })
  const asks: unknown[] = []

  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('classic.PostCompact', () => ({}))
  // Compaction runs at 400k of a million-token window: that is what full means.
  on('session.usage', (_, e) => {
    asks.push(e)

    // Of the breakdown, the mod reads the threshold alone.
    const usage = {
      startedAt: 0,
      context: { window: 1_000_000, breakdown: { autoCompactThreshold: 400_000, isAutoCompactEnabled: true } },
      rateLimits: [],
    }

    return { value: usage as unknown as SessionUsage }
  })
  const measure = (tokens: number) =>
    $.session.measure({ context: { tokens, window: 1_000_000 }, rateLimits: [], changed: ['context'] })

  // A tenth of the way to compaction: clear.
  await measure(40_000)
  expect(await sceneNow($)).not.toContain('class="deck"')

  // Past nine tenths of it: the deck comes in, and is full once it has arrived.
  await measure(370_000)
  expect(await sceneNow($)).toContain('@keyframes deck { from { opacity: 0.00;')
  await clock.advance(10_000)
  expect(await sceneNow($)).toContain('class="deck" opacity="0.92"')

  // The threshold can change in a session, so each measurement asks for it.
  expect(asks.length).toBe(2)

  // A subagent's compaction leaves the sky as it is.
  await $.classic.PostCompact({ trigger: 'auto', compact_summary: 'summary', agent_id: 'agent-1' })
  expect(await sceneNow($)).not.toContain('class="clearing"')

  await $.classic.PostCompact({ trigger: 'auto', compact_summary: 'summary' })
  const clearing = await sceneNow($)

  expect(clearing).toContain('class="clearing"')
  expect(clearing).toContain('to { opacity: 0.00;')

  await clock.advance(20_000)
  const cleared = await sceneNow($)

  expect(cleared).not.toContain('class="deck"')
  expect(cleared).not.toContain('class="clearing"')
})
