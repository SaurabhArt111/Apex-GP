# Apex GP · Version 7

## Quick start

Open `Apex-GP-v7-Play.html` in a recent desktop browser for solo play, split screen or online rooms. This one file contains the whole game. Choose the Node launcher below for web app installation, or editing. In a room, everyone should run the same version.

## What's new in version 7

- **Choose your car.** Ferrari SF-26, Mercedes W17, Red Bull RB22, Audi R26, Cadillac MAC-26, McLaren MP4-X and Hispania F110. Pick one in the Garage, before a race or in an online room. Each has its own top speed, acceleration, cornering, braking and battery. Over a lap they are within about 0.7% of each other, so any car can win.
- **Team paint or your own colour.** AI drivers use the different cars too, and a safety car leads the field away.
- **Everyone starts together online.** A loading page shows each driver's progress. The lights start when all are ready, or after 30 seconds.
- **A silent player no longer freezes the race.** The car keeps rolling and others can drive through it until the connection is back.
- **Steadier relay.** Joining explains each step, and messages travel over two relay services at once.
- **Phones.** Lighter menus, a room code keypad instead of the phone keyboard, a clear results page, and more contrast under grey skies.
- **Faster guided driving**, and AI drivers go around a stopped car.

Everyone in a room needs version 7.

## Version 6.1

- **Online rooms work between networks that block direct links**, such as mobile data and hostel or office Wi-Fi. The game tries a direct link first and switches to an internet relay after three seconds. 
- **Flyby and Aerial replay cameras** glide with the car. They no longer cut or swap sides.
- The loading bar moves again.

## Version 6

- **Every page has its own address**, such as `#/circuits` or `#/race/monte-carlo`. The browser's back and forward buttons work. Going back during a race opens the race menu first.
- **Landscape first on phones.** Held upright, the game shows a rotate animation. Rotate for me turns the picture where the browser allows it. Stay upright keeps the portrait layout.
- **Easier phone driving.** Gas is automatic, Brake covers the right side, and the steering centre follows your thumb. Guided assists are the phone default. Settings has arrow buttons, tilt steering and manual gas.
- **3D on more phones.** The game now also runs in 3D on WebGL 1. If an in-app window blocks 3D completely, the game says so and offers to open Chrome.
- **Full screen safety.** Some in-app windows show black in full screen. The first time, full screen switches itself off after six seconds unless you tap.
- **Replay** covers the last 90 seconds, has its own button during the race, and works after online races.
- **Watch the others.** Finish an online race early and you follow the drivers still racing. Switch driver and camera, or go to the results.
- **Softer crashes.** The car in front is nudged, not launched. Walls no longer throw you back across the road.
- **Heat haze is back** above hot tarmac, behind rivals and behind your own exhaust. ERS and downshifts show flame. Settings → Visual effects switches haze off.
- **New teal and orange look**, with a ray-traced menu picture of the car.

From version 5: 26 circuits, the real car and wheel models, and online racing over the internet.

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

On touchscreens, slide your left thumb to steer and hold Brake with your right thumb. The gas is automatic unless you switch it off in Settings. Each split-screen player uses their own half.

Driver profiles, settings and lap records are local to each browser and web address. Your online game saves stay on the original address.

## Play online

Up to 8 real drivers, each on their own device, plus AI (12 cars at most).

1. Open Multiplayer, then Play online.
2. Choose Create room. When the game is on a web address, Send invite link opens the room directly for your friends. Otherwise tell them the 4 letter code.
3. Quick match pairs you with whoever else is waiting.

**Over the internet.** This works from any static web host, from `node start.mjs`, and from `Apex-GP-v7-Play.html`. The browser of the player who creates the room runs it. Players connect directly to each other. The free public PeerJS service is used only to introduce them. If the player who created the room leaves, the race continues against AI. If a network blocks that, messages go through a free public MQTT service (EMQX, HiveMQ or Eclipse) instead. Those services are meant for light use and carry no guarantee. Driver names and car positions sent that way are not private. Set `globalThis.APEX_RELAY` to use your own service, or run your own server as described below.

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
| cars.js | Names, colours and performance of the cars |
| carmodel.js, car-*.bin, fleet.bin, wheel.bin, safety.bin | 3D cars (full and light versions), steering wheel and safety car |
| garage.css | Garage, code keypad, loading and results pages |
| formula.js | Simple car used if the models cannot load |
| circuit.js, gantry.js | Terrain, road, kerbs, barriers, stands, trees, grass and buildings |
| fx.js | Effect switches, graphics levels, paint, asphalt, leaf and shadow shaders |
| sky.js, particles.js, post.js | Sky and lighting; smoke and ripples; sun rays, haze, blur and colour |
| world.js | Renderer: cameras, reflections, shadow cascades and the frame itself |
| net.js, relay.js, rooms-core.js, server/rooms.mjs | Online racing: connections, room rules, optional server |
| mobile.js | Touch gestures, text selection and fullscreen handling |
| telemetry.js, icons.js | Race dashboard, map, sound, symbols |
| software.js, showroom.js | Fallback race and garage graphics for browsers without WebGL |
| grid.webp, mountains.webp, rear.webp | Menu and race artwork |
| lib/ | Bundled Three.js, fonts and third-party license notices |

## Graphics

Settings → Graphics picks Performance, Adaptive or High. Adaptive lowers resolution first, then effects, if the device cannot hold its frame rate. Settings → Visual effects switches each of the 11 effects on its own, also while a race is paused. The full 3D renderer uses WebGL 2. Devices with only WebGL 1, or without floating-point targets, get 3D without after-effects. A flat canvas view is the last resort.

## Install and offline play (2.1)

Host the `dist` folder over HTTPS. After one online visit the game works offline. On every release, change `VERSION` in `dist/sw.js`, and add any new file to `FILES` there.

## Test and host

Run `npm test` from this folder to execute the race, scene, mobile, replay, timing, online, crash, phone driving and car balance checks. The online suite runs a temporary loopback room using real sockets and timers. Run `node standalone.mjs` to regenerate the offline file after editing the game. The scene and fullscreen checks simulate browser APIs. Use a real browser to assess frame rate and device-specific controls.

To host a copy, upload the contents of `dist/` to a static web host and keep all subfolders intact. Serve the game over HTTPS for mobile use. The launcher and tests stay on your computer.

## Credits

- Cars by Dave Love SketchFab ([sketchfab.com/Tyler_Dave](https://sketchfab.com/Tyler_Dave)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): "2026 Ferrari SF-26", "2026 Mercedes W17", "2026 Redbull RB22", "2026 Audi R26", "2026 Cadillac MAC-26" and "2010 Hispania F110".
- McLaren: "2016 mclaren mp4-x" by amogusstrikesback2 ([sketchfab.com/amogusstrikesback2](https://sketchfab.com/amogusstrikesback2)), CC BY 4.0.
- Safety car: "BMW M4csl" by Mpgs Studios ([sketchfab.com/mpgs.studio](https://sketchfab.com/mpgs.studio)), CC BY 4.0.
- All cars were changed for this game: reduced, sponsor logos, badges, driver names and numbers removed.
- Steering wheel: based on "Race Steering wheel - Lamborghini Essenza SCV12" by SDC PERFORMANCE ([sketchfab.com/3Duae](https://sketchfab.com/3Duae)), CC BY 4.0. Badge and screen replaced, reduced.
- Circuit outlines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT.
- Menu picture: rendered for this game in Blender with the same car model, so the car credit applies to it too.
- Three.js and PeerJS, MIT. Fonts: Exo 2 and Barlow, OFL. Notices are in `dist/lib`.

Keep the model credits if you share the game. Unofficial and not associated with Formula 1 or any team.
