# Apex GP · Version 2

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

## Play online (2.2)

Each player uses their own device and full screen, up to 4 drivers plus AI.

1. On one computer run `node start.mjs --lan`. It prints an address such as `http://192.168.1.20:8000/`.
2. Everyone on the same Wi-Fi opens that address.
3. Choose Multiplayer, then Play online. One player creates a room and the others enter its 4 letter code.

To play over the internet, run the same `node start.mjs --lan` on a Node 22 host (it reads the `PORT` variable) behind HTTPS. A static-only host cannot run rooms. There are no accounts or passwords: anyone with the room code can join. Keep the game tab visible while racing, because browsers slow hidden tabs. If the host hides theirs, the AI cars stall.

## Edit the source

All game files are editable directly in `dist/`. There is no compilation step or package installation. Save your edits and reload the browser.

| File in dist/ | What to edit |
| --- | --- |
| index.html, style.css, mobile.css | Layout, typography, mobile controls and safe areas |
| main.js | Menus, input bindings, settings, local profiles and race loop |
| simulation.js | Tracks, handling, AI drivers, scoring and lap timing |
| formula.js | Procedural 3D car geometry, paint, wings and wheel components |
| world.js, gantry.js | Three.js scenes, cameras, track scenery and signs |
| mobile.js | Touch gestures, text selection and fullscreen handling |
| telemetry.js, icons.js | Race dashboard, engine audio, symbols and maps |
| software.js, showroom.js | Fallback race and garage graphics for browsers without WebGL |
| grid.webp, mountains.webp, rear.webp | Menu and race artwork |
| lib/ | Bundled Three.js, fonts and third-party license notices |

## Install and offline play (2.1)

Host the `dist` folder over HTTPS. After one online visit the game works offline. On every release, change `VERSION` in `dist/sw.js`, and add any new file to `FILES` there.

## Test and host

Run `npm test` from this folder to execute the race, scene and mobile checks. The scene and fullscreen checks simulate browser APIs. Use a real browser to assess frame rate and device-specific controls.

To host a copy, upload the contents of `dist/` to a static web host and keep all subfolders intact. Serve the game over HTTPS for mobile use. The launcher and tests stay on your computer.

## Snapshot

The game files and tests match the published Apex GP version 2 source at commit `efcfc0bd65a1519b7b335e64176933e6dd7a97d1`. The README, local launcher and package scripts are included for this download. Site-specific hosting identifiers and Git history are omitted.
