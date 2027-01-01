# Look checklist

Open each still at full size. Fix the first failing item, render again, repeat.

1. **Composition.** Is there one clear subject? Something near, something far? If not, move the camera lower and closer before touching anything else.
2. **Light direction.** Can you see where light comes from? There should be a bright area, a dark area, and a soft change between them. If it is evenly lit, move the sun to the side, or shrink the windows.
3. **Exposure.** White areas should be small. For a brighter or darker mood use `CAMERA.exposure`, not a stronger sun.
4. **Bright lines at corners.** Parts touch but do not overlap. Overlap them by 10 cm.
5. **Floating or sinking objects.** Every object must stand on something. Check its `y` against the surface below.
6. **Scale.** Door 2.1, table .75, counter .9, chair seat .45, cup .09, book .22 tall.
7. **Emptiness.** Surfaces that people use hold several things, in small groups, not in a grid.
8. **Repetition.** Use `vary`, `tint`, `mess` and `rr()` so that no two neighbours match.
9. **Too new or too dirty.** Lower `stain` and `grime` for a modern place. Raise `wear` only where hands and feet go.
10. **Colour.** Two or three main colours and one accent. If everything turned orange, make the sun and walls more neutral.
11. **Haze.** You should see the sunbeam but still see the far wall. Halve `haze.inside` if it is milky.
12. **Focus.** The subject must be sharp. If not, its `look` point is off the surface.

| Problem | Cause |
|---|---|
| `no material x` | name missing from the list, or not returned from `materials` |
| Black hole in an object | `lathe` points listed top to bottom, or `extrude` outline clockwise. Reverse them, or use `double: true` |
| Picture upside down or cropped | missing `raw: 1`, or the sheet's `u`, `v` are swapped |
| Shiny floor does not reflect | its top is not at `y = 0` |
| Room too dark | no window or lamp, or `indoor` is larger than the real room |
| Flicker | `Math.random()`, or two surfaces at the same position: separate them by 2 mm |
