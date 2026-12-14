# Room Coach

Piotr's bedroom air, temperature, blind and lamp app. Two front ends share one core:

- **Home screen app**: `room/index.html`, served by GitHub Pages at piotrzatek.com/room. Talks to the `room` and `blind` Supabase edge functions with the app key (entered once in the app, stored on the phone).
- **Claude artifact**: `artifact.html`, published to https://claude.ai/artifact/X6UQxKJrWEi6AcUYrLSrGM. Reads `select public.room_snapshot() as snap` through the Supabase connector.

GitHub Pages' Jekyll build skips `_`-prefixed folders, so nothing in here is published.

## Build

    cd _room && python3 build.py

`build.py` joins `core.css`, `core.html` and `core.js` with each front end's own code and writes `../room/index.html` and `artifact.html`. The artifact's own code (the model constants, `inputs`, `advise`, the Supabase call) is cut out of the existing `artifact.html`, and the site's out of `site_old.html`, so a change to the model (`K`, `advise`, `inputs`) has to be made in both of those files. Everything visual lives in `core.*`.

## Check

    node tests/room_test.js                      # site: prints the headline state
    node tests/coach_test.js | grep -E "PAGEERROR|overflow"   # artifact: must print "overflow false" and no PAGEERROR
    node tests/full_test.js                      # screenshot of the 3D view
    node tests/age_test.js                       # screenshot with a sample snapshot

The tests need Playwright with Chromium. The page must never scroll; `overflow false` is that check.

## Ship

Commit and push `room/` to `main`, then republish `artifact.html` to the artifact URL above.

## Pieces

- `core.js`: the advice UI, plus `viz`, a Canvas 2D isometric renderer. Layers are baked once per lamp on/off combination. The desk chair is Uplift's Pursuit model (`CHAIR`), drawn with its own depth buffer; `chair/bake.py <stl> <3mf>` regenerates that data from the vendor's files, which are not kept here.
- `functions/room.ts`: source of the `room` edge function (snapshot, advice, push alerts, the night blind controller `steer()`). `functions/model.ts`: the learned room model `steer()` uses; deploy both files together. `functions/widget.ts`: source of the `widget` function (verify_jwt off), a read-only link `GET /widget/<token>` that returns the bedside temperature and CO2 for the Claude Home Screen widget on the iPhone; the token is `room_secrets` `widget_token`. `tests/model_sim.js`: simulated nights for the controller. The `blind` (Tuya), `air` (SwitchBot poll) and `lights` (Govee scheduler, owned by another session, treat as read-only) functions exist only in Supabase; fetch them from there before editing.
- Supabase project `hxaftcofwrffwjxtjeoj`. Tables `air_readings`, `air_outdoor`, `pc_power`, `room_state`, `room_blind`, `room_notify`, `room_push_subs`, `room_thermal`. `room_snapshot()` is the one read both front ends use. pg_cron jobs: `room-tick` (1 min), `air-poll` and `lights-tick` (30 s).
- `ios/`: the iPhone app for the lock screen Live Activity (readings about every minute while home and awake). The server side is `live()` in `functions/room.ts` and the `room_live` table. See `ios/README.md`.
- `thermal/`: the thermal camera on the PC (agent, room scene, calibration, corner mount, installer). Writes `room_thermal` through the `room` function's `thermal` action. See `thermal/README.md`.
- `render/`: the photoreal room (Blender on the Mac). Its light layers in `../room/photo/` replace the drawn room in the home screen app and are relit live from the lamps. See `render/README.md`.
- `relay/`: the Matter lamp relay on the PC. Tapping a lamp in the app opens a sheet (power, brightness, temperature, color wheel), which sends signed commands on the `room-lights` channel. See `relay/README.md`. `lamp-relay-handoff.md` is the original plan.

## Rules that came out of building it

- Secrets (SwitchBot, Tuya, the app key) live in Supabase edge function secrets or on the phone. Never commit or print them. The publishable key in the site code is meant to be public.
- Blind: 0% is fully up, 100% fully down. Speed stays at 20 (40 is too loud, creeping was rejected). The Tuya commands `border`, `control_back` and `reset` stay blocked.
- Phone alerts: at most one every 15 minutes, of any kind (Piotr, 2026-11-17). No temperatures in alerts, just which way the room is heading ("Hey, it might get too cold soon. Close the window.").
- Each alert is saved before it is sent. A failed save once repeated an alert every minute: the blind phases `wide`/`narrow` weren't in room_notify's phase check.
- Awake with the blind steering: the blind stays fully down (it used to keep rising for CO2, which does nothing with the window shut), and the window stays shut, opening a quarter only when the room gets too warm (`vent`) or an eighth for CO2 >= 1200 (`air`). The model says an open window can't hold 73-74°F in cold weather even with the blind down. The blind and a quarter window are the night setup.
- Comfort bands: awake 73 to 74°F (aim 73.5, Piotr 2026-11-17), sleep 60 to 67°F (aim 64), the 60-67°F range sleep guidance gives; letting it sit near 60 is fine (Piotr, 2026-11-16).
- Overnight the window stays at a quarter and the blind is the throttle.

## Open

- Check `room_model` after the first real nights: does the learned settling range (settle() at 0 and 100%) look like the room, and how many moves a night (`room_log`)?
- Blind position only refreshes while the app is open (no background poll job).
- Thermal camera (Waveshare Thermal-90 USB Camera (B)) not bought yet; the software side is built and waits in `thermal/`. Nothing uses `room_thermal` yet.
- Live Activity: code written, waiting on the paid Apple developer account, a current Xcode on the Mac and an APNs key. `room_live` isn't created and the new `room` function isn't deployed yet.
- Apartment view waits on a higher-resolution scan.
