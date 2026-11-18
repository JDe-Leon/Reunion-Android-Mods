// ---- ffec-story-extras (phone, 11-10): Reunion's Story > Story Battles and Story Screen switches, by class and method
// name instead of the PC's addresses and byte checks (ffec-story-retry.js, ffec-story-dungeon-speed.js,
// ffec-story-chapter-names.js, ffec-story-heading.js).
//  storyretry    "retry" | "quit" | anything else = ask. A story dungeon's GameOverAsync (the DungeonType*Story*Behaviour
//                classes) arms it for 30 s; the next SimpleModalPresenter set up is the "Retry?" box, and its Retry
//                (_positiveButton) or Quit (_negativeButton) is tapped (globalThis.ffecTap, story_scenes.js) until it closes.
//  dungeonspeed  DungeonSystem.EnableChangeMoveSpeed answers true in a story dungeon while the player has the controls
//                (InputController.get_CharacterControlEnable, fresh within 1 s) and the game's map-change flag is clear,
//                so the game's Dungeon Movement Speed option applies; its Options window there gets the Dungeon tab.
//                PC-only bit dropped: the hosts-file check (the phone only plays on our servers).
//  chapternames  each chapter in the Story screen's chapter dropdown shows "N  ◆  <chapter name>". PC hooks OnDropdownOpen,
//                which 1.7.1 lacks: renamed after the screen opens, after a chapter change and when the dropdown opens.
//  storyheading  StorySelectScreenPresenter.get_HeaderTitle: the selected story title's name instead of "Story".
// Read live from ffec-features.json (cached 1 s), off unless set. Logged as [story].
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
  function retryChoice() { var v = feat("storyretry"); return v === "retry" || v === "quit" ? v : ""; }
  function isStory(t) { return t === 1 || t === -2 || t === -3; }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      var img = I.domain.assembly("Assembly-CSharp").image;
      // classes whose namespace this build's names don't tell us: found once by their short name
      var WANT = { StorySelectScreenPresenter: 1, SimpleModalPresenter: 1, InputController: 1 }, byName = {}, storyBeh = [];
      img.classes.forEach(function (c) {
        if (WANT[c.name] && !byName[c.name]) byName[c.name] = c;
        if (/^DungeonType.*Story.*Behaviour$/.test(c.name) && c.tryMethod("GameOverAsync")) storyBeh.push(c);
      });
      tlog("classes: " + Object.keys(WANT).map(function (k) { return k + "=" + (byName[k] ? byName[k].type.name : "MISSING"); }).join(", ") +
           "; game over in " + storyBeh.map(function (c) { return c.name; }).join(", "));

      // ---- storyretry
      try {
        var SMP = byName.SimpleModalPresenter; if (!SMP) throw new Error("no SimpleModalPresenter");
        if (!storyBeh.length) throw new Error("no story dungeon GameOverAsync");
        var ARM_MS = 30000, FIRST_MS = 500, STEP_MS = 250, TRIES = 20, armedAt = 0, armedBy = "", fails = 0;
        var step = function (p, what, n) {
          setTimeout(function () {
            I.perform(function () {
              try {
                if (p.method("get_IsClosed").invoke()) { tlog("storyretry: defeated in a story battle - " + what + " pressed"); return; }
                if (n >= TRIES) { tlog("storyretry: box still open after " + TRIES + " tries - left to the player"); return; }
                var v = p.field("_simpleModalView").value;
                if (!v.isNull()) {
                  var b = v.field(what === "Retry" ? "_positiveButton" : "_negativeButton").value;
                  if (!b.isNull()) globalThis.ffecTap(b);
                }
                step(p, what, n + 1);
              } catch (e) { if (fails++ < 8) tlog("storyretry: press failed: " + e); }
            }, "main");
          }, n === 0 ? FIRST_MS : STEP_MS);
        };
        storyBeh.forEach(function (c) {
          Interceptor.attach(c.method("GameOverAsync").virtualAddress, { onEnter: function () {
            if (retryChoice()) { armedAt = Date.now(); armedBy = c.name; tlog("storyretry: " + c.name + " game over - armed"); }
          } });
        });
        var setups = SMP.methods.filter(function (m) { return /^Setup(WithSubDescription|WithUpdateColor)?$/.test(m.name) && !m.isStatic; });
        setups.forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            if (!armedAt || Date.now() - armedAt > ARM_MS) return;
            var c = retryChoice(); if (!c) return;
            armedAt = 0;
            try {
              var p = new I.Object(a[0]), d = "";
              try { d = new I.String(a[2]).content || ""; } catch (e) {}
              tlog("storyretry: " + armedBy + " battle lost (box: " + d.replace(/\s+/g, " ").substr(0, 60) + ") -> " + c);
              step(p, c === "retry" ? "Retry" : "Quit", 0);
            } catch (e) { if (fails++ < 8) tlog("storyretry: box hook failed: " + e); }
          } });
        });
        tlog("storyretry: hooks installed (" + setups.map(function (m) { return m.name + "/" + m.parameterCount; }).join(", ") + ")");
      } catch (e) { tlog("! storyretry hooks: " + e); }

      // ---- dungeonspeed
      var lastStoryAt = 0;
      try {
        var dsys = img.class("Command.Dungeon.DungeonSystem");
        var O_TYPE = dsys.field("<DungeonType>k__BackingField").offset, O_IGN = dsys.field("_ignoreChangeMoveSpeed").offset, O_RPV = -1;
        var IC = byName.InputController, ctl = false, ctlAt = 0, ctlOk = false;
        if (IC) {
          Interceptor.attach(IC.method("get_CharacterControlEnable").virtualAddress, { onLeave: function (r) { ctl = (r.toInt32() & 0xff) !== 0; ctlAt = Date.now(); } });
          ctlOk = true;
        } else tlog("dungeonspeed: no InputController - story dungeons stay x1");
        var NAMES = { "1": "story", "-2": "event story", "-3": "character story" }, lastType = null, lastAt = 0, lastWhy = "", whyLogs = 0;
        var why = function (w) { if (w === lastWhy) return; lastWhy = w; if (whyLogs++ < 200) tlog("dungeonspeed: " + w); };
        Interceptor.attach(dsys.method("EnableChangeMoveSpeed").virtualAddress, {
          onEnter: function (a) { this.s = a[0]; },
          onLeave: function (r) {
            var t; try { t = this.s.add(O_TYPE).readS32(); } catch (e) { return; }
            if (!isStory(t)) return;
            lastStoryAt = Date.now();
            if ((r.toInt32() & 0xff) !== 0 || !on("dungeonspeed")) return;
            try {
              var ig = this.s.add(O_IGN).readPointer();
              if (ig.isNull()) return;
              if (O_RPV < 0) O_RPV = new I.Object(ig).class.field("value").offset;
              if (ig.add(O_RPV).readU8() !== 0) return why("x1: the game's ignore flag is set (map change)");
              if (!ctlOk) return why("x1: no controls check");
              if (!ctl) return why("x1: controls off (scripted scene)");
              if (Date.now() - ctlAt > 1000) return why("x1: controls answer stale");
              why("applied");
              r.replace(ptr(1));
              var now = Date.now();
              if (t !== lastType || now - lastAt > 600000) { lastType = t; lastAt = now; tlog("dungeonspeed: " + NAMES[String(t)] + " dungeon: using the Dungeon Movement Speed setting"); }
            } catch (e) { tlog("dungeonspeed: check failed: " + e); }
          }
        });
        tlog("dungeonspeed: hooks installed");
      } catch (e) { tlog("! dungeonspeed hooks: " + e); }
      // the pause menu's Options in a story dungeon (OptionType StoryDungeon 20 / Drama 23) has no Dungeon tab (16): add it
      try {
        // (this build's il2cpp library isn't named libil2cpp.so: arrays through the bridge, which finds it itself)
        var OMP = img.class("Command.OutGame.Option.OptionModalPresenter");
        var so = OMP.methods.filter(function (m) { return m.name === "SetupOption" && m.parameterCount === 3; })[0];
        if (!so) throw new Error("no OptionModalPresenter.SetupOption/3");
        var OSET = so.parameters[0].type.class, O_TYPES = OSET.field("optionContentTypes").offset, ARR_DATA = 0x20, TAB_DUNGEON = 16;
        Interceptor.attach(so.virtualAddress, { onEnter: function (a) {
          var ot = a[2].toInt32();
          if ((ot !== 20 && ot !== 23) || Date.now() - lastStoryAt > 5000 || !on("dungeonspeed")) return;
          try {
            var set = a[1]; if (set.isNull()) return;
            var old = set.add(O_TYPES).readPointer(); if (old.isNull()) return;
            var oa = new I.Array(old), n = oa.length, types = [];
            for (var i = 0; i < n; i++) types.push(old.add(ARR_DATA + 4 * i).readS32());
            if (types.indexOf(TAB_DUNGEON) >= 0) return;
            var at = types.indexOf(2); if (at < 0) at = types.indexOf(1); at = at < 0 ? types.length : at + 1;
            types.splice(at, 0, TAB_DUNGEON);
            var arr = I.array(oa.elementType.class, types.length).handle; if (arr.isNull()) return;
            for (var j = 0; j < types.length; j++) arr.add(ARR_DATA + 4 * j).writeS32(types[j]);
            set.add(O_TYPES).writePointer(arr);
            tlog("dungeonspeed: options (type " + ot + "): tabs " + JSON.stringify(types) + " - Dungeon tab added");
          } catch (e) { tlog("dungeonspeed: options tab failed: " + e); }
        } });
        tlog("dungeonspeed: options tab hook installed (" + OSET.type.name + ")");
      } catch (e) { tlog("! dungeonspeed options tab: " + e); }

      // ---- chapternames / storyheading
      var SSP = byName.StorySelectScreenPresenter;
      var list = function (o) { var out = [], n = o.method("get_Count").invoke(); for (var i = 0; i < n; i++) out.push(o.method("get_Item", 1).invoke(i)); return out; };
      try {
        if (!SSP) throw new Error("no StorySelectScreenPresenter");
        // 1.7.1 has no OnDropdownOpen (PC's hook point): rename when the screen finishes opening, after a chapter
        // change, and whenever the chapter dropdown (DropdownPresenter) opens or refreshes, using the last screen seen.
        var SEP ="   <size=60%>◆</size>   ", cfails = 0, clogs = 0, lastSSP = null, busy = false;
        var DP = SSP.field("_dropdownPresenter").type.class;
        var rename = function (pp) {
          if (busy || !pp || pp.isNull() || !on("chapternames")) return;
          busy = true;
          try {
            var p = new I.Object(pp);
            var sel = p.field("_selectChapterInfo").value; if (sel.isNull()) return;
            var tid = Number(sel.method("get_StoryTitleId").invoke()), byOrder = {};
            list(p.field("_chapterInfos").value).forEach(function (c) {
              if (Number(c.method("get_StoryTitleId").invoke()) !== tid) return;
              var o = c.method("get_OrderNo").invoke(), nm = c.method("get_StoryChapterName").invoke();
              if (!nm.isNull() && nm.content) byOrder[o] = o + SEP + nm.content;
            });
            var n = 0;
            list(p.field("_dropdownModels").value).forEach(function (md) {
              var lab = md.method("get_Label").invoke(), s = lab.isNull() ? "" : lab.content, k = /(\d+)\s*$/.exec(s);
              if (!k || byOrder[Number(k[1])] === undefined) return;
              var ol = md.method("get_OptionLabel").invoke(), want = byOrder[Number(k[1])];
              if (!ol.isNull() && ol.content === want) return;
              md.method("set_OptionLabel", 1).invoke(I.string(want)); n++;
            });
            if (n) { var dp = p.field("_dropdownPresenter").value; if (!dp.isNull() && DP.tryMethod("RefreshOption", 0)) dp.method("RefreshOption").invoke(); }
            if (n && clogs++ < 5) tlog("chapternames: title " + tid + ": " + n + " labels renamed");
          } catch (e) { if (cfails++ < 8) tlog("chapternames: rename failed: " + e); } finally { busy = false; }
        };
        ["OnEnable", "OnOpenComplete"].forEach(function (mn) {
          Interceptor.attach(SSP.method(mn).virtualAddress, { onEnter: function (a) { lastSSP = a[0]; this.p = a[0]; },
                                                              onLeave: function () { rename(this.p); } });
        });
        Interceptor.attach(SSP.method("<ChangeChapterAsync>b__8_0").virtualAddress, { onEnter: function (a) { lastSSP = a[0]; this.p = a[0]; },
                                                                                      onLeave: function () { rename(this.p); } });
        Interceptor.attach(SSP.method("OnDisable").virtualAddress, { onEnter: function (a) { if (lastSSP && lastSSP.equals(a[0])) lastSSP = null; } });
        var dhooks = [];
        DP.methods.forEach(function (m) {
          // not the getters (get_IsOpen etc. may run every frame)
          if (!/^(OpenOption|RefreshOption|Setup)$/.test(m.name) || m.virtualAddress.isNull()) return;
          try { Interceptor.attach(m.virtualAddress, { onEnter: function () { rename(lastSSP); } }); dhooks.push(m.name + "/" + m.parameterCount); } catch (e) {}
        });
        tlog("chapternames: hooks installed (" + DP.type.name + ": " + dhooks.join(", ") + ")");
      } catch (e) { tlog("! chapternames hook: " + e); }
      try {
        if (!SSP) throw new Error("no StorySelectScreenPresenter");
        var hlogs = 0, hfails = 0;
        // the title's name getter: by name first, else any 0-arg getter ending in TitleName; never one without code (an
        // interface slot: invoking it is an access violation at 0x0)
        var nameGetter = function (k) {
          var ok = function (m) { return m && m.parameterCount === 0 && !m.virtualAddress.isNull(); };
          for (var c = k; c; c = c.parent) {
            var m = c.tryMethod("get_StoryTitleName", 0); if (ok(m)) return m;
            var ms = c.methods.filter(function (x) { return /TitleName$/.test(x.name) && ok(x); }); if (ms.length) return ms[0];
          }
          return null;
        };
        var getters = {}, others = {};
        var call = function (o) {
          var kn = o.class.type.name;
          if (!(kn in getters)) {
            getters[kn] = nameGetter(o.class);
            tlog("storyheading: " + kn + " name getter " + (getters[kn] ? getters[kn].name : "NONE (" + o.class.methods.filter(function (x) { return /Name/.test(x.name); }).map(function (x) { return x.name + "/" + x.parameterCount + (x.virtualAddress.isNull() ? "!" : ""); }).join(", ") + ")"));
          }
          if (!getters[kn]) throw new Error("no title name getter on " + kn);
          return getters[kn].bind(o).invoke();
        };
        var lastSSP = null, lastSSPAt = 0;
        // any of the Story screen's own methods running names its presenter (the heading is read early, before OpenScreenAsync)
        var seenLogs = 0, watched = 0;
        SSP.methods.forEach(function (m) {
          if (m.isStatic || m.virtualAddress.isNull() || m.name === "get_HeaderTitle" || m.isGeneric) return;
          try {
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
              try { if (!a[0].isNull() && new I.Object(a[0]).class.handle.equals(SSP.handle)) {
                if (!lastSSP || !lastSSP.equals(a[0])) { if (seenLogs++ < 4) tlog("storyheading: presenter seen in " + m.name); }
                lastSSP = a[0]; lastSSPAt = Date.now();
              } } catch (e) {}
            } });
            watched++;
          } catch (e) {}
        });
        Interceptor.attach(SSP.method("get_HeaderTitle").virtualAddress, {
          onEnter: function (a) { this.p = a[0]; },
          onLeave: function (ret) {
            if (this.p.isNull() || !on("storyheading")) return;
            var step = "presenter";
            try {
              // il2cpp folds identical getters: this one can run for other screens too. Only the Story screen's own.
              // On MuMu (ARM code under x86 translation) the getter's argument isn't the presenter, so a Story screen
              // that just started opening (OpenScreenAsync, below) stands in, once, within 15 s
              var po = new I.Object(this.p);
              if (!po.class.handle.equals(SSP.handle)) {
                var was = ""; try { was = new I.String(ret).content; } catch (e) {}
                if (!lastSSP) {
                  var cn = po.class.type.name;
                  if (!(cn in others) && Object.keys(others).length < 12) { others[cn] = 1; tlog("storyheading: getter ran for " + cn + " (\"" + was + "\"), no presenter seen yet: skipped"); }
                  return;
                }
                po = new I.Object(lastSSP);
                if (!po.class.handle.equals(SSP.handle)) { lastSSP = null; return; }
                if (hlogs < 8) tlog("storyheading: heading was \"" + was + "\", presenter from " + Math.round((Date.now() - lastSSPAt) / 1000) + " s ago");
              }
              step = "title field";
              var t = po.field("_selectStoryTitleInfo").value, nm = null;
              step = "title name";
              if (!t.isNull()) { var s = call(t); if (!s.isNull() && s.content) nm = s.content; }
              if (hlogs++ < 8) tlog("storyheading: selected title " + (t.isNull() ? "NOT SET yet" : "set") + (nm ? ", name \"" + nm + "\"" : ""));
              if (nm) ret.replace(I.string(nm).handle);
            } catch (e) { if (hfails++ < 8) tlog("storyheading: failed at " + step + ": " + e); }
          }
        });
        tlog("storyheading: hook installed");
      } catch (e) { tlog("! storyheading hook: " + e); }
      tlog("extras ready (storyretry " + (retryChoice() || "ask") + ", dungeonspeed " + on("dungeonspeed") + ", chapternames " + on("chapternames") + ", storyheading " + on("storyheading") + ")");
    }, "main");
  }
  setTimeout(install, 31000);
})();
