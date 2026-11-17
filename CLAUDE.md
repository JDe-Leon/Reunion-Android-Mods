# Notes for Claude sessions

Read `README.md` then `HANDOFF.md`. Open work is tracked as Forgejo issues on nyx/Reunion-Android-Mods.
The iOS port lives in nyx/Reunion-iOS-Mods and uses these files as its reference
(e.g. co-op hosting = max_damage.js sections 8 + 10).

## Rules
- NEVER commit APKs, .so/.dex, signing keys, logs, device serials or account IDs. `.gitignore` is a whitelist.
- Edit `mod-sources/`, rebuild `bundled/ffec-mods.js` with make.py, commit both together.
- Commit after each change confirmed on device; say what was verified and on what.
