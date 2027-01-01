# Scene API

Units are metres. `y` is up and the main floor is exactly `y = 0`. Files are plain scripts: `scene.js` sets `window.SCENE`, `camera.js` sets `window.CAMERA`.

## SCENE

```js
window.SCENE = {
  title: 'Shown in the live viewer',
  bounds: { min: [x,y,z], max: [x,y,z] },  // the part that matters. Bounced light is calculated here. Keep it tight.
  indoor: [{ min, max }],                  // up to 4 rooms, at the inner wall surfaces. [] for outdoors. Stops daylight leaking in, adds haze.
  groundY: -.4,                            // height of ground outside, if lower than the floor
  sun: { dir: [x,y,z], color: [r,g,b], intensity: 17 },   // dir points TOWARDS the sun
  sky: { zenith, horizon, ground, glow: 1, clouds: .8, cloudColor, stars: 0 },   // colours are linear light and may exceed 1
  look: { haze: { inside: .045, outside: .01, distance: 18, insideColor, outsideColor }, indoorLift: 1.4, dust: 1 },
  rain: { min, max, amount: 1, color },    // keep the box away from roofed areas
  wetGlass: [{ min, max, amount: 1 }],     // up to 4 window panes with raindrops that bend the view. Same box as the glass, thin along x or z
  reflectAt: [x,y,z],                      // where shiny objects "see" from; default is the room centre
  materials: (make, M, Tex) => ({ myName: make('wood', { ... }) }),
  build({ B, Geo, THREE, rr, rnd, group, scatter, flame, fire, steam, light }) { ... },   // may be async
  animate(t, groups, { lights }) { groups.door.rotation.y = ... },   // a pure function of t, never of the previous frame
  sound: { mood: 'calm'|'warm'|'mysterious'|'none', music: .5, ambience: { room, wind, rain, birds, fire, clock, crickets, hum } },  // each 0..1
};
```

| Light | sun | sky zenith / horizon | camera exposure |
|---|---|---|---|
| Midday | `[.4,1.2,.5]`, white, 18 | default | 1 |
| Golden hour | `y` about .5, `[1,.8,.55]`, 20 | `[.55,.8,1.3]` / `[2.3,1.75,1.15]` | 1 |
| Overcast | `[.2,1,.2]`, white, 3 | `[1.5,1.6,1.7]` / `[1.7,1.7,1.7]`, glow 0 | .9 |
| Overcast, seen from a room | `[.2,1,.2]`, white, .05 | `[1.3,1.5,1.8]` / `[1.25,1.4,1.6]`, glow 0, `indoorLift` 2.8 | .6 |
| Night | moon `[.45,.6,1]`, .1 | `[.006,.01,.022]` / `[.03,.03,.045]`, glow 0, set dark `cloudColor` and `haze.outsideColor` | .35 to .5 |

`look.indoorLift` multiplies bounced light inside the `indoor` boxes, as eyes adapt to a room. Raise it (up to 3) when a room has little or no direct sun. `ambient: [r,g,b]` sets the sky fill by hand.

Outdoor things seen through a window burn out to white, because the room sets the exposure. Give them dark tints (`[.1,.12,.15]`) and little or no `emit`. For drops running down the window use `wetGlass`. Keep the `rain` box outside: rain shows as thin bright lines, so it needs something dark behind it. Use `color` near 3 by day and .3 at night.

Aim the sun so that it comes from the side or from behind the subject. Sun from behind the camera looks flat.

## CAMERA

```js
window.CAMERA = {
  format: '16:9', duration: 12, fps: 30, fov: 46,   // vertical angle. Good: 40-50 wide, 60-70 tall, 54 square
  handheld: .8, exposure: 1,                        // exposure multiplies the automatic one
  keys: [ { t: 0, pos: [x,y,z], look: [x,y,z], fov, lens, exposure, cut } ],
};
```

`look` is also the focus point, so aim at a surface and not at empty air. `lens` 0 to 3 is the blur amount. `cut: true` starts a new shot. An `exposure` on every key of a shot replaces automatic exposure there. Move at 0.3 to 0.8 m/s and turn slower than 40 degrees per second. Eye height is 1.5; lower is often better.

In 9:16 the picture is only about 39 degrees wide. Make rooms narrow (under 3 m), or start with the camera angled along one wall, and put the subject against the far wall. Keep chairs out of the last frame's lower half.

## Building

```js
B.box('oak', x0, x1, y0, y1, z0, z1, radius, options)
B.add('brass', geometry, { p: [x,y,z], r: [rx,ry,rz], s: 1, tint: [r,g,b], vary: .1, mess: .01, raw: 1 })
```

`tint` multiplies the material colour and may exceed 1. `vary` is random brightness. `mess` is how far out of place the "imperfections" switch moves it. `raw: 1` keeps 0..1 texture coordinates, needed for pictures.

| Geometry | Use |
|---|---|
| `Geo.rbox(w,h,d,radius)` | box with rounded edges |
| `Geo.lathe([[radius,y],...], segments, smooth)` | anything turned: cups, pots, lamps, legs. List points bottom to top along the outside. For a flat disc facing up (tea in a cup) go edge to centre: `[[.04,y],[0,y]]`. `smooth` 1 = straight lines |
| `Geo.extrude([[x,y],...], depth, bevel, [holes])` | flat outline given thickness: walls with windows, brackets, gears. Outline anticlockwise, holes clockwise |
| `Geo.tube([[x,y,z],...], radius)` | pipes, wires, handles |
| `Geo.torus(R,r)`, `Geo.sphere(r)` | rings, balls |
| `Geo.sheet((u,v)=>[x,y,z], nu, nv, sizeU, sizeV)` | cloth, leaves, rugs, pictures |

- `group(name, [x,y,z], b => { b.add(...) })` makes a moving object, drawn around its own pivot.
- `scatter('leaf', [geometry], [{ p, r, s, tint }])` draws thousands of copies cheaply: leaves, roof tiles, grass.
- `flame([x,y,z], size)`, `fire([x,y,z], size)`, `steam([x,y,z], size, { strength: 1 })`. Steam shows best against something dark.
- `light([x,y,z], { color, intensity: 2, distance: 5, flicker: 0 })`. Also add a visible `bulb` or `flame` there.
- `rr(a,b)` is a repeatable random number. Never use `Math.random()` or dates: renderers running side by side would disagree and the video would flicker.

**Overlap walls, floors and ceilings by 10 cm or more.** Every edge is rounded, so parts that only touch show a bright line.

## Materials

Wood: `wood` (dark, reddish), `woodDry`, `woodRoof`, `woodPaint`, `oak`, `floorboard`\*. Walls: `plaster`, `plasterBlue`, `plasterSoot`, `paint` (smooth; use tint), `brick`, `concrete`. Floors: `redoxide`\*, `athangudi`\* (patterned tile), `marble`\*, `concreteFloor`\*, `wet`\* (rainy road), `water`\*, `granite`, `earth`. Objects: `brass`, `iron`, `steel`, `clay`, `ceramic`, `lacquer` (use tint), `leather`, `paper`, `glass`, `cloth`, `clothSway`, `reed`, `petal`. Nature: `leaf`, `leafIn`, `grass`, `bark`, `rooftile`. Light: `bulb`. Dark filler: `soot`.

\* reflects, so its top must be at `y = 0`.

Custom: `make(texture, options)`. The first word is a **texture** from this list, not a material from the list above (the leather material uses the `skin` texture). Textures: wood plaster redoxide athangudi granite clay rooftile earth brass iron cloth reed leaf bark skin hair plain soot concrete brick marble.

| Option | Meaning |
|---|---|
| `flat` | colour when `pbr` is off. Always set it, close to the real average colour |
| `tint` | multiplies the texture colour |
| `rough` | added to roughness, -.5 shiny to +.4 dull |
| `bump`, `metal`, `reflect` | surface relief, 1 for metal, floor reflection strength |
| `stain` `grime` `patch` `wear` `wearCol` `scratch` `smudge` | ageing, 0 to 1. `wear` shows `wearCol` on edges |
| `map` | a picture: `Tex.canvas(w, h, (ctx, w, h) => {...})`. Use on a `Geo.sheet` with `raw: 1` |
| `alpha: .25` | the picture has transparent parts, as on a label or clock face; add `noCast: 1` |
| `emit: [r,g,b]` | glows. With a `map`, multiplies it: good for signs and screens |
| `sway: .01` `sss: .5` `double: true` | moves in wind, light shines through, visible from both sides |
| `glass`, `ripple` | see-through, moving water surface |
