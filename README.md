# Reunion Android Mods

FF7 Ever Crisis (Android) mods for the Reunion private server: Frida-gadget JavaScript bundled into
the Reunion app, plus the app-side patcher changes that inject it.

**Not in this repo:** APKs, `libffecmods.so` (Frida gadget), `classes8.dex`, signing keys, logs.

| Path | What |
|---|---|
| `mod-sources/*.js` | one file per mod (max_damage.js also holds co-op hosting, sections 8 + 10) |
| `mod-sources/make.py` | builds `ffec-mods.js` (inputs: Reunion's `ffec-core.js`, Ed's `ffec-all-buff-icons.js`) |
| `bundled/ffec-mods.js` | the shipped bundle (build output) |
| `app-changes/` | `GamePatcher.java` / `GameSetup.kt` changes to the Reunion app (`reunion-1.7/` = current) |
| `deprotect-src/` | decompiled init classes used to understand/strip the protection |
| `tools/port_ios.py` | ports Reunion's PC mods to Android from their committed iOS ports (same bridge API): `gap` table, `convert`, `splice` into the bundle with a parse check, adb `push`/`restart`/`log`; Android rewrites it does are in its header |
| `mod-sources/reunion_pc.js`, `gc_skip.js` | PC mods via the iOS ports (made by port_ios.py; header names the iOS commit) |
| `mod-sources/pc_skips.js` | PC ffec-core.js switches (movie skip buttons, battle auto-skip, intro, draw/stamp skips and auto-taps, faster menus) from the iOS ports, hand-edited for Android (no iOS addresses) |
| `mod-sources/one_log.js` | One troubleshooting log, `ffec/Reunion-log.txt` (copy in `Download/`): launch header, previous launch's crash dump + logcat errors, every mod's lines; old per-mod log files removed |
| `mod-sources/quiet_start.js` | Lighter start: Unity warnings off from +0.5 s (title ~7 s sooner: 21 s vs 28 s), the ad SDK never started (no ads in this build); `[timing]` lines (title, start, Home). Switches `quietlogs` / `noads`, on unless false |
| `mod-sources/frame_rate.js` | Frame Rate 30/60/120 (Mods > Menus > Display, key `fps`, default 30 = the game's). Above 60, if the screen is still held lower 2 s later (OnePlus caps unlisted games at 60 Hz), the window itself asks for the rate (UI thread, via Unity's AndroidJNI). Logs "measured N fps" |
| `mod-sources/shop_cols.js` | Port of Reunion PC's ffec-shop-4col.js (Jabro): shop rows of 3, 4 or 5 items (Mods > Menus > Menu Behaviour, key `shopcols`, 3 = the game's); applies when a shop page is reopened |
| `mod-sources/swap_speed.js` | Character swap speed stepper x1.00-x5.00 (0.70-0.14 s; Mods > Battle > Battle Speed, key `swaptime`): the swap command's duration and the Player + Friend HUD waits (skill bar, swap again) scaled; the fight keeps animating during the swap (the game stops its Game time layer) and the swap's screen dim (a post-process fade) is cut to 1 ms. Real solo fights only |
| `mod-sources/bridge_cache.js` | il2cpp bridge speed-up: method and field lookups by name cached per class, so each call's NativeFunction is built once (ATB bar relayout at each swap ~165 -> ~58 ms). Always on |
| `mod-sources/home_music.js` | Home music box (Jabro's server build, from his PC source via `tools/android-home-music.py`; extracted from the 1.6.166 server script 11-28): track picker + controls row (prev, play/pause, next, shuffle, loop, BGM vol -/+). Android fixes 11-28: vol -/+ (OptionSettingSound.Clone is stripped on Android: CreateDefaultOptionSettingSound + CopyFrom fallback); closed-box title in its own clipped strip after the code, scrolling when too long. Key `homemusic`, pick `homemusictrack` |
| `mod-sources/home_wisp.js` | Home wisp (Jabro's server build, from his PC source via `tools/android-home-wisp.py`; extracted 11-28, unchanged): a drifting materia orb on Home, tap = a gift from our server (`GET /ec/wisp?claim=`). Key `homewisp`. Only while the hosts file points at our server |
| `tools/ffec_text.py` | offline lookup of game text / master data (costume, weapon, character names and ids); key read locally, never stored |
| `HANDOFF.md`, `COOP-TITLES-AND-LOBBY.md` | notes |

## Build
```bash
python3 mod-sources/make.py <ffec-core.js> <mod.js> bundled/ffec-mods.js <fastdl>
```
