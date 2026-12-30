# Apex GP v8 preview

This private, noncommercial build is based on the supplied v7 game. The live v7 address has not been changed. Everyone in a room should use this same preview.

## Play now

Open `Apex-GP-v8-Preview.html` in a recent desktop browser for a self-contained game. The single file includes the graphics, models, fonts, code and notices. For QR invitations or a persistent address for local saves, use the launcher below.

- For two people on one device, select **Multiplayer → Local split screen**. Select the car for each driver. Use WASD for Player 1 and the arrow keys for Player 2. One connected gamepad controls Player 2.
- For a phone, slide your left thumb to steer and press Brake with your right. Automatic throttle, other input options and assists are in Settings.
- For a quick pit test, select **Quick race**, set **5 laps**, switch **Pit stop** to **On** and keep **Box on lap** at **2**. Guided assists make it easier to watch the sequence.
- For a five-round season, choose **Championship**. Pick a 2026 team and review the settings before starting. The game saves your standings after each completed round in that browser for the selected local profile. Continue at the same address in the same browser with local storage enabled.

## Host a room with a QR code

1. Extract the ZIP. In the Apex-GP folder containing `start.mjs`, use Node.js 22 or later to run `node start.mjs --lan`. No package installation is required.
2. Open the address printed for **other players on your Wi-Fi** on the host computer too. It will look like `http://192.168.1.22:8000/`. Your actual address will vary. A file address or 127.0.0.1 only works on the local device so the game hides QR invitations there.
3. Select **Multiplayer → Create a room**. Tap the QR code to enlarge it. A guest on the same Wi-Fi can scan it with the phone camera and open the link to join the room. Alternatively the guest can open the same Wi-Fi address and use **Join a room** with the four letters. The code is generated on the host device.
4. Wait for the drivers to appear. The host sets the circuit, lap count, pit strategy, safety car and AI. Start the race. Leave the terminal open until everyone is done, then press Ctrl+C.

Use a trusted Wi-Fi network that permits connections between devices. The local launcher uses HTTP. To test on one computer, run `node start.mjs` and use the printed loopback address. For a hosted build, QR codes require a URL the other players can reach. A shared web address with a WebSocket server can serve drivers outside the local network.

The room supports up to 8 people and up to 12 cars including AI. Quick Match searches for an open game. Anyone with a valid invite can join an available seat. File or static-host play can use the inherited public peer discovery and relay services for online racing. Availability varies by network. Use nicknames because driver names and positions can pass through public services.

## Pit strategy

Pit stops default to Off. The option appears in races of 5, 7, 9 or 10 laps. Short races and time trials bypass the feature. On enables tyre wear and one automatic stop for each driver. Wear gradually affects grip and acceleration. The host selects one lap for the human players, from lap 2 through the penultimate lap. The AI varies its stop by up to one lap within that window.

The car spends 5 seconds entering, 2.4 seconds stationary for tyres, and 5 seconds leaving. The race clock continues for all 12.4 seconds. The car also covers some distance, so the net time lost depends on pace, tyre wear and track layout. The preview uses a guided path at the side of the circuit and an illustrated overhead service view. A separate 3D pit road and animated mechanics are future work.

| Laps | Default pit lap | Extra race time in a guided Costa Veloce test |
| --- | --- | --- |
| 5 | 2 | 12.11 s |
| 7 | 3 | 12.48 s |
| 9 | 4 | 12.86 s |

These tests compare the full stop and wear option against Off, with no opponents. They are examples from the game, not real-world timing data.

## Safety car

In race setup, choose **Off**, **BMW M4 CSL** or **AMG GT**. The selected car pulls away ahead of the grid during the opening sequence, for about seven seconds including the countdown. Time trials skip it. WebGL uses the 3D models. The flat view uses a simplified drawing. The BMW uses the existing v7 conversion of the same credited model. The AMG is a new lightweight conversion from the supplied archive. Model notices are in `dist/lib/AMG-LICENSE.txt`.

## Championship and garage

One driver per team competes at Melbourne Lake, Monte Carlo, Silverstone, Monza Park and Yas Island. Each round awards 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1 points to the top ten finishers. Ties are settled by the number of wins, then seconds and subsequent places. The championship runs locally. There is no career system or new dynamic rain simulation.

All 11 teams from the [2026 Formula 1 team list](https://www.formula1.com/en/teams) are selectable. Handling numbers are game tuning. The five v7 models are joined by six distinct paint and handling options that reuse those models.

| Entry | 3D body in this preview |
| --- | --- |
| Ferrari SF-26 | Ferrari |
| Mercedes W17 | Mercedes |
| Red Bull RB22 | Red Bull |
| Audi R26 | Audi |
| Cadillac MAC-26 | Cadillac |
| McLaren MCL40 | Mercedes with McLaren colours |
| Aston Martin AMR26 | Cadillac with Aston Martin colours |
| Williams FW48 | Red Bull with Williams colours |
| Alpine A526 | Ferrari with Alpine colours |
| Haas VF-26 | Audi with Haas colours |
| Racing Bulls VCARB 03 | Red Bull with Racing Bulls colours |

The MP4-X and Hispania F110 remain available outside Championship. Three potential replacements for later evaluation are [MCL40](https://sketchfab.com/3d-models/2026-mclaren-mcl40-96214ad5624f42a0861f77008f8d29e7), [AMR26](https://sketchfab.com/3d-models/2026-aston-martin-amr26-be9fbc27a1fd4e97ad4302f5aa5125d5) and [FW48](https://sketchfab.com/3d-models/2026-williams-fw48-4efa51e6d64a4192a83418f1b715c671). These are references only. No models from those links are bundled.

## Suggested next changes

1. Add incident deployment in longer races. Use a local yellow for a spin. If a multi-car crash obstructs the racing line for several seconds, have the host call the safety car, show a yellow banner and prevent passes on track. Keep pits open and count any scheduled stop. Resume at the line after the obstruction clears, with a one-lap maximum for short events.
2. Model a dedicated pit lane on one circuit first. Use the overhead view for the tyre change and a low exit camera when the jack drops. Keep the player's own camera active in the other half of split screen.
3. Replace the six shared bodies as suitable source models become available. Test the full 11-car field on phones before offering a 22-car option.

## Build and test

Edit the game under `dist/`. Run `node standalone.mjs` from the project folder to refresh the HTML edition. The Node launcher serves `dist/` and the WebSocket endpoint in `server/`. Run `npm test` for race, circuit, mobile, multiplayer, pit, championship and asset checks. The QR payloads were separately decoded using ZBar. Browser checks used the flat renderer. Full WebGL appearance, physical controllers, phones and public internet races still need device testing.

## Credits

- Cars by Dave Love SketchFab ([sketchfab.com/Tyler_Dave](https://sketchfab.com/Tyler_Dave)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): "2026 Ferrari SF-26", "2026 Mercedes W17", "2026 Redbull RB22", "2026 Audi R26", "2026 Cadillac MAC-26" and "2010 Hispania F110".
- McLaren: "2016 mclaren mp4-x" by amogusstrikesback2 ([sketchfab.com/amogusstrikesback2](https://sketchfab.com/amogusstrikesback2)), CC BY 4.0.
- Safety car: "BMW M4csl" by Mpgs Studios ([sketchfab.com/mpgs.studio](https://sketchfab.com/mpgs.studio)), CC BY 4.0.
- The v7 race models were reduced and had sponsor logos, badges, driver names and numbers removed.
- [Mercedes-Benz AMG GT Black Series](https://sketchfab.com/3d-models/2021-mercedes-benz-amg-gt-black-series-df992f65277e4865a2531408a6f7c096) by Ddiaz Design. The adapted AMG geometry is distributed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). It was simplified, recoloured, re-encoded and fitted with a light bar. See the full model notices in `dist/lib/AMG-LICENSE.txt`.
- QRCode for JavaScript by Kazuhiko Arase, MIT. Bundled for local generation. See `dist/lib/QR-LICENSE.txt`.
- Steering wheel: based on "Race Steering wheel - Lamborghini Essenza SCV12" by SDC PERFORMANCE ([sketchfab.com/3Duae](https://sketchfab.com/3Duae)), CC BY 4.0. Badge and screen replaced, reduced.
- Circuit outlines: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits), MIT.
- Menu picture: rendered for this game in Blender with the same car model, so the car credit applies to it too.
- Three.js and PeerJS, MIT. Fonts: Exo 2 and Barlow, OFL. Notices are in `dist/lib`.

Keep the model credits if you share the game. Unofficial and not associated with Formula 1 or any team.
