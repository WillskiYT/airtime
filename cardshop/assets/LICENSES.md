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

## Connecting players: PeerJS

The game bundles PeerJS 1.5.5, https://github.com/peers/peerjs, MIT licence, and uses its free public introduction service.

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
