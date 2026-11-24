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
//    their 286 tracks (dc_079, a 4-second sound, left out 11-24); the small label shows the code, the big one the title. Track list: Ed's tools/home_music.py (the game's asset list,
//    revision 368). Tested 11-18 on a OnePlus 8 Pro: list, scrolling, picks switch the music at once.
// ON unless "homemusic": false in ffec-features.json; the pick is "homemusictrack" ("" game's own, "mute", a cue).
// Logged as [home-music].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  var nlog = 0;
  function wlog(s) { if (nlog++ > 400) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [home-music] " + s + "\n"); f.close(); } catch (e) {} }
  var HOME = "bgm_ff7_087";
  var SETS = [["ff7","Final Fantasy VII",["001","002","003","004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","024","025","026","027","028","029","032","034","035","036","037","039","040","041","042","043","044","045","046","047","048","049","050","051","053","054","057","058","060","061","062","063","064","065","066","067","068","069","070","072","073","074","075","076","078","082","083","086","087"]],["cc","Crisis Core",["004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","025","026","027","028","029","030","032","033","034","035","036","037","038","040","041","042","043","044","045","046","047","050","052","053"]],["bc","Before Crisis",["001","002","003","004","005","006","007","008","009"]],["dc","Dirge of Cerberus",["001","008","010","012","014","016","018","019","020","021","022","023","024","025","026","027","033","034","036","037","038","040","041","042","043","052","053","060","062","064","066","067","068","070","071","072","073","075"]],["fs","The First Soldier",["002","003","004","005","006","007","008","009","010","011","012","013","014","016","017","019","020","021","022","023","024","026","027","028","029","030","031","032"]],["fs2","The First Soldier (2)",["001","002","003","004","005","006","007","008","009","010","011","012","013","014"]],["ev","Ever Crisis events",["001","002","003","004","006","007","009","010","012","014","015","017","018","020","021","023","024","025","026","027","028","029","030","031","032","034","035","036","037","038","039","040","041","044","045","046","047","048","050","051","052","053","054","055","056","057","058","059","063","064","065","066","067","071","072","074","078","079","080","081","082","083","084","086"]],["r01","Remake (r01)",["006","050","051","052","056","059","084","096","108","122","146","147"]],["r01i","Remake Intermission (r01i)",["03"]],["r01p","Remake (r01p)",["074"]],["r02","Rebirth (r02)",["021","074","151"]]];
  // track titles (Nyx's list ff7ec-bgm-ids.xlsx, Ed's audio-matched titles, battle-data matches, bgm-work audio matches); a track missing here shows "SET NNN"
  var TITLES = {"bc_001":"Theme of Turks (BC-FFVII-Version)","bc_002":"Mission","bc_003":"Survive","bc_004":"Secret Action","bc_005":"Theme of Elfe","bc_006":"Black Beat","bc_007":"Desperate Crisis","bc_008":"Last Labyrinth","bc_009":"Rebirth","cc_004":"First Mission (from FFVII 'Opening - Bombing Mission')","cc_005":"Mako City","cc_006":"Vigilant Night","cc_007":"Encounter","cc_008":"CRISIS CORE Theme - Dreams and Honor","cc_009":"Last Order-Crisis Mix (from LAST ORDER FFVII)","cc_010":"The Terrible Truth","cc_011":"Roaming in the Afternoon Sun","cc_012":"Conflict","cc_013":"The Iron Beast","cc_014":"CRISIS CORE Theme - Under the Apple Tree","cc_015":"The Summoned (from FFVII 'Fight on!')","cc_016":"Burden to Bear","cc_017":"Timely Ambush (from FFVII 'Let the Battles Begin!')","cc_018":"Dark Suits (from FFVII 'Turks' Theme')","cc_019":"Pipes and Steel (from LAST ORDER FFVII)","cc_020":"Combat","cc_021":"CRISIS CORE Theme - The Scars That Remain","cc_022":"A Flower Blooming in the Slums (from FFVII 'Aerith's Theme')","cc_023":"Eyes the Color of the Sky","cc_025":"Anguish","cc_026":"March Through Harsh Terrain (from LAST ORDER FFVII)","cc_027":"A Moment of Camaraderie","cc_028":"Black Wing Unfurled","cc_029":"CRISIS CORE Theme - True Motives","cc_030":"No Honor Remains","cc_032":"Where Light Does Not Reach","cc_033":"New Developments","cc_034":"Mako Monopoly (from FFVII 'Shinra Company')","cc_035":"CRISIS CORE Theme - New Assignment","cc_036":"The Shrouded Village (from FFVII 'Heart of Anxiety')","cc_037":"Parting of Ways","cc_038":"The Ominous Mansion","cc_040":"Prelude to Destruction","cc_041":"Vengeance on the World (from FFVII 'One-Winged Angel')","cc_042":"Night of Seclusion","cc_043":"Duty and Friendship","cc_044":"CRISIS CORE Theme - Blazing Through the Battlefield","cc_045":"Escape into the Wasteland","cc_046":"Resolution","cc_047":"Wandering under the Moonlight","cc_050":"The Planet Has Become My Guardian","cc_052":"The Price of Freedom","cc_053":"Living Legacy","dc_001":"Flicker","dc_008":"Azul the Cerulean","dc_010":"Abhorrence Whirls","dc_012":"Undulation","dc_014":"Ten Year Reunion","dc_016":"Fight Tune \"Killing One Another\"","dc_018":"Memories with Lucrecia","dc_019":"Sneaky Cait Sith","dc_020":"Darkness","dc_021":"Lifestream","dc_022":"Rosso the Crimson","dc_023":"Mysterious Ninja","dc_024":"Ninja Girl of Wutai","dc_025":"Sudden Parting","dc_026":"Discovery in Sadness","dc_027":"A Proposal","dc_033":"Fight Tune \"Crimson Impact\"","dc_034":"Under a Full Moon","dc_036":"Transformation into Chaos","dc_037":"Splinter of Sadness","dc_038":"Deep Darkness of Shinra","dc_040":"Forgotten Tears","dc_041":"Fight Tune \"Messenger of the Dark\"","dc_042":"Awakening","dc_043":"Fight Tune \"The Immaculate\"","dc_052":"First Encounters","dc_053":"Dark Feelings","dc_060":"Bad Feeling","dc_062":"Immaculate Frenzy","dc_064":"Meeting in the Rain","dc_066":"Lucrecia's Research","dc_067":"Flying High","dc_068":"Pure Stream","dc_070":"Central Complex","dc_071":"Uncontrollable Darkness","dc_072":"True Beast","dc_073":"Crumbling Mind","dc_075":"Redeem the World","ff7_001":"The Prelude","ff7_002":"Opening - Bombing Mission","ff7_003":"Mako Reactor","ff7_004":"Anxiety","ff7_005":"Tifa's Theme","ff7_006":"Barret's Theme","ff7_007":"Hurry!","ff7_008":"Lurking in the Darkness","ff7_009":"Shinra, Inc","ff7_010":"Let the Battles Begin!","ff7_011":"Fanfare","ff7_012":"Flowers Blooming in the Church","ff7_013":"Turks' Theme","ff7_014":"Under the Rotting Pizza","ff7_015":"The Oppressed","ff7_016":"Honeybee Inn","ff7_017":"Who...Are You?","ff7_018":"Don of the Slums","ff7_019":"Infiltrating Shinra","ff7_020":"Fight On!","ff7_021":"Red XIII's Theme","ff7_022":"The Chase","ff7_023":"Dear to the Heart","ff7_024":"Main Theme of Final Fantasy VII","ff7_025":"On Our Way","ff7_026":"Good Night, Until Tomorrow","ff7_027":"On That Day, Five Years Ago","ff7_028":"Farm Boy","ff7_029":"Waltz de Chocobo","ff7_032":"In Search of the Man in Black","ff7_034":"Rufus' Welcoming Ceremony","ff7_035":"It's Hard to Stand on Both Feet!","ff7_036":"Trail of Blood","ff7_037":"J-E-N-O-V-A","ff7_039":"Costa del Sol","ff7_040":"Mark of a Traitor","ff7_041":"Mining Town","ff7_042":"Gold Saucer","ff7_043":"Cait Sith's Theme","ff7_044":"Desert Wasteland","ff7_045":"Cosmo Canyon","ff7_046":"Lifestream","ff7_047":"The Great Warrior","ff7_048":"Descendant of Shinobi","ff7_049":"Those Chosen by the Planet","ff7_050":"The Nightmare Begins","ff7_051":"Cid's Theme","ff7_053":"Wutai","ff7_054":"Stolen Materia","ff7_057":"Jackpot!","ff7_058":"Tango of Tears","ff7_060":"Words Drowned by Fireworks","ff7_061":"Forested Temple","ff7_062":"Listen to the Cries of the Planet","ff7_063":"Aerith's Theme","ff7_064":"Buried in Snow","ff7_065":"The North Cave","ff7_066":"Reunion","ff7_067":"Who... Am I?","ff7_068":"Shinra's Full-Scale Assault","ff7_069":"Attack of the Weapon","ff7_070":"The Highwind Takes to the Skies","ff7_072":"Provincial Town","ff7_073":"From the Edge of Despair","ff7_074":"Other Side of the Mountain","ff7_075":"Hurry Up!","ff7_076":"Launching a Dream into Space","ff7_078":"Open Your Heart","ff7_082":"Birth of a God","ff7_083":"One-Winged Angel","ff7_087":"FF7 Ever Crisis Title Theme","fs_002":"Battle Theme","fs_003":"Boss Battle Theme 1","fs_004":"Team Glenn","fs2_005":"The First Soldier Episode II Battle Theme","fs2_006":"The First Soldier Episode II Boss Battle Theme","fs2_007":"Blademaster Masamune","fs2_009":"Demon Masamune","fs2_011":"Spirit Demon Masamune","fs2_014":"Revenant Mother Alissa - JENOVA","fs_014":"Boss Battle Theme 2","fs_029":"Boss Battle Theme 3","ev_002":"A Resonant Waltz Battle","ev_009":"A Holiday Battle","ev_059":"The All Knowing Slime and the Thespian Soldier","ev_067":"Lightning Battle","ev_072":"2B & Pod 042 Battle","ev_086":"Ultimate Weapon Majeure Battle","ev_041":"Kefka EX Battle","r01_052":"Odin Battle","ff7_086":"Those Chosen by the Planet - Bell Only","fs_007":"The Rhadore Archipelago","fs_013":"The Professor","fs_011":"Observable Conclusions","fs_010":"Just Run!","fs_009":"The Orchard","fs_008":"A Total Lie","fs_006":"Rosen's Theme","fs_005":"Alone","fs_016":"Flow of Mana","fs_012":"Padapili Sea Cave","fs_019":"Rhadore - Main Island","fs_017":"Logues Ruins","fs_020":"Rhadoran Pursuit","fs_023":"One-Winged","fs_022":"Sunsin Cave","fs_026":"Cawpine Caverns","fs_021":"Battle Theme 2","fs_024":"Cries of the Planet","fs_027":"Grastia Path","fs_030":"Hanaja Hill","fs_032":"Buno D'rhad","fs_031":"Becoming a Hero","ev_001":"Pumpkin Fest","ev_014":"Happy New Year","ev_015":"Chocobo Theme Celebration","ev_029":"Knights of Judgment - Project Zero Remnant","ev_044":"Beach Festival","ev_045":"The Cetra's Story - Birth of the Destroyer","fs2_001":"The Forbidden Land","fs2_003":"Return","fs2_004":"The Looming Trials","fs2_008":"To Robio","fs2_010":"Memories of the Land","fs2_012":"The Abandoned Palace Gardens","fs2_013":"Scarlet Pavilion of Igara","fs_028":"Flames of Shinra Opposition","r02_074":"Sealed Memory","r01_006":"Mako Reactor 1 - Battle Edit","r01_050":"Tightrope","r01_051":"Maze of Scrap Metal","r01_056":"The Airbuster","r01_059":"The Turks: Reno","r01_084":"Hell House","r01_096":"Abzu","r01_108":"Eligor","r01_122":"Infinity's End","r01_146":"Rufus Shinra","r01_147":"The Arsenal","r01i_03":"Descendant of Shinobi - Battle Edit","ev_003":"A Place to Call Home","ev_004":"Fanfare (FFIX)","ev_006":"Beyond the Twilight","ev_007":"Black Waltz","ev_036":"Battle (FFVI)","ev_037":"Kefka","ev_038":"Terra's Theme","ev_039":"Searching for Friends","ev_046":"The Decisive Battle","ev_065":"The Promise","ev_066":"The Sunleth Waterscape","ev_081":"Separate Paths","ev_082":"Prelude to Final Fantasy XIII","ev_083":"Lightning's Theme","ev_084":"Sustained by Hate","ev_074":"For the Reunion","ev_079":"Divinity II","ev_080":"Advent - One-Winged Angel","ev_010":"Midnight Rendezvous","ev_023":"High Five","ev_024":"An Unforgettable Night","ev_057":"Let the Battles Begin! -Remake-","ev_021":"Materia Guardian","ev_058":"Battle Square - Musclehead Colosseum"};
  // the dropdown's entries: { label, cue ("" game's own, "mute", a cue; null = a set heading) }
  // 11-19: "Random" = a different track each time the home song starts (and again on picking Random)
  var ENTRIES = [{ label: "Game default", cue: "" }, { label: "Silence", cue: "mute" }, { label: "Random", cue: "random" }];
  SETS.forEach(function (s) {
    ENTRIES.push({ label: "— " + s[1] + " —", cue: null });
    // the list shows a track's title (its code when it has none); the closed box shows the code and the title apart, below.
    // (11-24: a code left-aligned beside the centred title in the list row didn't work - the row's text ignores line breaks.)
    s[2].forEach(function (n) {
      var k = s[0] + "_" + n, code = s[0].toUpperCase() + " " + n, t = TITLES[k], home = k === "ff7_087" ? " (home)" : "";
      ENTRIES.push({ label: (t || code) + home, name: (t ? code + " " + t : code) + home, cue: "bgm_" + k });
    });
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
          if (pickNow === "random" && (live !== "random" || !randCue) && homeNow) { roll(); wlog("random -> " + randCue); try { showSet("random"); } catch (e) {} }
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
        var tpl = null, holder = null, parking = false, box = null, models = [], setLabel = null, selLabel = null;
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
        // the closed box (11-24, tester's layout): the small label shows the track's code ("FF7 001", or Game default / Silence /
        // Random), the big one (Story's chapter name) its title, or its set when it has none; the open list keeps the titles
        var codeOf = function (cue) { var m = /^bgm_([a-z0-9]+)_(\w+)$/.exec(cue || ""); if (m) return m[1].toUpperCase() + " " + m[2]; var e = ENTRIES.filter(function (x) { return x.cue === cue; })[0]; return e ? e.label : ""; };
        var titleOf = function (cue) { return TITLES[(cue || "").replace(/^bgm_/, "")] || setOf(cue); };
        var showSet = function (cue) {
          var t = cue === "random" ? randCue : cue;
          if (setLabel && alive(setLabel)) try { setLabel.method("set_text").invoke(I.string(titleOf(t))); } catch (e) {}
          if (selLabel && alive(selLabel)) try { selLabel.method("set_text").invoke(I.string(codeOf(cue))); } catch (e) {}
        };
        // the small label: the box's own text that shows the picked entry (found by its text after the first select)
        var findSel = function (want) {
          if (selLabel && alive(selLabel)) return;
          try { var ts = kidsOf(box.method("get_gameObject").invoke(), TMPK); for (var t = 0; t < ts.length; t++) { var x = ts.get(t);
            if (setLabel && x.handle.equals(setLabel.handle)) continue;
            if ((x.method("get_text").invoke().content || "") === want) { selLabel = x; wlog("code label: " + nameOf(x.method("get_gameObject").invoke())); return; } }
          } catch (e) { wlog("! code label: " + e); }
          wlog("! code label: no text \"" + want + "\" in the box");
        };
        // long titles: the big label shrinks to fit on one line
        var fitBig = function () {
          if (!setLabel || !alive(setLabel)) return;
          try { var f = setLabel.method("get_fontSize").invoke(); setLabel.method("set_fontSizeMax").invoke(f); setLabel.method("set_fontSizeMin").invoke(f * 0.45); setLabel.method("set_enableAutoSizing").invoke(true); } catch (e) { wlog("! fit: " + e); }
          try { setLabel.method("set_enableWordWrapping").invoke(false); } catch (e) {}
        };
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
          findSel(ENTRIES[sel].label); showSet(ENTRIES[sel].cue);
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
          box = null; setLabel = null; selLabel = null;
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
          fitBig();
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
            later(0, function () { showSet(e.cue); }, "labels");   // after the box writes the picked title into its label
            wlog("picked " + (e.name || e.label));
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
