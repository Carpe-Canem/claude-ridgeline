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
