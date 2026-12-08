# Copy audit (Group G)

Every user-facing string in the client on the current tree, grouped by
screen, with file path and exact text. Wording is unchanged. Dynamic parts
are shown as `{…}`. `[aria]` marks strings exposed only to assistive tech.

## Splash (`src/client/splash.html`, `src/client/splash.ts`)

| File | Exact text |
| --- | --- |
| `src/client/splash.html` | `Finumbra` (document title) |
| `src/client/splash.html` | `Today` (stamp default) |
| `src/client/splash.html` | `Finumbra` (h1) |
| `src/client/splash.html` | `Lamp's on. Something is casting that shadow.` |
| `src/client/splash.html` | `Play` |
| `src/client/splash.html` | `Next shadow in` |
| `src/client/splash.html` | `Today's shadow fades in` |
| `src/client/splash.html` | `UTC` (×2, countdown badges) |
| `src/client/splash.html` | `--:--:--` (×2, countdown defaults) |
| `src/client/splash.html` | `Your result` |
| `src/client/splash.html` | `Lamps` |
| `src/client/splash.html` | [aria] `Today's puzzle` (stamp label) |
| `src/client/splash.html` | [aria] `Time until the next shadow, at 00:00 UTC` |
| `src/client/splash.html` | [aria] `Time left in today's puzzle day, which ends at 00:00 UTC` |
| `src/client/splash.html` | [aria] `Open the game: result, replay and past days` |
| `src/client/splash.html` | [aria] `Open the lamp collection` |
| `src/client/splash.html` | [aria] `Pull the lamp cord to play` |
| `src/client/splash.html` | [aria] `Today's sculpture, turning slowly` |
| `src/client/splash.html` | [aria] `Today's shadow, out of focus` |
| `src/client/splash.ts` | `Day {n} · {theme}` (stamp) |
| `src/client/splash.ts` | `Streak {n}` |

## Game HUD (`src/client/game.html`, `src/client/game.ts`)

| File | Exact text |
| --- | --- |
| `src/client/game.html` | `Finumbra` (document title) |
| `src/client/game.html` | `Day --` (default) |
| `src/client/game.html` | `Loading` (default) |
| `src/client/game.html` | `Peek` |
| `src/client/game.html` | `Drag the sculpture, or use the arrows.` (hint line) |
| `src/client/game.html` | `0.0s` (timer default) |
| `src/client/game.html` | `0 turns` (turns default) |
| `src/client/game.html` | [aria] `Sound on` / `Sound off` (mute toggle) |
| `src/client/game.html` | [aria] `Open the lamp collection` |
| `src/client/game.html` | [aria] `Shadow focus` (viewfinder) |
| `src/client/game.html` | [aria] `The shadow on the wall` |
| `src/client/game.html` | [aria] `The sculpture. Drag to turn it.` |
| `src/client/game.html` | [aria] `Turn in 15 degree steps` (step group) |
| `src/client/game.html` | [aria] `Turn left 15 degrees` |
| `src/client/game.html` | [aria] `Tilt up 15 degrees` |
| `src/client/game.html` | [aria] `Tilt down 15 degrees` |
| `src/client/game.html` | [aria] `Turn right 15 degrees` |
| `src/client/game.ts` | `Day {n}` |
| `src/client/game.ts` | `{theme} · {label}` (e.g. `Home · Steady`) |
| `src/client/game.ts` | `{s}s` (timer, e.g. `9.4s`) |
| `src/client/game.ts` | `{n} turns` (counter) |
| `src/client/game.ts` | `Shadow found` (title-card kicker) |
| `src/client/game.ts` | `No. {n} · {theme}` (title card, ranked) |
| `src/client/game.ts` | `Practice · {theme}` (title card, practice) |
| `src/client/game.html` | `No. --` (title-card default) |

## End card (`src/client/game.html`, `src/client/game.ts`)

| File | Exact text |
| --- | --- |
| `src/client/game.html` | `Shadow found` (kicker) |
| `src/client/game.html` | `--` (time, meta, name defaults) |
| `src/client/game.html` | `What do you see?` |
| `src/client/game.html` | `A word or two` (name placeholder) |
| `src/client/game.html` | `Say it` |
| `src/client/game.html` | `Skip` |
| `src/client/game.html` | `Copy` |
| `src/client/game.html` | `Thread` |
| `src/client/game.html` | `Again` |
| `src/client/game.html` | `Days` |
| `src/client/game.html` | `Board` |
| `src/client/game.html` | `Equip` (unlock button) |
| `src/client/game.html` | `Lit` (unlock badge) |
| `src/client/game.html` | [aria] `The hidden silhouette` (end art) |
| `src/client/game.html` | [aria] `Stars` (default; replaced per result) |
| `src/client/game.html` | [aria] `Result text` (share fallback) |
| `src/client/game.html` | [aria] `Fastest solvers` (podium) |
| `src/client/game.ts` | [aria] `{n} of 3 stars` |
| `src/client/game.ts` | `{s}s · {n} turn` / `{s}s · {n} turns` |
| `src/client/game.ts` | `Practice. Streak untouched.` |
| `src/client/game.ts` | `Peeked · Streak {n}` / `No peek · Streak {n}` |
| `src/client/game.ts` | `Practice round. Nothing is recorded.` |
| `src/client/game.ts` | `No one else has lit this lamp yet.` (stats, none solved) |
| `src/client/game.ts` | `{n} solved.` + ` Median {s}s.` + ` First lamp: {name}.` + ` Nobody has said what they see.` (each part conditional) |
| `src/client/game.ts` | `Your best today: {s}s · {n} turn(s)` |
| `src/client/game.ts` | `Next shadow in {h:mm:ss}. Tomorrow: {theme}.` |
| `src/client/game.ts` | `New lamp: {name}` / `New lamps: {a}, {b}` |
| `src/client/game.ts` | `{name} is burning.` |
| `src/client/game.ts` | [aria] `Equip {name}` / `{name} is lit` |
| `src/client/game.ts` | `You: #{rank} of {total}` |
| `src/client/game.ts` | `You: unranked. Solved after its day.` |
| `src/client/game.ts` | `Nobody has lit this lamp yet.` (podium, none solved) |
| `src/client/game.ts` | `-` (empty podium plate) |
| `src/client/game.ts` | `u/{name}` / `anonymous` (board names) |
| `src/client/game.ts` | `Be the first to say it.` (empty slips) |
| `src/client/game.ts` | `+{n} more` (slips overflow) |
| `src/client/game.ts` | `Finumbra Day {n} · {s}s · {★★★☆☆}` / `Finumbra Practice · {s}s · {★★★☆☆}` (share header) |
| `src/client/game.ts` | silhouette blocks `█`/`░` (share body) |

## Ledger (`src/client/game.html`, `src/client/game.ts`)

| File | Exact text |
| --- | --- |
| `src/client/game.html` | `The ledger` |
| `src/client/game.html` | `Fastest` |
| `src/client/game.html` | `Fewest turns` |
| `src/client/game.html` | [aria] `Close` (×2, ledger + archive) |
| `src/client/game.html` | [aria] `Board` (tab list) |
| `src/client/game.ts` | `Opening the ledger.` |
| `src/client/game.ts` | `Nobody has lit this lamp yet.` |
| `src/client/game.ts` | `One lamp lit. The ledger has room.` |
| `src/client/game.ts` | `You: unranked. Solved after its day.` |
| `src/client/game.ts` | `You: #{a} fastest, #{b} fewest turns.` |
| `src/client/game.ts` | `{n} turn` / `{n} turns` (values + details) |
| `src/client/game.ts` | [aria] `Used Peek` |
| `src/client/game.ts` | [aria] `{n} of 3 stars` |

## Past days (`src/client/game.html`, `src/client/game.ts`)

| File | Exact text |
| --- | --- |
| `src/client/game.html` | `Past days` |
| `src/client/game.ts` | `Fetching the back catalogue.` |
| `src/client/game.ts` | `The archive is dark. Try again later.` |
| `src/client/game.ts` | `Day {n} · {theme} · {s}s` + ` · "{top}"` |
| `src/client/game.ts` | `Day {n} · {theme} · Unsolved` + ` · "{top}"` |
| `src/client/game.ts` | `Unsolved` |
| `src/client/game.ts` | `View` / `Play` |

## Lamps (`src/client/picker.ts`, `src/shared/lamps.ts`)

| File | Exact text |
| --- | --- |
| `src/client/picker.ts` | `Lamps` |
| `src/client/picker.ts` | `Earn them by playing.` |
| `src/client/picker.ts` | `Burning now.` |
| `src/client/picker.ts` | `On the shelf.` |
| `src/client/picker.ts` | `Lit` |
| `src/client/picker.ts` | `Equip` / `Lighting.` |
| `src/client/picker.ts` | `Locked` |
| `src/client/picker.ts` | `{n} of {m} shadow(s)` / `{n} of {m} day(s)` (progress) |
| `src/client/picker.ts` | `Checking the shelf.` |
| `src/client/picker.ts` | `That lamp is not yours.` |
| `src/client/picker.ts` | `The shelf is dark. Try again.` |
| `src/client/picker.ts` | `The shelf is dark. Close and try again.` |
| `src/client/picker.ts` | [aria] `Close lamp collection` |
| `src/client/picker.ts` | [aria] `Equip {name}` / `{name} is lit` |
| `src/shared/lamps.ts` | `Enamel`, `Opal`, `Verdigris`, `Lantern`, `Filament` |
| `src/shared/lamps.ts` | `Default.` |
| `src/shared/lamps.ts` | `Light your first shadow.` |
| `src/shared/lamps.ts` | `Reach a 3-day streak.` |
| `src/shared/lamps.ts` | `Reach a 7-day streak.` |
| `src/shared/lamps.ts` | `Be the first to light any day.` |

## Toasts (`src/client/game.ts`, in-app card toast)

| File | Exact text |
| --- | --- |
| `src/client/game.ts` | `Copied.` |
| `src/client/game.ts` | `Copy failed. Use the text above.` |
| `src/client/game.ts` | `Result copied. Paste it in the comments.` |

## Host toasts (`showToast`, `src/client/game.ts` + server)

| File | Exact text |
| --- | --- |
| `src/client/game.ts` | `Letters and spaces only. Sixteen at most.` |
| `src/client/game.ts` | `That name did not stick.` (fallback) |
| `src/client/game.ts` | `No signal. Try again.` |
| `src/client/game.ts` | `That lamp is not yours.` |
| `src/client/game.ts` | `The shelf is dark.` |
| `src/server/routes/api.ts` | `Name must be 1-16 letters and spaces only` (surfaced) |
| `src/server/routes/api.ts` | `That name is not allowed` (surfaced) |
| `src/server/routes/api.ts` | `You already named this shadow` (surfaced) |
| `src/server/routes/api.ts` | `Failed to save name` (surfaced on 500) |
| `src/server/routes/menu.ts` | `Failed to create post` (moderator) |
| `src/server/routes/menu.ts` | `Progress reset.` (moderator) |
| `src/server/routes/menu.ts` | `Failed to reset progress` (moderator) |
| `src/server/routes/menu.ts` | `All lamps unlocked.` (moderator) |
| `src/server/routes/menu.ts` | `Failed.` (moderator) |

Note: `/api/solve` rejections (`Solve rejected: …`) and the other 500
messages are never surfaced; the client falls back to a local end card.

## Errors and loading (`src/client/game.html`, `src/client/game.ts`)

| File | Exact text |
| --- | --- |
| `src/client/game.html` | `Lighting the lamp.` (default) |
| `src/client/game.html` | `Try again` |
| `src/client/game.ts` | `Lighting the lamp.` |
| `src/client/game.ts` | `The lamp went out.` |
| `src/client/game.ts` | `No signal from the theater. Check your connection.` |
| `src/client/game.ts` | `No WebGL, no shadow.` |
| `src/client/game.ts` | `This browser cannot light the scene.` |

## Empty states (pointers; full rows above)

- `Nobody has lit this lamp yet.` — end card podium, ledger note
  (`src/client/game.ts`)
- `No one else has lit this lamp yet.` — end card stats
  (`src/client/game.ts`)
- `One lamp lit. The ledger has room.` — ledger note (`src/client/game.ts`)
- `Be the first to say it.` — wall slips (`src/client/game.ts`)

## Data vocabulary (shown, not sentences)

- Silhouettes (`src/shared/silhouette.ts`): Cat, Wrench, Teapot,
  Pine Tree, Sailboat, Apple, Duck or Rabbit, Fish, Hammer, Table Lamp,
  Mushroom, Rocket, Ice Cream, Vase or Faces
- Themes: Animals, Tools, Home, Nature, Transport, Food, Mystery
- Difficulty (`src/shared/difficulty.ts`): Gentle, Steady, Tricky, Mystery

## G2 verdict

Not moved. About two fifths of the strings live as static markup in
`game.html`/`splash.html`, deliberately: the splash paints its title,
buttons and countdown shells before any module loads (Group D5), and the
game shell must render without JS for the loading and no-WebGL states.
Moving them into `src/client/copy.ts` would blank the first paint and
change behaviour, which fails the G2 condition. Dynamic strings stay next
to the logic that formats them for the same reason (no behaviour change
within the budget).

## G3 candidates for rewrite (most generic first)

1. `Lamp's on. Something is casting that shadow.` — arch horror-host
   voice that matches nothing else on the page.
2. `Practice round. Nothing is recorded.` — flat disclaimer; the end card
   already says `Practice. Streak untouched.`
3. `Nobody has lit this lamp yet.` / `No one else has lit this lamp yet.`
   / `One lamp lit. The ledger has room.` / `Light your first shadow.` /
   `Be the first to light any day.` — the lamp-lighting metaphor appears
   five times across stats, podium, ledger and unlocks.
4. `The shelf is dark.` / `The shelf is dark. Try again.` /
   `The shelf is dark. Close and try again.` — three variants of one
   murmur; pick one shape.
5. `Opening the ledger.` / `Fetching the back catalogue.` — loading
   filler in two different registers.
6. `Be the first to say it.` — stock empty-state CTA.
7. `That name did not stick.` — cute where the neighbours are dry.
8. `No signal. Try again.` / `No signal from the theater. Check your
   connection.` — two outages, two voices.
9. `The lamp went out.` / `Lighting the lamp.` — fine alone, but they
   rhyme with every other lamp line above.
10. `Earn them by playing.` — filler under a self-evident list.
11. `What do you see?` — serviceable; only listed because the reveal
    moment deserves the best line in the file.
12. `Your best today: {s}s · {n} turn(s)` — data-forward, keep as is;
    listed only to mark it reviewed, not a candidate.
