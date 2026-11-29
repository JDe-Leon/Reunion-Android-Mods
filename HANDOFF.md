# FF7EC Reunion Android: de-protect, client mods and battle-server fixes

Private: for Reunion's server owner. It names Reunion's hosts and CA. Don't post it in public channels.

Written 2026-11-05 so you, or Claude Code on your PC, can bring this into Reunion's Android companion app and the
server without the earlier conversations. Open this folder in Claude Code and point it at this file.

Tested on a OnePlus 8 Pro (Android 13, unrooted, enforcing SELinux), game 4.0.x (the final build), against
Reunion's servers with a PC (Reunion PC client) in the same co-op rooms.

## 1. What changed compared with Reunion's companion app 1.6

Reunion app 1.6 (`ff7ec-reunion-android-v3`, see its `CHANGES-1.6.md`) does three things: DNS-only VPN to Reunion's
DoH, builds Reunion's CA into the game, and account upload. **All of that stays as it is.** What's new is in the
patch step only, and adds three things to the patched game:

| | Reunion 1.6 | New |
|---|---|---|
| CA in the game (network security config) | yes | same |
| De-protect (game's anti-tamper never loads) | no | `classes8.dex` replaced |
| Mod loader | no | Frida gadget added to the arm64 split as `libffecmods.so` + its config |
| Mods script | no | `ffec-mods.js` added to the base APK, copied to the game's files at start |
| In-game Mods tab (Settings → Mods, a switch per mod) | no | part of the script |
| Co-op host on a phone, Max Damage on a phone, battle-server certificates | no | part of the script |

The work was done in a sibling app (`ff7ec-reawakened-android`, the same code base as Reunion's, pointed at a PC
instead of Reunion's DoH). `app-changes/` has its `GamePatcher.java` and `GameSetup.kt`, plus
`GamePatcher.reunion-1.6-to-new.diff` against Reunion 1.6's `GamePatcher.java`. Some of that diff is Reawakened-only
(it fetches the CA from the player's PC, keeps user CAs as a fallback, names the resource `reawakened_ca`); the
parts to take are listed in section 4.

## 2. The de-protect

The game ships with a packer (ByteDance `com.pgl.ssdk`): its start-up class `EntryApplication` (in `classes8.dex`)
calls `util001.framework.load.entry()`, which loads the native `lib__57d5__` anti-tamper. That library kills a
re-signed or modified game and, before the Java side starts, fills 803 Java string fields
(`util001.framework.init.AA` … `GA`) that the packer moved out of the code.

The whole de-protect is **one replacement `classes8.dex`** (`bundled/classes8.dex`, source in `deprotect-src/`).
Nothing else in the game changes: manifest, other dex files and all native libraries stay byte-identical.

- `EntryApplication` is rebuilt without the `entry()` call, so `lib__57d5__` never loads: no anti-tamper.
- The 7 string classes get a static initializer that sets every field to a non-null placeholder
  (`"u_<Class>_<field>"`). Without it they stay null and Firebase / androidx crash on start-up. Firebase must still
  start, because the game's il2cpp code calls Firebase (messaging, Crashlytics) through C++.
- A full play-through (download, fights, menus; 267k log lines) showed no crashes and no game exceptions. Only two
  placeholders are ever read, both by the ironSource ads SDK, which then stays off. That's the only side effect.
- `EntryApplication` also does `System.loadLibrary("ffecmods")` (in a try/catch, so a game without the loader still
  starts) and, before that, copies the mods script into place (section 3).
- The dex is made for this game build. The game is end-of-service, so the build won't change.

## 3. How the mods get into the game

1. **Loader:** `bundled/libffecmods.so` is a Frida gadget (17.22.2, arm64). The patch adds it to the arm64 split as
   `lib/arm64-v8a/libffecmods.so`, stored and page-aligned so it loads straight from the APK, with its config next to
   it as `lib/arm64-v8a/libffecmods.config.so`:
   ```json
   {"interaction":{"type":"script","path":"/data/data/com.square_enix.android_googleplay.ff7ecww/files/ffec-mods.js"}}
   ```
2. **Script:** the patch adds `bundled/ffec-mods.js` to the base APK as the Java resource `ffecmods/ffec-mods.js`.
   At every start the de-protected `EntryApplication` copies it to `/data/data/<game>/files/ffec-mods.js`. If
   `/storage/emulated/0/Android/data/<game>/files/ffec/ffec-mods.js` exists, that copy wins instead (handy for
   testing a new script with adb, no re-patch).
3. **Switches and log:** the Mods tab saves to `.../Android/data/<game>/files/ffec/ffec-features.json` (the same keys
   as Reunion's PC `features.json` where a mod exists on both). Every mod logs to ONE file, `Reunion-log.txt`, in the same
   folder (11-26, `mod-sources/one_log.js`: per launch a header with phone, script, settings, and the previous launch's
   run time, crash dump and logcat errors; copied to `Download/Reunion-log.txt` where players can reach it). That copy is
   the first thing to ask a player for when something goes wrong. The script creates that folder
   on start (a fresh install doesn't have it).

The script is about 490 KB: frida-il2cpp-bridge (cut from Reunion's PC `ffec-core.js`) plus the mods. It works by
il2cpp class and method names, not addresses, except where noted.

## 4. Bringing it into Reunion's app

**Already built: `FF7EC-Reunion-1.7.1.apk` in this folder** (versionCode 9, signed with Reunion's key, so it installs
over 1.6 and 1.7). It was built from the 1.6 you ship, not from source: the source I had (`ff7ec-reunion-android-v3`, from
10-10) has no `LinkIntake` (the `ff7ecreunion://` link from my.example.invalid) and an older MainActivity and account
upload. So I decoded your shipped 1.6 with apktool, replaced only `GamePatcher`, `GameSetup` and `InstallReceiver`
with the ones compiled from `app-changes/reunion-1.7/`, added the three assets, changed one string (the "Patched by an
older version of this app" line now ends "Patch it again to add the mods."), and rebuilt. Everything else, the link
feature included, is your 1.6 byte for byte. What 1.7 does differently:

- Patching adds the de-protect, the mod loader (arm64 split) and the script, as described below.
- `GamePatcher.hasMods(base)` is new. `GameSetup.state()` returns `PATCHED_OLD` for a game that 1.6 patched (it has
  the CA but no `ffecmods/ffec-mods.js`), so those players see "Patch it again" and update in place, keeping their login.
- Free-space check is 100 MB over the game's size (was 50): the arm64 split is copied once more while the loader is
  added.

Tested on the PC with the same code: a 1.6-patched base re-patched by 1.7 comes out with the CA once, the de-protect
`classes8.dex`, the script, `libffecmods.so` stored and 4096-aligned, both APKs aligned and signed (v2+v3).
Patching it a second time gives the same result. Tested on a phone (OnePlus 8 Pro, Android 13): a 1.6-patched game
re-patched by 1.7 started with every mod ready.

**1.7.1 (2026-11-05) fixes two install-step problems found in testing; nothing else changed:**

- After Android's install (and Play Protect's scan, when it shows), the app still said "Game not installed" until the
  player tapped the button again. `InstallReceiver` now brings the app back to the front when the result comes in, so
  the screen rechecks by itself. (Already in the 1.7 sent earlier.)
- On MuMu Player (PC emulator), and other setups that give each app its own window/display, Android's "Install this
  app?" prompt opened in a window the player never saw, so the patched game seemed to never install. `GameSetup.install`
  now records the app's display, and the receiver opens the prompt (and the app) there
  (`ActivityOptions.setLaunchDisplayId`). Tested on MuMu: the prompt opens in the app's window; the game installed and
  runs with every mod ready (MuMu runs the game's arm64 code through its translator; the mods work there too).

Both changes are in `GameSetup.kt` (in `app-changes/reunion-1.7/`); `MainActivity` and the rest are untouched.

If you'd rather build from your own source, the steps below are what changed; `app-changes/reunion-1.7/` holds the
two files as they are in 1.7.


In Reunion 1.6's code (`com.ff7ec.reunion`):

1. Put the three files from `bundled/` in `app/src/main/assets/`: `deprotect/classes8.dex`,
   `mods/libffecmods.so`, `mods/ffec-mods.js`.
2. `GamePatcher.java`: take from the new one
   - the `patchBase(in, out, caDer, deprotectDex, modScript, progress)` overload: replace `classes8.dex` with
     `deprotectDex`, and add `modScript` as the stored entry `ffecmods/ffec-mods.js` (skip any old copy of it);
   - `addEntries(in, out, map)`: copies a split without its signature and adds stored entries;
   - the `Counting` output stream and `align(...)`: stored entries, and native libraries above all, must be
     4-byte aligned, `.so` files 4096-byte aligned, or Android won't load them from the APK.
3. `GameSetup.kt`: read the three assets; call the new `patchBase` with them; for the split whose name contains
   `arm64_v8a`, run `addEntries` with `libffecmods.so` and the config above before signing it. See the new
   `GameSetup.kt` around "De-protecting".
4. Keep signing as it is. Reunion's shared patch key means players already on 1.6 update in place (no uninstall,
   no data loss).
5. The app grows by about 26 MB (the gadget).

In 1.7 this is done with `hasMods(base)` (the script in the base APK), so a 1.6-patched game is offered a re-patch.

## 5. The mods

All are on by default except where noted, and each has a switch in the Mods tab.

| Mod (switch) | What it does |
|---|---|
| Buff icon rows (`iconrows`) | Every buff/debuff/status icon shown at once in rows, instead of pages of 6; panels laid out for any screen width |
| Buff timers (`bufftimers`) | A countdown on each icon for its last 9 seconds |
| Even ATB segments (`atbeven`) | Extra ATB (memoria etc.) gets segments as wide as the normal ones |
| Limit break skip (`lbskip`) / boss skill skip (`bossskip`) | Tap to race limit breaks and boss skills to their end; damage numbers stay readable; in-battle movie skip |
| Battle Turbo (`turbo`) | A slider, x1 to x3 in 0.25 steps, on top of the game's speed button. Solo fights only |
| Draw intro (`drawoutfit`, `drawoutfitmix`, `drawch_*`) | The draw intro's swordsman: Cloud, Zack, young Sephiroth, Sephiroth, Angeal, Glenn or Matt, in their own outfits and swords; the giant is randomly Iron Giant, Astral Iron Giant or Unyielding Giant |
| Stamp sheet (`stampsheetskip`) | Tap during the stamp sheet after a draw to race to the final stamp |
| Notices (`noticesnew`) | The notices window opens by itself only when there's an unread notice |
| Faster downloads (`fastdl`) | 32 parallel asset downloads at start-up instead of 8 |
| Max Damage (`maxdamage`) | The Max Damage Challenge, fought on the phone (see 6.1) |
| Co-op host (`coophost`, no Mods tab row) | Phone hosts co-op rooms (see 6.3) |

Sources are in `mod-sources/`. `make.py` builds the script from them plus three files that aren't in this package:
Reunion's PC `ffec-core.js`, and `ffec-all-buff-icons.js` and `ffec-fast-downloads.js` from Ed's Reawakened build:
```
python make.py <ffec-core.js> <ffec-all-buff-icons.js> ffec-mods.js <ffec-fast-downloads.js>
python make_companion.py ffec-mods.js ffec-mods.companion.js
```
`draw_outfit.js` is `draw_outfit.tpl.js` with `__DRAWDATA__` replaced by `drawdata.json`.

### 5.1 The server script is the base (11-28)
Jabro serves this bundle from the server (manifest `https://edge.example.invalid/modder/manifest`, key `android`; 7.5).
On 11-28 `bundled/ffec-mods.js` was set to his served 1.6.166 file (all our mods + his Home music box controls and
Home wisp), and those two modules were extracted to `mod-sources/home_music.js` / `home_wisp.js` (port markers in the
bundle, so `tools/port_ios.py splice` replaces them in place). **Before new work, diff the served file against the
repo bundle** - his server-side changes land there first. Release copy for him: `C:\Ever Crisis\server-scripts\android\`.

Changes made on top of 1.6.166 (commit 2e00d64), for porting to iOS:
- **Log redirect** (`one_log.js`, "the old per-mod files go here"): Frida's `File` is wrapped before any mod runs, so a
  write to `ffec/ffec-gadget.log`, `ffec-reunionpc.log` or `ffec-pcskips.log` goes to `Reunion-log.txt`. The music box
  and wisp log to `ffec-gadget.log`, which one_log deletes 30 s in - their lines were lost. Header line: "[log] mods
  writing the old per-mod files (ffec-gadget.log etc.) write here".
- **Music box BGM -/+** (`home_music.js`, `setVol`, "Clone is stripped"): `OptionSettingSound.Clone` doesn't exist in the
  Android build ("couldn't find non-static method Clone"); a copy is made with `CreateDefaultOptionSettingSound()` +
  `CopyFrom(current)`, else the current object is changed. Then saved and applied as before. Check iOS has `Clone`.
- **Music box title strip** (`home_music.js`, "the title strip", `mqBuild` / `mqSet`): the closed box's big label shows
  the code only; the title is a new TextMeshProUGUI in a RectMask2D strip starting just past the widest code
  ("FF7 000" etc., measured with GetPreferredValues). Wider than the strip: text = title + 8 nbsp + title, moved left
  by a 40 ms timer at 45 px/s, 1.5 s hold each round (seamless loop). Falls back to the old one-label layout.

## 6. Battle servers and co-op (client side, all in the script's `max_damage.js`)

### 6.1 Max Damage Challenge
The game asks for a solo battle-server room for it. Like Reunion's PC core, the phone fights it itself: the party
screen's `UsesBattleServer` off, `ConnectBattleServerAsync` skipped, the fight set up with logic on the client. The
score goes to the server in the end request's battle id as `id + (score << 20)`, the same as the PC core.

### 6.2 Battle-server certificates
The game's battle-server connections (YetAnotherHttpHandler, a Rust TLS library,
`libCysharp.Net.Http.YetAnotherHttpHandler.Native.so`) trust only the game's own built-in root, not Android's
store and not the network security config, so the APK patch can't fix them.
- Every client config gets ISRG Root X1 (Let's Encrypt) and "FF7EC private server CA" added to its roots.
- For hosts ending in `.example.invalid` only, the certificate check is switched off, at both the C# call
  (`yaha_client_config_skip_certificate_verification`) and in the library at client build time
  (`yaha_build_client`), because the co-op CA ("FF7EC Reunion Coop CA") isn't available to the client. This is
  the same rule as Reunion's PC co-op mod. If you give the battle servers a certificate from the private CA or
  Let's Encrypt, the skip can go.
- The library hooks use fixed offsets for this game's copy of the library (4.0.10 arm64), checked against its
  first instructions before hooking; a different build is left alone and logged.

### 6.3 Phone as co-op host (ported from Reunion's PC co-op mod, "BOSS" mode)
Whoever opened the room hosts. The fight runs on the host's engine, every command goes out through the hub
(`AddDebugCommand`, sent through the hub client's generic writer by method id, because the Android game has no
`AddDebugCommand` / `OverwriteRoomCharacter`), and guests' actions come back through `OnAddCommands`.
Things the phone needed that the PC mod didn't:
- **Fighters:** the game reads the room's fighters from `BattleServerProxy.GetBattleCharacterInfoTupleList`, which
  only a server with a stat engine fills. The phone builds them from each player's `UpdateParty` with the game's own
  `BattleWork.CreateBattleCharacterInfo`.
- **Each player controls their own character:** the hosted fight runs as a real multi-player fight
  (`SetupUserModels` multi path, which needs `BattleServerProxy` lent), and each character's owner is set from the
  fighter list slot (`CharacterManager.CreatePlayer(battleUserId, ...)`). Matching is by fighter entry, so two
  players can bring the same character. Without this the guest has no character and the game crashes on any enemy
  death.
- **Results numbers:** the game's own report builder (`ToBattleInput`) always fails, on PC too, because the game
  ships a cut-down Google.Protobuf (`DescriptorReflection` type init fails). That's why co-op showed Total Damage 0.
  The phone builds the report from the fight's `BattleScore` fields by name, per player with
  `CreateTotalBattleScore(int[] characterIds)`, and sends it at fight end as `UpdateDebugInfo`:
  ```json
  {"coopResult":"Win","party":{BattleInput JSON},"players":{"<battleUserId>":{BattleInput JSON}, ...}}
  ```
  Score field names differ from the report's for some stats (for example `maxDamageOnSkill` → `maxBlowDamage`);
  those are mapped.
- **Retry:** the results screen's "next room closes" countdown greyed out retry on the host, because the fight's
  battle-server flag was off. The flag goes back on when the room switches to End. Retry now works on both.

Tested phone-host with a PC guest: targets, own-character control, enemy deaths, per-player damage on the results
screen, two players with the same character, retry back to the lobby. Not tested: phone as guest of a phone, more
than two players.

## 7. Server work

### 7.1 Results titles (all players get Ace) — the main one
Full spec: `COOP-TITLES-AND-LOBBY.md`. In short: the host's report already carries every player's numbers
(`players[uid]`); Reunion's server uses only `totalDamage` and gives everyone Ace. It needs Reawakened's rule: each
player gets the first category, in a fixed order, where they lead the room (ties count, value above 0), else
TotalDamage. Then fill `contribution_info_map[<display id>]` with that type, the value and Gold. Confirmed with a
real report: Cloud's player should get Ace (932,528 damage) and Aerith's Healer (24,593 HP), but both got Ace.

### 7.2 A player who leaves a lobby stays listed
Also in `COOP-TITLES-AND-LOBBY.md`. The room's `RoomMembers` property never changes after a member leaves (or
disconnects), so the others keep showing them. On leave or disconnect, drop the member and their party entry, and
push the updated room properties to everyone left.

### 7.3 Host leaving mid-fight ends the fight for everyone
The fight runs on the host's phone or PC, so if the host leaves there's nothing to carry it on. Handling it would
need the server to pick a new host and tell the clients, or end the fight cleanly for the guests with a result.
Not worked on.

### 7.4 Ideas the server could take further
- A small features endpoint the script reads at start (Ed's Reawakened serves `GET /reawakened/features` with
  `{"version":1,"fastdl":true,"max_downloads":32}`), so you can switch client mods on or off for everyone from the
  server.
- (Done since: see 7.5.)

### 7.5 Script updates from the server (Android: live; iOS: loader built, 11-18)
Players never need a new app or IPA for a script change. Each device's loader reads the PC launcher's manifest at
`https://edge.example.invalid/modder/manifest` and looks only at its own key, so publishing one platform's script
touches no one else:

```json
{ "version": "...", "files": { ...PC files... },
  "android": { "ffec-mods.js": "<sha256 of /modder/android/ffec-mods.js>" },
  "ios":     { "ffec-mods.js": "<sha256 of /modder/ios/ffec-mods.js>" } }
```

**To release a script:** upload it to `/modder/<android|ios>/ffec-mods.js`, then put the SHA-256 of *that exact
uploaded file* under its key. Hash the file you upload, not a git checkout: git stores LF, the served Android file has
some CRLF lines, so they hash differently. A mismatched hash is ignored ("download does not match the manifest").

What the loaders do (Android: Reunion 1.7.3's `classes8.dex`; iOS: `ff7ec-ios-build/Frameworks/ffec-loader.js`):
- at start, run (1) the testing copy `.../ffec/ffec-mods.js` if present, else (2) the downloaded update if its hash
  checks out and it isn't marked bad, else (3) the script inside the app;
- shortly after start, fetch the manifest; a new hash is downloaded, checked, and **runs from the next start**;
- the server naming the app's own built-in script drops the downloaded update;
- each start of an update counts; after 90 s it is "counted fine". 3 starts in a row that never got there mark that
  hash bad (back to the built-in script) until the server names another one;
- `ffec/no-update` turns checking off; `ffec/update-url.txt` points it at another base URL (testing);
- log: `ffec/ffec-update.log` (Android: Android/data/<game>/files/ffec; iOS: the app's Documents/ffec).

A testing copy stops the device from using server updates (on purpose). Delete it to follow the server again.

Ready to publish (11-18), in `C:\Ever Crisis\server-scripts\`:
- `android/ffec-mods.js`: your 11-17 script (2ff068cf) + the co-op limit-combo fix (4 lines; see the commit
  "Co-op host: don't relay SpecialGaugeSync"). sha256 `d1dd6f7fbc3abab738fc0ecb54a02226d14a4de3a706a94b0680a6902d48040a`.
- `ios/ffec-mods.js`: the iOS bundle with co-op. sha256 `4bee1bea9d3db5e84fef0cf31434ac989bd09a5abc4f148add8c8ca8741aa9e0`.
  Only iOS players on the updater ship IPA ever read it; adding the `"ios"` key changes nothing for Android or PC.

## 8. Files in this folder

| Path | What |
|---|---|
| `HANDOFF.md` | This file |
| `COOP-TITLES-AND-LOBBY.md` | Server spec: results titles, lobby member list |
| `FF7EC-Reunion-1.7.1.apk` | Reunion app 1.7.1, built from your 1.6 plus the patch step (section 4) |
| `app-changes/` | The new `GamePatcher.java`, `GameSetup.kt`, and the diff against Reunion 1.6's `GamePatcher.java` |
| `app-changes/reunion-1.7/` | Reunion's own `GamePatcher.java` and `GameSetup.kt` as they are in 1.7.1 |
| `bundled/` | `classes8.dex` (de-protect), `libffecmods.so` (Frida gadget 17.22.2 arm64), `ffec-mods.js` (the built script) |
| `deprotect-src/` | Java source of the replacement `EntryApplication` and the 7 string classes; `initfields.json` (field layout) |
| `mod-sources/` | The mod sources and build scripts (section 5) |
