# Ridgeline

A theme mod for Claude Code: a misty mountain dawn in light mode and a starlit indigo night in dark mode, drawn as an animated backdrop that follows the session.

![The night backdrop over twenty seconds of a turn: the aurora rises, beacons light from peak to peak, two shooting stars fall and riders file onto the ridges](docs/ridgeline.gif)

| Light mode | Dark mode |
| --- | --- |
| ![The backdrop at dawn while Claude works: beacons lit on the peaks and riders on the ridges](docs/day.png) | ![The backdrop at night while Claude works: aurora, beacons lit on the peaks and riders on the ridges](docs/night.png) |

The backdrop alone, while Claude works. In the app the conversation sits over the middle of it.

- **Mountain at work.** While Claude works, the sky stirs, signal beacons light from peak to peak, and torchlit riders join columns along the ridges. Riders and shooting stars keep to the left and right of the scene, at places drawn afresh each time, so the conversation does not cover them. When the turn ends the beacons go dark and the torches wink out from the rear.
- **Tool calls.** Each sends birds across the sky by day and a shooting star by night, different for edits, shell commands and web requests. A failed call rolls a dark cloud past and makes the beacons flare red, the nearest first.
- **Context as weather.** A cloud deck builds as the context nears compaction, and a compaction clears the sky.

Motion is dropped when the system asks for reduced motion.

## What it runs

Ridgeline is one hooks module, [hooks/register.tsx](hooks/register.tsx), loaded from [hooks/hooks.json](hooks/hooks.json). It runs no shell commands and no other programs.

- At session start it sets the theme: colors, message styling and the backdrop.
- It hears when a turn starts and ends, when a tool call finishes or fails, when the context is measured and when it is compacted. From a tool call it reads only the tool's name, to pick the kind of bird or star. From the context it reads only how full it is.
- It draws the backdrop as an SVG built in the module.

It never blocks or changes a tool call, a prompt or a message. It makes no network requests, reads and writes no files, and stores nothing: what it keeps (when the turn started, which flights are in the air, how full the context is) lives in memory for the session and is gone when the session ends. No personal data is collected or sent anywhere.

## Install

At the prompt of a terminal session:

```
/plugin install ridgeline --marketplace Carpe-Canem/claude-ridgeline
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```
claude plugin install ridgeline --marketplace Carpe-Canem/claude-ridgeline
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `Carpe-Canem/claude-ridgeline`, then Add plugin.

## Develop

```
claude plugin validate .
claude plugin test .
```

## License

MIT. See [LICENSE](LICENSE).
