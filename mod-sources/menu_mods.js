
// ---- ffec-mods-tab (11-03): a "Mods" tab in the game's own Settings window, its switches the game's own. Each switch
// writes its key to ffec-features.json (the file every mod here reads; a key that isn't there means on).
// How (settings probes, 11-03; Command.OutGame.Option): the window's tabs come from the OptionContentType[] handed to
// OptionModalView.SetupOptionView / RefreshOptionView - MODS (100) is added after the game's own when the list has
// Game (the Settings window, not the battle pause menu). Tapping a tab calls OptionModalPresenter.ActivateContentAsync
// with its type: for MODS it is turned into Game, and the Game page's own sections are hidden for one copy per mod of
// its "Auto-convert" section (pfb_out_game_option_section_weapon: title bar, label, description, SwitchButton). Any
// other tab puts the Game page back. A switch's flip is SwitchButton.<Start>b__22_0(bool), hooked.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function mlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [mods-tab] " + s + "\n"); f.close(); } catch (e) {} }
  var MODS = 100, GAME = 0, TRACKING_AD = -1;
  // 11-26 (owner): laid out as PC Reunion's and iOS's (ff7ec-ios-build 94ebf68). grp = the Menu button a row sits under
  // (Battle, Story, Draws, Menus - PC order), so Battle and Menus can each have a "Skips" section; a new title starts a
  // section. Rows only for mods this script has; FORCED below are fixes with no row, always on.
  var OUT_T = ["Matched", "Random", "Default"];
  var OUTFIT = { n: 3, fmt: function (c) { return OUT_T[c] || "Matched"; },
                 load: function (j) { return j.drawoutfitmix === true ? 1 : j.drawoutfit !== false ? 0 : 2; },
                 apply: function (c) { writeFeat("drawoutfitmix", c === 1); writeFeat("drawoutfit", c !== 2); } };
  // steppers (11-26, as iOS): counts are whole numbers (x100); save/load turn them into the saved value
  var TURBO = { min: 100, max: 300, step: 25, fmt: function (c) { return "x" + (c / 100).toFixed(2); }, save: function (c) { return Math.round(c / 25) / 4; },
                load: function (j) { return Math.round(Math.min(3, Math.max(1, Number(j.turbo) || 1)) * 4) * 25; } };
  // Limit Break speed: lb_skip reads "speed" (1..8, x2 when unset); the row offers x1.5..x6 in halves, as iOS
  var LBSPEED = { min: 150, max: 600, step: 50, fmt: function (c) { return "x" + (c / 100).toFixed(1); }, save: function (c) { return c / 100; },
                  load: function (j) { var v = Number(j.speed); if (!(v >= 1.5 && v <= 6)) v = 2; return Math.round(v * 2) * 50; } };
  var RETRY_V = ["ask", "retry", "quit"], RETRY_T = ["Ask", "Retry", "Quit"];
  var RETRY = { n: 3, fmt: function (c) { return RETRY_T[c] || "Ask"; },
                load: function (j) { var i = RETRY_V.indexOf(j.storyretry); return i < 0 ? 0 : i; },
                apply: function (c) { writeFeat("storyretry", RETRY_V[c] || "ask"); } };
  // Frame Rate (11-26, as iOS): frame_rate.js reads "fps"; a pick applies at once through globalThis.ffecSetFps
  var FPS_V = [30, 60, 120];
  var FPS = { n: 3, fmt: function (c) { return String(FPS_V[c] || 30); },
              load: function (j) { var i = FPS_V.indexOf(Number(j.fps)); return i < 0 ? 0 : i; },
              apply: function (c) { var v = FPS_V[c] || 30; writeFeat("fps", v); try { if (globalThis.ffecSetFps) globalThis.ffecSetFps(v); } catch (e) { mlog("fps apply: " + e); } } };
  // Shop items per row (11-26, PC's ffec-shop-4col port, shop_cols.js reads "shopcols")
  var SHOP_V = [3, 4, 5];
  var SHOPCOLS = { n: 3, fmt: function (c) { return String(SHOP_V[c] || 3); },
                   load: function (j) { var i = SHOP_V.indexOf(Number(j.shopcols)); return i < 0 ? 0 : i; },
                   apply: function (c) { writeFeat("shopcols", SHOP_V[c] || 3); } };
  // Character swap speed (11-26, owner: a stepper, as Battle turbo): x1.00..x5.00 in 0.25 steps (counts x100); saved as the
  // swap time swap_speed.js reads, "swaptime" = 0.7 / speed (x1 = 0.7 s = the game's own)
  var SWAPT = { min: 100, max: 500, step: 25, fmt: function (c) { return "x" + (c / 100).toFixed(2); },
                save: function (c) { return Math.round(70000 / c) / 1000; },
                load: function (j) { var v = Number(j.swaptime); if (!(v >= 0.1 && v <= 0.7)) return 100; return Math.min(500, Math.max(100, Math.round(70 / v / 25) * 25)); } };
  var ITEMS = [
    { grp: "Battle", key: "lbskip", title: "Skips", label: "Limit Break skip button",
      desc: "Solo fights: a skip button on your limit breaks. Races to the final hit, shows it and its damage, then ends." },
    { grp: "Battle", key: "bossskip", title: "Skips", sub: true, label: "Enemy Skill skip button",
      desc: "Solo fights: a skip button on boss skills. Races to the last hit, shows it and its damage, then ends." },
    { grp: "Battle", key: "enemy", title: "Skips", sub: true, label: "Boss movie skip button",
      desc: "A skip button on boss skill movies in battle." },
    { grp: "Battle", key: "battleautoskip", title: "Skips", sub: true, def: false, label: "Press skip by itself",
      desc: "Limit breaks, enemy skills and battle movies skip on their own." },
    { grp: "Battle", key: "intro", title: "Skips", sub: true, def: false, label: "Auto-skip battle intros",
      desc: "Solo fights: the boss entrance plays briefly, then skips." },
    { grp: "Battle", key: "speed", kind: "stepper", st: LBSPEED, title: "Battle Speed", label: "Limit Break speed",
      desc: "How fast a skipped Limit Break plays." },
    { grp: "Battle", key: "turbo", kind: "stepper", st: TURBO, title: "Battle Speed", sub: true, label: "Battle turbo",
      desc: "Speeds up solo fights, from the next fight." },
    { grp: "Battle", key: "swaptime", kind: "stepper", st: SWAPT, title: "Battle Speed", sub: true, label: "Character swap speed",
      desc: "Solo fights: x1 is the game's own swap. Higher, the next character can act and swap sooner." },
    { grp: "Battle", key: "atbeven", title: "Battle HUD", label: "Improve ATB bar spacing",
      desc: "Extra ATB segments are as wide as the normal ones. Slight swap delay." },
    { grp: "Battle", key: "iconrows", title: "Battle HUD", sub: true, label: "Improve buff/debuff icon layout",
      desc: "Every buff, debuff and status icon at once, 7 to a row, up to 3 rows." },
    { grp: "Battle", key: "bufftimers", title: "Battle HUD", sub: true, label: "Buff/debuff countdown timers",
      desc: "Countdown timers on buffs, debuffs and status icons for their last 9 seconds." },
    { grp: "Story", key: "text", title: "Scenes", label: "Faster story text", def: false,
      desc: "Story text types three times as fast." },
    { grp: "Story", key: "storyskip", title: "Scenes", sub: true, label: "Auto-skip story scenes", def: false,
      desc: "Story scenes and battle dialogue skip on their own where the game offers SKIP." },
    { grp: "Story", key: "storychoice", title: "Scenes", sub: true, label: "Random story choices", def: false,
      desc: "A story choice window gets one of its choices picked at random." },
    { grp: "Story", key: "storyretry", kind: "pips", st: RETRY, title: "Story Battles", label: "When you lose a story battle",
      desc: "Takes effect right away." },
    { grp: "Story", key: "dungeonspeed", title: "Story Battles", sub: true, label: "Dungeon Speed in story dungeons", def: false,
      desc: "The game's Dungeon Movement Speed setting works in story dungeons too." },
    { grp: "Story", key: "chapternames", title: "Story Screen", label: "Show chapter names", def: false,
      desc: "Chapter names in the Story chapter list." },
    { grp: "Story", key: "storyheading", title: "Story Screen", sub: true, label: "Title name as the Story heading", def: false,
      desc: "The Story screen's heading shows the title's name." },
    { grp: "Draws", key: "introautotap", title: "Draws", def: false, label: "Auto-tap at standoff",
      desc: "The draw intro's standoff goes on by itself." },
    { grp: "Draws", key: "drawautotap", title: "Draws", sub: true, def: false, label: "Auto-tap the orbs and weapons",
      desc: "Skips what you can, taps the rest." },
    { grp: "Draws", key: "drawskipall", title: "Draws", sub: true, def: false, label: "Skip button skips new weapons too",
      desc: "One press of the draw's skip button skips every card, new weapons included." },
    { grp: "Draws", key: "drawmovieskip", title: "Draws", sub: true, def: false, label: "Skip button on weapon/outfit movies",
      desc: "New weapon and outfit movies get a skip button." },
    // 11-26 (owner, as iOS 94ebf68): one pips row for the two flags draw outfit reads (drawoutfit / drawoutfitmix)
    { grp: "Draws", key: "drawoutfitsel", kind: "pips", st: OUTFIT, title: "Draw Intro Outfit", label: "Outfit + Sword",
      desc: "Outfit and sword combo" },
    { grp: "Draws", key: "drawch_cloud", title: "Draw Intro Swordsman", label: "Cloud",
      desc: "Include Cloud. All off: the normal intro; only one on: just that character." },
    { grp: "Draws", key: "drawch_zack", title: "Draw Intro Swordsman", sub: true, label: "Zack", def: false, desc: "Include Zack." },
    { grp: "Draws", key: "drawch_ysephiroth", title: "Draw Intro Swordsman", sub: true, label: "Young Sephiroth", def: false, desc: "Include Young Sephiroth." },
    { grp: "Draws", key: "drawch_sephiroth", title: "Draw Intro Swordsman", sub: true, label: "Sephiroth", def: false, desc: "Include Sephiroth." },
    { grp: "Draws", key: "drawch_angeal", title: "Draw Intro Swordsman", sub: true, label: "Angeal", def: false, desc: "Include Angeal." },
    { grp: "Draws", key: "drawch_glenn", title: "Draw Intro Swordsman", sub: true, label: "Glenn", def: false, desc: "Include Glenn." },
    { grp: "Draws", key: "drawch_matt", title: "Draw Intro Swordsman", sub: true, label: "Matt", def: false, desc: "Include Matt." },
    { grp: "Draws", key: "stampskip", title: "Stamp Sheet", def: false, label: "Skip the chocobo stamp movie",
      desc: "The stamp sheet movie's skip button skips all of it." },
    { grp: "Draws", key: "stampsheetskip", title: "Stamp Sheet", sub: true, label: "Skip to the final stamp",
      desc: "The stamp sheet animation after a draw races to the last stamp when tapped." },
    { grp: "Draws", key: "stampautotap", title: "Stamp Sheet", sub: true, def: false, label: "Auto-tap the stamp sheet",
      desc: "The stamp sheet after a draw closes by itself." },
    { grp: "Menus", key: "unlockskip", title: "Skips", def: false, label: "Skip button on new limit break movies",
      desc: "The movie for a newly unlocked limit break gets a skip button." },
    { grp: "Menus", key: "tutorialskip", title: "Skips", sub: true, def: false, label: "Close tutorial pop-ups",
      desc: "Tutorial pop-ups close by themselves." },
    { grp: "Menus", key: "eventseen", title: "Skips", sub: true, def: false, label: "Skip Reunion card intros",
      desc: "Event cards open instantly, no first-time intro movie and Event info sheet." },
    { grp: "Menus", key: "menuspeed", title: "Menu Behaviour", def: false, label: "Faster menu animations",
      desc: "Menu pop-ups and panel slides play twice as fast." },
    { grp: "Menus", key: "exchangemax", title: "Menu Behaviour", sub: true, label: "Exchange picker goes up to 9,999",
      desc: "The exchange quantity picker goes up to 9,999 instead of 999." },
    { grp: "Menus", key: "steadytabs", title: "Menu Behaviour", sub: true, label: "Stage cards stay on your tab", def: false,
      desc: "Stage cards stop flipping between Rewards and Battle Effects." },
    { grp: "Menus", key: "shopcols", kind: "pips", st: SHOPCOLS, title: "Menu Behaviour", sub: true, label: "Shop items per row",
      desc: "Reopen the shop to see it." },
    { grp: "Menus", key: "partyshare", title: "Menu Behaviour", sub: true, label: "Party Copy/Paste Team Codes",
      desc: "Copy also gets the team's Reunion code (on the clipboard). Paste opens Paste/Import: Paste puts this device's copied team in the slot, Import brings in a team by its code." },
    { grp: "Menus", key: "homemusic", title: "Menu Behaviour", sub: true, label: "Music Box on Home",
      desc: "A drop-up box in the bottom-right corner of Home: pick the song for Home and the menus that share it (or silence it)." },
    { grp: "Menus", key: "fps", kind: "pips", st: FPS, title: "Display", label: "Frame Rate",
      desc: "Frames per second" }
  ];
  // 11-26 (owner, as iOS): fixes with no menu row, always on (a saved "off" from the old menu is put back on at load)
  var FORCED = ["fastsave", "guildtabs", "homeloop", "drawlist", "makoheader", "synthpages", "exshadow", "menuclean", "bonustabs", "lbkeep", "maxdamage", "gcskip", "noticesnew", "fastdl"];
  // the file's keys; {} if it does not exist yet; null if it can't be read right now (never saved over: it would wipe the other keys)
  function readFeatOrNull() {
    for (var i = 0; i < 3; i++) {
      try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {}
      try { new File(FF, "r").close(); } catch (e) { return {}; }
      Thread.sleep(0.02);
    }
    return null;
  }
  function readFeat() { return readFeatOrNull() || {}; }
  // swapped in whole: every mod re-reads this file while the game runs
  var RENAME = null;
  function writeFeat(k, v) {
    var j = readFeatOrNull();
    if (j === null) { mlog("NOT saved " + k + " -> " + v + ": could not read the features file"); return false; }
    if (j[k] === v) return true;
    j[k] = v;
    var txt = JSON.stringify(j, null, 2), tmp = FF + ".tab.tmp";
    try {
      var f = new File(tmp, "w"); f.write(txt); f.close();
      if (!RENAME) RENAME = new NativeFunction(Process.getModuleByName("libc.so").getExportByName("rename"), "int", ["pointer", "pointer"]);
      if (RENAME(Memory.allocUtf8String(tmp), Memory.allocUtf8String(FF)) !== 0) { var g = new File(FF, "w"); g.write(txt); g.close(); mlog("rename failed: written in place"); }
      mlog(k + " -> " + v);
      return true;
    } catch (e) { mlog("write: " + e); return false; }
  }
  // the Menu window's buttons, in PC Reunion's order; each shows the rows whose grp is its name
  var GROUPS = [
    { name: "Battle", icon: "img_ui_common_icon_battle_skip" },
    { name: "Story", icon: "img_ui_common_icon_news" },
    { name: "Draws", icon: "img_ui_common_icon_gift" },
    { name: "Menus", icon: "img_ui_common_icon_home_bg" }
  ];
  var YELLOW = "img_ui_common_btn_positive_yellow";   // the buttons' background, so the section stands out
  function inGroup(it, g) { return it.grp === g; }
  (function () { var j = readFeatOrNull(); if (!j) return; var on = FORCED.filter(function (k) { return j[k] === false; }); on.forEach(function (k) { writeFeat(k, true); }); if (on.length) mlog("fixes put back on: " + on.join(", ")); })();
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var I = Il2Cpp, ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image, CORE = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image;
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
      // the Settings window's types array: only MODS when it was opened from the Menu's Mods section; otherwise the game's
      // own list (Privacy - TrackingAd, 12 - left out: the ads it's about are patched out of this build)
      function withMods(h) {
        var a = new Il2Cpp.Array(h), n = a.length, base = h.add(0x20), has = false, vals = [];
        for (var i = 0; i < n; i++) { var v = base.add(i * 4).readS32(); if (v === MODS) return null; if (v === GAME) has = true; if (v !== TRACKING_AD) vals.push(v); }
        if (!has) return null;
        var w = pend && Date.now() - pendAt < 5000 ? pend : null; pend = null;
        if (!w) w = win;
        if (w) { win = w; vals = [MODS]; }
        else if (vals.length === n) return null;
        var b = Il2Cpp.array(CT, vals.length), bb = b.handle.add(0x20);
        for (i = 0; i < vals.length; i++) bb.add(i * 4).writeS32(vals[i]);
        return b;
      }
      var keep = [], pres = null, page = null, modsOn = false, want = false, wantAt = 0, fixes = 0, ours = {}, switches = {}, syncing = false, pend = null, pendAt = 0, win = null, titled = false;
      ["SetupOptionView", "RefreshOptionView"].forEach(function (mn) {
        Interceptor.attach(V.method(mn).virtualAddress, { onEnter: function (a) {
          try { var b = withMods(a[1]); if (b) { keep.push(b); if (keep.length > 8) keep.shift(); a[1] = b.handle; } } catch (e) { mlog(mn + ": " + e); }
          if (mn === "SetupOptionView") { modsOn = false; want = false; page = null; }
          mlog(mn + " start");
        }, onLeave: function () { mlog(mn + " done"); } });
      });
      // replaced, not attached: the game's own SetText throws on a type it doesn't know, and a C++ exception can't
      // pass through an attach trampoline (the game aborts) - for MODS the game's code isn't run at all
      var tabAddr = TAB.method("SetText").virtualAddress, tabOrig = new NativeFunction(tabAddr, "void", ["pointer", "int", "pointer"]);
      Interceptor.replace(tabAddr, new NativeCallback(function (self, type, mi) {
        if (type !== MODS) { tabOrig(self, type, mi); return; }
        try { new Il2Cpp.Object(self).field("_text").value.method("set_text").invoke(Il2Cpp.string(win || "Mods")); mlog("tab added"); } catch (e) { mlog("tab text: " + e); }
      }, "void", ["pointer", "int", "pointer"]));
      Interceptor.attach(V.method("SetupOptionContentView").virtualAddress, { onEnter: function (a) {
        var mc = new Il2Cpp.Object(a[1]); if (mc.class.name === "OptionMainContentGame") { var pg = mc.method("get_transform").invoke(); if (!page || !pg.handle.equals(page.handle)) mlog("game page " + pg.handle); page = pg; this.gp = true; }
      }, onLeave: function () {
        // swapped as soon as the game has set the page up, before it is drawn (else the game's own page flashes)
        if (this.gp && want) try { show(true); } catch (e) { mlog("show early: " + e); }
      } });
      Interceptor.attach(P.method("SendLogAsync", 3).virtualAddress, { onEnter: function (a) { if (a[3].toInt32() === MODS) a[3] = ptr(GAME); } });
      Interceptor.attach(P.method("ActivateContentAsync").virtualAddress, { onEnter: function (a) {
        var type = a[2].toInt32(), mods = type === MODS || (win !== null && type === GAME); mlog("activate " + type + (win ? " (" + win + ")" : ""));
        pres = new Il2Cpp.Object(a[0]);
        if (win && !titled) setTimeout(function () { Il2Cpp.perform(function () { try { retitle(); } catch (e) { mlog("title: " + e); } }, "main"); }, 60);
        if (mods) a[2] = ptr(GAME);
        want = mods; wantAt = Date.now();
        // back to Game: its sections come back now; to another tab: once that tab is on screen (no flash of Game)
        if (mods || type === GAME) { try { show(mods); } catch (e) { mlog("show: " + (e.stack || e)); } }
        else setTimeout(function () { Il2Cpp.perform(function () { if (!want && pres) try { show(false); } catch (e) { mlog("show: " + e); } }, "main"); }, 400);
      }, onLeave: function () {
        // the page is switched on inside this call: swapped here, before it is drawn
        if (want && !modsOn) try { show(true, true); if (modsOn) mlog("swapped at activate"); } catch (e) { mlog("show at activate: " + e); }
      } });
      // and if it was still not there: tried each frame until it is
      setInterval(function () { if (want && !modsOn && pres) Il2Cpp.perform(function () { if (want && !modsOn) try { show(true, true); } catch (e) {} }, "main"); }, 33);
      // the window closing (or gone): nothing of it is touched again
      ["ModalWillCloseAsync", "OnDestroyInternal"].forEach(function (mn) {
        Interceptor.attach(P.method(mn).virtualAddress, { onEnter: function () { if (pres || want) mlog("window closing"); want = false; win = null; titled = false; modsOn = false; pres = null; page = null; ours = {}; switches = {}; } });
      });
      // a tab change hands the presenter (new tab, previous tab); leaving MODS, the previous tab is reported as Game, the
      // page that was really shown - the game has nothing of its own for MODS to put away (it threw: tabs stuck, a crash)
      var chLogs = 0;
      Interceptor.attach(V.method("<SetupOptionView>b__11_0").virtualAddress, { onEnter: function (a) {
        var to = a[1].and(0xffffffff).toInt32(), from = a[1].shr(32).toInt32();   // (new tab, previous tab)
        if (chLogs++ < 6) mlog("tab change " + from + " -> " + to);
        if (from === MODS) { a[1] = ptr(GAME).shl(32).or(to); }
      } });
      // the Game page is shown for MODS, and with it the game selects the Game tab: while Mods is the tab, Mods is selected
      var LC = ACS.class("Command.OutGame.Option.OptionLeftContent"), selLogs = 0;
      Interceptor.attach(LC.method("Select").virtualAddress, { onEnter: function (a) {
        if (want && a[1].toInt32() === GAME) { a[1] = ptr(MODS); if (selLogs++ < 3) mlog("tab highlight -> Mods"); }
      } });
      // 11-04 (tester: rows under one heading, like the Battle page): a sub row's section has no title bar and is made
      // shorter by the title bar's room (bar + gap = the text block's offset); the text block moves up to the top and the
      // switch keeps its place beside it (both re-placed by local position, whatever their anchors).
      var LE = null, subLogs = 0;
      function vy(v) { return v.field("y").value; }
      // 11-26: a sub stepper row moves its stepper (not a switch) along with the text block
      function subRow(c, t, moverName) {
        var title = child(t, "pfb_out_game_option_parts_section_title"), cont = child(t, "pfb_out_game_option_parts_section_content"), swT = child(t, moverName || "pfb_out_game_toggle_switch_button");
        if (!title || !cont) { mlog("sub row: parts missing"); return; }
        if (!LE) LE = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutElement");
        var RT = CORE.class("UnityEngine.RectTransform");
        var rt = function (x) { return x.method("get_gameObject").invoke().method("GetComponent", 1).inflate(RT).invoke(); };
        var sec = rt(t), cr = rt(cont), sr = swT ? rt(swT) : null, tr = rt(title);
        var cut = -vy(cr.method("get_anchoredPosition").invoke());   // 48: the text block's offset under the title bar
        var swOff = sr ? vy(sr.method("get_localPosition").invoke()) - vy(cr.method("get_localPosition").invoke()) : 0;
        var le = c.method("GetComponent", 1).inflate(LE).invoke();
        var h0 = rectH(t), h1 = h0 - cut;
        if (!le.isNull()) { le.method("set_preferredHeight").invoke(h1); try { if (le.method("get_minHeight").invoke() > h1) le.method("set_minHeight").invoke(h1); } catch (e) {} }
        var sd = sec.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) - cut; sec.method("set_sizeDelta").invoke(sd);
        title.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
        var cap = cr.method("get_anchoredPosition").invoke(); cap.field("y").value = vy(cap) + cut; cr.method("set_anchoredPosition").invoke(cap);
        if (sr) { var lp = sr.method("get_localPosition").invoke(); lp.field("y").value = vy(cr.method("get_localPosition").invoke()) + swOff; sr.method("set_localPosition").invoke(lp); }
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
        o.list.forEach(function (x) { if (x.grp && !x.placed) { x.placed = true; try { placePips(x); } catch (e) { mlog("pips place: " + e); } } });
        // 11-26 (owner, as iOS 085cf94: a big empty space under Frame Rate): the LAST row has no next row to even against -
        // a pips row (the tall quality section, its toggles moved up beside the description) kept its full height. It gets
        // the bottom margin an ordinary row has under its description.
        try {
          var lastX = o.list[o.list.length - 1];
          if (lastX && lastX.grp) {
            var trOf = function (x) { return x.go.method("get_transform").invoke(); }, syOf = function (t) { return rtOf(t).method("get_lossyScale").invoke().field("y").value; };
            var rowBot = function (t) { return wTop(t) - rectH(t) * syOf(t); };
            var plain = null; o.list.forEach(function (x) { if (!plain && !x.grp && x.it.kind !== "stepper" && child(trOf(x), DESC)) plain = x; });
            var lt = trOf(lastX), ld = child(lt, DESC);
            if (ld) {
              var margin = plain ? (descBottom(child(trOf(plain), DESC)) - rowBot(trOf(plain))) / syOf(trOf(plain)) : refGap;
              var extra = (descBottom(ld) - rowBot(lt)) / syOf(lt) - margin;
              if (extra > 1) ch.push({ t: lt, h: rectH(lt) - extra, gap: extra, k: lastX.it.key + " (last, bottom)" });
            }
          }
        } catch (e) { mlog("last row: " + e); }
        ch.forEach(function (x) { setSecH(x.t, x.h); });
        if (gapLogs++ < 2) mlog("gaps: " + ch.map(function (x) { return x.k + " " + Math.round(x.gap) + "->" + Math.round(refGap); }).join(", "));
      }
      function build(pg) {
        var key = pg.handle.toString() + "|" + win; if (ours[key]) return ours[key];
        var tpl = child(pg, "pfb_out_game_option_section_weapon"); if (!tpl) { mlog("no section to copy"); return null; }
        try { measureRef(pg); } catch (e) { mlog("gaps ref: " + e); }
        var list = [];
        ITEMS.filter(function (it) { return !win || inGroup(it, win); }).forEach(function (it) {
          if (it.kind === "pips") {
            var mp = null; try { mp = makePips(pg, it); } catch (e) { mlog("pips " + it.key + ": " + (e.stack || e)); }
            // a pips row under the section above (no title bar of its own); its toggles are placed later (placePips)
            if (mp && it.sub) try { subRow(mp.c, mp.t, "ffec-no-mover"); } catch (e) { mlog("sub pips " + it.key + ": " + e); }
            if (mp) list.push({ go: mp.c, sw: null, it: it, grp: mp.grp });
            return;
          }
          if (it.kind === "stepper") {
            var ms = null; try { ms = makeStepper(pg, it); } catch (e) { mlog("stepper " + it.key + ": " + (e.stack || e)); }
            if (!ms) return;
            setText(child(ms.t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
            if (it.sub) try { subRow(ms.c, ms.t, "pfb_out_game_parts_numeric_stepper"); } catch (e) { mlog("sub stepper " + it.key + ": " + e); }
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
          setText(child(t, "pfb_out_game_option_parts_section_content/Content/SectionDescription"), it.desc);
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
      function isOn(j, it) {
        var kv = it.key.split("="); if (kv.length === 2) return j[kv[0]] === kv[1];   // a key=value row: on while the key holds that value
        return it.def === false ? j[it.key] === true : j[it.key] !== false;
      }
      // a switch flipped: a key=value row writes its value when on, and "ask" when off (only if it still held its value)
      function saveItem(k, v) {
        var kv = k.split("="); if (kv.length !== 2) return writeFeat(k, v);
        if (v) return writeFeat(kv[0], kv[1]);
        if (readFeat()[kv[0]] === kv[1]) return writeFeat(kv[0], "ask");
        return true;
      }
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
        try { var oo = ours[page.handle.toString() + "|" + win]; if (oo) { evenGaps(oo); } } catch (e) { mlog("gaps: " + e); }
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
        var have = rectH(content);
        // in a Menu group window the content keeps the hidden game page's height: cut to our rows (never shorter than the view)
        if (win !== null && need > 0) {
          var vp = 0; try { vp = rectH(content.method("get_parent").invoke()); } catch (e) {}
          var want2 = Math.max(need + 10, vp);
          if (have > want2 + 1) {
            var sd0 = content.method("get_sizeDelta").invoke(), y0 = sd0.field("y").value;
            if (!grown) grown = { content: content, y: y0 };
            sd0.field("y").value = y0 - (have - want2); content.method("set_sizeDelta").invoke(sd0);
            mlog("fit: content " + Math.round(have) + " -> " + Math.round(rectH(content)) + " (rows " + Math.round(need) + ", view " + Math.round(vp) + ")");
            try { if (sr) sr.method("StopMovement").invoke(); var ap0 = content.method("get_anchoredPosition").invoke(); ap0.field("y").value = 0; content.method("set_anchoredPosition").invoke(ap0); } catch (e) { mlog("top: " + e); }
            return;
          }
        }
        // the children alone miss the gaps between them (the page's layout spacing / padding), so the page's own height counts too
        need = Math.max(need, rectH(page));
        if (need > 0 && have < need + 40) {
          var sd = content.method("get_sizeDelta").invoke(), y = sd.field("y").value;
          if (!grown) grown = { content: content, y: y };
          sd.field("y").value = y + (need - have) + 40;
          content.method("set_sizeDelta").invoke(sd);
          mlog("fit: content " + Math.round(have) + " -> " + Math.round(rectH(content)) + " (sections " + Math.round(need) + ")");
        } else if (fitLogs < 4) mlog("fit: content " + Math.round(have) + ", sections " + Math.round(need) + " - fits");
      }
      var sliderFound = true, sliderTries = 0, NSK = null, NS_SETUP = null, steppers = {}, volTpl = null;
      function stepperShow(st) {
        try {
          // 11-04 (tester: the label and the saved speed were one step behind): the stepper sets its internal count (the
          // slider step) first and the public one after the view is drawn - the internal one x step is read instead
          var o = new Il2Cpp.Object(st.h), c = 0;
          if (st.late) c = Number(o.method("get_CurrentSelectedCount").invoke());
          else try { c = Number(o.field("_internalSelectedCount").value.method("get_Value").invoke()) * Number(o.field("_stepCount").value); } catch (e) { c = Number(o.method("get_CurrentSelectedCount").invoke()); }
          var S = st.it.st; if (!(c >= S.min)) return;
          var t = function (f, s) { try { var x = o.field(f).value; if (!x.isNull()) x.method("set_text").invoke(Il2Cpp.string(s)); } catch (e) {} };
          t("_selectedCountText", S.fmt(c)); t("_maxCountText", S.fmt(S.max)); t("_minCountText", S.fmt(S.min));
          if (!syncing) { var v = S.save(c); if (Number(readFeat()[st.it.key]) !== v) writeFeat(st.it.key, v); }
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
      // ================= pips (11-26, as iOS 94ebf68): a copy of the Game page's section that holds a
      // Command.UI.ToggleButtonGroup (the graphics quality row). The toggles get the item's labels, extras are hidden; our
      // groups' ToggleButtonGroup.Select is watched and the picked index applied (st.apply). The game's own row is untouched:
      // its presenter is wired to the original, not to our copy.
      var TBGK = ACS.class("Command.UI.ToggleButtonGroup"), TBK = ACS.class("Command.UI.ToggleButton");
      var pipGroups = {}, pipTreeLogged = false;
      function compsIn(t, k) { var a = t.method("GetComponentsInChildren", 2).invoke(k.type.object, true), out = []; for (var i = 0; i < a.length; i++) out.push(a.get(i)); return out; }
      function kidsOf(t) { var out = []; for (var c = 0, n = t.method("get_childCount").invoke(); c < n; c++) out.push(t.method("GetChild", 1).invoke(c)); return out; }
      function goActive(t, v) { t.method("get_gameObject").invoke().method("SetActive", 1).invoke(v); }
      function pipTree(t, d, pre) { if (d > 4) return; kidsOf(t).forEach(function (k) { mlog("pips tree: " + pre + nm(k)); pipTree(k, d + 1, pre + "  "); }); }
      function makePips(pg, it) {
        var tpl = null;
        kidsOf(pg).forEach(function (k) { if (tpl || /^ffec-mod-/.test(nm(k))) return; if (compsIn(k, TBGK).length) tpl = k; });
        if (!tpl) { mlog("pips: no section with a ToggleButtonGroup on the page"); return null; }
        var c = INST.invoke(tpl.method("get_gameObject").invoke(), pg), t = c.method("get_transform").invoke();
        c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
        c.method("SetActive", 1).invoke(true);
        if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        if (!pipTreeLogged) { pipTreeLogged = true; mlog("pips: template " + nm(tpl)); try { pipTree(t, 0, ""); } catch (e) { mlog("pips tree: " + e); } }
        var grp = compsIn(t, TBGK)[0], tgl = compsIn(t, TBK), S = it.st;
        if (tgl.length < S.n) { mlog("pips: only " + tgl.length + " toggles, need " + S.n); c.method("SetActive", 1).invoke(false); return null; }
        tgl.forEach(function (b, i) {
          var bt = b.method("get_transform").invoke();
          kidsOf(bt).forEach(function (k) { if (/^recommend_text_locator/.test(nm(k))) goActive(k, false); });
          if (i >= S.n) { goActive(bt, false); return; }
          var tms = bt.method("GetComponentsInChildren", 2).invoke(TMPC.type.object, true);
          for (var q = 0; q < tms.length; q++) tms.get(q).method("set_text").invoke(Il2Cpp.string(S.fmt(i)));
        });
        // the quality row's own note under the toggles (a top-level SectionDescription) is not ours
        kidsOf(t).forEach(function (k) { if (nm(k) === "SectionDescription") goActive(k, false); });
        setText(child(t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
        setText(child(t, NAME), it.label);
        setText(child(t, DESC), it.desc);
        pipGroups[grp.handle.toString()] = it;
        var cur = S.load(readFeat());
        syncing = true;
        try { grp.method("Select", 3).overload("System.Int32", "System.Boolean", "System.Boolean").invoke(cur, true, false); } finally { syncing = false; }
        mlog("pips: " + it.key + " row made (" + S.n + " of " + tgl.length + " toggles), " + S.fmt(cur));
        return { c: c, t: t, grp: grp };
      }
      // PC layout (as iOS): the toggles on the description's line, a third of the way along the row (the short description
      // to their left); done once the page is laid out (evenGaps)
      function wX(t) { var r = rtOf(t); return r.method("get_position").invoke().field("x").value; }
      function rectW(t) { try { return t.method("get_rect").invoke().field("m_Width").value; } catch (e) { return 0; } }
      function lEdge(t) { var r = rtOf(t), sx = r.method("get_lossyScale").invoke().field("x").value, pv = r.method("get_pivot").invoke().field("x").value; return wX(t) - pv * rectW(t) * sx; }
      function rEdge(t) { var r = rtOf(t), sx = r.method("get_lossyScale").invoke().field("x").value; return lEdge(t) + rectW(t) * sx; }
      function placePips(x) {
        var t = x.go.method("get_transform").invoke(), d = child(t, DESC), line = child(t, NAME), g = x.grp.method("get_transform").invoke(); if (!d || !line) return;
        var sy = rtOf(d).method("get_lossyScale").invoke().field("y").value;
        var tm = d.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke();
        var lh = (tm.isNull() ? rectH(d) : tm.method("get_preferredHeight").invoke()) * sy;
        var gsy = rtOf(g).method("get_lossyScale").invoke().field("y").value;
        var dy = (wTop(d) - lh / 2) - (wTop(g) - rectH(g) * gsy / 2);
        // as iOS (owner 11-26: the toggles overlapped the subtitle's underline): their top kept a little below the label
        // block, then 15 units back up so they don't sit on the next label
        var lab = child(t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b");
        if (lab) {
          var lsy = rtOf(lab).method("get_lossyScale").invoke().field("y").value;
          var limit = wTop(lab) - (rectH(lab) + 6) * lsy, top = wTop(g) + dy;
          if (top > limit) dy -= top - limit;
          dy += 15 * lsy;
        }
        var dx = (lEdge(d) + (rEdge(line) - lEdge(d)) * 0.3) - lEdge(g);
        var ps = rtOf(t).method("get_lossyScale").invoke(), lp = g.method("get_localPosition").invoke();
        lp.field("x").value = lp.field("x").value + dx / ps.field("x").value; lp.field("y").value = lp.field("y").value + dy / ps.field("y").value;
        g.method("set_localPosition").invoke(lp);
        mlog("pips: moved beside the description (" + Math.round(dx / ps.field("x").value) + ", " + Math.round(dy / ps.field("y").value) + ")");
      }
      var tbgSel = TBGK.methods.filter(function (m) { return m.name === "Select" && m.parameterCount === 3 && m.parameters[0].type.name === "Command.UI.ToggleButton"; })[0];
      Interceptor.attach(tbgSel.virtualAddress, {
        onEnter: function (a) { this.it = (!syncing && modsOn) ? pipGroups[a[0].toString()] : null; this.g = a[0]; },
        onLeave: function () {
          if (!this.it) return;
          var g = this.g, it = this.it;
          // read after the game's own handling, on the main thread
          setTimeout(function () { Il2Cpp.perform(function () {
            try { var cidx = new Il2Cpp.Object(g).method("get_CurrentIndex").invoke(); it.st.apply(cidx); mlog("pips: " + it.key + " -> " + it.st.fmt(cidx)); } catch (e) { mlog("pips save: " + e); }
          }, "main"); }, 0);
        }
      });
      function makeStepper(pg, it) {
        var tpl = volumeTemplate(); if (!tpl) return null;
        // 11-26 on-device: after a fight, all three steppers failed ("abort was called" in Instantiate) - the kept Sound page
        // prefab row had been unloaded with the battle's scene change while its wrapper still read as alive. The row is
        // looked up again once and the copy retried.
        var c;
        try { c = INST.invoke(tpl.method("get_gameObject").invoke(), pg); }
        catch (e) { mlog("stepper: kept volume row unusable (" + e.message + "), looking it up again"); volTpl = null; tpl = volumeTemplate(); if (!tpl) return null; c = INST.invoke(tpl.method("get_gameObject").invoke(), pg); }
        var t = c.method("get_transform").invoke();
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
        var S = it.st, cur = S.load(readFeat());
        syncing = true;
        // 11-04: the order is (true, max, current, min, step) - turbo's first try (current, max) gave a stuck x1..x1 slider
        try { NS_SETUP(st.handle, 1, S.max, cur, S.min, S.step, 0, 0, 0, 999, 0, NS_SETUP.mi); } finally { syncing = false; }
        // 11-04 (tester: still couldn't move it - log: selectable max 0, every press clamped to 0): the highest value that
        // may be picked is the max, as on the Sound tab (100 of 100); the count put back to the saved speed
        try {
          if (Number(st.field("_selectableMaxCount").value) < S.max) {
            st.field("_selectableMaxCount").value = int64(S.max); st.field("_internalSelectableMaxCount").value = int64(S.max / S.step);
            syncing = true;
            try { st.method("SetSelectedCount", 1).invoke(int64(cur)); st.method("RefreshView").invoke(); } finally { syncing = false; }
            mlog("stepper: selectable max set to " + S.max);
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
        mlog("stepper: " + it.key + " row made, " + S.fmt(cur) + ", slider " + st.field("_slider").value.method("get_minValue").invoke() + ".." + st.field("_slider").value.method("get_maxValue").invoke());
        return { c: c, t: t, st: st };
      }
      try {
        var ns = null; Il2Cpp.domain.assemblies.forEach(function (as) { if (!ns) { var k = as.image.tryClass("Command.UI.NumericStepper"); if (k) { ns = k; mlog("stepper class in " + as.name); } } });
        // 11-04 (tester: Battle Turbo as a slider): the Sound tab's volume row (title, name, description, the game's
        // stepper: - / + buttons and a slider) copied from the Sound page's prefab, its mute button hidden. The Sound tab
        // sets its stepper up as Setup(true, current 100, max 100, min 0, step 5, no limit, ...); here: percent, 100..300
        // in steps of 25, shown as "x1.50 / x3.00". Each change (RefreshView) is saved as "turbo" (1..3).
        NSK = ns;
        var nsSetup = ns.methods.filter(function (m) { return m.name === "Setup" && m.parameterCount === 9; })[0];
        NS_SETUP = new NativeFunction(nsSetup.virtualAddress, "void", ["pointer", "bool", "int64", "int64", "int64", "int64", "int64", "int64", "bool", "int", "bool", "pointer"]);
        NS_SETUP.mi = nsSetup.handle;
        Interceptor.attach(ns.method("RefreshView").virtualAddress, { onLeave: function () {
          if (!this.st) return;
          var st = this.st; stepperShow(st);
          // 11-04 (tester: the slider was right, the - / + buttons a step behind): looked at again once the press has
          // settled (next frame), from the stepper's public count
          setTimeout(function () { Il2Cpp.perform(function () { try { st.late = true; stepperShow(st); } catch (e) {} }, "main"); }, 60);
        }, onEnter: function (a) { var k = a[0].toString(); this.st = steppers[k] ? { h: a[0], it: steppers[k] } : null; } });
      } catch (e) { mlog("stepper class: " + e); }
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
      Interceptor.attach(SW.method("<Start>b__22_0").virtualAddress, { onEnter: function (a) {
        var k = switches[a[0].toString()]; if (!k || !modsOn || syncing) return;
        var it = ITEMS.filter(function (x) { return x.key === k; })[0];
        var v = (a[1].toInt32() & 1) === 1;
        // 11-04: pairs of switches that can't both be on (draw outfit matching / mixed): turning one on turns the other off
        if (v && it.excl) {
          var others = (typeof it.excl === "string" ? [it.excl] : it.excl).filter(function (x) { return x !== k; });
          others.forEach(function (x) { saveItem(x, false); });
          var me = a[0].toString();
          Object.keys(ours).forEach(function (pk) { ours[pk].list.forEach(function (x) {
            if (others.indexOf(x.it.key) < 0 || !x.sw) return;
            syncing = true; try { x.sw.method("SetState", 2).invoke(false, false); } catch (e) { mlog("excl: " + e); } finally { syncing = false; }
          }); });
          mlog(k + " on - " + others.join(", ") + " turned off");
        }
        saveItem(k, v);
      } });
      // a real title screen: TitleSceneBehaviour's own SetupEvent (11-03: Awake is the base scene class's, run by every
      // scene - it fired on each return to Home). Restart-only switches take effect from here (globalThis.ffecTitleGen).
      try {
        var TS = ACS.class("Command.TitleSceneBehaviour"), tsm = TS.methods.filter(function (x) { return x.name === "SetupEvent"; })[0];
        Interceptor.attach(tsm.virtualAddress, { onEnter: function () { globalThis.ffecTitleGen = (globalThis.ffecTitleGen || 0) + 1; mlog("title screen (" + tsm.class.name + "." + tsm.name + ")"); } });
      } catch (e) { mlog("title hook: " + e); }
      // ---- the window's "Settings" title says the group instead
      function retitle() {
        if (titled || !win || !pres || !alive(pres)) return;
        var arr = pres.method("get_gameObject").invoke().method("GetComponentsInChildren", 2).invoke(TMPC.type.object, true);
        for (var i = 0; i < arr.length; i++) {
          var t = arr.get(i), s = t.method("get_text").invoke().content;
          if (s !== "Settings" && s !== "設定") continue;
          if (ADAPTER) { var ad = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(ADAPTER).invoke(); if (!ad.isNull()) ad.method("set_enabled").invoke(false); }
          t.method("set_text").invoke(I.string("Reunion Mods: " + win)); titled = true; mlog("title -> Reunion Mods: " + win); return;
        }
        mlog("title: no \"Settings\" text found");
      }
      // ---- the Menu window's Mods section (from the PC's mods-tab.js): a copy of its Missions section at the top, one
      // button per group. A button remembers the group and raises the Menu's own Settings button event.
      var MV = ACS.class("Command.OutGame.GlobalMenuModalView"), STB = ACS.class("Command.UI.SingleTapButton"), BTB = ACS.tryClass("Command.OutGame.Home.BadgeTintButton");
      var FOT = UOBJ.methods.filter(function (m) { return m.name === "FindObjectsOfType" && m.parameterCount === 1 && !m.isGeneric && m.parameters[0].type.name === "System.Type"; })[0];
      var DESTROY = UOBJ.methods.filter(function (m) { return m.name === "Destroy" && m.parameterCount === 1; })[0];
      var CONTENT = "pfb_out_game_design_modal/pfb_out_game_layout_base_modal/Layout/ContentArea/pfb_out_game_parts_scroll_view/ScrollView/Viewport/Content";
      var UIIMG = I.domain.assembly("UnityEngine.UI").image;
      var menuBtns = {}, menuLogs = 0, lastTap = 0, menuGroup = null;
      function inKids(go, k) { return go.method("GetComponentsInChildren", 2).invoke(k.type.object, true); }
      function menuView() { var f = FOT.invoke(MV.type.object); return f && f.length ? f.get(0) : null; }
      function gridPrefH(grid) {
        UIIMG.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate").invoke(grid);
        var g = grid.method("get_gameObject").invoke().method("GetComponent", 1).inflate(UIIMG.class("UnityEngine.UI.GridLayoutGroup")).invoke();
        return g.isNull() ? -1 : g.method("get_preferredHeight").invoke();
      }
      // the section still says what we set (the Menu's own setup can rewrite a section added too early)
      function menuOk(gt) {
        try {
          var tms = inKids(gt.method("GetChild", 1).invoke(0).method("get_gameObject").invoke(), TMPC);
          if (!tms.length || tms.get(0).method("get_text").invoke().content !== "Reunion Mods") return false;
          var t2 = inKids(gt.method("GetChild", 1).invoke(1).method("get_gameObject").invoke(), TMPC);
          for (var i = 0; i < t2.length; i++) if (t2.get(i).method("get_text").invoke().content === GROUPS[0].name) return true;
          return false;
        } catch (e) { return true; }
      }
      function addMenu(v0) {
        var v = v0 || menuView(); if (!v) return false;
        var content = child(v.method("get_transform").invoke(), CONTENT);
        if (!content) { mlog("menu: no Content"); return true; }
        var old = child(content, "ffec-mods-group");
        if (old) {
          if (menuGroup && old.handle.equals(menuGroup.handle) && menuOk(old)) return true;
          var og = old.method("get_gameObject").invoke(); og.method("SetActive", 1).invoke(false); og.method("set_name").invoke(I.string("ffec-mods-group-old")); DESTROY.invoke(og);
          mlog("menu: replaced a section the Menu had rewritten");
        }
        var tpl = child(content, "pfb_out_game_modal_global_menu_group_mission") || content.method("GetChild", 1).invoke(0);
        var h0 = rectH(tpl), p0 = -1; try { p0 = gridPrefH(tpl.method("GetChild", 1).invoke(1)); } catch (e) {}
        var g = INST.invoke(tpl.method("get_gameObject").invoke(), content), gt = g.method("get_transform").invoke();
        g.method("set_name").invoke(I.string("ffec-mods-group")); menuGroup = gt;
        // 11-26 (owner: PC lists them at the top again): first. (11-17 to 11-26 it was last: at the top it had pushed the
        // starter-quest guide's Wallpaper button below the guide's locked scroll - new accounts only.)
        gt.method("SetAsFirstSibling").invoke();
        if (ADAPTER) { var ad = inKids(g, ADAPTER); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        var tms = inKids(gt.method("GetChild", 1).invoke(0).method("get_gameObject").invoke(), TMPC);
        if (tms.length) tms.get(0).method("set_text").invoke(I.string("Reunion Mods"));
        var grid = gt.method("GetChild", 1).invoke(1), tb = null, kids = [];
        for (var c = 0, n = grid.method("get_childCount").invoke(); c < n; c++) {
          var k = grid.method("GetChild", 1).invoke(c); kids.push(k);
          if (!tb && k.method("get_gameObject").invoke().method("get_activeSelf").invoke()) tb = k;
        }
        if (!tb) { mlog("menu: no button to copy"); return true; }
        kids.forEach(function (k) { if (k.handle.equals(tb.handle)) return; var go = k.method("get_gameObject").invoke(); go.method("SetActive", 1).invoke(false); DESTROY.invoke(go); });
        var tbGo = tb.method("get_gameObject").invoke();
        menuBtns = {};
        // our buttons borrow the icons of the Menu's own buttons
        var IMG = null, icons = {}, yellow = null;
        try {
          IMG = UIIMG.class("UnityEngine.UI.Image");
          var all = inKids(content.method("get_gameObject").invoke(), IMG);
          for (var q = 0; q < all.length; q++) {
            var sp = all.get(q).method("get_sprite").invoke();
            if (!sp.isNull() && nm(sp).indexOf("img_ui_common_icon_") === 0) icons[nm(sp)] = sp;
          }
          // the game's own yellow button; not used by the Menu, so looked up among the loaded sprites
          var t0 = Date.now(), allS = CORE.class("UnityEngine.Resources").method("FindObjectsOfTypeAll", 1).invoke(CORE.class("UnityEngine.Sprite").type.object);
          for (q = 0; q < allS.length && !yellow; q++) if (nm(allS.get(q)) === YELLOW) yellow = allS.get(q);
          mlog("menu: yellow button " + (yellow ? "found" : "NOT loaded") + " in " + (Date.now() - t0) + " ms (" + allS.length + " sprites); icons " + Object.keys(icons).join(", "));
        } catch (e) { mlog("menu: icons: " + e); }
        function styleBtn(bgo, gr) {
          var ims = inKids(bgo, IMG), got = false;
          for (var q = 0; q < ims.length; q++) {
            var im = ims.get(q), sp = im.method("get_sprite").invoke(), on = nm(im.method("get_gameObject").invoke());
            if (sp.isNull()) continue;
            if (on === "Bg") { if (yellow) im.method("set_sprite").invoke(yellow); }
            else if (on === "Icon" && nm(sp) !== "img_ui_common_icon_caution" && icons[gr.icon]) { im.method("set_sprite").invoke(icons[gr.icon]); got = true; }
          }
          if (!got) mlog("menu: no icon for " + gr.name + " (" + gr.icon + ")");
        }
        GROUPS.forEach(function (gr, i) {
          var bgo = i === 0 ? tbGo : INST.invoke(tbGo, grid);
          bgo.method("set_name").invoke(I.string("ffec-mods-" + gr.name));
          if (IMG) try { styleBtn(bgo, gr); } catch (e) { mlog("menu: style " + gr.name + ": " + e); }
          if (BTB) { var bb = inKids(bgo, BTB); for (var j = 0; j < bb.length; j++) try { bb.get(j).method("SetBadgeEnabled").invoke(false, false); } catch (e) {} }
          var bs = inKids(bgo, STB);
          for (j = 0; j < bs.length; j++) {
            var b = bs.get(j); menuBtns[b.handle.toString()] = gr.name;
            var tx = b.field("_text").value;
            if (tx && !tx.isNull()) tx.method("set_text").invoke(I.string(gr.name));
          }
          if (!bs.length) { var t2 = inKids(bgo, TMPC); if (t2.length) t2.get(0).method("set_text").invoke(I.string(gr.name)); }
        });
        // the copied section was as tall as the Missions buttons; made as tall as ours
        var p1 = -1; try { p1 = gridPrefH(grid); } catch (e) {}
        var le = g.method("GetComponent", 1).inflate(UIIMG.class("UnityEngine.UI.LayoutElement")).invoke();
        if (p0 > 0 && p1 > 0) {
          var h1 = h0 - (p0 - p1);
          if (!le.isNull()) { le.method("set_preferredHeight").invoke(h1); if (le.method("get_minHeight").invoke() > h1) le.method("set_minHeight").invoke(h1); }
          var grt = rtOf(gt), sd = grt.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) - (p0 - p1); grt.method("set_sizeDelta").invoke(sd);   // the Menu lays sections out by their size
        }
        try { UIIMG.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate").invoke(content); } catch (e) {}
        mlog("menu: Mods section added (" + GROUPS.length + " buttons; height " + Math.round(h0) + ", grid " + Math.round(p0) + " -> " + Math.round(p1) + ")");
        return true;
      }
      function openGroup(gname) {
        if (Date.now() - lastTap < 700) return; lastTap = Date.now();
        var v = menuView(); if (!v) { mlog("menu: view gone"); return; }
        var infos = v.field("_buttonInfos").value, val = null;
        for (var i = 0; i < infos.length; i++) { var b = infos.get(i), bt = b.field("button").value; if (bt && !bt.isNull() && nm(bt) === "SettingButton") val = b.field("globalMenuButtonType").value; }
        if (val === null) { mlog("menu: no Settings button"); return; }
        pend = gname; pendAt = Date.now();
        v.field("_buttonClickedSubject").value.method("OnNext").invoke(val);
        mlog("menu: " + gname + " opened");
      }
      ["OnPointerClick", "ForceTapSteamUICursor"].forEach(function (mn) {
        var m = STB.tryMethod(mn); if (!m) { mlog("menu: no SingleTapButton." + mn); return; }
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          var gname = menuBtns[a[0].toString()]; if (!gname) return;
          setTimeout(function () { Il2Cpp.perform(function () { try { openGroup(gname); } catch (e) { mlog("menu open: " + (e.stack || e)); } }, "main"); }, 0);
        } });
      });
      // added once the view has set up its own buttons (PC 11-06: at the presenter's Setup it was too early, the view then
      // filled the copy in as a second Missions section). ARM64: `this` is a[0], a struct return goes in x8.
      var GMP = ACS.class("Command.OutGame.GlobalMenuModalPresenter");
      [[MV, "Setup", false], [GMP, "ModalWillOpen", true]].forEach(function (e3) {
        var mn = e3[1], m = e3[0].tryMethod(mn); if (!m) { mlog("menu: no " + mn); return; }
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) { this.p = a[0]; }, onLeave: function () {
          try {
            var o = new I.Object(this.p), v = e3[2] ? o.field("_view").value : o;
            if (v && !v.isNull() && addMenu(v) && menuLogs++ < 3) mlog("menu: section ready at " + mn);
          } catch (e) { if (menuLogs++ < 5) mlog("menu at " + mn + ": " + e); }
        } });
      });
      // fallback: once it is on screen
      Interceptor.attach(GMP.method("ModalDidOpen").virtualAddress, { onEnter: function () {
        var tries = 0;
        var tm = setInterval(function () { Il2Cpp.perform(function () {
          var done = false; try { done = addMenu(); } catch (e) { done = true; mlog("menu: " + (e.stack || e)); }
          if (done || ++tries > 20) clearInterval(tm);
        }, "main"); }, 100);
      } });
      mlog("ready (" + ITEMS.map(function (x) { return x.key; }).join(", ") + ")");
    } catch (e) { mlog("failed: " + (e.stack || e)); }
  }); }, 30000);
})();
// Login waits for the ad SDK to finish starting, and a failed start never tells it to stop waiting. Anyone whose
// network blocks the ad host (an ad-blocking DNS, say) sat on a black "Connecting" screen forever. There are no ads
// to show here, so a failed start counts as finished.
;(function () {
  var LG = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [ads-guard] " + s + "\n"); f.close(); } catch (e) {} }
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var K = Il2Cpp.domain.assembly("Assembly-CSharp").image.class("Command.CommandIronSourceManager");
      var flag = K.field("_initialized");
      Interceptor.attach(K.method("SdkInitializationFailedEvent").virtualAddress, { onLeave: function () {
        try { flag.value = true; log("ad SDK failed to start; letting login continue"); } catch (e) { log("set: " + e); }
      } });
      log("ready");
    } catch (e) { log("setup: " + (e.stack || e)); }
  }); }, 8000);
})();

