// ---- ffec-home-music (phone, 11-18): a music box on the Home screen. The menus outside battle play the cue
// "bgm_ff7_087" (Command.Constant.CriCueNameDefaultOutGameBgm; Highwind and the Guild screen have their own), so the
// pick plays on Home and on every screen that shares that song.
//  - Audio (the approach of Ed's Reawakened ffec-home-music, written anew here): every play request of the BGM player
//    Command.CriBGMAudioSource (Play, PlayAsync, PrepareAsync, PlayOrRestartAsync, RestartAsync, PrepareInternalAsync)
//    for bgm_ff7_087 - as cue sheet or cue name (a track's sheet and cue share its name) - gets the picked track.
//    Silence: the player's CriAtomSource volume held at 0 while the home song plays. A pick made while it plays
//    switches at once (Play with a cross-fade).
//  - The box: the game's own dropdown (Command.OutGame.DropdownPresenter), copied from the Story screen's chapter list
//    (its prefab loaded from Addressables; see "the box" below), put in Home's ScreenCanvas, bottom-right, opened UPWARD
//    (DropdownOption.DisplayType.Up = 1). Entries: Game default, Silence, then 11 sets (a greyed heading each) with
//    their 287 tracks; the second label shows the set. Track list: Ed's tools/home_music.py (the game's asset list,
//    revision 368). Tested 11-18 on a OnePlus 8 Pro: list, scrolling, picks switch the music at once.
// ON unless "homemusic": false in ffec-features.json; the pick is "homemusictrack" ("" game's own, "mute", a cue).
// Logged as [home-music].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  var nlog = 0;
  function wlog(s) { if (nlog++ > 400) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [home-music] " + s + "\n"); f.close(); } catch (e) {} }
  var HOME = "bgm_ff7_087";
  var SETS = [["ff7","Final Fantasy VII",["001","002","003","004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","024","025","026","027","028","029","032","034","035","036","037","039","040","041","042","043","044","045","046","047","048","049","050","051","053","054","057","058","060","061","062","063","064","065","066","067","068","069","070","072","073","074","075","076","078","082","083","086","087"]],["cc","Crisis Core",["004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","025","026","027","028","029","030","032","033","034","035","036","037","038","040","041","042","043","044","045","046","047","050","052","053"]],["bc","Before Crisis",["001","002","003","004","005","006","007","008","009"]],["dc","Dirge of Cerberus",["001","008","010","012","014","016","018","019","020","021","022","023","024","025","026","027","033","034","036","037","038","040","041","042","043","052","053","060","062","064","066","067","068","070","071","072","073","075","079"]],["fs","The First Soldier",["002","003","004","005","006","007","008","009","010","011","012","013","014","016","017","019","020","021","022","023","024","026","027","028","029","030","031","032"]],["fs2","The First Soldier (2)",["001","002","003","004","005","006","007","008","009","010","011","012","013","014"]],["ev","Ever Crisis events",["001","002","003","004","006","007","009","010","012","014","015","017","018","020","021","023","024","025","026","027","028","029","030","031","032","034","035","036","037","038","039","040","041","044","045","046","047","048","050","051","052","053","054","055","056","057","058","059","063","064","065","066","067","071","072","074","078","079","080","081","082","083","084","086"]],["r01","Remake (r01)",["006","050","051","052","056","059","084","096","108","122","146","147"]],["r01i","Remake Intermission (r01i)",["03"]],["r01p","Remake (r01p)",["074"]],["r02","Rebirth (r02)",["021","074","151"]]];
  // the dropdown's entries: { label, cue ("" game's own, "mute", a cue; null = a set heading) }
  // 11-19: "Random" = a different track each time the home song starts (and again on picking Random)
  var ENTRIES = [{ label: "Game default", cue: "" }, { label: "Silence", cue: "mute" }, { label: "Random", cue: "random" }];
  SETS.forEach(function (s) {
    ENTRIES.push({ label: "— " + s[1] + " —", cue: null });
    s[2].forEach(function (n) { ENTRIES.push({ label: s[0].toUpperCase() + " " + n + (s[0] + "_" + n === "ff7_087" ? " (home)" : ""), cue: "bgm_" + s[0] + "_" + n }); });
  });

  // ---- switch + pick (ffec-features.json, read at most once a second; saved without touching the other keys)
  var on = true, pick = "", readAt = 0;
  function read() {
    var t = Date.now(); if (t - readAt < 1000) return; readAt = t;
    try {
      var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, ""));
      on = j.homemusic !== false;
      var v = typeof j.homemusictrack === "string" ? j.homemusictrack : "";
      pick = v === "mute" || v === "random" || /^bgm_[a-z0-9_]+$/.test(v) ? v : "";
    } catch (e) {}
  }
  // Random: the rolled track (a different one from the last roll)
  var randCue = "";
  function roll() {
    var all = ENTRIES.filter(function (e) { return e.cue && e.cue.indexOf("bgm_") === 0 && e.cue !== randCue; });
    randCue = all[Math.floor(Math.random() * all.length)].cue;
    return randCue;
  }
  function choice() { read(); return on ? pick : ""; }
  function save(v) {
    var j = null;
    for (var i = 0; i < 3 && j === null; i++) { try { j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    if (j === null) { wlog("NOT saved (features file unreadable)"); return; }
    j.homemusictrack = v;
    try { var f = new File(FF, "w"); f.write(JSON.stringify(j, null, 2)); f.close(); pick = v; readAt = Date.now(); wlog("pick -> " + (v || "game default")); } catch (e) { wlog("! save: " + e); }
  }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image, core = I.domain.assembly("UnityEngine.CoreModule").image;
        var CRI = img.class("Command.CriBGMAudioSource"), DP = img.class("Command.OutGame.DropdownPresenter"), DOM = img.class("Command.OutGame.DropdownOptionModel");
        var HOMEP = img.class("Command.OutGame.Home.HomeTopScreenPresenter");
        var UOBJ = core.class("UnityEngine.Object");
        var OPI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        // alive: Unity says it exists AND it is still the object we kept. A destroyed object's memory is reused (11-18: the
        // box, gone with Home's scene after Story > Event, came back as an AssetBundle and still passed op_Implicit), so
        // each kept object is stamped with its class when first checked and a different class means gone.
        var alive = function (o) {
          try {
            if (!o || o.handle.isNull()) return false;
            var k = o.handle.readPointer();
            if (!o.__k) o.__k = k; else if (!k.equals(o.__k)) return false;
            return !!OPI(o.handle, NULL);
          } catch (e) { return false; }
        };
        var STR = I.corlib.class("System.String").handle, CRIH = CRI.handle;
        var later = function (ms, fn, what) { setTimeout(function () { I.perform(function () { try { fn(); } catch (e) { wlog("! " + what + ": " + (e.stack || e)); } }, "main"); }, ms); };
        var pinned = {};
        var mstr = function (s) { if (!pinned[s]) { var v = I.string(s); try { v.object.ref(true); } catch (e) {} pinned[s] = v; } return pinned[s]; };
        var classOf = function (p) { try { if (p.isNull() || p.compare(ptr(0x10000)) < 0) return null; return p.readPointer(); } catch (e) { return null; } };

        // ================= audio =================
        var subAt = 0, src = null, homeNow = false, playing = "", heldVol = null, live = null, ours = false, seen = 0;
        var NAMES = { Play: 1, PlayAsync: 1, PrepareAsync: 1, PlayOrRestartAsync: 1, RestartAsync: 1, PrepareInternalAsync: 1 };
        var hooked = 0;
        CRI.methods.forEach(function (m) {
          if (!NAMES[m.name]) return;
          var n = m.parameters.length + 2;                     // this + a struct return's hidden pointer (the async ones)
          try {
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
              try {
                var cues = [], pickNow = choice(), want = pickNow === "random" ? randCue : pickNow;
                for (var i = 0; i < n; i++) {
                  var k = classOf(a[i]); if (!k) continue;
                  if (k.equals(CRIH)) { if (!src || !src.handle.equals(a[i])) src = new I.Object(a[i]); continue; }
                  if (!k.equals(STR)) continue;
                  var s = new I.String(a[i]).content || ""; if (s.indexOf("bgm_") !== 0) continue;
                  cues.push(s);
                  // Random: a new roll only when the rolled track isn't already playing - the game asks for the home song again on
                  // screens that share it (11-19 tester: Events staging switched tracks; a fixed pick just carries on there)
                  if (s === HOME && pickNow === "random" && (!randCue || playing !== randCue)) { want = roll(); wlog("random -> " + want); }
                  if (s === HOME && want && want !== "mute") { a[i] = mstr(want).handle; subAt = Date.now(); }
                }
                if (!cues.length) return;
                var last = cues[cues.length - 1];
                if (ours) { homeNow = true; playing = last; return; }
                // the game's Play overloads call each other: the inner call already carries the swapped-in track, which is
                // still the home song (11-18: taken as "not home", so a new pick only played on the next screen change)
                homeNow = last === HOME || (!!want && want !== "mute" && last === want && Date.now() - subAt < 3000);
                playing = homeNow && want && want !== "mute" ? want : last;
                if (seen++ < 40) wlog(m.name + " " + cues.join(" / ") + (homeNow && want ? " -> " + want : ""));
              } catch (e) { wlog("! " + m.name + ": " + e); }
            } });
            hooked++;
          } catch (e) { wlog("! hook " + m.name + ": " + e); }
        });
        var PLAY7 = CRI.methods.filter(function (m) { return m.name === "Play" && m.parameters.length === 7 && m.parameters[1].name === "cueSheetName"; })[0];
        var tick = function () {
          if (!src) return;
          var pickNow = choice(), atom = null;
          // Random picked while the home song plays (or picked again): a new roll now
          if (pickNow === "random" && (live !== "random" || !randCue) && homeNow) { roll(); wlog("random -> " + randCue); try { showSet(randCue); } catch (e) {} }
          var want = pickNow === "random" ? randCue : pickNow;
          try { atom = src.field("_criAtomSource").value; } catch (e) {}
          if (atom && !atom.isNull()) {
            if (homeNow && want === "mute") {
              var v = Number(atom.method("get_volume").invoke());
              if (heldVol === null) { heldVol = v > 0 ? v : 1; wlog("silence (volume " + v + " -> 0)"); }
              if (v !== 0) atom.method("set_volume").invoke(0);
            } else if (heldVol !== null) { atom.method("set_volume").invoke(heldVol); wlog("volume back to " + heldVol); heldVol = null; }
          }
          if (!homeNow || want === "mute") { live = pickNow; return; }
          var target = want || HOME;
          if (live === pickNow || playing === target) { live = pickNow; return; }
          live = pickNow;
          if (!PLAY7) { wlog("no Play(layer, cueSheetName, cueName, ...): the new pick plays next time"); return; }
          var layer = 0; try { layer = src.method("get_CurrentBgmLayer").invoke(); } catch (e) {}
          wlog("pick changed while the home song plays: " + playing + " -> " + target);
          ours = true;
          try { PLAY7.bind(src).invoke(layer, mstr(target), mstr(target), 2, 0.5, 0.5, NULL); } finally { ours = false; }   // 2 = cross-fade
        };
        setInterval(function () { if (src) I.perform(function () { try { tick(); } catch (e) { wlog("! tick: " + e); } }, "main"); }, 250);

        // ================= the box =================
        // Home has no dropdown of its own. The screens' prefabs are built into the app and loaded from Addressables by
        // "Screen/{1}/pfb_out_game_screen_{0}" (windows "Modal/OutGame/pfb_out_game_modal_{0}"), so at Home the Story
        // screen's prefab is loaded (WaitForCompletion) and its chapter dropdown copied into a hidden holder that
        // survives screen changes (DontDestroyOnLoad). Backup: the first dropdown the game sets up is copied the same way.
        // The copy's list cells are removed (built for that screen, not owned by the copy's scroller: they showed
        // Story's "Chapter 8-13" over our list - 11-18). The box is made from the copy on every Home opening.
        var GOK = core.class("UnityEngine.GameObject"), TRK = core.class("UnityEngine.Transform");
        var CVK = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas");
        var CGK = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.CanvasGroup");
        var TMPK = I.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TextMeshProUGUI");
        var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
        var DI = UOBJ.methods.filter(function (m) { return m.name === "DestroyImmediate" && m.parameterCount === 1; })[0];
        var kidsOf = function (go, k) { return go.method("GetComponentsInChildren").overload("System.Type", "System.Boolean").invoke(k.type.object, true); };
        var nameOf = function (o) { return o.method("get_name").invoke().content || ""; };
        var tpl = null, holder = null, parking = false, box = null, models = [], setLabel = null;
        var park = function (src) {
          if (tpl && alive(tpl)) return;
          if (!holder || !alive(holder)) {
            holder = GOK.alloc(); holder.method(".ctor", 1).invoke(I.string("ffec-music-box-template"));
            UOBJ.method("DontDestroyOnLoad").invoke(holder); holder.method("SetActive").invoke(false); alive(holder);
          }
          parking = true;
          try {
            var go = INST.invoke(src.method("get_gameObject").invoke(), holder.method("get_transform").invoke());
            var trs = kidsOf(go, TRK), dead = [];
            for (var i = 0; i < trs.length; i++) { var t = trs.get(i); if (/^pfb_out_game_dropdown_option_cell/.test(nameOf(t))) dead.push(t.method("get_gameObject").invoke()); }
            dead.forEach(function (g) { DI.invoke(g); });
            tpl = go.method("GetComponent", 1).inflate(DP).invoke(); alive(tpl);
            wlog("template kept: a copy of " + nameOf(src.method("get_gameObject").invoke()) + " (" + dead.length + " list cells removed)");
          } finally { parking = false; }
        };
        Interceptor.attach(DP.method("Setup", 1).virtualAddress, { onEnter: function (a) {
          if (parking || (tpl && alive(tpl)) || (box && a[0].equals(box.handle))) return;
          var src = new I.Object(a[0]);
          later(0, function () { if (alive(src)) park(src); }, "template");
        } });
        var v2set = function (rt, getter, setter, x, y) { var v = rt.method(getter).invoke(); v.field("x").value = x; v.field("y").value = y; rt.method(setter).invoke(v); };
        var setOf = function (cue) { var m = /^bgm_([a-z0-9]+)_/.exec(cue || ""); if (!m) return ""; var s = SETS.filter(function (x) { return x[0] === m[1]; })[0]; return s ? s[1] : ""; };
        var showSet = function (cue) { if (setLabel && alive(setLabel)) try { setLabel.method("set_text").invoke(I.string(setOf(cue))); } catch (e) {} };
        var fill = function () {
          var LIST = I.corlib.class("System.Collections.Generic.List`1").inflate(DOM);
          var list = LIST.alloc(); list.method(".ctor", 0).invoke();
          var cur = choice(), sel = 0; models = [];
          ENTRIES.forEach(function (e, i) {
            var m = DOM.alloc(); m.method(".ctor", 0).invoke();
            m.method("set_Label").invoke(I.string(e.label)); m.method("set_Index").invoke(i);
            if (e.cue === null) m.field("<IsDisabled>k__BackingField").value = true;
            if (e.cue === cur) sel = i;
            list.method("Add").invoke(m); models.push(m);
          });
          models[sel].method("set_IsSelected").invoke(true);
          box.method("Setup").invoke(list);
          try { box.method("ChangeSelected").invoke(models[sel]); } catch (e) { wlog("! select: " + e); }
          showSet(ENTRIES[sel].cue);
        };
        // the template from the Story screen's prefab, loaded from Addressables at Home (11-18: no Story visit needed)
        var loadTemplate = function () {
          // the Story screen's prefab from Addressables ("Screen/{1}/pfb_out_game_screen_{0}" with ScreenSetting("story_select",
          // "Story")), loaded synchronously (WaitForCompletion): no Story visit needed
          if (!tpl || !alive(tpl)) ADDR_KEYS.forEach(function (key) {
            if (tpl && alive(tpl)) return;
            try {
              var h = addrLoad.invoke(I.string(key));
              var go = h.method("WaitForCompletion").invoke();
              if (!go || go.isNull()) { wlog("Addressables: " + key + " - nothing"); return; }
              var ds = kidsOf(go, DP); wlog("Addressables: " + key + " - " + nameOf(go) + ", " + ds.length + " dropdown(s)");
              if (ds.length) park(ds.get(0));
            } catch (e) { wlog("Addressables: " + key + " - " + String(e).slice(0, 200)); }
          });
        };
        var showBox = function (show) {
          if (!box || !alive(box)) return;
          if (!show) try { box.method("CloseOptionImmediate").invoke(); } catch (e) {}
          box.method("get_gameObject").invoke().method("SetActive").invoke(!!show && on);
        };
        var addBox = function (home) {
          if (box && alive(box)) return;
          box = null; setLabel = null;
          if (!on) return;
          if (!tpl || !alive(tpl)) loadTemplate();
          if (!tpl || !alive(tpl)) { wlog("no dropdown to copy (Addressables load failed): the box comes after a screen with one (e.g. Story)"); return; }
          // Home's visible UI is drawn by its ScreenCanvas; a child of the screen object itself isn't drawn (11-18)
          var ht = home.method("get_transform").invoke(), parent = ht;
          for (var c = 0, n = ht.method("get_childCount").invoke(); c < n; c++) { var k = ht.method("GetChild", 1).invoke(c); if (nameOf(k) === "ScreenCanvas") parent = k; }
          var go = INST.invoke(tpl.method("get_gameObject").invoke(), parent);
          go.method("set_name").invoke(I.string("ffec-music-box"));
          go.method("SetActive").invoke(true);
          box = go.method("GetComponent", 1).inflate(DP).invoke(); alive(box);
          box.handle.add(DP.field("_displayType").offset).writeS32(1);   // DropdownOption.DisplayType.Up
          var rt = go.method("get_transform").invoke();
          v2set(rt, "get_anchorMin", "set_anchorMin", 1, 0); v2set(rt, "get_anchorMax", "set_anchorMax", 1, 0); v2set(rt, "get_pivot", "set_pivot", 1, 0);
          // the bottom-right corner (11-19, tester's pick; the new-account guide-mission bar is raised above it instead, below)
          v2set(rt, "get_anchoredPosition", "set_anchoredPosition", -26, 23.5);
          try { var ls = rt.method("get_localScale").invoke(); ls.field("x").value = 1; ls.field("y").value = 1; ls.field("z").value = 1; rt.method("set_localScale").invoke(ls); } catch (e) {}
          rt.method("SetAsLastSibling").invoke();
          // as tested 11-18: the copied fade groups fully visible, the list's own canvas drawn over Home
          try { var cgs = kidsOf(go, CGK); for (var g = 0; g < cgs.length; g++) cgs.get(g).method("set_alpha").invoke(1); } catch (e) { wlog("! fade groups: " + e); }
          try { var cvs = kidsOf(go, CVK); for (var v = 0; v < cvs.length; v++) { cvs.get(v).method("set_overrideSorting").invoke(true); cvs.get(v).method("set_sortingOrder").invoke(50 + v); } } catch (e) { wlog("! canvases: " + e); }
          // the second label (Story's chapter name) shows the set of the track playing
          try { var ts = kidsOf(go, TMPK); for (var t = 0; t < ts.length; t++) if (nameOf(ts.get(t).method("get_gameObject").invoke()) === "ChapterNameLabel") { setLabel = ts.get(t); break; } } catch (e) {}
          fill();
          wlog("box on Home (bottom right, opens upward; " + ENTRIES.length + " entries)");
        };
        // Shown only while Home is on its own Top page. Story, the battle menus, Growth etc. are pages of the same Home
        // screen (HomeContentState: Top = 1), not other screens, so Home's open / close calls don't follow them; and a
        // return from a deeper screen (Growth > Characters) may skip OnOpenComplete (11-18). So: checked 4 times a second
        // - Home alive, on screen and on Top -> the box shown (made if missing); otherwise hidden, its list closed.
        var homeP = null, lastTry = 0, visErrs = 0;
        var keepHome = function (a) { homeP = new I.Object(a[0]); alive(homeP); };
        Interceptor.attach(HOMEP.method("ScreenWillOpen").virtualAddress, { onEnter: keepHome });
        Interceptor.attach(HOMEP.method("OnOpenComplete").virtualAddress, { onEnter: keepHome });
        // 11-19 (tester: the box in the corner covered the new-account guide-mission bar's claim button; the box should
        // stay in the corner): the bar (GuideMissionPopupManager) is raised by "homemusicbarlift" (default 85) when it's
        // set up, while the box is on. Once per bar: its GameObject's name is marked.
        try {
          var GMM = img.tryClass("Command.OutGame.GuideMission.GuideMissionPopupManager");
          if (GMM) Interceptor.attach(GMM.method("Setup", 0).virtualAddress, { onEnter: function (a) { this.me = a[0]; }, onLeave: function () {
            try {
              read(); if (!on) return;
              var o = new I.Object(this.me), go = o.method("get_gameObject").invoke(), nm = go.method("get_name").invoke().content || "";
              if (/ \[ffec\]$/.test(nm)) return;
              var lift = 85; try { var jl = JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).homemusicbarlift; if (typeof jl === "number" && jl >= 0 && jl < 400) lift = jl; } catch (e) {}
              var rt = o.method("get_transform").invoke(), ap = rt.method("get_anchoredPosition").invoke(), y0 = ap.field("y").value;
              ap.field("y").value = y0 + lift; rt.method("set_anchoredPosition").invoke(ap);
              go.method("set_name").invoke(I.string(nm + " [ffec]"));
              wlog("guide-mission bar raised " + lift + " above the box (y " + y0.toFixed(1) + " -> " + (y0 + lift).toFixed(1) + ")");
            } catch (e) { wlog("! guide-mission bar: " + e); }
          } });
          else wlog("no GuideMissionPopupManager - guide-mission bar left as is");
        } catch (e) { wlog("! guide-mission bar hook: " + e); }
        var lastSeen = "";
        var onTop = function () {
          var st = null, act = null, why = "";
          if (!on) why = "off"; else if (!homeP) why = "no Home seen"; else if (!alive(homeP)) why = "Home gone";
          else try {
            // the bridge returns the enum boxed (an object): its number is the enum's value__ field
            var sv = homeP.method("get_CurrentContentState").invoke();
            st = typeof sv === "object" && sv !== null ? Number(sv.field("value__").value) : Number(sv);
            act = !!homeP.method("get_gameObject").invoke().method("get_activeInHierarchy").invoke();
            why = "Home page " + st + (st === 1 ? " (Top)" : "") + (act ? "" : ", not on screen");
          } catch (e) { why = "! " + e; }
          if (why !== lastSeen) { lastSeen = why; wlog("visibility: " + why); }
          return st !== null && Number(st) === 1 && !!act;
        };
        setInterval(function () { I.perform(function () {
          try {
            var top = onTop();
            if (top && (!box || !alive(box))) { if (Date.now() - lastTry > 5000) { lastTry = Date.now(); addBox(homeP); } return; }
            if (box && alive(box) && !!box.method("get_gameObject").invoke().method("get_activeSelf").invoke() !== top) showBox(top);
          } catch (e) { if (visErrs++ < 5) wlog("! visibility: " + e); }
        }, "main"); }, 250);
        // a pick in our box
        Interceptor.attach(DP.method("<SetupEvent>b__44_3").virtualAddress, { onEnter: function (a) {
          if (!box || !a[0].equals(box.handle)) return;
          try {
            var i = new I.Object(a[1]).method("get_Index").invoke(), e = ENTRIES[i];
            if (!e || e.cue === null) return;
            save(e.cue); live = null; showSet(e.cue);
            wlog("picked " + e.label);
          } catch (err) { wlog("! pick: " + err); }
        } });
        // Addressables: the screens' prefabs are built into the app (not in the download catalog, not in Resources)
        var ADDR_KEYS = ["Screen/Story/pfb_out_game_screen_story_select"], addrLoad = null;
        try {
          var ADDR = I.domain.assembly("Unity.Addressables").image.class("UnityEngine.AddressableAssets.Addressables");
          var la = ADDR.methods.filter(function (m) { return m.name === "LoadAssetAsync" && m.isGeneric && m.parameterCount === 1 && m.parameters[0].type.name === "System.Object"; })[0];
          addrLoad = la.inflate(core.class("UnityEngine.GameObject"));
        } catch (e) { wlog("! Addressables: " + e); }
        wlog("ready (on=" + on + ", " + hooked + " BGM player methods, " + (ENTRIES.length - 3 - SETS.length) + " tracks)");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  read();
  setTimeout(install, 22000);
})();
