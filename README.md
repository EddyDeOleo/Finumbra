# Finumbra

Finumbra is a daily spatial shadow puzzle built natively for Reddit. Every day a floating 3D voxel sculpture appears beneath a hanging lamp: it looks like a pile of blocks until you rotate it and its shadow on the wall sharpens into a hidden silhouette. Built for the Reddit Game of the Day Hackathon 2026. Home subreddit: `r/FinumbraGame`.

![Pull the lamp chain to enter the daily shadow theater](./assets/finumbra-start-screen.gif)

- Play it: [r/FinumbraGame](https://www.reddit.com/r/FinumbraGame/) (daily post, created automatically each day at 00:00 UTC)
- Test post: run `npm run dev` and open the playtest post URL it prints for `r/FinumbraGame`
- Screenshots: see the `screenshots/` folder in this repo

## How to play

1. **Rotate the sculpture.** Drag it, use the arrow buttons, or use the arrow keys. Only yaw and pitch are allowed, there is no roll. A turn is one completed drag gesture or one button press.
2. **Align the hidden silhouette.** Watch the shadow on the wall: it blurs when you are far from the answer and sharpens as you get close. A ring in the top bar fills the same way. When the shadow locks, the lamp brightens.
3. **Peek when stuck.** A Peek button unlocks after 30 to 45 seconds and shows the outline for 3 seconds. It costs one star. After a long struggle the focus range widens on its own.
4. **Say what you see.** After a solve, answer *"What do you see?"* (up to 16 letters), then see the real name and what the community guessed.
5. **Compete on The Ledger.** Every puzzle has a daily leaderboard with two boards: fastest time and fewest turns. Your ranks are shown on the end card.
6. **Keep your streak.** Solve the current UTC day's puzzle on consecutive days to grow your streak and unlock collectible workshop lamps: *Enamel*, *Opal*, *Verdigris*, *Lantern*, and *Filament*.

Every past day stays playable in the archive, and Practice mode deals a fresh random sculpture of the same silhouette without touching streaks or stats.

![Rotating the voxel sculpture to align its shadow, then guessing what the community sees](./assets/finumbra-gameplay.gif)

## Tech stack & architecture

- **Reddit Devvit Web (Interactive Posts):** an inline splash entrypoint (`splash.html`, shown in the feed) and an expanded game entrypoint (`game.html`), opened with `requestExpandedMode`. No requests ever leave the app.
- **Client:** TypeScript + Three.js + Vite. The voxel sculpture is rendered in 3D while a custom real-time voxel shadow projection renders the wall shadow to a 2D canvas every frame, with focus-based blur driven by the angular distance to the solution.
- **Server:** TypeScript + Hono on Devvit serverless (`src/server/index.ts`), with `/api/*` routes for the client and `/internal/*` routes for Devvit (menu actions, install trigger, daily-post scheduler task).
- **Devvit Redis:** plain keys for the post-to-puzzle binding, hashes for streaks, solve records, community answers and lamp collections, and sorted sets for the daily leaderboards (solve times and turn counts) plus median-time and first-solver stats.
- **Content:** deterministic daily puzzles from seeded 16x16 silhouettes (`src/shared/`), so every player worldwide gets the same sculpture each day.

Details on the puzzle generation, difficulty curve, and Redis schema are in the sections below.

![Finumbra architecture: Devvit Web client and server, voxel shadow-projection engine, and Devvit Redis](./assets/finumbra-diagram.png)

## How the daily content works

**Silhouettes.** Each puzzle is a 16 by 16 grid of `#` and `.` in `src/shared/silhouette.ts`. There are 14, two weekly cycles (animals, tools, home, nature, transport, food and a Sunday mystery that reads two ways). Every silhouette is one connected shape of 60 to 140 cells.

**Sculpture.** Each filled cell becomes a column of cubes along the z axis. Projecting the sculpture along z returns the silhouette exactly, so a solution always exists. Column depth comes from seeded smooth noise plus random jumps (`src/shared/sculpture.ts`).

**Seeds.** The day number picks the silhouette (`day mod 14`) and the cycle (`day div 14`). The cycle changes the sculpture seed, so a returning silhouette is built differently. Day 1 is 2026-12-01 UTC. The day changes at 00:00 UTC.

**Weekly difficulty** (`src/shared/difficulty.ts`):

| Days | Depth Z | Max thickness T | Focus radius R | Par |
|---|---|---|---|---|
| Mon, Tue | 2 | 1 | 48 deg | 25 s |
| Wed, Thu | 3 | 1 | 40 deg | 35 s |
| Fri, Sat | 5 | 2 | 32 deg | 45 s |
| Sun | 6 | 3 | 26 deg | 60 s |

Focus is `f = clamp(1 - d/R, 0, 1)^2`, where `d` is the angular distance to the solution. Blur is `(1 - f) * 14` px. After twice the par time, R grows by 25% of its base value every 30 seconds, up to 2x. Solved means under 5 degrees from the solution or a shadow IoU of at least 0.94. The server recomputes this lock check from the claimed final orientation.

Stars: 3 under par, 2 under twice par, 1 otherwise, minus one if you used Peek.

Each weekday also shifts the wall paper and lamp colour a little.

**Checks.** `npm run verify:puzzles` builds 30 seeds for every silhouette and fails if the solution IoU is under 0.98, the start IoU is over 0.5, a sculpture has over 400 cubes, or focus is not monotonic. `npm run simulate:play` is a rough hill-climbing bot. Real playtest times take priority over its numbers.

## Community features

- **What do you see?** After a solve you can type up to 16 letters. The most common answers for the day are listed with counts. A bundled blocklist rejects slurs. One answer per player per puzzle. You can skip, and the name is revealed after either choice.
- **The Ledger.** Daily leaderboard per puzzle: fastest solves and fewest turns, with your own ranks and an end-card podium.
- **Streaks.** Consecutive days with the current UTC day's puzzle solved, plus your best.
- **Stats.** Solved count, median time and who lit the lamp first. Empty days say so.
- **Archive.** Every past day stays playable. The list shows your result and the top name.
- **Share.** Copy puts the day, time, stars and the silhouette as a block picture on your clipboard. If the clipboard is blocked, the text appears in a selectable box.
- **Thread.** One button opens the day's comments.
- **Practice.** Again starts a random sculpture of the same silhouette. It never touches streaks or stats.

## Lamp collection

Five hanging lamps, each with its own silhouette, pool of light and hum. The equipped lamp is stored in Redis (`user:{uid}:lamp`), never in `localStorage`. Light tint touches the pool and cone only; the shadow stays plum and focus, blur and lock behaviour never change.

| Lamp | Unlock rule |
|---|---|
| Enamel | Default. Everyone starts here. |
| Opal | Light your first shadow: one ranked solve. |
| Verdigris | Reach a best streak of 3 days. |
| Lantern | Reach a best streak of 7 days. |
| Filament | Be the recorded first solver of a puzzle on that puzzle's own UTC day. |

![Browsing and equipping collectible workshop lamps](./assets/finumbra-select-lamp.gif)

Ranked means solved on the puzzle's own UTC day. Practice never counts. Unlocks are evaluated lazily from cumulative counters (`user:{uid}:stats`: `solves` for ranked solves, `firstLamps` for first-solver puzzles, incremented once per puzzle), so a player who solved before the collection existed gets credit on the next load without solving again. Streaks use the best streak ever, not the current one. Moderator dev menu items: Reset my progress clears lamps too, and Unlock all lamps grants every lamp for testing.

## Devvit features used

- Devvit Web with an inline splash entrypoint (`splash.html`) and an expanded game entrypoint (`game.html`), opened with `requestExpandedMode`.
- Hono server with `/api/*` routes for the client and `/internal/*` routes for Devvit.
- Redis for streaks, solve times, names and the post-to-puzzle binding.
- Scheduler: a daily cron task (`0 0 * * *`) creates the day's custom post.
- Menu items for moderators: Create a new post, Reset my progress (dev), and Unlock all lamps (dev).
- Trigger: `onAppInstall` creates the first post.
- `reddit.submitCustomPost` and `reddit.getCurrentUsername`.
- Client helpers `navigateTo` and `showToast`.

The client makes no requests outside the app. Fonts, sound and textures are bundled or generated in code. Nothing is stored in `localStorage`.

## Look and fonts

The look is paper shadow theatre: grain painted on a canvas, flat three-step cube shading with ink outlines, a cut-paper shadow, and sound synthesized with Web Audio. Fonts are bundled as subset woff2 files, both under the SIL Open Font License 1.1 (license texts in `src/client/fonts/`):

- Young Serif for titles.
- Azeret Mono for numbers and interface text.

## Local development & testing

Requirements: the Node version in .nvmrc (24.18.0), a Reddit account, and the Devvit CLI that ships with `npm install`.

```
npm install
npm run login
npm run dev
```

`npm run dev` starts a playtest (`devvit playtest r/FinumbraGame`, subreddit set in `devvit.json`) and prints the test post URL. Open that URL to play the test post, or visit [r/FinumbraGame](https://www.reddit.com/r/FinumbraGame/) for the live daily posts. Change the subreddit in `devvit.json` to use your own.

Other scripts:

```
npm run test:types        type check
npm run lint              eslint
npm run test:unit         unit tests
npm run verify:puzzles    check every silhouette and seed
npm run preview:silhouettes   contact sheet of all silhouettes
npm run simulate:play     rough solve-time estimate per weekday
npm run build             bundle client and server into dist/
```

`npm run deploy` type checks, lints and uploads a version. Do not run `npm run launch` for the hackathon, since the rules ask you not to publish.

## Layout

```
src/shared   rng, silhouettes, sculpture, projection, focus, difficulty, API types
src/client   splash and game pages, 3D scene, shadow canvas, audio, icons, fonts
src/server   Hono routes, Redis logic, scheduler, menu and trigger handlers
scripts      puzzle verification, silhouette preview, play simulation
docs/SRS.md  the full specification
```
