# Apex GP · Version 5

## Quick start

Open `Apex-GP-v5-Play.html` in a recent desktop browser for solo play, split screen or online rooms. This one file contains the whole game. Choose the Node launcher below for web app installation, or editing. In a room, everyone should run the same version.

## What's new in version 5

- **26 circuits.** The three originals plus 23 that follow the outlines of real Grand Prix circuits, at a shorter length. Eleven kinds of scenery, from harbour and street night races to desert and forest.
- **New car and cockpit.** The supplied car and steering wheel models, cut from about 590,000 triangles to 72,000. The wheel turns, and its screen shows gear, speed, position, lap, time, ERS and rev lights.
- **Phones get real 3D.** The game now tries several ways to start the 3D renderer before falling back to the simple view, and it picks a lighter setting on phones. Settings shows which renderer is running.
- **Rotation.** Turning a phone during a race, pause or menu redraws straight away.
- **Phone layout.** Map always visible, larger pedals, menus for portrait and landscape.
- **Online over the internet.** No server or `--lan` needed. See Play online.
- **Less waviness.** Heat haze is weaker and never touches the cars. Settings → Camera motion → Steady removes it.

Still here from version 4: camera motion levels, proximity arrows, Elite AI, instant replay and lap analysis.

### Instant replay controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Play or pause | Space | A |
| Skip two seconds | Left or right arrow | D-pad left or right |
| Change camera | C | Y |
| Follow the next driver | D | X |
| Change speed | S | RB |
| Exit | Esc | B |

Playback supports ¼×, ½×, 1× and 2× speed. WebGL 2 adds trackside Flyby and Aerial views to Chase, Cockpit and Nose.

## Run the game locally

1. Extract the ZIP. Open a terminal in the Apex-GP folder containing `start.mjs`.
2. With Node.js 22 or newer installed, run `node start.mjs`.
3. Open [http://127.0.0.1:8000/](http://127.0.0.1:8000/) in your browser. Keep the terminal open while you play. Press Ctrl+C to stop the server.

The launcher listens only on your computer. To choose another port, run `node start.mjs 8081` and open the address it prints.

If you already have Python 3 installed, you can also run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` from this folder. On Windows with the Python launcher, replace `python3` with `py`. Use a local web server because browsers can block JavaScript modules when opening HTML files directly.

## Play

Use WASD or the arrow keys for a solo race. In local split screen, Player 1 uses WASD and Player 2 uses the arrows. Open Controls for the full keyboard, mouse and controller layouts.

On touchscreens, drag horizontally on the left to steer. Slide up on the right to accelerate and down to brake. Each split-screen player uses their own half. Choose Settings → Touch controls to change modes.

Driver profiles, settings and lap records are local to each browser and web address. Your online game saves stay on the original address.

## Play online

Up to 8 real drivers, each on their own device, plus AI (12 cars at most).

1. Open Multiplayer, then Play online.
2. Choose Create room. When the game is on a web address, Send invite link opens the room directly for your friends. Otherwise tell them the 4 letter code.
3. Quick match pairs you with whoever else is waiting.

**Over the internet.** This works from any static web host, from `node start.mjs`, and from `Apex-GP-v5-Play.html`. The browser of the player who creates the room runs it. Players connect directly to each other. The free public PeerJS service is used only to introduce them. If the player who created the room leaves, the race continues against AI. Some company, school and mobile networks block direct connections. In that case try another network or use your own server.

**Your own server.** Run `node start.mjs --lan` on one computer for a Wi-Fi game, or on any Node 22 host behind HTTPS (it reads `PORT`). The game detects it and uses it automatically.

All players share one race clock. Dropped players keep their seat for 20 seconds. Impossible jumps and reports about other people's cars are ignored. There are no accounts: anyone with the code can join.

## Edit the source

All game files are editable directly in `dist/`. There is no compilation step or package installation. Save your edits and reload the browser.

| File in dist/ | What to edit |
| --- | --- |
| index.html, style.css, mobile.css, phone.css | Layout, typography, mobile controls and safe areas |
| replay.js, race.css | Replay recording, playback, proximity and analysis styles |
| main.js | Menus, input bindings, settings, local profiles and race loop |
| tracks.js | Circuit outlines and scenery styles |
| simulation.js | Handling, AI drivers, scoring and lap timing |
| carmodel.js, car.bin, wheel.bin | 3D car and steering wheel, with the live wheel screen |
| formula.js | Simple car used if the models cannot load |
| circuit.js, gantry.js | Terrain, road, kerbs, barriers, stands, trees, grass and buildings |
| fx.js | Effect switches, graphics levels, paint, asphalt, leaf and shadow shaders |
| sky.js, particles.js, post.js | Sky and lighting; smoke and ripples; sun rays, haze, blur and colour |
| world.js | Renderer: cameras, reflections, shadow cascades and the frame itself |
| net.js, rooms-core.js, server/rooms.mjs | Online racing: connections, room rules, optional server |
| mobile.js | Touch gestures, text selection and fullscreen handling |
| telemetry.js, icons.js | Race dashboard, map, sound, symbols |
| software.js, showroom.js | Fallback race and garage graphics for browsers without WebGL |
| grid.webp, mountains.webp, rear.webp | Menu and race artwork |
| lib/ | Bundled Three.js, fonts and third-party license notices |

## Graphics

Settings → Graphics picks Performance, Adaptive or High. Adaptive lowers resolution first, then effects, if the device cannot hold its frame rate. Settings → Visual effects switches each of the 11 effects on its own, also while a race is paused. The 3D renderer needs WebGL 2. Devices without floating-point targets get 3D without after-effects. A flat canvas view is the last resort.

## Install and offline play (2.1)

Host the `dist` folder over HTTPS. After one online visit the game works offline. On every release, change `VERSION` in `dist/sw.js`, and add any new file to `FILES` there.

## Test and host

Run `npm test` from this folder to execute the race, scene, mobile, replay, timing and online checks. The online suite runs a temporary loopback room using real sockets and timers. Run `node standalone.mjs` to regenerate the offline file after editing the game. The scene and fullscreen checks simulate browser APIs. Use a real browser to assess frame rate and device-specific controls.

To host a copy, upload the contents of `dist/` to a static web host and keep all subfolders intact. Serve the game over HTTPS for mobile use. The launcher and tests stay on your computer.

## Credits

- Car: based on "2026 Cadillac MAC-26" by Dave Love SketchFab ([sketchfab.com/Tyler_Dave](https://sketchfab.com/Tyler_Dave)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Recoloured, badges removed, reduced.
- Steering wheel: based on "Race Steering wheel - Lamborghini Essenza SCV12" by SDC PERFORMANCE ([sketchfab.com/3Duae](https://sketchfab.com/3Duae)), CC BY 4.0. Badge and screen replaced, reduced.
- Circuit outlines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT.
- Three.js and PeerJS, MIT. Fonts: Exo 2 and Barlow, OFL. Notices are in `dist/lib`.

Keep the two model credits if you share the game. Unofficial and not associated with Formula 1 or any team.
