# Design style: Lights Out

How the website looks and moves, so that a new page matches without working it out from the code again.

## 1. Character

**Everything is painted on the track.** The world is a toy circuit in bright daylight. Picks, places and points are road markings, in flat colours with hard edges and big wide letters. It is cheerful and quick to read.

It is not the usual racing look: no black and red, no carbon fibre, no slanted letters.

All pages stand in front of the same 3D world. When the page changes, only the camera moves.

## 2. Colours

| Name | Value | Use |
| --- | --- | --- |
| `ground` | `#1f45e0` | The ground, and the page while the 3D world loads |
| `ink` | `#0a1238` | Text and buttons by day, panels by night, kerbs |
| `deep` | `#16205a` | Rows and quiet buttons by night |
| `mist` | `#e9eeff` | Rows and quiet buttons by day |
| `soft` | `#48538a` | Small text by day |
| `pale` | `#b3c0f5` | Small text by night |
| `yours` | `#ffd51e` | **Only** your picks, your points and the focus ring |
| `lamp` | `#ff2b1c` | **Only** the five start lights. Exists only in the 3D world |

The pages take theirs from `@theme` in `frontend/src/styles.css`. The 3D world has its own list with a day and a night value for each, `PALETTE` in `frontend/src/world/materials.ts`. A colour that is in both has to be changed in both.

Team colours are our own, not the official ones. They are in `frontend/src/utils/teams.ts`.

### Night

Dark mode is a night race on the same circuit. The class `dark` on `<html>` switches it on. A script in `index.html` sets it before the first picture, from the visitor's last choice or else from the device.

| Day | Night | Where |
| --- | --- | --- |
| `ground` | `#121f6e` | The page behind the 3D world |
| `bg-white` | `dark:bg-ink` | The panel |
| `bg-mist` | `dark:bg-deep` | Rows, places, quiet and disabled buttons |
| `text-soft` | `dark:text-pale` | Small text |
| `bg-ink text-white` | `dark:bg-white dark:text-ink` | The main button |
| `bg-yours text-ink` | the same | Your picks |

## 3. Type

- **`font-paint`** (Special Gothic Expanded One) is for headings, buttons, places and points, and for everything painted on the track. `h1` and `h2` get it on their own.
- **`font-sans`** (Special Gothic) is for all other text. It is the default.

| Role | Classes | Example |
| --- | --- | --- |
| Title on the home page | `text-[clamp(2.4rem,5vw,4.75rem)]`, further down `text-[clamp(2.1rem,4.6vw,4rem)]` | `Home.tsx` |
| Text on the home page | `max-w-[34rem] text-lg wide:text-xl` | `Home.tsx` |
| Title in a panel | `pt-5 text-[1.4rem] wide:pt-6` | `Game.tsx` |
| Text in a panel | `text-[0.9375rem]/5 text-soft dark:text-pale` | `Game.tsx` |
| Place and points | `font-paint text-lg/none`, points `text-xl/none` | `Places.tsx` |
| Name and team in a row | `text-[0.9375rem]/[1.15rem] font-semibold`, below it `text-xs/4` | `DriverList.tsx` |

## 4. Surfaces

- **Panel** (`Sheet`): on the right on wide screens, a sheet from the bottom on phones. Flat, with square corners.
- **Rows and places:** flat `bg-mist dark:bg-deep`, 6 to 8 pixels apart. The gap separates them, so they need no border.
- **Text over the 3D world:** white on the `shade` gradient, or in a solid box. Never straight on the picture, because the camera moves and the text has to stay readable.

## 5. Buttons

- `Button` is the main action. A view has one. `quiet` is for the action next to it.
- Over the 3D world the main button is white (`PlayLink` in `Home.tsx`).
- Everything you can press shrinks a little while you press it (`active:scale-[0.97]`).
- Hover effects are only for devices with a mouse, and never the only sign of something.
- Keyboard focus is a yellow ring with an ink ring inside it. It comes from the base styles, so don't remove it.

## 6. Layout

- **`wide:`** at least 40rem wide and not taller than wide: text or a panel stands beside the 3D world. `utils/wide.ts` has the same rule for the camera.
- **`short:`** at most 30rem high: a phone on its side.
- Pages work from 360 pixels wide, without scrolling sideways. Anything to tap is at least 40 pixels high.
- The camera keeps its subject in the free part of the screen. Each page says how much of the screen it covers (`Insets`).
- The name and its buttons are at the top right of the 3D world, left of the panel. The race menu has the left: in the same row where it fits, below it on phones, and at the bottom on wide screens.
- The demo keeps one layout from the first pick to the result. Only the contents change, so nothing jumps.
- Every page covers: loading, empty, a problem with a way out, less motion, and no 3D world at all.

## 7. Motion

**In the pages:** CSS transitions of `transform` and `opacity` only. Most take 150 to 300 ms with `ease-out`. Things that move across the screen use `ease-in-out` and may take up to 500 ms.

**In the 3D world:** everything is a spring (`world/spring.ts`), so a new move can start in the middle of another one.

**To keep 60 frames a second:**

- Nothing in React changes on every frame, and a frame creates no new objects.
- Add new things to the scene when the world is created. Then they are drawn once before anyone sees them.
- Many of one kind means one instanced mesh.
- Check a change with `?stats` in the address, in a real browser window with the screen on.

**With less motion:** the camera cuts, the race goes straight to its result, and rows change places at once.

## 8. Sound

- The only sound is the music of a race. It starts when the lights go out and fades out after the finish.
- The button next to the name switches it off and on. The browser remembers the choice.
- The code is in `frontend/src/sound/music.ts`, with the music next to it in `race.mp3`: 18 seconds, enough for a lap and the fade. Without the file, the button and the credit are gone too.
- The repository and the website are public, so the music needs a licence for both. With other music, change `credit.music` in `text.ts` and the README.

## 9. Words

- Every text is in `frontend/src/text.ts`.
- Sentence case. Capitals are only for road markings, like driver codes.
- A button says what happens: "Lock it in", not "Submit".
- A problem says what went wrong and what to do about it.

## 10. Pictures of the website

- `docs/home.jpg` is in the README. `frontend/public/preview.jpg` appears when someone shares a link.
- Both show the home page by day, with all five lights on. The preview is 1200 × 630, leaves out the text and the button, and keeps the name on the left.
- Take them again when the home page changes.

## 11. Don't

- Use red or yellow for anything else.
- Use "F1" in the name, official logos, team badges or photos of drivers.
- Add rounded corners, shadows or borders to panels.
- Put a small label above a heading, or an arrow on a button.
