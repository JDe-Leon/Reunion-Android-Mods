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
| `tools/ffec_text.py` | offline lookup of game text / master data (costume, weapon, character names and ids); key read locally, never stored |
| `HANDOFF.md`, `COOP-TITLES-AND-LOBBY.md` | notes |

## Build
```bash
python3 mod-sources/make.py <ffec-core.js> <mod.js> bundled/ffec-mods.js <fastdl>
```
