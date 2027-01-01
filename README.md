# Scene Forge

Describe a place. Claude builds it in 3D, lights it, films it, adds sound and gives you an MP4. It renders on your own computer, so there are no AI video credits to buy.

![The same courtyard with all six switches off and on](docs/img/card.jpg)

**[Try the six switches on the demo page](https://guhan3132.github.io/scene-forge/)**

> Make a 12-second video of an old watchmaker's workshop in late afternoon sun.

## Install

Paste this into Claude Code:

```
Install this skill for me, for all my projects: https://github.com/Guhan3132/scene-forge
```

Or do it yourself. Download [scene-forge.zip](docs/scene-forge.zip) and unzip it into `~/.claude/skills/` (Windows: `C:\Users\<you>\.claude\skills\`), so that you have `.claude/skills/scene-forge/SKILL.md`. Start a new Claude Code session, then describe your scene or type `/scene-forge`.

You need [Node.js](https://nodejs.org) 18 or newer. Claude gets the rest (three.js, ffmpeg, Chrome) into your project folder if it is missing. A graphics card is strongly recommended. Without one it still works, but a 4-second draft can take 20 minutes or more.

## The six switches

| Switch | What it adds |
|---|---|
| Rounded edges | corners that catch light, pots that are round |
| Real materials | grain, bumps, shine, metal |
| Imperfections | stains, worn edges, things slightly out of line |
| Bounced light | light that fills a room, soft shadows, dark corners |
| Light in the air | sunbeams, haze, dust, steam |
| Camera lens | focus blur and a handheld sway |

All are on by default. Ask Claude for "a before/after video" or "the live viewer" to flip them yourself.

## Good to know

Rooms, houses, shops, streets and objects work well. Realistic people and animals do not. Developed and tested on Windows with an NVIDIA card. The macOS and Linux paths are written but not tested yet: please open an issue and tell me how it goes.

## Licence

[MIT](LICENSE). Music in the intro video: Sascha Ende, [ende.app](https://ende.app) (CC BY 4.0).
