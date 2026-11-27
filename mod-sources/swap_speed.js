// ---- ffec-swapspeed (11-26, owner: "character swaps slow, especially compared to PC"): Character swap time, key "swaptime"
// (Mods > Battle > Battle Speed, stepper x1.00..x5.00 = 0.70..0.14 s; x1 = the game's own).
// A swap is a battle command, ChangeControlCharacterCommandEntity: built with _duration 0.7 s of battle time, and the new
// character can't act until its _elapsedTime reaches that (on-device 11-26: 15 swaps, all 0.700). The battle clock steps
// 1/30 s per update, at most one per frame, so on a phone drawing ~23 fps in a fight 0.7 s takes ~0.95 s real (PC: 0.7).
// OnStart sets _duration to the pick. The HUD has its own two waits (11-26 on-device: the skill bar still came at ~0.65 s,
// the swap button at ~1.5 s): CharacterStatusManager._changeControlShowDelay ("until the new control character's status
// appears") and _changeableDelay ("until switching is possible again"), awaited by UniTask.Delay in its Setup lambda. At each
// swap start (UserModel.StartChangeControlCharacter) the Player and Friend HUD managers (GetInstance, looked up fresh - never
// a kept pointer) get both scaled by pick / 0.7 (11-26 on-device: the Player one alone left a 2nd lambda, b__23, on the Friend
// one, waiting 0.5 + 0.5 s - the swap button came back at ~1.25 s even at x5; with both ~0.45 s). Enemy/Boss are left alone:
// theirs are 4.5 / 0.5 s, and scaling them too made the fight seem to pause and dim at each swap (owner, 11-26); its own values are kept and put back outside real solo fights. Real solo fights only (globalThis.ffecRealSolo, as battle turbo): co-op is left alone
// so the players stay in step. Logged as [swap-speed].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  var logs = 0;
  function log(s) { if (logs++ > 40) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [swap-speed] " + s + "\n"); f.close(); } catch (e) {} }
  var want = 0.7, readAt = 0;
  function wanted() {
    var t = Date.now(); if (t - readAt < 1000) return want; readAt = t;
    try { var v = Number(JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).swaptime); want = v >= 0.1 && v < 0.7 ? v : 0.7; } catch (e) {}
    return want;
  }
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image;
      var E = ACS.classes.filter(function (k) { return k.name === "ChangeControlCharacterCommandEntity"; })[0];
      if (!E) { log("NOT installed: no ChangeControlCharacterCommandEntity"); return; }
      var st = E.method("OnStart"), fd = E.field("_duration");
      // a hook overwrites 16 bytes: a shorter function would take the next one with it (11-26: a login hang from that)
      var p = st.virtualAddress;
      for (var i = 0; i < 4; i++) { var ins = Instruction.parse(p); if (/^(ret|b|br)$/.test(ins.mnemonic)) { log("NOT installed: OnStart too short to hook"); return; } p = ins.next; }
      var off = fd.offset, seen = 0, uf = 0, gameTL = null, inStart = false, dims = 0;
      // the swap's dim: OnStart plays a darkening post-process profile, PostProcessManager.PlayTemporaryProfileAsync(timeLayer,
      // duration, profile, curve) (11-26 on-device: the owner wanted the dim gone). Called from our OnStart (inStart), its
      // duration (s0) is cut to 1 ms: the fade is over on its first frame. Other callers (other effects) are left alone.
      try {
        var PPM = null; Il2Cpp.domain.assemblies.forEach(function (x) { if (!PPM) try { PPM = x.image.class("Command.PostProcessManager"); } catch (e) {} });
        var ptp = PPM.method("PlayTemporaryProfileAsync", 4), pq = ptp.virtualAddress, pok = true;
        for (var pi = 0; pi < 4; pi++) { var pin = Instruction.parse(pq); if (/^(ret|b|br)$/.test(pin.mnemonic)) pok = false; pq = pin.next; }
        if (!pok) log("! dim left alone: PlayTemporaryProfileAsync too short to hook");
        else Interceptor.attach(ptp.virtualAddress, { onEnter: function () {
          if (!inStart) return;
          try { var was = this.context.s0; this.context.s0 = 0.001; if (dims++ < 3) log("swap dim " + Number(was).toFixed(2) + " s -> off (now " + Number(this.context.s0).toFixed(3) + ")"); }
          catch (e) { if (dims++ < 3) log("! dim: " + e); }
        } });
      } catch (e) { log("! dim not installed: " + e); }
      try { var TMk = null; Il2Cpp.domain.assemblies.forEach(function (x) { if (!TMk) try { TMk = x.image.class("Command.TimeManager"); } catch (e) {} });
        var gG = TMk.method("get_Game"); gameTL = function () { return gG.invoke(); }; } catch (e) { log("! no Game time layer: " + e); }
      Interceptor.attach(st.virtualAddress, { onEnter: function (a) {
        try {
          var w = wanted(); if (w >= 0.7) return;
          if (globalThis.ffecRealSolo && !globalThis.ffecRealSolo()) return;
          var d = a[0].add(off), was = d.readFloat();
          if (!(was > w)) return;
          d.writeFloat(w);
          if (seen++ < 5) log("swap " + was.toFixed(2) + " s -> " + w.toFixed(2) + " s");
          this.unfreeze = true; inStart = true;
        } catch (e) { log("! " + e); }
      }, onLeave: function () {
        inStart = false;
        // OnStart stops the Game time layer (LocalTimeScale 0) for the whole swap - the fight's picture froze, then jumped
        // ahead (its logic, the GameLogic layer, kept going); 11-26 owner: "frames pause then skip ahead". Set back to 1.
        if (!this.unfreeze || !gameTL) return;
        try { var L = gameTL(); if (L && L.field("_localTimeScale").value === 0) { L.method("set_LocalTimeScale").invoke(1); if (uf++ < 3) log("swap: the fight's picture kept running"); } }
        catch (e) { if (uf++ < 3) log("! unfreeze: " + e); }
      } });
      // the HUD's waits, scaled at each swap start
      try {
        var CSM = ACS.classes.filter(function (k) { return k.name === "CharacterStatusManager"; })[0];
        var UM = ACS.classes.filter(function (k) { return k.name === "UserModel"; })[0];
        var gi = CSM.method("GetInstance", 1), sc = UM.method("StartChangeControlCharacter");
        var q = sc.virtualAddress, okSize = true;
        for (var j = 0; j < 4; j++) { var i2 = Instruction.parse(q); if (/^(ret|b|br)$/.test(i2.mnemonic)) okSize = false; q = i2.next; }
        if (!okSize) log("! HUD waits left alone: StartChangeControlCharacter too short to hook");
        else {
          var ORIG = {}, hl = 0;
          Interceptor.attach(sc.virtualAddress, { onEnter: function () {
            try {
              var w = wanted(), r = (w < 0.7 && !(globalThis.ffecRealSolo && !globalThis.ffecRealSolo())) ? w / 0.7 : 1, now = {};
              for (var hk = 0; hk < 2; hk++) {                         // HudKind Player, Friend (Enemy/Boss: see the header)
                var m = null; try { m = gi.invoke(hk); } catch (e) {}
                if (!m || m.isNull()) continue;
                var f1 = m.field("_changeControlShowDelay"), f2 = m.field("_changeableDelay"), k = m.handle.toString();
                if (now[k]) continue;
                now[k] = ORIG[k] || [f1.value, f2.value];              // a new battle's managers: only they are kept
                var a1 = now[k][0] * r, a2 = now[k][1] * r;
                if (Math.abs(f1.value - a1) > 1e-4 || Math.abs(f2.value - a2) > 1e-4) {
                  f1.value = a1; f2.value = a2;
                  if (hl++ < 8) log("HUD " + hk + " waits " + now[k][0].toFixed(2) + " / " + now[k][1].toFixed(2) + " s -> " + a1.toFixed(2) + " / " + a2.toFixed(2) + " s");
                }
              }
              ORIG = now;
            } catch (e) { if (hl++ < 8) log("! HUD waits: " + e); }
          } });
        }
      } catch (e) { log("! HUD waits not installed: " + e); }
      log("ready (" + wanted().toFixed(2) + " s; _duration at +0x" + off.toString(16) + ")");
    } catch (e) { log("NOT installed: " + (e.stack || e)); }
  }); }, 8000);
})();
