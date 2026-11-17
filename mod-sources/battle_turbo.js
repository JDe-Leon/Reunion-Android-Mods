// ---- ffec-battle-turbo (phone, 11-04): Reunion's "Battle turbo" (its ffec-battle-turbo.js, 1.6.140) - battle speed
// x1-x3 on top of the game's own speed setting, from the Mods tab's slider ("turbo" in ffec-features.json; 1 = off,
// 0.25 steps). Command.Battle.BattleSystem.ApplyBattleSpeedIndex: each time the game applies its speed setting,
// SettingData.Instance.timeScaleSetting.timeScales above index 0 (x1, kept) are multiplied, so the game's own speed
// button still works and turbo stacks on it. Only in a fight the phone simulates itself (lb_skip's real-solo test,
// globalThis.ffecRealSolo): co-op and server-run fights stay as the game sets them. PC-only bit dropped: Reunion's
// "only while the hosts file points at our server" (the phone only ever plays on our servers). Ranking times don't
// change (the game counts battle time on the same battle clock). Read again at each speed change: a new value applies
// from the next fight (or the next press of the game's speed button). Logged as [battle-turbo].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  function tlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [battle-turbo] " + s + "\n"); f.close(); } catch (e) {} }
  var MAX = 3;
  function mult() {
    var t = 1;
    try { t = Number(JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).turbo); } catch (e) { t = 1; }
    if (!(t >= 1)) return 1;
    return Math.min(MAX, Math.round(t * 4) / 4);
  }
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var sd = img.class("Command.Battle.SettingData");
        var orig = null, last = 1;
        Interceptor.attach(img.class("Command.Battle.BattleSystem").method("ApplyBattleSpeedIndex").virtualAddress, { onEnter: function () {
          try {
            var arr = sd.method("get_Instance").invoke().field("timeScaleSetting").value.field("timeScales").value;
            if (!orig) {
              orig = [];
              for (var i = 0; i < arr.length; i++) orig.push(arr.get(i));
              tlog("game's battle speeds [" + orig.join(", ") + "]");
            }
            var solo = typeof globalThis.ffecRealSolo === "function" && globalThis.ffecRealSolo();
            var m = solo ? mult() : 1;
            for (var j = 1; j < orig.length; j++) arr.set(j, orig[j] * m);
            if (m !== last) { last = m; tlog("x" + m + (m === 1 && !solo ? " (not a solo fight)" : "") + " -> [" + orig.map(function (v, k) { return (k ? v * m : v).toFixed(2); }).join(", ") + "]"); }
          } catch (e) { tlog("! " + e); }
        } });
        tlog("ready (turbo x" + mult() + ")");
      } catch (e) { tlog("NOT installed: " + e); }
    }, "main");
  }
  setTimeout(install, 30000);
})();
