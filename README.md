# Pixel Pals

A cozy pixel-art platformer that lives behind your Claude conversation. Little clay-colored critters play catch, bump spark blocks, nap, dance, go fishing, bring coffee to a friend who's coding, ride seesaws and high-five. The sky follows **your** local time, weather and season.

![Pixel Pals on a spring day](docs/day.png)

| Rainy autumn | Christmas night |
| --- | --- |
| ![Rain](docs/rain.png) | ![Christmas](docs/night.png) |
| **Snowy winter** | **Halloween dusk** |
| ![Winter](docs/winter.png) | ![Halloween](docs/halloween.png) |

## What it does

- **Live sky.** The sun and moon move across the sky using your real sunrise and sunset times. Dawn is pink, the day is blue, sunset is golden and night is starry.
- **Your weather.** The scene checks the current weather about every 25 minutes. You'll see clear skies, clouds, fog, drizzle, rain (critters bring umbrellas and splash in puddles), storms, snow and wind. On hot sunny days there's a beach scene.
- **Seasons.** It knows which hemisphere you're in.
  - **Spring:** green hills dotted with flowers, blossom trees, petals and butterflies. Critters fly kites and tend gardens.
  - **Summer:** light green hills, beach days and water-drop fights.
  - **Autumn:** golden hills, yellow and orange trees dropping leaves, leaves in the wind, and jumping into leaf piles.
  - **Winter:** pastel yellow hills capped with snow, snowflakes in the air, snowmen, snowball fights, sledding and ice skating.
- **Festivals.** Critters dress up and celebrate from a week before to a week after each event: New Year's, Lunar New Year, Valentine's Day, Easter, Halloween, Thanksgiving and Christmas. When two events are close together, the first ends the day after its date and the next starts the day after that (Christmas runs to 26 December, then New Year's runs from 27 December to 8 January). Expect Santa hats and a twinkling tree, gift swaps, fireworks and confetti, lanterns and a dragon dance, hearts, egg hunts with bunny ears, pumpkins, ghosts, witches and bats, and a Thanksgiving feast.
- **Always a little different.** Every 10 minutes it rolls a new cast, new outfits and new scenery: two or three ranges of rolling hills, peaks, mesas, dunes or cliffs, with trees, rocks and flowers in new places.
- **Usage health bars.** Your Claude usage limits stand on a little pixel billboard at the bottom right of the scene, with a pal peeking over the top. The 5-hour limit is a row of red hearts and the weekly (all models) limit a row of orange hearts, with the percent used beside each. Each heart is 10% of the limit left, so 10 hearts means nothing used yet, and any health left keeps at least one heart. The last two hearts pulse gently. The sign updates live without restarting the scene. It appears only on a Claude subscription, once Claude has reported your limits, which happens after your first message. In the terminal the bars sit beside the prompt; in the mobile apps they sit just above the message box.
- **A warm theme.** The app's colors become cream and clay in light mode and plum in dark mode. The chat panels are lightly frosted so text stays readable.

The scene shows in the **Claude desktop app and mobile apps**. Terminals don't draw backdrops.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install pixel-pals --marketplace Du-Dutchi/pixel-pals
```

Answer `y` to add the marketplace, then choose a scope (user scope loads it in every session).

From a shell:

```bash
claude plugin install pixel-pals --marketplace Du-Dutchi/pixel-pals
```

In the desktop app, where `/plugin` isn't available: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `Du-Dutchi/pixel-pals`, then **Add plugin**.

## Set your location

Pixel Pals starts out in Sydney, Australia. Tell it where you are:

```
/pals-location London
```

This looks up the city and sets the time zone, the weather location and the hemisphere for seasons in one go. Try `City, Country` if the first match is wrong (for example `/pals-location Paris, Texas`). Your choice is remembered across sessions.

## Commands

| Command | What it does |
| --- | --- |
| `/pals-location` | Shows the place it follows and the local time there |
| `/pals-location <city>` | Follows a new place |
| `/pals-weather` | Shows the weather it's drawing (temperature, cloud, wind, sunrise and sunset) |
| `/pals-weather <kind>` | Previews a weather: `clear`, `partly`, `cloudy`, `fog`, `drizzle`, `rain`, `storm` or `snow` |
| `/pals-weather live` | Goes back to the real weather |
| `/pals-festival` | Shows the festival on now, or the next one and its dates |
| `/pals-festival <name>` | Previews one: `newyear`, `lunar`, `valentine`, `easter`, `halloween`, `thanksgiving` or `christmas`. `none` turns festivals off, `auto` follows the calendar again |
| `/pals-season <season>` | Previews `spring`, `summer`, `autumn` or `winter`. `auto` follows the calendar again |
| `/pals-shuffle` | Rolls a fresh cast and landscape right now |

## Weather data and privacy

Weather and place lookups come from [Open-Meteo](https://open-meteo.com/), which is free and needs no account or key. The mod sends only the coordinates of the place you chose (or the city name, when you run `/pals-location`). It sends nothing else about you or your conversations.

If you use Claude Code in a cloud environment with limited network access, allow these two hosts in the environment's network settings:

- `api.open-meteo.com`
- `geocoding-api.open-meteo.com`

Without them the scene still runs, following the clock with partly cloudy skies.

## How it's built

It's a Claude Code mod (a hooks module):

- `hooks/register.tsx` sets the theme, registers the commands, fetches the weather and redraws the backdrop on a timer.
- `hooks/festive.ts` works out the festival dates, including Easter and Lunar New Year, which move each year.
- `hooks/scene.ts` generates the SVG scene from the hour, weather, season and a random seed. All the art is plain pixel paths with CSS animation, and no images.
- `hooks/make-colors.js` builds the app color palette.
- `hooks/billboard.ts` draws the usage billboard.
- `tests/hud.test.tsx` checks the health bars on each surface (`claude plugin test .`).

The animations are slow and gentle and avoid flashing. If you've asked your system for reduced motion, the scene holds still.

## License

[MIT](LICENSE)
