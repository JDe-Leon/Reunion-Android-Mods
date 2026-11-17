
// ---- ffec-mods-tab (11-03): a "Mods" tab in the game's own Settings window, its switches the game's own. Each switch
// writes its key to ffec-features.json (the file every mod here reads; a key that isn't there means on).
// How (settings probes, 11-03; Command.OutGame.Option): the window's tabs come from the OptionContentType[] handed to
// OptionModalView.SetupOptionView / RefreshOptionView - MODS (100) is added after the game's own when the list has
// Game (the Settings window, not the battle pause menu). Tapping a tab calls OptionModalPresenter.ActivateContentAsync
// with its type: for MODS it is turned into Game, and the Game page's own sections are hidden for one copy per mod of
// its "Auto-convert" section (pfb_out_game_option_section_weapon: title bar, label, description, SwitchButton). Any
// other tab puts the Game page back. A switch's flip is SwitchButton.<Start>b__22_0(bool), hooked.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  function mlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [mods-tab] " + s + "\n"); f.close(); } catch (e) {} }
  var MODS = 100, GAME = 0, TRACKING_AD = -1;
  var ITEMS = [
    { key: "iconrows", title: "Buff/Debuff Icons", label: "Show all icons",
      desc: "Every buff and debuff at once, 7 to a row, up to 3 rows, instead of 6 at a time. From the next fight." },
    { key: "bufftimers", title: "Buff/Debuff Icons", sub: true, label: "Countdown on icons (timers)",
      desc: "A seconds countdown on each buff, debuff and status icon for its last 9 seconds." },
    { key: "atbeven", title: "ATB Segments", label: "Even ATB segments",
      desc: "Extra ATB (from memoria etc.) gets segments as wide as the normal ones; shows up to 10. From the next fight." },
    { key: "lbskip", title: "Animation Skips", label: "Limit Break skip button",
      desc: "Solo fights: a skip button on your limit breaks. Races to the final hit, shows it and its damage, then ends." },
    { key: "bossskip", title: "Animation Skips", sub: true, label: "Enemy Skill skip button",
      desc: "Solo fights: a skip button on boss skills. Races to the last hit, shows it and its damage, then ends." },
    { key: "turbo", kind: "stepper", title: "Battle Turbo", label: "Battle speed",
      desc: "Solo fights run faster on top of the game's own speed button, from x1 (normal speed) to x3. From the next fight." },
    { key: "drawoutfit", title: "Draw Intro Outfit", label: "Matching outfit + sword", excl: "drawoutfitmix",
      desc: "Draw intros show the swordsman in a random outfit holding that outfit's own sword." },
    { key: "drawoutfitmix", title: "Draw Intro Outfit", sub: true, label: "Random outfit + sword", def: false, excl: "drawoutfit",
      desc: "A random outfit and a random sword, picked separately. Only one of these two can be on." },
    { key: "drawch_cloud", title: "Draw Intro Swordsman", label: "Cloud",
      desc: "Who fights in the draw intro: one of the characters switched on here, picked at random each time (all off: Cloud), in one of his outfits with the sword set above." },
    { key: "drawch_zack", title: "Draw Intro Swordsman", sub: true, label: "Zack", def: false,
      desc: "Zack in one of his outfits." },
    { key: "drawch_ysephiroth", title: "Draw Intro Swordsman", sub: true, label: "Young Sephiroth", def: false,
      desc: "Sephiroth (Shinra's Hero) in one of his outfits." },
    { key: "drawch_sephiroth", title: "Draw Intro Swordsman", sub: true, label: "Sephiroth", def: false,
      desc: "Sephiroth (Original) in one of his outfits." },
    { key: "drawch_angeal", title: "Draw Intro Swordsman", sub: true, label: "Angeal", def: false,
      desc: "Angeal in one of his outfits." },
    { key: "drawch_glenn", title: "Draw Intro Swordsman", sub: true, label: "Glenn", def: false,
      desc: "Glenn in one of his outfits, with his axe." },
    { key: "drawch_matt", title: "Draw Intro Swordsman", sub: true, label: "Matt", def: false,
      desc: "Matt in one of his outfits." },
    { key: "stampsheetskip", title: "Stamp Sheet", label: "Skip to the final stamp",
      desc: "Tap the screen while the stamp sheet after a draw is stamping: it races to the last stamp." },
    { key: "noticesnew", title: "Notices", label: "Open only for new notices",
      desc: "The notices window opens by itself after login only when there's a notice you haven't read. The notices button still opens it." },
    { key: "fastdl", title: "Downloads", label: "Fast downloads",
      desc: "Up to 32 downloads at once instead of 8 while the game starts up. From the next time the game starts." },
    { key: "maxdamage", title: "Max Damage Challenge", label: "Fight on the phone",
      desc: "Max Damage Challenge fights run on the phone instead of a battle server (our servers have none)." }
  ];
  function readFeat() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) { return {}; } }
  function writeFeat(k, v) {
    var j = readFeat(); if (j[k] === v) return; j[k] = v;
    try { var f = new File(FF, "w"); f.write(JSON.stringify(j, null, 2)); f.close(); mlog(k + " -> " + v); } catch (e) { mlog("write: " + e); }
  }
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image, CORE = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image;
      var CT = ACS.class("Command.OutGame.Option.OptionContentType"), V = ACS.class("Command.OutGame.Option.OptionModalView");
      var P = ACS.class("Command.OutGame.Option.OptionModalPresenter"), TAB = ACS.class("Command.OutGame.Option.OptionModalTab");
      var SW = ACS.class("Command.UI.SwitchButton"), UOBJ = CORE.class("UnityEngine.Object"), BEH = CORE.class("UnityEngine.Behaviour");
      var ADAPTER = ACS.tryClass("Command.UI.TextMeshProLocalizeTextAdapter");
      var TMPC = Il2Cpp.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TMP_Text");
      try { TRACKING_AD = CT.field("TrackingAd").value.field("value__").value; } catch (e) { try { TRACKING_AD = Number(CT.field("TrackingAd").value); } catch (e2) {} }
      mlog("Privacy tab id " + TRACKING_AD);
      var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
      function nm(o) { return o.method("get_name").invoke().content; }
      function child(t, path) {
        var parts = path.split("/");
        for (var i = 0; i < parts.length && t; i++) {
          var hit = null;
          for (var c = 0, n = t.method("get_childCount").invoke(); c < n && !hit; c++) { var ch = t.method("GetChild", 1).invoke(c); if (nm(ch) === parts[i]) hit = ch; }
          t = hit;
        }
        return t;
      }
      function setText(t, s) { if (!t) return; var tm = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke(); if (!tm.isNull()) tm.method("set_text").invoke(Il2Cpp.string(s)); }
      // types array with MODS added, when it is the Settings window's
      // (Privacy - TrackingAd, 12 - is left out: the ads it's about are patched out of this build)
      function withMods(h) {
        var a = new Il2Cpp.Array(h), n = a.length, base = h.add(0x20), has = false, vals = [];
        for (var i = 0; i < n; i++) { var v = base.add(i * 4).readS32(); if (v === MODS) return null; if (v === GAME) has = true; if (v !== TRACKING_AD) vals.push(v); }
        if (!has) return null;
        vals.push(MODS);
        var b = Il2Cpp.array(CT, vals.length), bb = b.handle.add(0x20);
        for (i = 0; i < vals.length; i++) bb.add(i * 4).writeS32(vals[i]);
        return b;
      }
      var keep = [], pres = null, page = null, modsOn = false, want = false, wantAt = 0, fixes = 0, ours = {}, switches = {};
      ["SetupOptionView", "RefreshOptionView"].forEach(function (mn) {
        Interceptor.attach(V.method(mn).virtualAddress, { onEnter: function (a) {
          try { var b = withMods(a[1]); if (b) { keep.push(b); if (keep.length > 8) keep.shift(); a[1] = b.handle; } } catch (e) { mlog(mn + ": " + e); }
          if (mn === "SetupOptionView") { modsOn = false; want = false; page = null; pending = {}; }
          mlog(mn + " start");
        }, onLeave: function () { mlog(mn + " done"); } });
      });
      // replaced, not attached: the game's own SetText throws on a type it doesn't know, and a C++ exception can't
      // pass through an attach trampoline (the game aborts) - for MODS the game's code isn't run at all
      var tabAddr = TAB.method("SetText").virtualAddress, tabOrig = new NativeFunction(tabAddr, "void", ["pointer", "int", "pointer"]);
      Interceptor.replace(tabAddr, new NativeCallback(function (self, type, mi) {
        if (type !== MODS) { tabOrig(self, type, mi); return; }
        try { new Il2Cpp.Object(self).field("_text").value.method("set_text").invoke(Il2Cpp.string("Mods")); mlog("tab added"); } catch (e) { mlog("tab text: " + e); }
      }, "void", ["pointer", "int", "pointer"]));
      Interceptor.attach(V.method("SetupOptionContentView").virtualAddress, { onEnter: function (a) {
        var mc = new Il2Cpp.Object(a[1]); if (mc.class.name === "OptionMainContentGame") { var pg = mc.method("get_transform").invoke(); if (!page || !pg.handle.equals(page.handle)) mlog("game page " + pg.handle); page = pg; }
      } });
      Interceptor.attach(P.method("SendLogAsync", 3).virtualAddress, { onEnter: function (a) { if (a[3].toInt32() === MODS) a[3] = ptr(GAME); } });
      Interceptor.attach(P.method("ActivateContentAsync").virtualAddress, { onEnter: function (a) {
        var type = a[2].toInt32(), mods = type === MODS; mlog("activate " + type);
        pres = new Il2Cpp.Object(a[0]);
        if (mods) a[2] = ptr(GAME);
        want = mods; wantAt = Date.now();
        // back to Game: its sections come back now; to another tab: once that tab is on screen (no flash of Game)
        if (mods || type === GAME) { try { show(mods); } catch (e) { mlog("show: " + (e.stack || e)); } }
        else setTimeout(function () { Il2Cpp.perform(function () { if (!want && pres) try { show(false); } catch (e) { mlog("show: " + e); } }, "main"); }, 400);
      } });
      // the window closing (or gone): nothing of it is touched again
      ["ModalWillCloseAsync", "OnDestroyInternal"].forEach(function (mn) {
        Interceptor.attach(P.method(mn).virtualAddress, { onEnter: function () { if (pres || want) mlog("window closing"); if (want) try { leaving("close"); } catch (e) { mlog("leaving: " + e); } want = false; modsOn = false; pres = null; page = null; ours = {}; switches = {}; } });
      });
      // a tab change hands the presenter (new tab, previous tab); leaving MODS, the previous tab is reported as Game, the
      // page that was really shown - the game has nothing of its own for MODS to put away (it threw: tabs stuck, a crash)
      var chLogs = 0;
      Interceptor.attach(V.method("<SetupOptionView>b__11_0").virtualAddress, { onEnter: function (a) {
        var to = a[1].and(0xffffffff).toInt32(), from = a[1].shr(32).toInt32();   // (new tab, previous tab)
        if (chLogs++ < 6) mlog("tab change " + from + " -> " + to);
        if (from === MODS) { a[1] = ptr(GAME).shl(32).or(to); if (to !== MODS) try { leaving("tab"); } catch (e) { mlog("leaving: " + e); } }
      } });
      // the Game page is shown for MODS, and with it the game selects the Game tab: while Mods is the tab, Mods is selected
      var LC = ACS.class("Command.OutGame.Option.OptionLeftContent"), selLogs = 0;
      Interceptor.attach(LC.method("Select").virtualAddress, { onEnter: function (a) {
        if (want && a[1].toInt32() === GAME) { a[1] = ptr(MODS); if (selLogs++ < 3) mlog("tab highlight -> Mods"); }
      } });
      // the game's own yellow "*Changing this setting will return you to the title screen." (under Graphic Settings):
      // its colour is copied from that text on the page, put on its own line under a restart-only switch's description
      var NOTE = "*Changing this setting will return you to the title screen.", noteHex = null;
      function noteColor(pg) {
        if (noteHex) return noteHex;
        try {
          var ts = pg.method("GetComponentsInChildren", 2).inflate(TMPC).invoke(true);
          for (var i = 0; i < ts.length; i++) {
            var tx = ts.get(i).method("get_text").invoke(); if (tx.isNull() || tx.content.indexOf("*") !== 0) continue;
            var c = ts.get(i).method("get_color").invoke(), h = "#";
            ["r", "g", "b"].forEach(function (f) { var v = Math.round(Math.max(0, Math.min(1, c.field(f).value)) * 255); h += (v < 16 ? "0" : "") + v.toString(16); });
            mlog("note colour " + h + " (from " + JSON.stringify(tx.content) + ")");
            return (noteHex = h);
          }
        } catch (e) { mlog("note colour: " + e); }
        return "#e8e070";
      }
      // 11-04 (tester: rows under one heading, like the Battle page): a sub row's section has no title bar and is made
      // shorter by the title bar's room (bar + gap = the text block's offset); the text block moves up to the top and the
      // switch keeps its place beside it (both re-placed by local position, whatever their anchors).
      var LE = null, subLogs = 0;
      function vy(v) { return v.field("y").value; }
      function subRow(c, t) {
        var title = child(t, "pfb_out_game_option_parts_section_title"), cont = child(t, "pfb_out_game_option_parts_section_content"), swT = child(t, "pfb_out_game_toggle_switch_button");
        if (!title || !cont || !swT) { mlog("sub row: parts missing"); return; }
        if (!LE) LE = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutElement");
        var RT = CORE.class("UnityEngine.RectTransform");
        var rt = function (x) { return x.method("get_gameObject").invoke().method("GetComponent", 1).inflate(RT).invoke(); };
        var sec = rt(t), cr = rt(cont), sr = rt(swT), tr = rt(title);
        var cut = -vy(cr.method("get_anchoredPosition").invoke());   // 48: the text block's offset under the title bar
        var swOff = vy(sr.method("get_localPosition").invoke()) - vy(cr.method("get_localPosition").invoke());
        var le = c.method("GetComponent", 1).inflate(LE).invoke();
        var h0 = rectH(t), h1 = h0 - cut;
        if (!le.isNull()) { le.method("set_preferredHeight").invoke(h1); try { if (le.method("get_minHeight").invoke() > h1) le.method("set_minHeight").invoke(h1); } catch (e) {} }
        var sd = sec.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) - cut; sec.method("set_sizeDelta").invoke(sd);
        title.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
        var cap = cr.method("get_anchoredPosition").invoke(); cap.field("y").value = vy(cap) + cut; cr.method("set_anchoredPosition").invoke(cap);
        var lp = sr.method("get_localPosition").invoke(); lp.field("y").value = vy(cr.method("get_localPosition").invoke()) + swOff; sr.method("set_localPosition").invoke(lp);
        if (subLogs++ < 3) mlog("sub row: height " + Math.round(h0) + " -> " + Math.round(rectH(t)) + " (cut " + cut + "), switch " + Math.round(swOff) + " from its text");
      }
      // 11-04 (tester: rows and categories should be spaced as the game's own - description to the next option name, or
      // to the next category's bar): the game's gap is measured on the Game page (its weapon section's description to the
      // next section's bar) when Mods first opens; each of our sections is then made taller or shorter so the gap from its
      // description to whatever comes next (the next bar, or a sub row's option name) is that same gap. Measured in world
      // units (pivot, height and scale), sizes set in the section's own units, children kept where they were from the top.
      var refGap = null, gapLogs = 0;
      function rtOf(x) { return x.method("get_gameObject").invoke().method("GetComponent", 1).inflate(CORE.class("UnityEngine.RectTransform")).invoke(); }
      function wTop(t) { var r = rtOf(t), p = r.method("get_position").invoke(), pv = r.method("get_pivot").invoke(), sy = r.method("get_lossyScale").invoke().field("y").value; return vy(p) + (1 - vy(pv)) * rectH(t) * sy; }
      function descBottom(t) {   // the description's last line: its box top less the text's own height
        var r = rtOf(t), sy = r.method("get_lossyScale").invoke().field("y").value;
        var tm = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke();
        var th = tm.isNull() ? rectH(t) : tm.method("get_preferredHeight").invoke();
        return wTop(t) - th * sy;
      }
      function setSecH(t, h) {   // a section's height, its children kept at the same distance from its top
        var sec = rtOf(t), kids = [];
        var top0 = (1 - vy(sec.method("get_pivot").invoke())) * rectH(t);
        for (var c = 0, n = t.method("get_childCount").invoke(); c < n; c++) { var k = t.method("GetChild", 1).invoke(c); kids.push({ k: k, off: vy(k.method("get_localPosition").invoke()) - top0 }); }
        if (!LE) LE = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutElement");
        var le = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(LE).invoke();
        if (!le.isNull()) { le.method("set_preferredHeight").invoke(h); try { if (le.method("get_minHeight").invoke() > h) le.method("set_minHeight").invoke(h); } catch (e) {} }
        var sd = sec.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) + (h - rectH(t)); sec.method("set_sizeDelta").invoke(sd);
        var top1 = (1 - vy(sec.method("get_pivot").invoke())) * rectH(t);
        kids.forEach(function (x) { var lp = x.k.method("get_localPosition").invoke(); lp.field("y").value = top1 + x.off; x.k.method("set_localPosition").invoke(lp); });
      }
      var DESC = "pfb_out_game_option_parts_section_content/Content/SectionDescription", BAR = "pfb_out_game_option_parts_section_title/BackGround", NAME = "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText";
      function measureRef(pg) {
        if (refGap !== null) return;
        var a = child(pg, "pfb_out_game_option_section_weapon"), b = child(pg, "pfb_out_game_option_section_dialog_display");
        if (!a || !b || !child(a, DESC) || !child(b, BAR)) { mlog("gaps: game sections not found"); return; }
        // 11-04 (tester: Mods opened from the Sound tab - everything overlapped): the Game page wasn't laid out then
        // (measured -104); only a sane measure counts, otherwise the game's usual 33
        var sy = rtOf(a).method("get_lossyScale").invoke().field("y").value;
        var g = (descBottom(child(a, DESC)) - wTop(child(b, BAR))) / sy;
        refGap = g >= 10 && g <= 80 ? g : 33;
        mlog("gaps: the game's description-to-next gap is " + Math.round(g) + " units" + (refGap !== g ? " - not laid out, 33 used" : ""));
      }
      function evenGaps(o) {
        if (refGap === null || o.gapsDone) return;
        o.gapsDone = true;
        var ch = [];
        for (var i = 0; i + 1 < o.list.length; i++) {
          var t = o.list[i].go.method("get_transform").invoke(), nx = o.list[i + 1].go.method("get_transform").invoke();
          var d = child(t, DESC), nt = child(nx, o.list[i + 1].it.sub ? NAME : BAR); if (!d || !nt) continue;
          var sy = rtOf(t).method("get_lossyScale").invoke().field("y").value;
          var gap = (descBottom(d) - wTop(nt)) / sy;
          ch.push({ t: t, h: rectH(t) + (refGap - gap), gap: gap, k: o.list[i].it.key });
        }
        if (ch.some(function (x) { return Math.abs(x.gap) > 400; })) { o.gapsDone = false; if (gapLogs++ < 4) mlog("gaps: page not laid out yet (" + ch.map(function (x) { return Math.round(x.gap); }).join(", ") + ") - later"); return; }
        ch.forEach(function (x) { setSecH(x.t, x.h); });
        if (gapLogs++ < 2) mlog("gaps: " + ch.map(function (x) { return x.k + " " + Math.round(x.gap) + "->" + Math.round(refGap); }).join(", "));
      }
      function build(pg) {
        var key = pg.handle.toString(); if (ours[key]) return ours[key];
        var tpl = child(pg, "pfb_out_game_option_section_weapon"); if (!tpl) { mlog("no section to copy"); return null; }
        try { measureRef(pg); } catch (e) { mlog("gaps ref: " + e); }
        var list = [];
        ITEMS.forEach(function (it) {
          if (it.kind === "stepper") {
            var ms = null; try { ms = makeStepper(pg, it); } catch (e) { mlog("stepper " + it.key + ": " + (e.stack || e)); }
            if (!ms) return;
            setText(child(ms.t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
            setText(child(ms.t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText"), it.label);
            setText(child(ms.t, "pfb_out_game_option_parts_section_content/Content/SectionDescription"), it.desc);
            list.push({ go: ms.c, sw: null, st: ms.st, it: it });
            return;
          }
          var c = INST.invoke(tpl.method("get_gameObject").invoke(), pg), t = c.method("get_transform").invoke();
          c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
          if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
          setText(child(t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
          if (it.sub) try { subRow(c, t); } catch (e) { mlog("sub row " + it.key + ": " + e); }
          setText(child(t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText"), it.label);
          setText(child(t, "pfb_out_game_option_parts_section_content/Content/SectionDescription"), it.desc + (it.restart ? NL + "<color=" + noteColor(pg) + ">" + NOTE + "</color>" : ""));
          var swT = child(t, "pfb_out_game_toggle_switch_button"), sw = swT.method("get_gameObject").invoke().method("GetComponent", 1).inflate(SW).invoke();
          switches[sw.handle.toString()] = it.key;
          list.push({ go: c, sw: sw, it: it });
        });
        mlog("built " + list.length + " rows");
        return (ours[key] = { list: list, hidden: [] });
      }
      var GPC = ACS.class("Command.OutGame.Option.OptionMainContentGame"), UOLI = null;
      function alive(o) {   // UnityEngine.Object's bool operator: false once the object is destroyed (calls into a dead one throw)
        if (!o || o.isNull()) return false;
        if (!UOLI) UOLI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        return !!UOLI(o.handle, NULL);
      }
      // a switch's saved state: on unless false, or for one marked def: false, off unless true
      function isOn(j, it) { return it.def === false ? j[it.key] === true : j[it.key] !== false; }
      function syncSwitches(o) {
        var j = readFeat();
        o.list.forEach(function (x) { if (!x.sw) return; try { x.sw.method("SetState", 2).invoke(isOn(j, x.it), false); } catch (e) { mlog("state: " + e); } });
      }
      // the Game page on screen: the one under the window's current layout (there are two layouts, each with its page)
      function livePage() {
        if (!pres || !alive(pres)) return null;
        var view = pres.field("_view").value; if (!alive(view)) return null;
        var lay = view.method("get_CurrentLayoutContent").invoke(); if (!alive(lay)) return null;
        var par = lay.method("get_MainContentParent").invoke(); if (!alive(par)) return null;
        for (var c = 0, n = par.method("get_childCount").invoke(); c < n; c++) {
          var t = par.method("GetChild", 1).invoke(c), go = t.method("get_gameObject").invoke();
          if (go.method("get_activeInHierarchy").invoke() && !go.method("GetComponent", 1).inflate(GPC).invoke().isNull()) return t;
        }
        return null;
      }
      // 11-03 (tester: with 4 switches the page can't be scrolled to the last one - it springs back): the scroll view's
      // content keeps the height the game's own sections gave it. After the Mods sections go on, the layout is rebuilt
      // from the page up to the scroll view's content; if the content is still shorter than what's on the page, it is
      // made tall enough. What it finds is logged once ("fit:").
      var UIM = null, fitLogs = 0, grown = null;   // grown: {content, y} - the height given back when Mods is left
      function rectH(t) { try { return t.method("get_rect").invoke().field("m_Height").value; } catch (e) { return -1; } }
      function comps(t) { try { var a = t.method("GetComponents", 1).invoke(CORE.class("UnityEngine.Component").type.object); var out = []; for (var i = 0; i < a.length; i++) out.push(a.get(i).class.name); return out.join("+"); } catch (e) { return "?"; } }
      function fitContent() {
        if (!page || !alive(page)) return;
        try { var oo = ours[page.handle.toString()]; if (oo) { evenGaps(oo); } } catch (e) { mlog("gaps: " + e); }
        if (!UIM) UIM = Il2Cpp.domain.assembly("UnityEngine.UI").image;
        var SR = UIM.class("UnityEngine.UI.ScrollRect"), LR = UIM.class("UnityEngine.UI.LayoutRebuilder");
        var chain = [], content = null, sr = null;
        for (var t = page; t && !t.isNull() && chain.length < 8; t = t.method("get_parent").invoke()) {
          chain.push(t);
          var s2 = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(SR).invoke();
          if (!s2.isNull()) { sr = s2; content = s2.method("get_content").invoke(); break; }
        }
        if (fitLogs++ < 3) mlog("fit: " + chain.map(function (t) { return nm(t) + " h=" + Math.round(rectH(t)) + " [" + comps(t) + "]"; }).join(" < ") + (content ? " | content " + nm(content) + " h=" + Math.round(rectH(content)) : " | no ScrollRect"));
        if (!content) return;
        var fr = LR.method("ForceRebuildLayoutImmediate");
        for (var i = 0; i < chain.length; i++) { try { fr.invoke(chain[i]); } catch (e) {} if (chain[i].handle.equals(content.handle)) break; }
        try { fr.invoke(content); } catch (e) {}
        // what's on the page: its active children's heights (the sections stack one under another)
        var need = 0;
        for (var c = 0, n = page.method("get_childCount").invoke(); c < n; c++) {
          var ch = page.method("GetChild", 1).invoke(c);
          if (ch.method("get_gameObject").invoke().method("get_activeSelf").invoke()) need += rectH(ch);
        }
        // 11-04 (tester: with 10 switches the last one springs back again): the children alone miss the gaps between
        // them (the page's layout spacing / padding), so the page's own laid-out height counts too
        need = Math.max(need, rectH(page));
        var have = rectH(content);
        if (need > 0 && have < need + 40) {
          var sd = content.method("get_sizeDelta").invoke(), y = sd.field("y").value;
          if (!grown) grown = { content: content, y: y };
          sd.field("y").value = y + (need - have) + 40;
          content.method("set_sizeDelta").invoke(sd);
          mlog("fit: content " + Math.round(have) + " -> " + Math.round(rectH(content)) + " (sections " + Math.round(need) + ")");
        } else if (fitLogs < 4) mlog("fit: content " + Math.round(have) + ", sections " + Math.round(need) + " - fits");
      }
      // PROBE 11-04 (tester: Battle Turbo as a slider): a UnityEngine.UI.Slider anywhere in the Settings window (inactive
      // pages too), its section on its page, and that section's parts and their components - to copy for a slider row.
      var sliderFound = true, sliderTries = 0, NSK = null, NS_SETUP = null, steppers = {}, volTpl = null;
      function fmtX(c) { return "x" + (c / 100).toFixed(2); }
      function stepperShow(st) {
        try {
          // 11-04 (tester: the label and the saved speed were one step behind): the stepper sets its internal count (the
          // slider step) first and the public one after the view is drawn - the internal one x step is read instead
          var o = new Il2Cpp.Object(st.h), c = 0;
          if (st.late) c = Number(o.method("get_CurrentSelectedCount").invoke());
          else try { c = Number(o.field("_internalSelectedCount").value.method("get_Value").invoke()) * Number(o.field("_stepCount").value); } catch (e) { c = Number(o.method("get_CurrentSelectedCount").invoke()); }
          if (!(c >= 100)) return;
          var t = function (f, s) { try { var x = o.field(f).value; if (!x.isNull()) x.method("set_text").invoke(Il2Cpp.string(s)); } catch (e) {} };
          t("_selectedCountText", fmtX(c)); t("_maxCountText", fmtX(300)); t("_minCountText", fmtX(100));
          if (!syncing) { var v = Math.round(c / 25) / 4; if (Number(readFeat()[st.it.key] || 1) !== v) writeFeat(st.it.key, v); }
        } catch (e) { mlog("stepper: " + e); }
      }
      // the Sound page's volume row: from a Sound page already made, else from the window's own prefab for it
      function volumeTemplate() {
        if (volTpl && alive(volTpl)) return volTpl;
        var find = function (root) { var hit = null; (function walk(t, d) { if (hit || d > 4) return; for (var c = 0, n = t.method("get_childCount").invoke(); c < n && !hit; c++) { var k = t.method("GetChild", 1).invoke(c); if (nm(k) === "pfb_out_game_option_section_volume") hit = k; else walk(k, d + 1); } })(root, 0); return hit; };
        try {
          var view = pres.field("_view").value, lays = ["_normalLayout", "_headerLayout"];
          for (var i = 0; i < lays.length && !volTpl; i++) { var l = view.field(lays[i]).value; if (alive(l)) { var h = find(l.method("get_MainContentParent").invoke()); if (h) { volTpl = h; mlog("stepper: volume row from the Sound page"); } } }
        } catch (e) { mlog("stepper: page search " + e); }
        if (!volTpl) try {
          var dict = pres.field("_optionContentDictionary").value, set = dict.method("get_Item").invoke(1);
          set.class.fields.forEach(function (f) {
            if (volTpl || f.isStatic) return;
            var v = set.field(f.name).value; if (!v || !v.handle || v.isNull()) return;
            try { var tr = v.method("get_transform").invoke(); var h = find(tr); if (h) { volTpl = h; mlog("stepper: volume row from the Sound page prefab (" + set.class.name + "." + f.name + ")"); } } catch (e) {}
          });
          if (!volTpl) mlog("stepper: no volume row in " + set.class.name + " [" + set.class.fields.map(function (f) { return f.name + ":" + f.type.name; }).join(", ") + "]");
        } catch (e) { mlog("stepper: prefab search " + e); }
        return volTpl;
      }
      function makeStepper(pg, it) {
        var tpl = volumeTemplate(); if (!tpl) return null;
        var c = INST.invoke(tpl.method("get_gameObject").invoke(), pg), t = c.method("get_transform").invoke();
        c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
        c.method("SetActive", 1).invoke(true);
        if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        var mute = child(t, "pfb_out_game_toggle_icon_button"); if (mute) mute.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
        // 11-04 (tester screenshot: "Sound Effects/Voices" spilling into the next row): the volume block holds two rows
        // (BGM, then Sound Effects/Voices: a second content, mute button _1 and stepper) - only the first is kept
        var seen = {};
        for (var ci = 0, cn = t.method("get_childCount").invoke(); ci < cn; ci++) {
          var kc = t.method("GetChild", 1).invoke(ci), kn = nm(kc);
          if (seen[kn] || /_1$/.test(kn)) kc.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
          seen[kn] = true;
        }
        var stT = child(t, "pfb_out_game_parts_numeric_stepper"), st = stT.method("get_gameObject").invoke().method("GetComponent", 1).inflate(NSK).invoke();
        steppers[st.handle.toString()] = it;
        var cur = Math.round(Math.min(3, Math.max(1, Number(readFeat()[it.key]) || 1)) * 4) * 25;
        syncing = true;
        // 11-04: the order is (true, max, current, min, step) - turbo's first try (current, max) gave a stuck x1..x1 slider
        try { NS_SETUP(st.handle, 1, 300, cur, 100, 25, 0, 0, 0, 999, 0, NS_SETUP.mi); } finally { syncing = false; }
        // 11-04 (tester: still couldn't move it - log: selectable max 0, every press clamped to 0): the highest value that
        // may be picked is the max, as on the Sound tab (100 of 100); the count put back to the saved speed
        try {
          if (Number(st.field("_selectableMaxCount").value) < 300) {
            st.field("_selectableMaxCount").value = int64(300); st.field("_internalSelectableMaxCount").value = int64(12);
            syncing = true;
            try { st.method("SetSelectedCount", 1).invoke(int64(cur)); st.method("RefreshView").invoke(); } finally { syncing = false; }
            mlog("stepper: selectable max set to 300");
          }
        } catch (e) { mlog("stepper: selectable max " + e); }
        // 11-04 (tester: greyed out): the Sound tab turns its steppers on separately - SetEnable(true)
        try { st.method("SetEnable", 1).invoke(true); } catch (e) { mlog("stepper: enable " + e); }
        // the buttons and slider: wired by SetupEvent, if Setup didn't already (no event subscriptions yet)
        try {
          var ed = st.field("_eventDisposables").value, n0 = ed.isNull() ? 0 : ed.method("get_Count").invoke();
          if (!n0) { st.method("SetupEvent").invoke(); mlog("stepper: events wired (" + (ed.isNull() ? 0 : ed.method("get_Count").invoke()) + ")"); }
          else mlog("stepper: events already wired by Setup (" + n0 + ")");
        } catch (e) { mlog("stepper: events " + e); }
        stepperShow({ h: st.handle, it: it });
        try { mlog("stepper: count-up off " + st.field("_isDisableCountUp").value + ", slider interactable " + st.field("_slider").value.method("get_interactable").invoke()); } catch (e) {}
        try { mlog("stepper: numbers " + globalThis.ffecStepperNums(st)); } catch (e) {}
        mlog("stepper: " + it.key + " row made, x" + (cur / 100) + ", slider " + st.field("_slider").value.method("get_minValue").invoke() + ".." + st.field("_slider").value.method("get_maxValue").invoke());
        return { c: c, t: t, st: st };
      }
      // PROBE 11-04 (turbo slider, part 2): the Sound tab's stepper (Command.UI.NumericStepper?) - its fields and methods;
      // the Sound page's class; where the window keeps its pages' prefabs (fields holding GameObjects / components)
      try {
        var desc = function (k) { if (!k) return "missing"; var f = [], m = []; for (var c = k; c && c.name !== "Object" && c.name !== "MonoBehaviour"; c = c.parent) { c.fields.forEach(function (x) { f.push((x.isStatic ? "static " : "") + x.name + ":" + x.type.name); }); c.methods.forEach(function (x) { m.push(x.name + "(" + x.parameters.map(function (p) { return p.type.name; }).join(",") + ")"); }); } return k.namespace + "." + k.name + " fields " + f.join(", ") + " | methods " + m.join(", "); };
        var ns = null; Il2Cpp.domain.assemblies.forEach(function (as) { if (!ns) { var k = as.image.tryClass("Command.UI.NumericStepper"); if (k) { ns = k; mlog("PROBE stepper in " + as.name); } } });
        mlog("PROBE stepper: " + desc(ns));
        // 11-04 (tester: Battle Turbo as a slider): the Sound tab's volume row (title, name, description, the game's
        // stepper: - / + buttons and a slider) copied from the Sound page's prefab, its mute button hidden. The Sound tab
        // sets its stepper up as Setup(true, current 100, max 100, min 0, step 5, no limit, ...); here: percent, 100..300
        // in steps of 25, shown as "x1.50 / x3.00". Each change (RefreshView) is saved as "turbo" (1..3).
        NSK = ns;
        var nsSetup = ns.methods.filter(function (m) { return m.name === "Setup" && m.parameterCount === 9; })[0];
        NS_SETUP = new NativeFunction(nsSetup.virtualAddress, "void", ["pointer", "bool", "int64", "int64", "int64", "int64", "int64", "int64", "bool", "int", "bool", "pointer"]);
        NS_SETUP.mi = nsSetup.handle;
        // 11-04 (tester: still can't adjust it): what the stepper does when pressed / dragged, and its numbers
        var nsF = function (o) { return ["_maxCount", "_minCount", "_stepCount", "_selectableMaxCount", "_fixedValue", "_internalMaxCount", "_internalMinCount", "_internalSelectableMaxCount", "_isDisableCountUp"].map(function (n) { try { return n.replace(/^_/, "") + "=" + o.field(n).value; } catch (e) { return n + "=?"; } }).join(" ") + " cur=" + o.method("get_CurrentSelectedCount").invoke(); };
        globalThis.ffecStepperNums = nsF;
        var nsLogs = 0;
        ns.methods.forEach(function (m) {
          if (!/^(ChangeCount|SetCount|SetSelectedCount|LongTapLoopAction|<SetupEvent>b__49_\d)$/.test(m.name) || m.virtualAddress.isNull()) return;
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) { this.k = steppers[a[0].toString()] ? a[0] : null; if (this.k && nsLogs < 12) { nsLogs++; mlog("stepper: " + m.name + "(" + a[1].toString() + (m.parameterCount > 1 ? ", " + a[2].toString() : "") + ")"); } },
            onLeave: function () { if (this.k && nsLogs < 12) { nsLogs++; try { mlog("stepper: after " + m.name + ": " + nsF(new Il2Cpp.Object(this.k))); } catch (e) {} } } });
        });
        Interceptor.attach(ns.method("RefreshView").virtualAddress, { onLeave: function () {
          if (!this.st) return;
          var st = this.st; stepperShow(st);
          // 11-04 (tester: the slider was right, the - / + buttons a step behind): looked at again once the press has
          // settled (next frame), from the stepper's public count
          setTimeout(function () { Il2Cpp.perform(function () { try { st.late = true; stepperShow(st); } catch (e) {} }, "main"); }, 60);
        }, onEnter: function (a) { var k = a[0].toString(); this.st = steppers[k] ? { h: a[0], it: steppers[k] } : null; } });
      } catch (e) { mlog("PROBE stepper: " + e); }
      function probeSlider() {
        if (sliderFound || sliderTries++ > 6 || !pres || !alive(pres)) return;
        var view = pres.field("_view").value; if (!alive(view)) return;
        var SL = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.Slider");
        var a = view.method("GetComponentsInChildren", 2).overload("System.Type", "System.Boolean").invoke(SL.type.object, true);
        mlog("slider probe: " + a.length + " sliders in the Settings window");
        if (!a.length) return;
        sliderFound = true;
        var tree = function (t, d, out) {
          out.push(new Array(d + 1).join("  ") + nm(t) + " [" + comps(t) + "]" + (function () { try { var tm = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke(); return tm.isNull() ? "" : " \"" + tm.method("get_text").invoke().content + "\""; } catch (e) { return ""; } })());
          if (d < 6) for (var c = 0, n = t.method("get_childCount").invoke(); c < n; c++) tree(t.method("GetChild", 1).invoke(c), d + 1, out);
          return out;
        };
        for (var i = 0; i < a.length && i < 3; i++) {
          var s = a.get(i), t = s.method("get_transform").invoke(), path = [];
          for (var p = t; p && !p.isNull() && path.length < 10; p = p.method("get_parent").invoke()) path.unshift(nm(p));
          mlog("slider " + i + ": " + path.join(" / ") + " min " + s.method("get_minValue").invoke() + " max " + s.method("get_maxValue").invoke() + " value " + s.method("get_value").invoke() + " whole " + s.method("get_wholeNumbers").invoke());
          if (i === 0) {
            var sec = t, up = t; for (var k = 0; k < 8 && up && !up.isNull(); k++) { if (/^pfb_out_game_option_section/.test(nm(up))) { sec = up; break; } up = up.method("get_parent").invoke(); }
            if (sec === t) { sec = t.method("get_parent").invoke().method("get_parent").invoke(); }
            mlog("slider 0 section " + nm(sec) + ":" + NL + tree(sec, 0, []).join(NL));
          }
        }
      }
      function show(mods, quiet) {
        if (!mods) {   // every page that has the Mods rows on gets its own sections back
          Object.keys(ours).forEach(function (k) {
            var o = ours[k]; if (!o.on) return; o.on = false;
            o.list.forEach(function (x) { if (alive(x.go)) x.go.method("SetActive", 1).invoke(false); });
            o.hidden.forEach(function (go) { if (alive(go)) go.method("SetActive", 1).invoke(true); });
            o.hidden = [];
          });
          if (grown) { try { if (alive(grown.content)) { var sd = grown.content.method("get_sizeDelta").invoke(); sd.field("y").value = grown.y; grown.content.method("set_sizeDelta").invoke(sd); } } catch (e) {} grown = null; }
          modsOn = false; return;
        }
        var lp = livePage(); if (lp) page = lp;
        if (!page || !alive(page)) return;
        var o = build(page); if (!o) return;
        var ourSet = {}; o.list.forEach(function (x) { ourSet[x.go.handle.toString()] = true; });
        if (mods) {
          var n2 = 0;
          for (var c = 0, n = page.method("get_childCount").invoke(); c < n; c++) {
            var go = page.method("GetChild", 1).invoke(c).method("get_gameObject").invoke();
            if (ourSet[go.handle.toString()]) continue;
            if (go.method("get_activeSelf").invoke()) { if (!o.hidden.some(function (h) { return h.handle.equals(go.handle); })) o.hidden.push(go); go.method("SetActive", 1).invoke(false); n2++; }
          }
          o.list.forEach(function (x) { if (!x.go.method("get_activeSelf").invoke()) { x.go.method("SetActive", 1).invoke(true); n2++; } });
          // 11-04 (tester: the spacing visibly jumps when Mods first opens): the page is laid out now, the gaps evened and
          // laid out again - all before this frame is drawn (it used to wait for the 120 ms fit below)
          if (!o.gapsDone) try {
            var LRB = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate");
            LRB.invoke(page); evenGaps(o); LRB.invoke(page);
          } catch (e) { mlog("gaps now: " + e); }
          if (!o.on) { syncing = true; try { syncSwitches(o); } finally { syncing = false; } setTimeout(function () { Il2Cpp.perform(function () { syncing = true; try { syncSwitches(o); } catch (e) {} syncing = false; }, "main"); }, 200); }
          if (n2 && (!quiet || fixes++ < 10)) mlog((quiet ? "re-applied (" : "mods page on (") + n2 + " changes)");
          if (n2) setTimeout(function () { Il2Cpp.perform(function () { try { fitContent(); } catch (e) { if (fitLogs++ < 5) mlog("fit: " + e); } }, "main"); }, 120);
          o.on = true;
        }
        modsOn = mods;
      }
      // the game may turn the page's sections back on (its in-animation, a fresh page): while Mods is the tab, keep it so
      setInterval(function () { if (want && pres) Il2Cpp.perform(function () { if (!want || !pres) return; try { show(true, true); } catch (e) { if (fixes++ < 10) mlog("keep: " + e); } }, "main"); }, 250);
      // Restart-only switches (11-03, tester): flips on the Mods tab are only noted (pending); leaving the tab - another
      // tab, or closing the window - asks once, with the game's own "Update Preferences" dialog, as the graphics setting
      // does (Command.UI.SimpleModalPresenter: Setup(title, text, OK, Cancel), made by ModalManager.Create<T>("modal_container", 2) - the game's own arguments: one layer over the window, run by
      // RunAsync; OK is <OnActionAsync>b__21_7). OK saves them all and goes back to the title screen the way the graphics
      // setting does (OptionMainContentGame.OnUpdateQualityLevel - the quality is unchanged; with the window gone,
      // DateChangeUtility.ChangeTitleSceneBehaviour); the mods take it from there. Cancel drops them (the switches show the
      // saved state next time).
      var SMP = ACS.class("Command.UI.SimpleModalPresenter"), MMC = ACS.class("Command.UI.ModalManager");
      var CREATE = MMC.methods.filter(function (m) { return m.name === "Create" && m.parameterCount === 2; })[0].inflate(SMP);
      var RUN = null, ask = null, pending = {}, syncing = false, NL = String.fromCharCode(10), lastMM = null, lastG = null, lastHolds = null;
      Interceptor.attach(SW.method("<Start>b__22_0").virtualAddress, { onEnter: function (a) {
        var k = switches[a[0].toString()]; if (!k || !modsOn || syncing) return;
        var it = ITEMS.filter(function (x) { return x.key === k; })[0];
        var v = (a[1].toInt32() & 1) === 1, cur = isOn(readFeat(), it);
        // 11-04: pairs of switches that can't both be on (draw outfit matching / mixed): turning one on turns the other off
        if (v && it.excl) {
          var others = (typeof it.excl === "string" ? [it.excl] : it.excl).filter(function (x) { return x !== k; });
          others.forEach(function (x) { writeFeat(x, false); });
          var me = a[0].toString();
          Object.keys(ours).forEach(function (pk) { ours[pk].list.forEach(function (x) {
            if (others.indexOf(x.it.key) < 0 || !x.sw) return;
            syncing = true; try { x.sw.method("SetState", 2).invoke(false, false); } catch (e) { mlog("excl: " + e); } finally { syncing = false; }
          }); });
          mlog(k + " on - " + others.join(", ") + " turned off");
        }
        if (!it.restart) { writeFeat(k, v); return; }   // display only: now
        if (v === cur) delete pending[k]; else pending[k] = v;
        mlog("pending: " + JSON.stringify(pending));
      } });
      function gamePageComp() { var go = page && alive(page) ? page.method("get_gameObject").invoke() : null; var c = go ? go.method("GetComponent", 1).inflate(GPC).invoke() : null; return c && !c.isNull() ? c : null; }
      // leaving Mods (tab change or window closing): the modal manager is taken now, while the page is still there
      function leaving(why) {
        if (ask || !Object.keys(pending).length) { pending = {}; return; }
        var g = gamePageComp(); if (g) {
          // kept past the window's end (the prompt, the way back to the title screen): held, so not collected and reused
          (lastHolds || []).forEach(function (h) { try { h.free(); } catch (e) {} }); lastHolds = [];
          lastG = g; lastHolds.push(g.ref(false)); try { lastMM = g.field("_modalManager").value; lastHolds.push(lastMM.ref(false)); } catch (e) {}
        }
        ask = { ch: pending, at: Date.now() }; pending = {};
        mlog("leaving Mods (" + why + "): asking about " + JSON.stringify(ask.ch));
        Il2Cpp.perform(function () { try { openAsk(); } catch (e) { mlog("dialog: " + (e.stack || e)); ask = null; } }, "main");   // next frame, no wait
      }
      function sortOf(m) { try { return m.method("GetSortingOrder").invoke(); } catch (e) { return "?"; } }
      function openAsk() {
        var mm = lastMM; if (!alive(mm)) { mlog("dialog: no modal manager"); ask = null; return; }
        var d = CREATE.bind(mm).invoke(Il2Cpp.string("modal_container"), 2); if (!alive(d)) { mlog("dialog: not made"); ask = null; return; }
        ask.d = d;
        d.method("Setup", 4).invoke(Il2Cpp.string("Update Preferences"), Il2Cpp.string("Settings have been changed." + NL + "You will be returned to the title screen." + NL + "Proceed?"), Il2Cpp.string("OK"), Il2Cpp.string("Cancel"));
        if (!RUN) { var rm = d.method("RunAsync", 3); RUN = new NativeFunction(rm.virtualAddress, ["pointer", "pointer"], ["pointer", "pointer", "bool", "pointer", "pointer"]); RUN.mi = rm.handle; }
        RUN(d.handle, NULL, 0, NULL, RUN.mi);
        mlog("dialog open (sort " + sortOf(d) + ")");
      }
      function toTitle() {
        var g = gamePageComp() || lastG;
        if (g && alive(g)) {
          var ot = pres && alive(pres) ? pres.handle.add(P.field("_initialOptionType").offset).readS32() : 10;
          mlog("back to the title screen (option type " + ot + ")"); g.method("OnUpdateQualityLevel", 1).invoke(ot); return;
        }
        var DCU = ACS.tryClass("Command.DateChangeUtility");
        if (DCU) { mlog("back to the title screen (window gone)"); DCU.method("ChangeTitleSceneBehaviour").invoke(); }
        else mlog("no way back to the title screen: takes effect next start");
      }
      SMP.methods.forEach(function (m) {
        if (!/^<OnActionAsync>b__21_([1-9]|1[0-9])$/.test(m.name) || m.virtualAddress.isNull()) return;
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          if (!ask || !ask.d || !a[0].equals(ask.d.handle)) return;
          var ok = m.name === "<OnActionAsync>b__21_7", job = ask; ask = null;
          mlog("dialog: " + (ok ? "OK" : "cancel (" + m.name + ")"));
          setTimeout(function () { Il2Cpp.perform(function () {
            if (!ok) { var o = page && ours[page.handle.toString()]; if (o && modsOn) { syncing = true; try { syncSwitches(o); } catch (e) {} syncing = false; } return; }
            Object.keys(job.ch).forEach(function (k) { writeFeat(k, job.ch[k]); });
            try { toTitle(); } catch (e) { mlog("title: " + (e.stack || e)); }
          }, "main"); }, 50);
        } });
      });
      // a real title screen: TitleSceneBehaviour's own SetupEvent (11-03: Awake is the base scene class's, run by every
      // scene - it fired on each return to Home). Restart-only switches take effect from here (globalThis.ffecTitleGen).
      try {
        var TS = ACS.class("Command.TitleSceneBehaviour"), tsm = TS.methods.filter(function (x) { return x.name === "SetupEvent"; })[0];
        Interceptor.attach(tsm.virtualAddress, { onEnter: function () { globalThis.ffecTitleGen = (globalThis.ffecTitleGen || 0) + 1; mlog("title screen (" + tsm.class.name + "." + tsm.name + ")"); } });
      } catch (e) { mlog("title hook: " + e); }
      mlog("ready (" + ITEMS.map(function (x) { return x.key; }).join(", ") + ")");
    } catch (e) { mlog("failed: " + (e.stack || e)); }
  }); }, 30000);
})();
