// ---- ffec-story-scenes (phone, 11-10): Reunion's Story > Scenes switches (its ffec-core.js "text", "storyskip",
// "storychoice"), by class and method name instead of the PC's addresses.
//  text        Command.Novel.TextTyper: type speed, default speed and new-line wait divided by 3 (by 30 while battle
//              dialogue is being advanced by storyskip). Re-applied at each Play/PlayAsync/SetText.
//  storyskip   Command.Dungeon.DungeonSystem.Update in a story dungeon (main / event / character story, types 1/-2/-3)
//              with the game's own skip allowed: once the scene has started and its SKIP button can be pressed, presses
//              it the game's way (SetStorySkip(true) + DungeonLuaPlayer.Skip(); a movie is stopped). Battle dialogue
//              (BattleScreenTalkPrinterManager) is advanced line by line in solo fights.
//  storychoice SelectionTalkWindow: 0.5 s after a choice window opens in a story dungeon, one of its usable choices is
//              tapped at random. The PC taps with SingleTapButton.ForceTapSteamUICursor, which this build lacks:
//              globalThis.ffecTap (below) finds the button's own tap path.
// All read ffec-features.json live (cached 1 s), off unless true. Logged as [story].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  function tlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [story] " + s + "\n"); f.close(); } catch (e) {} }
  var fj = {}, fAt = 0;
  function feat(k) {
    var t = Date.now();
    if (t - fAt > 1000) { fAt = t; try { fj = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    return fj[k];
  }
  function on(k) { return feat(k) === true; }
  var TEXT_X = 3;
  var btalkUntil = 0, ttLast = 0;
  function tdiv() { return btalkUntil > Date.now() ? 30 : on("text") ? TEXT_X : 1; }
  function isStory(t) { return t === 1 || t === -2 || t === -3; }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      var img = I.domain.assembly("Assembly-CSharp").image;
      // ---- a button's tap, the game's way (shared: story_extras.js uses it too). This build has no
      // SingleTapButton.ForceTapSteamUICursor; tried in order: a no-argument tap method on the button's class chain,
      // then OnPointerClick with a left-button PointerEventData.
      var TAPS = ["ForceTapSteamUICursor", "ForceTap", "Tap", "OnTap", "ExecuteTap", "InvokeTap", "Click", "OnClick"];
      var tapWay = {}, dumped = false;
      function pointerData() {   // a fresh one per tap (taps are rare): left button, the current EventSystem
        var ui = I.domain.assembly("UnityEngine.UI").image;
        var PE = ui.class("UnityEngine.EventSystems.PointerEventData"), ES = ui.class("UnityEngine.EventSystems.EventSystem");
        var o = PE.alloc(); o.method(".ctor", 1).invoke(ES.method("get_current").invoke());
        return o;
      }
      globalThis.ffecTap = function (b) {
        var k = b.class.name, w = tapWay[k];
        if (!w) {
          if (!dumped) {
            dumped = true;
            var names = []; for (var c = b.class; c && names.length < 200; c = c.parent) c.methods.forEach(function (m) { if (!m.isStatic && m.parameterCount <= 1) names.push(c.name + "." + m.name + "/" + m.parameterCount); });
            tlog("tap: " + k + " methods: " + names.join(", "));
          }
          for (var c2 = b.class; c2 && !w; c2 = c2.parent) for (var i = 0; i < TAPS.length && !w; i++) { var m = c2.tryMethod(TAPS[i], 0); if (m && !m.isStatic) w = { m: m, how: c2.name + "." + TAPS[i] }; }
          if (!w) for (var c3 = b.class; c3 && !w; c3 = c3.parent) { var p = c3.tryMethod("OnPointerClick", 1); if (p && !p.isStatic) w = { m: p, how: c3.name + ".OnPointerClick", ped: true }; }
          if (!w) throw new Error("no tap method on " + k);
          tapWay[k] = w; tlog("tap: " + k + " via " + w.how);
        }
        if (w.ped) w.m.bind(b).invoke(pointerData()); else w.m.bind(b).invoke();
      };

      // ---- text
      try {
        var tt = img.class("Command.Novel.TextTyper"), ttK = tt.handle, trec = {};
        var recOf = function (h) { var k = h.toString(); return trec[k] || (trec[k] = {}); };
        var FIELDS = [["SetTypeSpeed", "_typeSpeed"], ["SetDefaultTypeSpeed", "_defaultTypeSpeed"], ["SetNewLineWaitSec", "_newLineWaitSec"]];
        FIELDS.forEach(function (fs) {
          var off = tt.field(fs[1]).offset;
          Interceptor.attach(tt.method(fs[0], 1).virtualAddress, {
            onEnter: function (a) { this.o = a[0]; },
            onLeave: function () {
              try {
                var p = this.o;
                if (p.isNull() || !p.readPointer().equals(ttK)) return;
                var v = p.add(off).readFloat(), d = tdiv();
                recOf(p)[fs[1]] = [v, d];
                if (d !== 1) p.add(off).writeFloat(v / d);
              } catch (e) { tlog("! text " + fs[0] + ": " + e); }
            }
          });
        });
        var ensure = function (o) {
          var r = recOf(o.handle), d = tdiv();
          FIELDS.forEach(function (fs) {
            var fl = o.field(fs[1]), v = fl.value, e = r[fs[1]];
            if (!e || Math.abs(v - e[0] / e[1]) > 1e-6) e = r[fs[1]] = [v, 1];
            if (e[1] !== d) { fl.value = e[0] / d; e[1] = d; }
          });
        };
        [["Play", 1], ["PlayAsync", 1], ["SetText", 2]].forEach(function (mn) {
          Interceptor.attach(tt.method(mn[0], mn[1]).virtualAddress, { onEnter: function (a) {
            ttLast = Date.now();
            try { ensure(new I.Object(a[0])); } catch (e) { tlog("! text " + mn[0] + ": " + e); }
          } });
        });
        tlog("text: TextTyper hooks installed");
      } catch (e) { tlog("! text hooks: " + e); }

      // ---- storyskip
      var SS_DELAY_MS = 400, SS_RETRY_MS = 250, SS_STEP_MS = 1700;
      var dsys = null, O_TYPE = -1;
      var shared = function (c, up) {
        var p = c; for (var i = 0; i < up; i++) p = p.parent;
        if (!p || p.name.indexOf("SharedMonoBehaviour") !== 0) throw new Error(c.name + ": SharedMonoBehaviour not " + up + " up");
        return p.method("get_Instance", 0);
      };
      var one = function (g) { var o = g.invoke(); if (o instanceof NativePointer) o = new I.Object(o); return o && !o.isNull() ? o : null; };
      try {
        dsys = img.class("Command.Dungeon.DungeonSystem");
        var getPlayer = shared(img.class("Command.Lua.Dungeon.DungeonLuaPlayer"), 2);
        var getHud = shared(img.class("Command.Dungeon.HUD"), 1);
        var getMovie = shared(img.class("Command.MoviePlayer"), 1);
        O_TYPE = dsys.field("<DungeonType>k__BackingField").offset;
        var O_SKIP = dsys.field("_enableSkip").offset, O_VAL = -1;
        var ssSince = 0, ssLast = 0, ssDone = "", ssWhy = "", ssErrs = 0, ssKey = "", ssKeyAt = 0;
        var note = function (s) { if (s !== ssWhy) { ssWhy = s; tlog("storyskip: " + s); } };
        var attempt = function (s) {
          var hud = one(getHud);
          if (!hud) return note("waiting: no dungeon HUD");
          if (hud.field("_isOpenModal").value) return note("waiting: a menu is open");
          var pres = hud.field("_menuButtonPresenter").value;
          if (pres.isNull()) return note("waiting: no menu buttons");
          var view = pres.field("_view").value;
          if (view.isNull()) return note("waiting: no menu buttons view");
          if (!view.field("<IsDisplayStoryButtons>k__BackingField").value) return note("not offered: the story buttons are hidden");
          var mv = one(getMovie);
          if (mv && mv.method("get_IsExecuting", 0).invoke()) {
            new I.Object(s).method("SetStorySkip", 1).invoke(true);
            mv.method("Stop", 0).invoke();
            ssWhy = ""; tlog("storyskip: movie stopped");
            return;
          }
          var p = one(getPlayer);
          if (!p) return note("waiting: no scene player");
          var an = p.field("<CurrentAssetName>k__BackingField").value;
          var key = (an.isNull() ? "?" : an.content) + " #" + p.field("<CurrentExecuteIndex>k__BackingField").value;
          if (key === ssDone) return;
          if (p.field("_executingSkip").value) return;
          if (!p.method("get_IsExecuting", 0).invoke()) return note("waiting: " + key + " is not running");
          var now = Date.now();
          if (key !== ssKey) { ssKey = key; ssKeyAt = now; }
          var btn = view.method("get_StorySkipButton", 0).invoke();
          if (btn instanceof NativePointer) btn = btn.isNull() ? null : new I.Object(btn);
          if (!btn || btn.isNull() || !btn.method("get_isActiveAndEnabled", 0).invoke() || !btn.method("get_IsEnabled", 0).invoke()) return note("waiting: " + key + " - the SKIP button cannot be pressed yet");
          if (ttLast < ssKeyAt && now - ssKeyAt < SS_STEP_MS) return note("waiting: " + key + " has not started (no text yet)");
          new I.Object(s).method("SetStorySkip", 1).invoke(true);
          var ok = p.method("Skip", 0).invoke();
          if (!ok) return note(key + ": the game refused the skip");
          ssWhy = ""; ssDone = key;
          tlog("storyskip: " + key + " skipped (" + (now - ssKeyAt) + " ms into the step, text " + (ttLast >= ssKeyAt ? "seen" : "never") + ")");
        };
        Interceptor.attach(dsys.method("Update", 0).virtualAddress, { onEnter: function (a) {
          if (!on("storyskip")) { ssSince = 0; return; }
          try {
            var s = a[0], t = s.add(O_TYPE).readS32();
            if (!isStory(t)) { ssSince = 0; return; }
            var rp = s.add(O_SKIP).readPointer();
            if (rp.isNull()) { ssSince = 0; return; }
            if (O_VAL < 0) O_VAL = new I.Object(rp).class.field("value").offset;
            if (rp.add(O_VAL).readU8() === 0) { ssSince = 0; ssDone = ""; ssWhy = ""; return; }
            var now = Date.now();
            if (!ssSince) ssSince = now;
            if (now - ssSince < SS_DELAY_MS || now - ssLast < SS_RETRY_MS) return;
            ssLast = now;
            attempt(s);
          } catch (e) { if (ssErrs++ < 5) tlog("! storyskip: " + e); }
        } });
        tlog("storyskip: hooks installed");
      } catch (e) { tlog("! storyskip hooks: " + e); }

      // ---- storychoice
      try {
        var SEL_DELAY_MS = 500;
        var stw = img.class("Command.Dungeon.SelectionTalkWindow"), getDsys = shared(dsys, 1);
        var selM = stw.methods.filter(function (m) { return /^<SelectionObservable>b__/.test(m.name); })[0];
        if (!selM) throw new Error("no SelectionTalkWindow.<SelectionObservable> lambda");
        var selWin = "", selAt = 0;
        Interceptor.attach(selM.virtualAddress, { onEnter: function (a) { selWin = a[0].toString(); selAt = Date.now(); } });
        Interceptor.attach(stw.method("Update", 0).virtualAddress, { onEnter: function (a) {
          if (!selWin || a[0].toString() !== selWin || Date.now() - selAt < SEL_DELAY_MS) return;
          selWin = "";
          if (!on("storychoice")) return;
          try {
            var d = one(getDsys);
            if (!d || !isStory(d.handle.add(O_TYPE).readS32())) return;
            var arr = new I.Object(a[0]).field("_buttonInstances").value;
            if (!arr || arr.isNull()) return;
            var ok = [];
            for (var i = 0; i < arr.length; i++) {
              var b = arr.get(i);
              if (!b || b.isNull() || !b.method("get_IsActive", 0).invoke()) continue;
              if (b.class.name !== "SelectionTalkButton") { tlog("storychoice: choice window has a " + b.class.name + " - left to the player"); return; }
              var tb = b.method("get_ButtonTarget", 0).invoke();
              if (!tb || tb.isNull() || tb.method("get_IsLocked", 0).invoke() || !tb.method("get_IsEnabled", 0).invoke()) continue;
              ok.push(tb);
            }
            if (!ok.length) { tlog("storychoice: choice window with no usable choice - left to the player"); return; }
            var k = Math.floor(Math.random() * ok.length);
            globalThis.ffecTap(ok[k]);
            tlog("storychoice: choice " + (k + 1) + " of " + ok.length + " picked at random");
          } catch (e) { tlog("! storychoice: " + e); }
        } });
        tlog("storychoice: hooks installed (" + selM.name + ")");
      } catch (e) { tlog("! storychoice hooks: " + e); }

      // ---- storyskip: battle dialogue, solo fights only
      try {
        var BTALK_FIRST_MS = 60, BTALK_RETRY_MS = 120, BTALK_TRIES = 25, BTALK_ARM_TRIES = 6, BTALK_FAST_MS = 8000;
        var skc = img.class("Command.Battle.CutsceneSkipperPresenter"), skipper = false;
        Interceptor.attach(skc.method("Awake").virtualAddress, { onEnter: function () { skipper = true; } });
        Interceptor.attach(skc.method("OnDestroy").virtualAddress, { onEnter: function () { skipper = false; } });
        var btm = img.class("Command.Battle.BattleScreenTalkPrinterManager");
        btm.field("_waitInput");
        var awakeM = btm.methods.filter(function (m) { return /^<AwakeInternal>b__/.test(m.name) && m.parameterCount === 1; })[0];
        if (!awakeM) throw new Error("no <AwakeInternal> lambda");
        var bdc = null, talkM = null;
        btm.nestedClasses.forEach(function (c) { if (talkM) return; var m = c.methods.filter(function (x) { return x.name === "<TalkAsync>b__1"; })[0]; if (m) { bdc = c; talkM = m; } });
        if (!talkM) throw new Error("no <TalkAsync>b__1");
        var solo = function () { return typeof globalThis.ffecRealSolo !== "function" || globalThis.ffecRealSolo(); };
        var bOn = function () { return on("storyskip") && solo(); };
        var bmgr = null, bgen = 0, bline = 0;
        var waiting = function () { var rp = bmgr.field("_waitInput").value; return !rp.isNull() && rp.method("get_Value", 0).invoke(); };
        var step = function (gen, n, tapped) {
          setTimeout(function () {
            I.perform(function () {
              if (gen !== bgen || !bmgr) return;
              try {
                if (!skipper || !bOn()) return;
                if (!waiting()) {
                  if (!tapped && n < BTALK_ARM_TRIES) return step(gen, n + 1, false);
                  if (!tapped) tlog("storyskip: battle dialogue line " + bline + " never waited - nothing sent");
                  return;
                }
                if (n >= BTALK_TRIES) return tlog("storyskip: battle dialogue line " + bline + " still waiting after " + BTALK_TRIES + " tries - left to the player");
                btalkUntil = Date.now() + BTALK_FAST_MS;
                awakeM.bind(bmgr).invoke(NULL);
                if (!tapped && bline <= 3) tlog("storyskip: battle dialogue line " + bline + " waiting - tapped (check " + n + ")");
                step(gen, n + 1, true);
              } catch (e) { tlog("! battle dialogue tap: " + e); }
            }, "main");
          }, n === 0 ? BTALK_FIRST_MS : BTALK_RETRY_MS);
        };
        [["PlayTalkAsync", "mid-battle"], ["PlayTimingTalkAsync", "wave start/end"]].forEach(function (mw) {
          Interceptor.attach(btm.method(mw[0]).virtualAddress, { onEnter: function (a) {
            if (!bOn()) return;
            try { bmgr = new I.Object(a[0]); bline = 0; btalkUntil = Date.now() + BTALK_FAST_MS; tlog("storyskip: battle dialogue (" + mw[1] + ") - advancing by itself"); }
            catch (e) { tlog("! battle dialogue start: " + e); }
          } });
        });
        Interceptor.attach(talkM.virtualAddress, { onEnter: function (a) {
          if (!bOn() || !skipper) return;
          try {
            if (!bmgr) bmgr = new I.Object(a[0]).field("<>4__this").value;
            bline++; bgen++; btalkUntil = Date.now() + BTALK_FAST_MS;
            step(bgen, 0, false);
          } catch (e) { tlog("! battle dialogue line: " + e); }
        } });
        tlog("storyskip: battle dialogue hooks installed (" + awakeM.name + ", " + bdc.name + ")");
      } catch (e) { tlog("! storyskip battle dialogue hooks: " + e); }
      tlog("ready (text " + on("text") + ", storyskip " + on("storyskip") + ", storychoice " + on("storychoice") + ")");
    }, "main");
  }
  setTimeout(install, 30000);
})();
