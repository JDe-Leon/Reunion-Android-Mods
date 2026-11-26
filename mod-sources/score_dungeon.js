// ---- Dungeon Ranking (ScoreDungeon) fix: make dungeon-ranking fights playable on-device, with carry-over and real scores.
// Reunion's private servers have no battle server, so dungeon-ranking fights 400 on room/solo/create -> "Under maintenance".
// Two parts, both under the "scoredungeon" switch (default on):
//   1. ENTRY ([score-dungeon]) - force the SetupBattleAsync branch so the fight loads on-device (PC's scoreboss).
//   2. END   ([dungeon-end])   - run ScoreDungeon's BattleEndAsync as Crisis's, so the party's HP/ATB/Limit/gauge carry
//      over between fights and the fight's own battle_input (real scores) is sent; tag the request dungeonType=3 so it
//      files under Dungeon Ranking. This is PC's ffec-dungeon-keep-party / scoreend.
// Not recoverable locally (battle-server only, same as PC): the dungeon-clear bonuses (Clear/Boss Takedown/Speed/Score
// Buff) and the final "super" boss's boosted value. Per-fight scores, carry-over and the Crisis-Level escalation do work.

// ---- part 1: ENTRY. In <SetupBattleAsync>d__1.MoveNext, for ScoreDungeon (DungeonType==3) the game sets
// SetupParameter.usesBattleServer (strb [,#0x42]) = 1 -> the battle-server room. We force the DungeonType register != 3 at
// the `cmp w?,#3` so b.ne is always taken -> the generic local path (same as Reunion's PC `cmp [rax+0x20],3; jne->jmp`).
(function scoreDungeonEntry() {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function dlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [score-dungeon] " + s + "\n"); f.close(); } catch (e) {} }
  function enabled() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).scoredungeon !== false; } catch (e) { return true; } }
  var I = globalThis.Il2Cpp;
  if (!I) { dlog("no Il2Cpp bridge"); return; }
  setTimeout(function () { I.perform(function () {
    try {
      var img = I.domain.assembly("Assembly-CSharp").image;
      var sm = null; img.classes.forEach(function (k) { if (k.name === "<SetupBattleAsync>d__1") sm = k; });
      var mn = sm && sm.methods.filter(function (x) { return x.name === "MoveNext"; })[0];
      if (!mn || mn.virtualAddress.isNull()) { dlog("! SetupBattleAsync MoveNext not found"); return; }
      var baseA = mn.virtualAddress;
      // scan: cmp w?,#3 then (within 6) strb w?,[x?,#0x42]
      var found = null, off = 0, cap = 0x2600;
      while (off < cap && !found) {
        var insn; try { insn = Instruction.parse(baseA.add(off)); } catch (e) { break; }
        if (insn.mnemonic === "ret") break;
        if (insn.mnemonic === "cmp" && /\bw\d+, #(0x)?3\b/.test(insn.opStr || "")) {
          var reg = (insn.opStr.match(/^(w\d+)/) || [])[1];
          var p = baseA.add(off + insn.size), ok = false;
          for (var i = 0; i < 6; i++) { var n2; try { n2 = Instruction.parse(p); } catch (e) { break; }
            if (n2.mnemonic === "strb" && /#(0x)?42\]/.test(n2.opStr || "")) { ok = true; break; } p = p.add(n2.size); }
          if (ok && reg) found = { off: off, reg: reg, xreg: "x" + reg.slice(1) };
        }
        off += insn.size;
      }
      if (!found) { dlog("! branch (cmp w?,#3 -> strb [,#0x42]) not found"); return; }
      dlog("branch @ MoveNext+0x" + found.off.toString(16) + " (DungeonType in " + found.reg + ")");
      var n = 0;
      Interceptor.attach(baseA.add(found.off), { onEnter: function () {
        if (!enabled()) return;
        try { if (this.context[found.xreg].toUInt32() === 3) { this.context[found.xreg] = ptr(0); if (n++ < 10) dlog("ScoreDungeon fight -> local (PC-style branch force)"); } }
        catch (e) { if (n++ < 3) dlog("! force: " + e); }
      } });
      dlog("ready (on): branch forced to the local path.");
    } catch (e) { dlog("! setup: " + (e.stack || e)); }
  }); }, 9000);
})();

// ---- part 2: END. Redirect DungeonTypeScoreDungeonBehaviour.BattleEndAsync -> DungeonTypeCrisisBehaviour.BattleEndAsync
// (both derive from DungeonTypeAnotherBehaviourBase, same signature, Crisis uses only base fields). ScoreDungeon's own end
// reads the party back from battle_info (only the battle server fills it -> party resets) and copies the reply's
// battle_input over the fight's numbers (-> 0 scores); Crisis's end keeps the party (carry-over) and sends the fight's own
// battle_input (real scores). Crisis tags the request dungeonType=Crisis(2); for a ScoreDungeon fight we force it to 3.
(function scoreDungeonEnd() {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function dlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [dungeon-end] " + s + "\n"); f.close(); } catch (e) {} }
  function enabled() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).scoredungeon !== false; } catch (e) { return true; } }
  var I = globalThis.Il2Cpp;
  if (!I) { dlog("no bridge"); return; }
  setTimeout(function () { I.perform(function () {
    try {
      if (!enabled()) { dlog("off"); return; }
      var img = I.domain.assembly("Assembly-CSharp").image;
      function resolve(full) {
        var c = null; try { c = img.tryClass(full); } catch (e) {}
        if (c && c.handle && !c.handle.isNull()) return c;
        var short = full.slice(full.lastIndexOf(".") + 1), hit = null;
        I.domain.assemblies.forEach(function (a) { try { a.image.classes.forEach(function (k) { if (!hit && k.name === short) hit = k; }); } catch (e) {} });
        return hit;
      }
      function method(k, nm) { for (var c = k; c; c = c.parent) { var x = c.methods.filter(function (y) { return y.name === nm; })[0]; if (x) return x; } return null; }

      var SD = resolve("Command.Dungeon.DungeonTypeScoreDungeonBehaviour");
      var CR = resolve("Command.Dungeon.DungeonTypeCrisisBehaviour");
      if (!SD || !CR) { dlog("! behaviour classes missing (SD=" + !!SD + " CR=" + !!CR + ")"); return; }
      var sdM = method(SD, "BattleEndAsync"), crM = method(CR, "BattleEndAsync");
      if (!sdM || !crM || sdM.virtualAddress.isNull() || crM.virtualAddress.isNull()) { dlog("! BattleEndAsync missing"); return; }

      // flag: at Crisis's BattleEndAsync entry, is `this` actually a ScoreDungeon behaviour (redirected)?
      var isSD = false, nFlag = 0;
      Interceptor.attach(crM.virtualAddress, { onEnter: function (a) {
        try { var nm = new I.Object(a[0]).class.name; isSD = (nm === "DungeonTypeScoreDungeonBehaviour"); if (nFlag++ < 4) dlog("BattleEndAsync this=" + nm + " -> ScoreDungeon=" + isSD); }
        catch (e) { isSD = false; }
      } });

      // force dungeonType=3 (ScoreDungeon) on the outgoing another/battle/end request for ScoreDungeon fights
      var PAE = resolve("Command.ApiNetwork.Api.PvtAnotherBattleEnd");
      var paeRA = PAE && method(PAE, "RequestAsync");
      if (paeRA && !paeRA.virtualAddress.isNull()) {
        var nFix = 0;
        Interceptor.attach(paeRA.virtualAddress, { onEnter: function (a) {
          try {
            if (!isSD) return;
            var req = a[0].add(0x80).readPointer();           // PostPvtAnotherBattleEndRequest
            if (req.isNull()) return;
            var was = req.add(0x58).readS32();                 // dungeonType_
            req.add(0x58).writeS32(3);                         // ScoreDungeon -> files under Dungeon Ranking
            if (nFix++ < 6) dlog("outgoing another/battle/end dungeonType was " + was + " -> 3 (ScoreDungeon)");
          } catch (e) { if (nFix++ < 3) dlog("! dungeonType fix: " + e); }
        } });
        dlog("PvtAnotherBattleEnd.RequestAsync hooked for dungeonType fix");
      } else dlog("! PvtAnotherBattleEnd.RequestAsync not found (dungeonType left as Crisis's)");

      // redirect SD.BattleEndAsync -> CR.BattleEndAsync (mirrors PC's jmp)
      dlog("SD.BattleEndAsync @ " + sdM.virtualAddress + "  CR.BattleEndAsync @ " + crM.virtualAddress);
      Interceptor.replace(sdM.virtualAddress, crM.virtualAddress);
      dlog("ready (on): ScoreDungeon BattleEndAsync -> Crisis (carry-over + real battle_input + dungeonType 3).");
    } catch (e) { dlog("! setup: " + (e.stack || e)); }
  }); }, 9500);
})();
