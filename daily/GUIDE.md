# Daily Carter game

Every day a cloud session invents one new small game, tests it, puts it live and films it. Nobody is
there to answer questions: decide yourself. Follow the repo's CLAUDE.md as well.

## What the owner likes

- **Carter does the gameplay.** CarterPCs (`carter.png` is his face) in his world: PC parts, desks,
  cables, bugs, gadgets. Big and clearly visible. Never add extra Carter faces as decoration.
- **Skill and excitement.** Quick reactions, aiming, steering. No reading, no strategy, and not one
  plain "tap at the right moment" mechanic.
- **Simple and minimal.** One fun idea you understand in three seconds. Hardly any text. Flat, bright,
  dark outlines, one strong background colour that recent games have not used.
- **Smooth animation and juice.** Squash, sparks, shake, short freezes, rising notes for combos.
- **Creative.** Not a clone of a known game, and not a mechanic any game here already has.

## 1. Pick the idea

Read every title and description in `apps.json`, and compare the mechanics, not the themes. Think of
about eight ideas, drop any whose core action already exists here or in a famous game, and take the
most exciting one that one thumb can play. The name is `Carter <Word>`, slug `carter-<word>`, unused.

## 2. Build it

- `npm run new -- carter-<word> "Carter <Word>" "One-line description"`, then copy `rig.js`, `carter.png`,
  `style.css` and `index.html` from the newest flat 2D game (`carter-zoom` or `carter-dark`; not
  `carter-flip` or `carter-shred`, they are 3D) and change title, description and colours.
- Read that game's `app.js` first and keep its structure: fixed-step `sim(STEP)`, `draw(dt)`, states
  `menu / play / dead / over`, `audio/tone/burst` sounds, three hearts, a menu that plays itself, the best
  score in `localStorage` as `<slug>-best`. Draw everything, including score and hearts, on `#game`.
- `rig.js` draws him: `drawFighter(ctx, {kind: "carter", size, x, y, face, rig, headScale}, T)`. Limb angles
  are 0 straight down, positive forward; his feet stand on `y`; he is about 190 units tall at size 1.
- It must work in portrait (375x812 and 540x960) and on a wide desktop, by touch, mouse and keyboard.
- Score, hearts and bars stay in the top 80 px. The video puts the name at 110-175 px of 960, so nothing
  important may sit only there. Carter and the action belong in the middle of the screen.
- Everything random that affects play happens inside `sim` or `bot`, using `Math.random`.

End `app.js` with the autopilot that tests and films the game. It may only exist with `?auto`:

```js
if (new URLSearchParams(location.search).has("auto")) window.__auto = { STEP, start, sim, draw, get: () => ({ state, score }), bot(dt) { /* set the same inputs a good player would, once per frame */ } };
```

Make it play like a skilled human (small reaction delay, exciting but not perfect): people watch it.

## 3. Test it

```bash
export TOOLS=/tmp/tools && npm i --silent --prefix $TOOLS playwright-core qrcode jsqr @ffmpeg-installer/ffmpeg
node daily/record.mjs check carter-<word>
```

If no Chromium is found, install one (`npx --prefix $TOOLS playwright-core install --with-deps chromium`) or
set `CHROME`. Fix what it reports and run it again until it prints PASS. Then open the pictures it names and
really look at them: is Carter big, is it clear what to do, is anything cut off, ugly or overlapping?
Tune the game, not the limits in the script.

## 4. Film it

`node daily/record.mjs record carter-<word>` makes the 20-second vertical video with the name on top and
the QR code over the last five seconds. It replaces `daily/carter-daily.mp4` (always that name) and
`daily/today.json`. Look at the picture strip it names. If the clip is dull, improve the autopilot or the
start of the game and film again.

## 5. Put it live

Only when both commands printed PASS. Commit `apps/carter-<word>`, `apps.json`, `daily/carter-daily.mp4` and
`daily/today.json`, nothing else, as `Add Carter <Word>: <what you do in it>`, and push to `main`:
`git pull --rebase origin main && git push origin HEAD:main`. Never force-push and never change or delete
other games. Then wait for https://immortalbobik.github.io/web-apps/apps/carter-<word>/ to answer 200 (check
every 30 s, up to 10 minutes). If this sandbox cannot reach that address, say so instead of guessing.

If something cannot be fixed, push nothing: yesterday's video stays. Say plainly what went wrong.

## 6. Finish

End with a short message in simple English: the game's name, what you do in it, its link, and
https://immortalbobik.github.io/web-apps/daily/ for the video. Say what was not tested.
