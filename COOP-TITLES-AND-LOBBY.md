# Co-op titles (Ace, Healer, Cheerleader, ...): what the server needs

Private: names Reunion. Share directly with Jabro, not in public channels.

## What happens now

The host's game sends a numbers report at the end of a co-op fight. Reunion's PC co-op mod sends one, and so does the
Android phone build. The report goes over the hub as an `UpdateDebugInfo` string:

```json
{"coopResult":"Win",
 "party":   { BattleInput JSON for the whole party },
 "players": { "<battleUserId>": { BattleInput JSON for that player's characters }, ... }}
```

Total Damage now shows correctly on the results screen, so the server reads `players[uid].totalDamage`. But every
player gets the **Ace** title, with gold or silver by damage rank. This happens even when one player clearly led
healing or buffs.

Example (phone host, 2026-11-04): Cloud did 4.96M damage with a 1.87M max hit. Aerith did the party's 32,557 HP of
healing and 4 buffs. Both got Ace.

## What the title should be (the rule from Reawakened's server)

Each player gets one title: the first category in this order in which they have the **highest value in the room**.
Ties count as leading, and the value must be above 0. A player who leads nothing gets TotalDamage with their own
damage.

```
TotalDamage, MaxBlowDamage, TotalHpHeal, BuffSuccessCount, DebuffSuccessCount, StatusConditionSuccessCount,
TacticsSwitchingCount, NotesBreakCount, LimitBreakCount, LimitComboCount, WeakElementHitCount,
TacticsLevelMaxCount, TotalStatusConditionHealCount, TotalAtbCost, BuffOffsetCount, DebuffOffsetCount
```

So the top damage dealer is Ace. The other player gets Crusher for the biggest single hit, Healer for the most
healing, Cheerleader for the most buffs, and so on.

## Category ↔ report field (`Command.Enums.MultiBattleContributionType`)

The enum names match the report's BattleInput JSON field names one to one:

| value | contribution type | report field (`players[uid].…`) |
|---|---|---|
| 1 | TotalDamage (Ace) | `totalDamage` |
| 2 | MaxBlowDamage (Crusher) | `maxBlowDamage` |
| 3 | NotesBreakCount | `notesBreakCount` |
| 4 | WeakElementHitCount | `weakElementHitCount` |
| 5 | TotalHpHeal (Healer) | `totalHpHeal` |
| 6 | TotalStatusConditionHealCount | `totalStatusConditionHealCount` |
| 7 | TotalAtbCost | `totalAtbCost` |
| 8 | LimitBreakCount | `limitBreakCount` |
| 9 | LimitComboCount | `limitComboCount` |
| 10 | TacticsSwitchingCount | `tacticsSwitchingCount` |
| 11 | TacticsLevelMaxCount | `tacticsLevelMaxCount` |
| 12 | BuffSuccessCount (Cheerleader) | `buffSuccessCount` |
| 13 | BuffOffsetCount | `buffOffsetCount` |
| 14 | DebuffSuccessCount (Trickster) | `debuffSuccessCount` |
| 15 | DebuffOffsetCount | `debuffOffsetCount` |
| 16 | StatusConditionSuccessCount | `statusConditionSuccessCount` |

A field that is 0 is left out of the JSON (protobuf JSON style), so treat a missing field as 0.

## Where it goes in the response

These go in the multi-battle end response (`event/multi/battle/end` or `area/multi/battle/end`). For each member,
`contribution_info_map[<their display id>]` gets:

- `contribution_type` = the title category (table above)
- `contribution_value` = their value in that category (the number shown under the title)
- `contribution_award_type` = `Gold` (3); `Silver` is 2 and `Bronze` is 1. Reawakened gives every member Gold.
  Whether official servers ranked them is unknown, but the title itself is the part that is wrong now.

The map key must be the member's display id, exactly as in their `user_infos[].display_user_id`.

## Reference code (Reawakened, Python)

`ECReawakened-v0.1.8/engine/coop.py`:
- `titles(stats_by_member)`: the rule above. Here `stats_by_member` is `{battleUserId: {contributionType: value}}`;
  for Reunion, build it from `players[uid]` with the table.
- `party_result(...)`: fills `contribution_info_map`.

Reawakened counts the numbers itself from the relayed fight commands (`track`). Reunion already has them in the
host's report, so only `titles` and the map fill are needed.

## Check before relying on per-player numbers

The phone's per-player blocks come from the game's own score model (`CreateTotalBattleScore(int[] characterIds)`).
Confirmed 2026-11-04 (phone host): healing lands in the healer's own block. Rook's Cloud did the damage and Nyx's
Aerith did all the healing; the report the hub got:

```json
"players": {
  "8635122456543729339": {"totalDamage":932528,"maxBlowDamage":677371,"totalAtbCost":8,"totalTakenDamage":2558,
                          "tacticsLevelMaxCount":1,"totalBattleMsec":20944},
  "6832041487944775217": {"totalDamage":9132,"totalHpHeal":24593,"maxBlowDamage":4621,"totalAtbCost":10,
                          "totalTakenDamage":3083,"tacticsLevelMaxCount":1,"totalBattleMsec":20944}}
```

With the rule above, Rook should get Ace (TotalDamage 932,528) and Nyx should get Healer (TotalHpHeal 24,593). Both got Ace.

---

# Also seen (2026-11-04): a player who leaves the lobby stays listed for the others

Phone (Rook) opens a co-op lobby, the PC (Nyx) joins by lobby id, then leaves the lobby on the PC. The PC leaves
normally, but the phone keeps showing Nyx in the lobby. This happens before any fight and again after a retry.

What the phone's log shows: the room member list it gets from the hub (`OnUpdateProperties` → `RoomMembers`) goes from
`[Rook]` to `[Rook, Nyx]` when Nyx joins, then **never changes again**. Neither the phone build nor the PC
co-op mod touches leaving, so the lobby's member list is never updated after a leave. Either the hub doesn't drop the
member when they leave (or when their hub connection closes), or it drops them but sends no new properties to
the others.

Expected: on leave or disconnect, remove that member from the room's `RoomMembers` (and their party entry), then push
updated room properties to everyone still in the room.
