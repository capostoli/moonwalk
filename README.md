# MoonWalk

A lunar rover driving game on the real Apollo 15 landing site. The ground under the wheels is NASA elevation data, the rover is modelled in Blender, and it runs in a browser.

![The rover on Hadley plain](docs/hero.jpg)

## Play

**[Play it in your browser](https://capostoli.github.io/moonwalk/)** (about a 23 MB download). It needs a desktop GPU with about 1 GB of free video memory.

To run it locally you need [Node](https://nodejs.org) 20 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:5199.

| Key | Action | Key | Action |
|---|---|---|---|
| W / S | Drive, reverse | C | Change camera |
| A / D | Steer | P | Photo mode |
| Space | Brake | G | Real or sport power |
| E (hold) | Collect a sample | T | Move the sun |
| R | Right the rover | Esc | Pause |

Drag to look around, scroll to zoom. On a gamepad: triggers drive and reverse, left stick steers, A brakes, X samples, Y changes camera, B rights the rover, Start pauses.

Three ways to play:

- **Traverse.** Five stops from the real mission. Collect a sample at each, then drive home to the lander. Progress is saved.
- **Time trial.** Twelve gates on the plain south-west of the lander. Your best time is kept for each power setting.
- **Free drive.** Go anywhere in an 8 km square of 2 m terrain, and further if you like.

![Parked by the lunar module](docs/lander.jpg)

![Side view with Mons Hadley Delta behind](docs/side.jpg)

![Tread prints in the soil](docs/tracks.jpg)

![From the commander's seat](docs/seat.jpg)

![Crew with the plain reflected in their visors](docs/visor.jpg)

![Parked at the rim of Hadley Rille](docs/rille.jpg)

## What is real

- **Terrain.** 2 m elevation around the landing site and 5 m beyond it (LROC NAC stereo), then SLDEM2015 out to 82 km. Two joins between stereo strips and the laser-altimeter tracks left in SLDEM are repaired, and small-scale relief below the data's resolution is generated. The mountains on the horizon are the Apennines, in the right places at the right heights, and they drop away with the Moon's curvature.
- **Surface tone.** 0.5 m and 1.2 m LROC orthophotos, with the original sunlight divided out so the game can light the ground itself.
- **Light.** Hapke reflectance, the model planetary scientists fit to lunar photometry. It gives the bright halo opposite the sun and the lack of darkening toward the horizon that make Moon photographs look the way they do. The sun is half a degree wide, the sky is black and shadows are filled only by light bounced off the ground.
- **Reflections.** The gold visors and foil mirror the actual surroundings, re-rendered as you drive.
- **Rover.** Real dimensions, 700 kg loaded, 1.62 m/s² gravity, four motors, steering on both axles.
- **Wheels on soil.** Bekker sinkage and Janosi-Hanamoto shear, the standard equations for wheels on loose ground, with the usual textbook values for lunar soil. Grip builds with slip, ruts cost energy, the woven-wire tyres flatten under load, spinning wheels dig in and rear wheels (or any wheel in an old rut) roll easier in the packed rut. `npm test` checks the result against the Apollo 15 crew's own report: 10 km/h in about three vehicle lengths, about 13 km/h flat out, and sliding in hard turns above 5 km/h.
- **Dust.** No air, so each grain follows a parabola and nothing hangs in the sky.

## What is not

Craters under about 10 m, rocks and soil texture are generated, because the elevation data does not resolve them. So are the boulders and rock ledges on the walls of the rille: the walls have the real shape and the ledges sit about where the crew photographed them, but the individual blocks are invented. Sport power is about seven times what the LRV had, and it levels the rover in mid-air: at 40 km/h in a sixth of a g, every bump is a jump. Real power has no such help and does not need it. Station positions are matched to named craters and are approximate. Clouds on Earth are procedural.

## Rebuilding the assets

```sh
python -m venv .venv && .venv/Scripts/pip install numpy scipy pillow rasterio
.venv/Scripts/python tools/fetch_data.py      # 1.6 GB of public rasters into data/raw
.venv/Scripts/python tools/build_terrain.py   # writes public/terrain
blender -b -P blender/rover.py                # writes public/models
blender -b -P blender/rocks.py
blender -b -P blender/site.py
blender -b -P blender/gate.py
```

## Data credits

- LROC NAC DTMs and orthophotos `NAC_DTM_APOLLO15` and `NAC_DTM_APOLLO15_2`: NASA/GSFC/Arizona State University
- SLDEM2015: Barker et al. (2016), LOLA and Kaguya teams
- Feature coordinates: IAU/USGS Gazetteer of Planetary Nomenclature. Lander coordinates: LROC (2016)
- Earth texture: NASA Blue Marble
