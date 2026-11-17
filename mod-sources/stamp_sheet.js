// ---- ffec-stampsheet (phone, 11-04): the stamp sheet after a draw goes straight to its final stamp. Built on
// Reunion's "fast stamp sheet" (its PC core, "stampfast": game speed 3x from GachaStampSheetModalPresenter.PlayAnimations
// until the sheet takes taps again, SetTapDead(false), or closes, OnDestroy). Here the speed is SHEET_X, high enough
// that the stamps land almost at once, so the sheet opens on its last stamp (tester: "skip to the final stamp").
// 11-04 (tester: "the right speed ... but not automatic"): the stamps play normally; a tap anywhere on the screen while
// they play (the sheet itself ignores taps then) starts the 30x run to the last stamp. Taps are read once a frame
// (Canvas.SendWillRenderCanvases) from Unity's input - Input.GetMouseButtonDown(0), which a touch also counts as.
// Logged: how long the sheet's animation took, and the class's methods once (for a cleaner jump if speed isn't enough).
// ON unless "stampsheetskip": false in ffec-features.json. Logged as [stamp-sheet].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  var SHEET_X = 100;   // 11-04 (tester: "even faster"): Unity's top speed
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [stamp-sheet] " + s + "\n"); f.close(); } catch (e) {} }
  var on = true, readAt = 0;
  function isOn() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).stampsheetskip !== false; } catch (e) { on = true; }
    return on;
  }
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var time = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Time");
        var setTS = function (v) { time.method("set_timeScale").invoke(v); };
        var ssm = img.class("Command.OutGame.Gacha.GachaStampSheetModalPresenter");
        var fast = false, armed = false, was = 1, at = 0, shown = true;
        var inp = null;
        try { inp = I.domain.assembly("UnityEngine.InputLegacyModule").image.class("UnityEngine.Input").method("GetMouseButtonDown", 1); } catch (e) { wlog("! no Input.GetMouseButtonDown: " + e); }
        var tapped = function () { try { return inp ? !!inp.invoke(0) : false; } catch (e) { wlog("! tap read: " + e); inp = null; return false; } };
        var go = function () {
          armed = false;
          try { was = time.method("get_timeScale").invoke(); if (!(was > 0) || was > 4) was = 1; } catch (e) { was = 1; }
          fast = true; at = Date.now(); setTS(SHEET_X);
          wlog("stamp sheet - tapped, " + SHEET_X + "x to its final stamp");
        };
        var back = function (why) {
          if (armed) { armed = false; wlog("stamp sheet played out untapped (" + why + ")"); }
          if (!fast) return;
          fast = false; setTS(was);
          wlog("sheet animation done (" + why + ") after " + (Date.now() - at) + " ms - speed back to " + was + "x");
        };
        Interceptor.attach(ssm.method("PlayAnimations").virtualAddress, { onEnter: function () {
          if (!shown) { shown = true; wlog("sheet methods: " + ssm.methods.map(function (m) { return m.name + "(" + m.parameterCount + ")"; }).join(", ")); }
          if (!isOn() || fast) return;
          armed = true; at = Date.now();
        } });
        Interceptor.attach(I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").method("SendWillRenderCanvases", 0).virtualAddress, { onEnter: function () {
          if (armed && tapped()) go();
        } });
        Interceptor.attach(ssm.method("SetTapDead", 1).virtualAddress, { onEnter: function (a) {
          if ((a[1].toUInt32() & 255) === 0) back("taps on");
        } });
        Interceptor.attach(ssm.method("OnDestroy").virtualAddress, { onEnter: function () { back("sheet closed"); } });
        wlog("ready (on=" + isOn() + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 30000);
})();
