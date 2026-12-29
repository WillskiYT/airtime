# Assets and licences

Everything else in the game, including all signs, packaging, cards, furniture and names, is our own work.

## People: `people/`

Avatars and motion clips from the Microsoft Rocketbox avatar library, https://github.com/microsoft/Microsoft-Rocketbox, MIT licence.
Changes: `tools/people.mjs` merges each person to one texture, paints out shirt prints, drops unused bones, adds a simpler distant version and an apron for staff, and shortens the clips.

- Avatars: Female_Adult_01, 05, 06, 08, 09, 13, 14, 15 and Male_Adult_02, 03, 04, 06, 07, 09, 11, 12, 13, 17
- Clips: the ones listed under `CLIPS` in `tools/people.mjs`

> MIT License
> 
> Copyright (c) 2020 Microsoft
> 
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
> 
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
> 
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Surfaces: `surface/`

Public domain (CC0 1.0). `tools/textures.mjs` resizes them and evens out their colour.

| File | Source |
| --- | --- |
| `smooth` | ambientCG, https://ambientcg.com/a/Plastic013A |
| `concrete` | Poly Haven, https://polyhaven.com/a/concrete_floor_worn_001 |
| `plaster` | Poly Haven, https://polyhaven.com/a/painted_plaster_wall |
| `oak` | Poly Haven, https://polyhaven.com/a/oak_veneer_01 |
| `walnut` | Poly Haven, https://polyhaven.com/a/black_walnut_veneer_01 |
| `brushed` | ambientCG, https://ambientcg.com/a/Metal009 |
| `cardboard` | ambientCG, https://ambientcg.com/a/Cardboard002 |
| `fabric` | ambientCG, https://ambientcg.com/a/Fabric030 |
| `leather` | Poly Haven, https://polyhaven.com/a/leather_white |
| `carpet` | ambientCG, https://ambientcg.com/a/Carpet012 |
| `terrazzo` | ambientCG, https://ambientcg.com/a/Terrazzo013 |
| `planks` | Poly Haven, https://polyhaven.com/a/oak_wood_planks |
| `tile` | ambientCG, https://ambientcg.com/a/Tiles074 |
| `rubber` | ambientCG, https://ambientcg.com/a/Rubber004 |
| `plywood` | Poly Haven, https://polyhaven.com/a/plywood |

## Sky: `sky/`

Made from Deep Star Maps 2020, https://svs.gsfc.nasa.gov/4851/, by NASA's Goddard Space Flight Center Scientific Visualization Studio (Ernie Wright). Star data: Hipparcos-2, Tycho-2 and Gaia DR2 (ESA/Gaia/DPAC). NASA media are generally not subject to copyright in the United States, https://www.nasa.gov/nasa-brand-center/images-and-media/. NASA does not endorse this game.
Changes: `tools/sky.py` adjusts the exposure of the Milky Way map and turns the brightest 9,000 stars into points.

- `milkyway.webp` from `milkyway_2020_4k.exr`
- `stars.bin` from `hiptyc_2020_8k.exr`

## Interface font: Fredoka

Copyright 2016 The Fredoka Project Authors, https://github.com/hafontia/Fredoka-One, SIL Open Font License 1.1, https://openfontlicense.org.

## Box physics: cannon-es

The game bundles cannon-es 0.20.0, https://github.com/pmndrs/cannon-es, MIT licence.

> Copyright (c) 2015 cannon.js Authors. Permission, conditions and disclaimer are the MIT licence text printed in full below.

## Connecting players: PeerJS

The game bundles PeerJS 1.5.5, https://github.com/peers/peerjs, MIT licence, and uses its free public introduction service.

When a direct line fails, sealed messages pass through the free public MQTT brokers of shiftr.io, EMQX or HiveMQ. The client for that is original to this project.

> Copyright (c) 2015 Michelle Bu and Eric Zhang, http://peerjs.com
>
> (The MIT License)
>
> Permission is hereby granted, free of charge, to any person obtaining
> a copy of this software and associated documentation files (the
> "Software"), to deal in the Software without restriction, including
> without limitation the rights to use, copy, modify, merge, publish,
> distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to
> the following conditions:
>
> The above copyright notice and this permission notice shall be
> included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
> EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
> MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
> NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
> LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
> OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
> WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
