# Apex GP · Version 3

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

1. On one computer run `node start.mjs --lan`. It prints an address such as `http://192.168.1.20:8000/`.
2. Everyone on the same Wi-Fi opens that address.
3. Choose Multiplayer, then Play online. Use Quick match, pick an open room, or type a 4 letter room code.

To play over the internet, run the same `node start.mjs --lan` on any Node 22 host (it reads the `PORT` variable) behind HTTPS. A static-only host cannot run rooms.

How it works: all players share one race clock, so the lights go out together and finishing times agree. Each player drives their own car with no input lag, and other cars are carried forward to the present between reports. If someone's connection drops, their seat is held for 20 seconds while the game reconnects. If the host leaves or stalls, another player takes over the AI cars. The server ignores impossible jumps and reports about other people's cars. There are no accounts: anyone with the room code can join.

## Edit the source

All game files are editable directly in `dist/`. There is no compilation step or package installation. Save your edits and reload the browser.

| File in dist/ | What to edit |
| --- | --- |
| index.html, style.css, mobile.css | Layout, typography, mobile controls and safe areas |
| main.js | Menus, input bindings, settings, local profiles and race loop |
| simulation.js | Tracks, handling, AI drivers, scoring and lap timing |
| formula.js | Procedural 3D car: body, wings, wheels, cockpit |
| circuit.js, gantry.js | Terrain, road, kerbs, barriers, stands, trees, grass and buildings |
| fx.js | Effect switches, graphics levels, paint, asphalt, leaf and shadow shaders |
| sky.js, particles.js, post.js | Sky and lighting; smoke and ripples; sun rays, haze, blur and colour |
| world.js | Renderer: cameras, reflections, shadow cascades and the frame itself |
| net.js, server/rooms.mjs | Online racing: browser side and room server |
| mobile.js | Touch gestures, text selection and fullscreen handling |
| telemetry.js, icons.js | Race dashboard, map, sound, symbols |
| software.js, showroom.js | Fallback race and garage graphics for browsers without WebGL |
| grid.webp, mountains.webp, rear.webp | Menu and race artwork |
| lib/ | Bundled Three.js, fonts and third-party license notices |

## Graphics

Settings → Graphics picks Performance, Adaptive or High. Adaptive lowers resolution first, then effects, if the device cannot hold its frame rate. Settings → Visual effects switches each of the 11 effects on its own, also while a race is paused. The game needs WebGL 2; other devices get a simple drawn view.

## Install and offline play (2.1)

Host the `dist` folder over HTTPS. After one online visit the game works offline. On every release, change `VERSION` in `dist/sw.js`, and add any new file to `FILES` there.

## Test and host

Run `npm test` from this folder to execute the race, scene and mobile checks. The scene and fullscreen checks simulate browser APIs. Use a real browser to assess frame rate and device-specific controls.

To host a copy, upload the contents of `dist/` to a static web host and keep all subfolders intact. Serve the game over HTTPS for mobile use. The launcher and tests stay on your computer.

## What changed in version 3

- Circuits, cars, lighting and sky rebuilt with 11 real-time effects.
- Contact, wall and recovery physics no longer snap cars around. AI cars commit to one side when overtaking.
- Finished cars drive on instead of vanishing. Every AI car gets a real finishing time.
- Overlapping road paint and land that caused flicker are gone.
- New online system, cockpit view with a working dash, corner guide, sector and live lap timing, name tags, richer sound.
