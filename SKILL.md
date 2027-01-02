---
name: scene-forge
description: Turn a plain-language description of a place or object into a realistic 3D video, rendered from code on the user's own computer with no AI video credits. Builds the scene, lights it, moves the camera, adds sound and exports an MP4, with six quality switches (bevelled edges, real materials, bounced light, imperfections, light in the air, camera lens) and a before/after comparison. Use when someone describes a scene and wants a realistic or cinematic 3D video, a house or room tour, an establishing shot, a looping background, or a "low-poly to realistic" comparison. Not for editing real footage, and not for realistic people or animals.
---

# Scene Forge

The user describes a scene. You build and render it. They should never have to open a file, choose a setting or install anything.

`FORGE` below means `node "<this skill's folder>/scripts/forge.mjs"`. `PROJECT` is a new folder in the user's working directory, named after the scene.

## The six switches

Flat, toy-like 3D is almost always missing these six things. All are on by default.

| Switch | On | Off |
|---|---|---|
| `bevel` | rounded edges that catch light | razor-sharp boxes, 8-sided pots |
| `pbr` | grain, bumps, shine, metal | one flat colour each |
| `gi` | light bounces, soft shadows, dark corners | even fill, hard shadows |
| `imp` | stains, worn edges, things slightly out of line | brand new and perfectly straight |
| `vol` | sunbeams, haze, dust, steam | empty air |
| `dof` | focus blur and handheld sway | everything sharp, robotic camera |

## Steps

**1. Understand.** You need the place, time of day or mood, shape (16:9, 9:16 or 1:1) and length. If something is missing, choose it: 16:9, 12 seconds, late-afternoon sun. Say what you chose in one line. Ask a question only if the request could mean two very different scenes.

**2. Set up.** `FORGE setup PROJECT`. It finds Node packages, Chrome or Edge, and ffmpeg, and downloads only what is missing, into the project folder. Tell the user before it downloads anything. If it warns that there is no graphics card, tell them final rendering will be slow and use `--draft` until they approve. If `node` itself is missing, give the user the link https://nodejs.org and stop.

**3. Design before coding.** Write down for yourself: a floor plan in metres, where the sun enters, one hero object, three depths (something near, the subject, something behind), and 15 or more small objects that tell who uses this place. Real places are full. An empty room looks fake whatever the lighting.

**4. Write `PROJECT/scene.js` and `PROJECT/camera.js`.** Start from nothing, or copy the workshop (`examples/watchmaker`) with `FORGE new PROJECT` if the request is close to it. Read [references/scene-api.md](references/scene-api.md) first. Read the closer example before you start: [watchmaker](examples/watchmaker/scene.js) for an interior by day, [rain-tea-stall](examples/rain-tea-stall/scene.js) for outdoors at night.

**5. Look, then fix.** `FORGE stills PROJECT --t <start,middle,end> --spp 16`, then open every picture and look at it. Add `--scale .5` for faster half-size pictures while you are still changing the layout. Work through [references/look-checklist.md](references/look-checklist.md). Expect two to four rounds. Do not show the user a first attempt with visible faults.

**6. Show the user** the best still and ask whether to change anything before the long render. Skip this if they said to go straight through.

**7. Check.** `FORGE check PROJECT` tests for the camera passing through objects, flicker, and pictures that are too dark or burnt. Fix what it reports. Rain, flames, steam and dust are hidden during the flicker test. Only something you move in `animate` can trip it wrongly.

**8. Sound.** If the user gave a sound file, copy it to `PROJECT/audio.mp3`. Otherwise set `sound` in scene.js and run `FORGE sound PROJECT`. It is made in code, so there is nothing to license. Never download a commercial song.

**9. Render.** `FORGE video PROJECT --draft` gives a quick half-size version. Look at frames from it. Then run `FORGE video PROJECT` in the background. It resumes if interrupted, and redoes everything if the scene or camera changed. Before the final render, run `FORGE estimate PROJECT` and tell the user the time. `--from 2 --to 4` renders only those seconds, into `out/part.mp4`.

**10. Deliver** `PROJECT/out/video.mp4`, and say that you cannot hear the sound, so they should listen once. Mention `FORGE live PROJECT`, which opens the scene with the six switches to click.

## Before/after videos

`FORGE toggles PROJECT --t 5` makes one still per switch. To flip switches during a video, add a `timeline` to camera.js: each entry says which switches are off from that second onward. Keep the camera slow so the viewer compares like with like.

```js
timeline: [{ t: 0, off: 'all' }, { t: 3, off: ['pbr','gi','imp','vol','dof'] }, { t: 5, off: ['gi','imp','vol','dof'] }, { t: 7, off: [] }]
```

The best order for a reveal is bevel, pbr, imp, gi, vol, dof.

## Limits: tell the user early

- People, faces and animals will not look real. Offer signs of life instead: steam, a moving chair, a lamp left on.
- Mirror-like floors, water and wet roads only work at height 0.
- Lamps light surfaces but do not cast shadows. The sun or moon does.
- About 15 by 15 metres is comfortable. For a landscape or a street, build what the camera sees and let haze hide the rest.
