# Street-level comparisons

Reference photographs on Mapillary, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Visual references only. The game uses its existing geometry, materials, road data and plant models. No image files or detections are shipped.

| View | Photograph | What to check |
|---|---|---|
| Maqueda north | [mrey, 3 September 2021](https://www.mapillary.com/app/?pKey=580597646443503) | Balconies above terrace, striped walking corridor |
| Maqueda south | [mrey, 27 August 2021](https://www.mapillary.com/app/?pKey=835577393764395) | Canvas awning, upper shutters, planters |
| Foro Italico | [p8fy9y9fs, 30 May 2021](https://www.mapillary.com/app/?pKey=2027804810691660) | Keep the planted median visible, no inferred parking along it |
| Mondello, Scalea | [chrisbeddow, 5 October 2019](https://www.mapillary.com/app/?pKey=512560016448034) | Double centre marking and vegetation inside garden walls |

Street furniture and tree species are estimates. The Maqueda mesh uses the full outline of three buildings to keep their street fronts continuous, losing the individual roof steps. Review the roofline from above before applying this elsewhere.

## Repeat the local driving test

Use the same browser, CPU setting and viewport for both runs. These three locations are opt-in and leave the default tour unchanged.

```sh
tools/release/withbrowser.sh node tools/perf/benchrun.mjs --q 'bs=maqueda,foro,scalea&bd=maqueda,foro,scalea&benchaa=0&bv=sh0&p2p=off' --out data/fidelity --cpu 3 --tag streets
```

For a physical phone, open the game with the query string `?bench=new&bs=maqueda,foro,scalea&bd=maqueda,foro,scalea&benchaa=0&bv=sh0&p2p=off`. Check the drive endpoints, p95 frame intervals and long frames. A capped FPS reading alone can hide changes in workload.

## Second street pass

All comparisons use 2.6 (6eae99ea) with the same benchmark routes as the baseline. The additional viewpoints are visual checks. The imagery stays outside the game. Mapillary photos are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| Street | Photo credit | Reference details |
|---|---|---|
| Via della Libertà | [aborruso, 2 June 2014](https://www.mapillary.com/app/?pKey=3929084907126547) and [second view](https://www.mapillary.com/app/?pKey=277342247450596) | Central carriageway, clipped hedges, iron lamp posts, white and yellow markings. Paint matches that survey year. Current layout unconfirmed. |
| Via Roma | [mrey, 3 September 2021](https://www.mapillary.com/app/?pKey=2098460533640389) | Shop window and shutters across the short chords of the curved corner, clear space before the crossing. |
| Via Roma, pavement | [mrey, 3 September 2021](https://www.mapillary.com/app/?pKey=1020085515473390) | Short trees and a litter basket. The opposite pavement has room for the basket. Pavement width and foreground shops still differ. |
| Corso Vittorio Emanuele | [mrey, 3 September 2021](https://www.mapillary.com/app/?pKey=1022715601812472) | Pale masonry, iron balconies, café seating and menu board. |

Run both builds with the same three opt-in routes. For the local camera comparison, set game time to 11, keep parked cars, disable pedestrians, and use 1.65 m eye height and 90° horizontal field of view. Coordinates below are game camera positions and look targets in local metres.

| Street | Camera X, Z | Look towards X, Z |
|---|---|---|
| Libertà | -734.2, -1462.4 | -710, -1418.7 |
| Roma corner | 266.95, 85 | 279, 133.52 |
| Roma pavement | 212.45, -53 | 231.18, -6.64 |
| Cassaro | 134.97, -59.77 | 179.17, -83.17 |

```sh
tools/release/withbrowser.sh node tools/perf/benchrun.mjs --q 'bs=cassaro,roma,liberta&bd=cassaro,roma,liberta&benchaa=0&bv=sh0&p2p=off' --out data/fidelity --cpu 3 --tag avenues
```
