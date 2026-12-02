Finumbra: Software Requirements Specification (SRS)
Version 2.0 · December 1, 2026 · Reddit Game of the Day Hackathon 2026
Deadline: Tuesday, December 8, 6:00 pm PT (10:00 pm in Santo Domingo). Feature freeze: December 7 at noon.
What changed in v2.0: the document is in English; silhouettes are written as text grids and reviewed on a contact sheet instead of being drawn by hand (section 7); a Design QA gate was added (section 2.1); and the plan says who does what (section 11).
Honest note: judging is subjective and nobody can guarantee first place. This SRS targets what you control: meeting all four criteria, avoiding the disqualifying patterns, and a cold-start test that cannot fail. Items marked [VERIFY] are Devvit details I have not confirmed; check them in the template or the docs before relying on them.
1. Vision
Pitch. Every day a sculpture of cubes appears that looks like a pile of meaningless blocks. Rotate it until its shadow on the wall comes into focus and reveals an object. Then tell the community what you see.
Design principles
• Playable in 5 seconds: no rules screen, only one contextual hint.
• One game screen that fits the viewport, with no scrolling.
• One end state with one next step: comment.
• Zero fake data: community numbers are real, and empty states are designed.
• A visual identity that is unmistakably its own.
Out of scope: real-time multiplayer, monetization, custom accounts, external assets, and npm run launch (the rules ask you not to publish).
2. Visual identity (anti-slop)
Concept: paper shadow theater. A warm paper wall, a hanging lamp, a sculpture of matte cubes with ink outlines, and a cut-paper black shadow that sharpens as you approach the solution. Everything is procedural (code, canvas, synthesized audio), so there are no stock assets and nothing to draw by hand.
• Palette (proposal): paper #F1E7D3, ink #1C1A17, lamp amber #F2B441, shadow plum #2B2030, vermilion accent #D8472A. One tone shift per weekday. No trendy gradients.
• Typography: one serif with character for titles and one mono for numbers, both OFL-licensed, converted to woff2 and bundled in the app, because the client cannot request anything from external domains. Avoid the fonts you see in every template. Verify each license before bundling.
• Shapes: at most two corner radii, 2 px strokes, and custom inline SVG icons. No icon libraries and no emoji as UI.
• Texture: paper grain generated on a canvas, not images.
• Rendering: flat three-step shading on the cubes, ink outlines on every edge, a pool of lamp light on the wall, and a slightly offset shadow with a soft cut-paper edge.
• Motion: one easing curve and three durations. Inertia while rotating, a thunk on lock, and a lamp that breathes. Nothing else loops.
• Sound: synthesized with Web Audio (soft lamp hum, thunk, chime on solve). It starts after the first user gesture and there is a visible mute button.
• Copy voice: dry and theatrical, short sentences. Example: Lamp's on. Something is casting that shadow. No exclamation marks and no Welcome to.
• Banned: default Tailwind or shadcn buttons and cards, purple-blue gradients, generic blurry drop shadows, library icons, and any text that was not read and edited by you.
All in-game text, the README and the Devpost description are in English, as the rules require.
2.1 Design QA gate
Nothing ships until it passes all seven checks.
1.  Squint test: at 25% zoom the screen has one clear focal point, the sculpture and its shadow.
2.  Default test: no button, card, toggle or input looks like an untouched component library.
3.  Viewport test: 360×640 and 1280×720 with no scrolling and no clipping.
4.  Copy test: every string was read aloud. No filler like Welcome, Get ready or Awesome.
5.  Motion test: every animation gives feedback or guidance. If it only decorates, cut it.
6.  Screenshot test: the splash and the end card each work as a standalone screenshot.
7.  Console test: no errors, no layout shift on load, no missing font fallback.
3. Player flow
1.  Feed: the post shows an inline splash with the name, day number, theme, an image of the sculpture and a Play button.
2.  Play opens expanded mode with the scene already moving: the sculpture turns by itself for a few seconds to invite a touch.
3.  The player drags. The wall shadow starts blurry and sharpens as they approach. One hint appears once: Turn it until the shadow sharpens.
4.  On lock: the sculpture settles, the lamp brightens, the shadow is revealed and the object's name appears.
5.  One end card: time, turns, streak, a field for what you see, the community's names, and a button to the comments.
4. Functional requirements
Priority: M = must, S = should, C = could if time remains.
• FR-01 Inline splash (M). Title, day number, theme and a Play button. Loads in under 1 s with no scrolling.
• FR-02 3D scene (M). InstancedMesh sculpture, three-step lighting with ink outlines, a lamp and a wall. At most 400 cubes and 60 fps on a mid-range phone.
• FR-03 Controls (M). Pointer Events drag, turntable yaw and pitch (no roll), inertia, pitch clamped to ±80°. 15° rotate buttons and arrow keys as an alternative. touch-action: none on the canvas so it does not fight the feed scroll [VERIFY in the mobile webview].
• FR-04 Focus (M). The shadow is drawn on a 2D canvas and blurred according to closeness to the solution (section 5.4). The gradient is monotonic, so it never feels random.
• FR-05 Peek (S). After 45 s a button shows the silhouette outline for 3 s. Using it is reflected in the result and never blocks the player.
• FR-06 Lock (M). Solved when the remaining angle is under 5° or the shadow's IoU with the silhouette is at least 0.94. Settle animation, thunk, vibration if available, and the name reveal.
• FR-07 End card (M). One screen with time, turns, Peek usage, streak, the what-do-you-see field, community names and a Comments button. No second screen.
• FR-08 What do you see (S). Text of at most 16 characters, letters and spaces only, one entry per player and puzzle, with a blocklist bundled in the code. Stored in Redis, showing the most common names with counts. If moderation worries you, drop free text and keep only FR-14.
• FR-09 Streak (M). Consecutive days, stored in Redis per user, plus best streak. Only solving the current day's puzzle (UTC) counts.
• FR-10 Daily posts (M). A scheduled task creates one custom post per day, a moderator menu item creates one manually, and the first post is created on install. The puzzle is bound to the post, not the date, so every post stays playable [VERIFY exact names in devvit.json].
• FR-11 Archive (M). A list of past days with solved or unsolved state, all playable. Essential because judges test days later and must see several puzzles.
• FR-12 Onboarding (M). No rules screen. One hint line and the initial auto-rotation.
• FR-13 Real stats (S). Solved today, median time and who lit the lamp first. With no data, show a designed empty state, never invented numbers.
• FR-14 Share (M). A button that copies a short result text to paste in a comment. If the clipboard fails in the webview, show selectable text.
• FR-15 Streak flair (C). Set flair from the server. Requires flairs enabled in the subreddit and the right permissions [VERIFY].
• FR-16 Comment from the app (C). Post the result as a comment through the Reddit API on behalf of the user. May need special permissions [VERIFY]. The fallback is FR-14.
• FR-17 Error states (M). Loading, network error with retry, and a clear message if WebGL is unavailable.
5. Algorithms
They live in src/shared so they can be tested in Node without opening Reddit.
5.1 Silhouette. A 16 by 16 grid written as strings of # and dot. Each silhouette has an id, a name, a theme and a base difficulty. It must be a single connected shape of 60 to 140 cells.
5.2 Sculpture. For each filled cell (x, y) define a column of cubes from z0 to z0 + t - 1, with t between 1 and T. z0 comes from seeded smooth noise plus random jumps in about a quarter of the columns. Projecting along z returns exactly the silhouette, so a solution exists by construction. The seed is a hash of the puzzle id fed to a mulberry32-style PRNG.
5.3 Initial orientation. The solution is yaw 0 and pitch 0. The start is offset by 70° to 150° of yaw with a random sign and 20° to 45° of pitch. Requirement: initial IoU below 0.5.
5.4 Focus. d is the angular distance to the solution. f = clamp(1 - d / R, 0, 1) squared. Blur in px = (1 - f) × 14. R shrinks with difficulty. A focus ring accompanies the blur as a second indicator.
5.5 Weekly difficulty (a table in difficulty.ts, tunable in playtest):
• Monday and Tuesday: depth Z = 2, T = 1, R = 100°, Peek at 30 s.
• Wednesday and Thursday: Z = 3, T = 1.
• Friday and Saturday: Z = 5, T = 2.
• Sunday: Z = 6, T = 3, R = 70° and an ambiguous silhouette.
5.6 Daily selection. The index is days since the launch date modulo the number of silhouettes, with no repeats until the cycle is exhausted. The sculpture seed changes every cycle, so the same silhouette never plays the same way twice.
5.7 Automated verification. The script npm run verify:puzzles checks, for every silhouette and 30 seeds: IoU at the solution of at least 0.98, initial IoU of at most 0.5, no more than 400 cubes, and monotonic focus. If anything fails, the build fails.
6. Data and API
Redis (example keys; confirm the available types):
• user:{uid}:streak: hash with count, best and lastDay.
• puz:{id}:solves: zset with uid and time.
• puz:{id}:u:{uid}: hash with time, turns, peeks and name.
• puz:{id}:names: hash with name and count.
• post:{postId}:puz: the puzzle id for that post.
Client endpoints, all under /api/: init, start, solve, name and archive. Time is measured on the server between start and solve, and solves under 3 s are rejected. Internal endpoints: the scheduler task, the moderator menu item and the install trigger.
localStorage is not used for anything persistent, because it is cleared on every app update.
7. Daily content
Minimum at launch: 14 silhouettes (two weekly cycles). Goal: 21. Suggested themes: Monday animals, Tuesday tools, Wednesday home, Thursday nature, Friday transport, Saturday food, Sunday mystery with silhouettes that read two ways (duck or rabbit style).
Fastest path, no drawing. Claude writes the 16×16 grids as strings: 7 on day 1 and 7 on day 3. A script, npm run preview:silhouettes, renders them all to one contact sheet image, and you review it. Keep a silhouette only if someone who does not know the theme recognizes it in two seconds. Expect to discard about 2 in 10 and rewrite them.
Rules. Every silhouette must pass verify:puzzles and your contact-sheet review. Do not copy third-party icons without a verified open license. If a grid for a given object comes out poor, the fallback is converting an openly licensed glyph (CC0 or similar, license checked) with a small png-to-silhouette script; this is low priority.
Why this is safe against the AI-slop criterion. That criterion is about how the app looks and feels when a judge opens it. Silhouettes are plain shapes; the identity comes from the rendering system in section 2 and from your taste decisions, not from the grids.
If time runs short. Launch with 7 silhouettes and a seven-day cycle. The archive and the seed rotation cover the days judges actually test.
The engine is a data list: adding a day means adding a 16-line silhouette. To be honest, 30 distinct days need 30 silhouettes; seed rotation prevents an identical puzzle but not a repeated shape.
8. Community (Reddit-y)
• Each daily post is that day's thread: the end card leads to the comments with the result text ready to paste.
• Spoiler convention: ask for it in a pinned post in the subreddit.
• Ambiguous silhouettes create real debates, and the names board shows what the community saw.
• Streaks and who lit the lamp first: recognition without an aggressive leaderboard.
• The archive keeps the top name for each day: a collective memory that grows.
• Honest seeding: before December 9, invite 5 to 10 real people to play several archive days so judges see real data. Keep the subreddit under 200 members.
9. Non-functional requirements
• Performance: 60 fps target and 30 minimum. Pixel ratio capped at 2. Bundle under 1.5 MB compressed, fonts included.
• Test viewports: 360×640, 390×844, 768×1024 and 1280×720.
• Accessibility: minimum 4.5:1 contrast, never rely on color or blur alone, an alternative to dragging, respect prefers-reduced-motion, and touch targets of at least 44 px.
• Compliance: read the Devvit Rules and check the app against them (user text, external requests, personal data) before submitting.
• Network: the client makes no requests to external domains.
• Time: the day changes at UTC and the splash says so.
10. Rubric traceability
• Delightful UX: FR-03, FR-04, FR-06, sound and inertia. Test: someone who has never seen it solves day 1 in under 90 s with no instructions.
• Polish: visual identity, the Design QA gate, FR-17, verify:puzzles, README and the viewport tests. Test: nothing is clipped, the console is clean and no screen lacks an empty state.
• Reddit-y: FR-07, FR-08, FR-09, FR-11, FR-14 and the daily thread. Test: a judge understands in 30 s why this lives in a post and not on a website.
• Daily Content: sections 5 and 7, FR-10 and FR-11. Test: three different archive days feel different in theme, difficulty and silhouette.
11. Seven-day plan
Who does what. Claude writes the code files, the silhouettes, the copy, the README, the Devpost text and the video script. You run the commands, test on a real phone, make the taste calls (palette, fonts, which silhouettes survive), recruit playtesters, record the video and submit.
• Day 1 (Dec 1): review the template. Write shared: rng, silhouette, sculpture, projection and focus. verify:puzzles and preview:silhouettes scripts. First 7 silhouettes.
• Day 2 (Dec 2): Three.js scene, touch controls, shadow canvas, focus and lock. Goal: one puzzle playable end to end. Test on a real phone.
• Day 3 (Dec 3): server and Redis (init, start, solve, streak), scheduler and posts. Next 7 silhouettes and the contact-sheet review.
• Day 4 (Dec 4): full visual identity: fonts, palette, icons, sound, splash and end card. Run the Design QA gate for the first time.
• Day 5 (Dec 5): community (what do you see, stats, archive, share) and onboarding.
• Day 6 (Dec 6): playtest with 5 to 10 people in r/FinumbraGame and on real phones. Tune difficulty and fix bugs. README. Second Design QA pass.
• Day 7 (Dec 7): feature freeze at noon, bugs only. Record the video of under 1 minute, write the Devpost description and create the final demo post.
• Day 8 (Dec 8): buffer. Submit before 3:00 pm PT in case Devpost misbehaves.
If you fall behind, cut in this order: FR-15, FR-16, FR-08, then FR-05, then drop to 7 silhouettes. Never cut FR-11, FR-17 or the visual polish.
12. Submission checklist
• App at developers.reddit.com/apps/finumbra, not published.
• A public demo post in r/FinumbraGame that opens with no special steps.
• A detailed README.md in the root: how to play and how the daily content works.
• A Devpost description in English: what it is, what makes it different and how it uses Reddit (comments, streaks, archive).
• A video of under 1 minute on YouTube or Vimeo (optional but recommended), with the wow moment in the first 10 s.
• A public repository (optional).
• The Devvit feedback survey (optional): one per person, with actionable comments. It can earn a 200 USD prize.
• Help others in Discord and r/Devvit during the week: the Devvit Helpers prize is 500 USD and does not depend on your game.
• The game must stay playable and free until December 16.
13. Main risks
1.  Touch gesture versus the mobile webview scroll. Mitigation: touch-action: none, rotate buttons and a real-phone test on day 2.
2.  Without a hint, players do not know what to look for. Mitigation: monotonic focus, the initial auto-rotation and Peek. If testers get lost, show the outline by default on Monday and Tuesday.
3.  Weak silhouettes. Mitigation: the contact-sheet review, discarding anything not recognizable in two seconds, and the 7-silhouette fallback.
4.  Empty data during judging. Mitigation: invited real players and well-designed empty states.
5.  Unmoderated free text. Mitigation: a filter, a 16-character limit, or removing it.
6.  Scope creep. Mitigation: the cut list in section 11 and the day-7 feature freeze.
7.  Looking AI-generated. Mitigation: section 2, the Design QA gate and a manual review of art, copy and sounds.
14. Definition of done
The game is done when someone who has never seen it, on a phone, opens the post, solves it in under 90 seconds without help, understands what to do at the end and comments. That test with five different people is worth more than any extra feature.