// ---- ffec-fps (11-26, owner, as iOS ff7ec-ios-build 085cf94): Frame Rate 30 / 60 / 120 (Mods > Menus > Display, pips;
// key "fps", default 30 = the game's own). The game targets 30 (SystemOperator.DefaultFrameRate) and sets it through
// Application.set_targetFrameRate; that call is hooked and given the picked rate instead. A pick in the menu applies at
// once (globalThis.ffecSetFps, called by the Mods tab). Unity time-slices loading per frame, so a higher rate also
// loads faster (iOS: battle -> Home ~11 s -> ~6 s at 120). 120 needs the phone to give the game a 120 Hz screen:
// 11-26 on-device (OnePlus 8 Pro, Android 13, set to 120 Hz): the phone held this game's window at 60 Hz (OnePlus caps
// games that are not on its own list; the shade, pulled down, went 120) - target 120 still ran at 60. Unity's
// Screen.SetResolution(.., 120) changed nothing, nor did adb's min_refresh_rate. What works: the window's own
// LayoutParams.preferredRefreshRate = 120, set on Android's UI thread (Unity's AndroidJNI + CreateJavaRunnable) - the
// display went 120 and the owner's overlay showed 120. Owner: only as a fallback - 2 s after a pick above 60 the screen's
// own rate is read (Display.getRefreshRate); only if it is below the pick is the window asked. 30/60 clear it.
// "measured N fps" in the log.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", LG = GD + "/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [fps] " + s + "\n"); f.close(); } catch (e) {} }
  function pick() { try { var v = Number(JSON.parse(File.readAllText(GD + "/ffec-features.json").replace(/^﻿/, "")).fps); return v === 60 || v === 120 ? v : 30; } catch (e) { return 30; } }
  var want = pick(), T0 = globalThis.ffecStartMs || Date.now();
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var App = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Application");
      var setM = App.method("set_targetFrameRate", 1), logs = 0;
      var at = setM.virtualAddress;
      Interceptor.attach(at, { onEnter: function (a) {
        var asked = a[0].toInt32();
        if (want !== 30 && asked > 0 && asked !== want) { a[0] = ptr(want); if (logs++ < 6) log("game asked " + asked + " fps -> " + want); }
      } });
      // the window's preferred refresh rate (see the header), on the UI thread; a Java Runnable from Unity's helper
      var winHz = (function () {
        try {
          var img = Il2Cpp.domain.assembly("UnityEngine.AndroidJNIModule").image, J = img.class("UnityEngine.AndroidJNI"), JV = img.class("UnityEngine.jvalue");
          var H = img.class("UnityEngine.AndroidJNIHelper"), RK = img.class("UnityEngine.AndroidJavaRunnable");
          var M = function (n) { return J.methods.filter(function (m) { return m.name === n; })[0]; }, S_ = function (t) { return Il2Cpp.string(t); };
          var args = function (list) { var a = Il2Cpp.array(JV, list.length); for (var i = 0; i < list.length; i++) a.handle.add(0x20 + i * 8).writePointer(list[i]); return a; };
          var exc = function (where) { var ex = M("ExceptionOccurred").invoke(); if (ex.isNull()) return false; M("ExceptionClear").invoke(); log("! window: java exception at " + where); return true; };
          var rate = 0, act = null;
          // 11-26 on-device (crashed when the request was made 2 s after the delegate): nothing in the game holds the
          // delegate, so its GC freed it before Android ran it. One delegate per request, pinned until it has run.
          var pins = [];
          var body = function () {                                     // runs on Android's UI thread
            try {
              var aC = M("FindClass").invoke(S_("android/app/Activity")), wC = M("FindClass").invoke(S_("android/view/Window")), lC = M("FindClass").invoke(S_("android/view/WindowManager$LayoutParams"));
              var win = M("CallObjectMethod").invoke(act, M("GetMethodID").invoke(aC, S_("getWindow"), S_("()Landroid/view/Window;")), args([]));
              var lp = M("CallObjectMethod").invoke(win, M("GetMethodID").invoke(wC, S_("getAttributes"), S_("()Landroid/view/WindowManager$LayoutParams;")), args([]));
              M("SetFloatField").invoke(lp, M("GetFieldID").invoke(lC, S_("preferredRefreshRate"), S_("F")), rate);
              M("CallVoidMethod").invoke(win, M("GetMethodID").invoke(wC, S_("setAttributes"), S_("(Landroid/view/WindowManager$LayoutParams;)V")), args([lp]));
              if (!exc("setAttributes")) log("window: preferred refresh rate " + (rate ? rate + " Hz" : "cleared (the phone's own)"));
            } catch (e) { log("! window: " + e); }
          };
          var displayHz = function () {                                // the screen's current rate (any thread)
            if (!act) return 0;
            var aC = M("FindClass").invoke(S_("android/app/Activity")), wmC = M("FindClass").invoke(S_("android/view/WindowManager")), dC = M("FindClass").invoke(S_("android/view/Display"));
            var wm = M("CallObjectMethod").invoke(act, M("GetMethodID").invoke(aC, S_("getWindowManager"), S_("()Landroid/view/WindowManager;")), args([]));
            var dp = M("CallObjectMethod").invoke(wm, M("GetMethodID").invoke(wmC, S_("getDefaultDisplay"), S_("()Landroid/view/Display;")), args([]));
            var hz = M("CallFloatMethod").invoke(dp, M("GetMethodID").invoke(dC, S_("getRefreshRate"), S_("()F")), args([]));
            return exc("getRefreshRate") ? 0 : hz;
          };
          var findAct = function () { if (!act) { var up = M("FindClass").invoke(S_("com/unity3d/player/UnityPlayer"));
            act = M("NewGlobalRef").invoke(M("GetStaticObjectField").invoke(up, M("GetStaticFieldID").invoke(up, S_("currentActivity"), S_("Landroid/app/Activity;")))); } };
          var post = function (hzWanted) {                             // main thread
            rate = hzWanted; findAct();
            var pin = null, run = Il2Cpp.delegate(RK, function () {
              try { body(); } finally { setTimeout(function () { try { pin.free(); } catch (e) {} pins.splice(pins.indexOf(pin), 1); }, 5000); }
            });
            pin = run.ref(true); pins.push(pin);
            var r = H.method("CreateJavaRunnable").invoke(run), aC = M("FindClass").invoke(S_("android/app/Activity"));
            M("CallVoidMethod").invoke(act, M("GetMethodID").invoke(aC, S_("runOnUiThread"), S_("(Ljava/lang/Runnable;)V")), args([r]));
            exc("runOnUiThread");
          };
          return { post: post, displayHz: function () { findAct(); return displayHz(); } };
        } catch (e) { log("! window setup: " + e); return null; }
      })();
      var winSet = null;
      var apply = function (why) { Il2Cpp.perform(function () {
        try {
          setM.invoke(want);
          if (winHz && want <= 60 && winSet) { winSet = 0; try { winHz.post(0); } catch (e) { log("! window: " + e); } }
          if (winHz && want > 60 && winSet !== want) {
            var asked = want;
            setTimeout(function () { Il2Cpp.perform(function () {
              if (want !== asked) return;
              try {
                var hz = winHz.displayHz();
                if (hz >= asked - 5) log("screen runs " + Math.round(hz) + " Hz: no fallback needed");
                else { log("screen held at " + Math.round(hz) + " Hz (phone maker's limit?) - fallback: the window asks for " + asked + " Hz"); winSet = asked; winHz.post(asked); }
              } catch (e) { log("! fallback: " + e); }
            }, "main"); }, 2000);
          }
          log(want + " fps (" + why + ")"); measure();
        } catch (e) { log("! apply: " + e); }
      }, "main"); };
      globalThis.ffecSetFps = function (n) { n = Number(n); want = n === 60 || n === 120 ? n : 30; apply("picked"); };
      // frames counted over 5 s, 10 s after a pick: what this phone actually runs at, for the log
      var Tm = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Time"), mGen = 0;
      function measure() { var g = ++mGen; setTimeout(function () { Il2Cpp.perform(function () {
        if (g !== mGen) return; var f0 = Tm.method("get_frameCount").invoke(), t0 = Date.now();
        setTimeout(function () { Il2Cpp.perform(function () { if (g !== mGen) return;
          log("measured " + ((Tm.method("get_frameCount").invoke() - f0) * 1000 / (Date.now() - t0)).toFixed(0) + " fps (asked " + want + ")"); }, "main"); }, 5000);
      }, "main"); }, 10000); }
      if (want !== 30) apply("saved setting, +" + ((Date.now() - T0) / 1000).toFixed(1) + " s"); else log("ready (30 fps, the game's own)");
    } catch (e) { log("! " + (e.stack || e)); }
  }); }, 8000);
})();
