<h1 align="center">Scene Forge</h1>

<p align="center"><b>Describe a place. Claude builds it in 3D, films it, adds sound and gives you a video.</b><br>
A free skill for Claude Code. It renders on your own computer, so there are no AI video credits to buy.</p>

<p align="center"><a href="https://guhan3132.github.io/scene-forge/"><img src="docs/img/demo.gif" width="880" alt="A courtyard house turning from flat, plastic-looking 3D into a realistic place as six switches are turned on"></a></p>

<h3 align="center"><a href="https://guhan3132.github.io/scene-forge/">▶ Try the live demo</a> &nbsp;·&nbsp; <a href="https://github.com/Guhan3132/scene-forge/releases/latest/download/scene-forge.zip">⬇ Download</a> &nbsp;·&nbsp; <a href="#install">Install</a> &nbsp;·&nbsp; <a href="https://x.com/guhanbuilds">Follow on X</a></h3>

## What you say, what you get

> Make a 10 second vertical video of an old village library on a rainy morning.

That sentence made the library below. I improved the rain on the window afterwards. The other two come with the skill as examples.

| Village library | Watchmaker's workshop | Tea stall at night |
|:---:|:---:|:---:|
| <img src="docs/img/library.jpg" alt="Library with a rainy window"> | <img src="docs/img/workshop.jpg" alt="Workshop with clocks in warm sunlight"> | <img src="docs/img/tea.jpg" alt="Tea stall on a wet street at night"> |

## Install

**The lazy way.** Paste this into Claude Code:

```
Install this Claude Code skill for me, for all my projects. Download and unzip it: https://github.com/Guhan3132/scene-forge/releases/latest/download/scene-forge.zip
```

Then start a new Claude Code session. For one project only, say "for this project only" instead.

**The hands-on way.**

1. [Download the zip](https://github.com/Guhan3132/scene-forge/releases/latest/download/scene-forge.zip).
2. Unzip it into `~/.claude/skills/` (Windows: `C:\Users\<you>\.claude\skills\`). You should end up with `.claude/skills/scene-forge/SKILL.md`.
3. Start a new Claude Code session.

Then describe a place, or type `/scene-forge`.

**You need** [Claude Code](https://claude.com/claude-code) and [Node.js](https://nodejs.org) 18 or newer. Claude downloads anything else that is missing (three.js, ffmpeg, Chrome) into your project folder. A graphics card is strongly recommended. Without one it still works, but a 4-second draft can take 20 minutes or more.

## Things to ask for

- "A slow walk through my grandmother's kitchen at sunrise, 15 seconds, vertical."
- "Show me one picture before you render the whole video."
- "Make it evening, and put a lamp on the table."
- "Make a before/after video with the switches off, then on."
- "Open the live viewer so I can flip the switches myself."

## The six switches

Flat, toy-like 3D is usually missing these six things. They are all on by default.

| Switch | What it adds |
|---|---|
| Rounded edges | corners that catch light, pots that are round |
| Real materials | grain, bumps, shine, metal |
| Imperfections | stains, worn edges, things slightly out of line |
| Bounced light | light that fills a room, soft shadows, dark corners |
| Light in the air | sunbeams, haze, dust, steam |
| Camera lens | focus blur and a handheld sway |

## What it's bad at

- **People and animals.** They come out wrong. Ask for the room they just left.
- **Mac and Linux are untested.** They should work. If you try one, please [open an issue](https://github.com/Guhan3132/scene-forge/issues) and say how it went.

## What's in here

| Folder | What it is |
|---|---|
| `SKILL.md` | the instructions Claude follows |
| `references/` | how to build a scene, and how to judge the picture |
| `examples/` | the workshop (`watchmaker`) and the tea stall (`rain-tea-stall`) |
| `engine/`, `scripts/` | the renderer and its command-line tool |
| `docs/` | the demo page |
| `tools/` | packs the download |

## Like it?

If it made you something good, give it a ⭐ at the top of this page. Stars are how other people find it.

## Who made this

Guhan. I make more of these: follow [@guhanbuilds on X](https://x.com/guhanbuilds) for the next one.

## Licence

[MIT](LICENSE). Use it, change it, share it. Music in the intro video: Sascha Ende, [ende.app](https://ende.app) (CC BY 4.0).
