// ---- ffec-lbskip (phone, 11-04): limit break / boss skill skip and speed-up, and the in-battle movie skip. The speed-up
// and movie skip are Reunion's (its PC core, "lbskip" / "movieskip"); the skip is the phone's own. Solo fights only
// (never in co-op).
//  * While a limit break or an enemy boss skill plays, the game's own cutscene skip button (CutsceneSkipperPresenter) is
//    shown. Tapping it:
//      - Skip ("lbskip" / "bossskip", on unless false): the animation races at FAST x up to its hit, the hit and its
//        damage number play at normal speed for HOLD_MS, then the rest races to the end. (11-04 probe: these are not
//        movies or skippable cutscenes - a limit break is one real-time animation whose single damage command lands
//        partway, and the game's own skip ("ignore") is off for them. Racing keeps every frame of the fight's logic.)
//      - Speed-up ("limitbreaks" / "enemyskills", on unless false; used when the skip is off): the rest at "speed" x
//        (default 2; boss skills 1.3 x), Reunion's behaviour.
//  * Enemy movies in battle ("enemy"): MoviePlayer.PlayAsync / PlayPreparedMovieAsync asked as skippable, with the skip
//    button and no delay (the game's own movie skip, as for the intro and summons).
// PC-only bits replaced: argument positions worked out from the methods' signatures for arm64, BattleSystem's mode /
// battle id offsets checked by name; Reunion's outside-battle unlock / draw movie skips (Windows return addresses) left out.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [lb-skip] " + s + "\n"); f.close(); } catch (e) {} }
  var feat = { limitbreaks: true, enemyskills: true, enemy: true, lbskip: true, bossskip: true, speed: 2 }, readAt = 0;
  function rd() {
    var t = Date.now(); if (t - readAt < 1000) return feat; readAt = t;
    try {
      var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, ""));
      feat.limitbreaks = j.limitbreaks !== false; feat.enemy = j.enemy !== false; feat.enemyskills = j.enemyskills !== false;
      feat.lbskip = j.lbskip !== false; feat.bossskip = j.bossskip !== false;
      var s = Number(j.speed); feat.speed = s >= 1 && s <= 8 ? s : 2;
    } catch (e) {}
    return feat;
  }
  var FAST = 6, HOLD_MS = 1200;
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        // 11-04 (tester: the skips did nothing - "unable to intercept function" stopped the whole mod at start-up): a hook
        // that can't be put in is logged and skipped, and tried once more a second later
        function safeAttach(what, addr, cb) {
          try { Interceptor.attach(addr, cb); return true; }
          catch (e) {
            wlog("! hook " + what + " refused (" + e.message + ") - trying again in 1 s");
            setTimeout(function () { try { Interceptor.attach(addr, cb); wlog("hook " + what + " in on the second try"); } catch (e2) { wlog("! hook " + what + ": " + e2.message + " - left out"); } }, 1000);
            return false;
          }
        }

        // ---- enemy movies in battle
        // arm64 position of a PC (x64) argument number: x64 counts a hidden return buffer (value type over 8 bytes) and
        // this, and floats take a slot there; arm64 has this in x0, returns up to 16 bytes in registers, floats in v regs,
        // and value types of 9-16 bytes take two slots.
        function sz(t) { try { return t.class.isValueType ? t.class.instanceSize - 16 : 8; } catch (e) { return 8; } }
        function isFloat(t) { return /^System\.(Single|Double)$/.test(t.name); }
        function slots(m) {
          var pcHidden = !/^System\.Void$/.test(m.returnType.name) && m.returnType.class.isValueType && sz(m.returnType) > 8 ? 1 : 0;
          var pc0 = pcHidden + (m.isStatic ? 0 : 1), arm = m.isStatic ? 0 : 1, fl = 0, map = {};
          m.parameters.forEach(function (p, i) {
            var s = isFloat(p.type) ? -1 : arm;
            map[pc0 + i] = { arm: s, fv: isFloat(p.type) ? fl++ : -1, name: p.name, type: p.type.name };
            if (!isFloat(p.type)) arm += (p.type.class.isValueType && sz(p.type) > 8 && sz(p.type) <= 16) ? 2 : 1;
          });
          return map;
        }
        var time = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Time");
        var getTS = function () { return time.method("get_timeScale").invoke(); };
        var setTS = function (v) { time.method("set_timeScale").invoke(v); };
        var bs = img.class("Command.Battle.BattleSystem");
        // the fight's mode and battle id (PC: BattleSystem +0x110 / +0x140; the phone's are the same, checked by name)
        var O_MODE = 0x110, O_RES = 0x140;
        try {
          var at = {}; for (var k = bs; k; k = k.parent) k.fields.forEach(function (f) { if (!f.isStatic) at[f.offset] = f.name; });
          if (!/BattleModeType/.test(at[O_MODE] || "") || !/BattleResourceId/.test(at[O_RES] || "")) wlog("! BattleSystem +0x110 = " + at[O_MODE] + ", +0x140 = " + at[O_RES] + " (not the mode / battle id)");
        } catch (e) { wlog("BattleSystem fields: " + e); }
        var curMulti = false, curBs = null, lastMode = -1;
        // #1283 (PC cee821d8): Setup's own flags after max_damage.js has rewritten them - withLogic on, isMulti and
        // usesBattleServer off = the whole fight runs on this phone (Max Damage / other server-run solo fights our server
        // has the phone fight). No other game follows it, so the skip can't desync anything; co-op and hub fights stay off.
        var curLocal = false;
        var battleMode = function () { try { return curBs ? curBs.add(O_MODE).readU32() : 0; } catch (e) { return 0; } };
        var battleRes = function () { try { return curBs ? curBs.add(O_RES).readS64().toNumber() : 0; } catch (e) { return 0; } };
        var CONVERTED = {}; [11, 12, 13, 14, 15, 16, 17].forEach(function (x) { CONVERTED[x] = 1; });   // Reunion's converted battles
        var realSolo = function () {
          if (curMulti) return false;
          var m = battleMode(), r = battleRes(), conv = !!CONVERTED[r], key = m * 2 + (conv ? 1 : 0);
          if (key !== lastMode) { lastMode = key; wlog("battle mode " + m + ", battle " + r + (conv ? " (converted)" : "") + " -> skips " + (m === 0 && !conv ? "on (real solo)" : "off")); }
          return m === 0 && !conv;
        };
        globalThis.ffecRealSolo = realSolo;   // 11-04: battle_turbo.js reads it (as Reunion's core shares it)
        var setup = bs.methods.filter(function (m) { return m.name === "Setup" && m.parameterCount === 13; })[0];
        if (setup) safeAttach("setup.virtualAddress", setup.virtualAddress, { onEnter: function (a) {
          try { curBs = a[0]; curMulti = (a[2].toUInt32() & 255) !== 0; } catch (e) { wlog("! Setup: " + e); }
        } });
        // max_damage.js puts its Setup hook in at the same 25 s as this file, after it; this one goes in 5 s later so it
        // runs after max_damage's and sees the flags it set (hooks on one address run in the order they were put in).
        // Not in = curLocal stays false = the skips as before.
        if (setup) setTimeout(function () { I.perform(function () {
          safeAttach("setup (local)", setup.virtualAddress, { onEnter: function (a) {
            try { curLocal = (a[1].toUInt32() & 255) !== 0 && (a[2].toUInt32() & 255) === 0 && (a[3].toUInt32() & 255) === 0; wlog("battle setup: isMulti=" + curMulti + " local=" + curLocal); } catch (e) { curLocal = false; wlog("! Setup (local): " + e); }
          } });
        }); }, 5000);
        var skipSolo = function () { return realSolo() || (!curMulti && curLocal); };   // #1283: realSolo() is off for converted server battles
        // what the button does for each: "skip", "speed" or null (no button)
        var lbMode = function () { if (!skipSolo()) return null; var f = rd(); return f.lbskip ? "skip" : null; }; // 11-04: speed-up switches dropped (the skip covers it)
        var bossMode = function () { if (!skipSolo()) return null; var f = rd(); return f.bossskip ? "skip" : null; };
        var enemyOn = function () { return rd().enemy && !curMulti; };

        var skc = img.class("Command.Battle.CutsceneSkipperPresenter");
        var skipper = null, shown = false;
        safeAttach("skc.method('Awake').virtualAddress", skc.method("Awake").virtualAddress, { onEnter: function (a) { skipper = new I.Object(a[0]); } });
        safeAttach("skc.method('OnDestroy').virtualAddress", skc.method("OnDestroy").virtualAddress, { onEnter: function () { skipper = null; shown = false; } });
        var showBtn = function (on) {
          if (!skipper || shown === on) return;
          try {
            skipper.method(on ? "Begin" : "End").invoke(); shown = on;
            if (on) {
              skipper.field("_skipButtonDisplaySec").value = 600;
              var none = I.corlib.class("System.Threading.CancellationToken").method("get_None").invoke();
              skipper.method("<Awake>b__14_0").invoke(none);
            }
          } catch (e) { wlog("! skipper " + (on ? "Begin" : "End") + ": " + e); }
        };
        var live = {}, nLive = 0, boss = {}, nBoss = 0, bossVideo = false;
        var base = 1, ENEMY_SKILL_SPEED = 1.3;
        // pressed: null, or { mode: "skip" | "speed", phase: "race" | "hold" | "after" }
        var pressed = null, holdTimer = null;
        var activeMode = function () { return nLive > 0 ? lbMode() : nBoss > 0 ? bossMode() : null; };
        var apply = function (why) {
          var want = base;
          if ((nLive > 0 || nBoss > 0) && pressed) {
            if (pressed.mode === "skip") want = base * (pressed.phase === "hold" || pressed.phase === "ignore" ? 1 : FAST);
            else want = base * (nLive > 0 ? rd().speed : ENEMY_SKILL_SPEED);
          }
          if (Math.abs(getTS() - want) > 0.001) { setTS(want); wlog("speed " + want + " (" + why + ")"); }
        };
        var reset = function () { pressed = null; if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } };
        var idle = function () { if (nLive === 0 && nBoss === 0) { reset(); showBtn(false); } };
        // 11-04 probe (tester: the skip still misses the damage numbers): the commands a skill runs, in order, with time
        var t0 = 0, probeN = 0;
        var PROBE = false, probe = function (what) { if (PROBE && probeN++ < 400) wlog("probe +" + (Date.now() - t0) + "ms x" + getTS().toFixed(1) + ": " + what); };
        var startOne = function (why) {
          t0 = Date.now(); probeN = 0; probe(why); recs = [];
          if (nLive + nBoss === 1) { base = getTS(); if (base > 1.01 && !pressed) base = 1; }
          reset(); apply(why);
        };
        // the hit: shown at normal speed for HOLD_MS (real time), then the rest races again
        var hit = function (why) {
          // 11-04 (tester: slowing at the hit still missed the numbers - a limit break applies all its damage at once and
          // only draws the hits over time): no slow-down any more; the skip races to the end and the final hit's
          // numbers are drawn again afterwards (replay below)
        };

        // running limit break / boss skill entities, by handle
        var sse = img.class("Command.Battle.SpecialSkillCommandEntity");
        var ents = {};
        var onSSE = function (name, fn) {
          var m = sse.methods.filter(function (x) { return x.name === name && x.parameterCount === 0; })[0];
          if (!m) { wlog("! no SpecialSkillCommandEntity." + name); return; }
          safeAttach("SpecialSkillCommandEntity." + name, m.virtualAddress, { onEnter: function (a) {
            try { if (name === "OnStartForLimitBreak") ents[a[0].toString()] = new I.Object(a[0]); else if (name !== "OnIgnore") delete ents[a[0].toString()]; fn(a[0].toString()); } catch (e) { wlog("! " + name + ": " + e); }
          } });
        };
        onSSE("OnStartForLimitBreak", function (s) {
          if (!live[s]) { live[s] = 1; nLive++; }
          curLB = s; lbAt[s] = Date.now();
          // 11-04: the buff timer digits hide during a limit break (tester: a stray "8" over Aerith's)
          globalThis.__ffecLB = true;
          try { if (globalThis.__ffecTimersHide) globalThis.__ffecTimersHide(); } catch (e) {}
          startOne("LB start");
          if (!lbMode()) return;
          if (shown) showBtn(false);
          showBtn(true);
        });
        var done = function (s) { if (live[s]) { probe("LB end"); try { hush(s); } catch (e) { wlog("! hush: " + e); } if (curLB === s) curLB = null; } if (!live[s]) return; delete live[s]; nLive--; if (nLive === 0) { globalThis.__ffecLB = false; replay("limit break"); } idle(); apply("LB done"); };
        onSSE("OnFinish", done); onSSE("OnDispose", done);

        // 11-04 (tester: the skip skipped past the damage; "repeat the final hit numbers visually ... don't register them
        // a 2nd time"): while a skip races, every damage number the game draws is noted - DamageLabelManager.PlayDamageLabel,
        // display only (the damage was applied before it). When the skill ends, the last burst of numbers (the final hit and
        // its running total, or every party member a boss hit at once) is drawn again at normal speed.
        // arm64: this, dst, src, damageMask, hitChain, isChainHit, damageValue, subDamageValue in x0-x7; chainType on the
        // stack (+0), labelJitter / overrideLabelOffset (Vector3) in s0-s2 / s3-s5, isAdditionalFixDamage on the stack (+8)
        var recs = [], replaying = false, replayGen = 0, BURST_MS = 40, REPLAY_DELAY_MS = 300;
        var pdlM = null, pdl = null;
        var fr = function (c, n) {
          try { var v = c["s" + n]; if (typeof v === "number") return v; } catch (e) {}
          try { return new Float32Array(c["q" + n])[0]; } catch (e) {}
          return 0;
        };
        try {
          pdlM = img.class("Command.Battle.DamageLabelManager").method("PlayDamageLabel", 11);
          pdl = new NativeFunction(pdlM.virtualAddress, "void", ["pointer", "pointer", "pointer", "pointer", "pointer", "pointer", "pointer", "pointer", "int",
            ["float", "float", "float"], ["float", "float", "float"], "int", "pointer"]);
          safeAttach("DamageLabelManager.PlayDamageLabel", pdlM.virtualAddress, { onEnter: function (a) {
            if (replaying || !pressed || pressed.mode !== "skip" || (nLive === 0 && nBoss === 0)) return;
            try {
              var c = this.context, sp = c.sp, now = Date.now();
              if (recs.length && now - recs[recs.length - 1].t > BURST_MS) recs = [];
              recs.push({ t: now, x: [a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7]], ct: sp.readS32(),
                j: [fr(c, 0), fr(c, 1), fr(c, 2)], o: [fr(c, 3), fr(c, 4), fr(c, 5)], fx: sp.add(8).readU8() });
            } catch (e) { wlog("! note damage number: " + e); }
          } });
        } catch (e) { wlog("! damage number replay: " + e + " - a skip races to the end without showing the numbers again"); pdl = null; }
        // 11-04 (tester: in a chain the next limit break's camera starts the frame after the final hit, so a number placed
        // over the boss is never seen - "pin them"): a number drawn again is pinned to a fixed spot on the screen instead
        // of following its target - its tracer is switched off and it is placed upper middle (a running total above, the
        // hit below). The game's number objects are reused, so a pinned one gets its tracer back when the game plays it next.
        // (tester: "pin them near the boss ... on top of the boss, not above"): the spot is where the game itself last drew
        // a number on the boss in the normal battle view (an opponent number outside any limit break / boss skill); the
        // total goes TOTAL_DY over the hit. Until one is seen: the middle of the screen.
        var TOTAL_DY = 90, pinY = null, pinned = {}, pinLogs = 0, bossSpot = null, labelKind = {}, spotLogs = 0;
        try {
          var dlP = img.class("Command.Battle.DamageLabel"), O_START = dlP.field("_startPosition").offset;
          safeAttach("DamageLabel.Play (pin)", dlP.method("Play").virtualAddress, {
            onEnter: function (a) {
              this.l = a[0]; this.pin = replaying ? pinY : null;
              this.spot = !replaying && nLive === 0 && nBoss === 0;
              var k = a[0].toString();
              if (this.pin === null && pinned[k]) {   // the game's own number again: tracer back on
                delete pinned[k];
                try { new I.Object(a[0]).field("_tracer").value.method("SetEnable").invoke(true); } catch (e) { if (pinLogs++ < 8) wlog("! unpin: " + e); }
              }
            },
            onLeave: function () {
              if (this.spot) {   // the game's own number in the normal view: on the boss if it is an opponent number
                try {
                  var k2 = this.l.toString(), kind = labelKind[k2];
                  if (kind === undefined) kind = labelKind[k2] = /opponent/.test(new I.Object(this.l).method("get_gameObject").invoke().method("get_name").invoke().content);
                  // 11-04 (test: _startPosition is the number's small animation offset, not its place - pinned to the corner):
                  // its screen place (anchoredPosition) is set by its tracer at the end of the frame, so read 100 ms later
                  if (kind) {
                    var lp = this.l;
                    setTimeout(function () { I.perform(function () {
                      try {
                        var ap2 = new I.Object(lp).method("get_transform").invoke().method("get_anchoredPosition").invoke();
                        var x = ap2.field("x").value, y = ap2.field("y").value;
                        if (Math.abs(x) < 50000 && Math.abs(y) < 50000 && !(Math.abs(x) < 1 && Math.abs(y) < 1)) { bossSpot = [x, y]; if (spotLogs++ < 3) wlog("boss spot from the game's own number: (" + x.toFixed(0) + ", " + y.toFixed(0) + ")"); }
                      } catch (e) {}
                    }, "main"); }, 100);
                  }
                } catch (e) {}
              }
              if (this.pin === null) return;
              try {
                var L = new I.Object(this.l), tr = L.field("_tracer").value, rt = L.method("get_transform").invoke();
                var ap = rt.method("get_anchoredPosition").invoke(), sp0 = this.l.add(O_START);
                var before = "anchored (" + ap.field("x").value.toFixed(0) + ", " + ap.field("y").value.toFixed(0) + "), start (" + sp0.readFloat().toFixed(0) + ", " + sp0.add(4).readFloat().toFixed(0) + ")";
                if (!tr.isNull()) tr.method("SetEnable").invoke(false);
                pinned[this.l.toString()] = 1;
                if (!bossSpot) { tr.method("SetEnable").invoke(true); delete pinned[this.l.toString()]; if (pinLogs++ < 6) wlog("no boss spot seen yet: left where the game put it"); return; }
                var px = bossSpot[0], py = bossSpot[1] + this.pin;
                ap.field("x").value = px; ap.field("y").value = py; rt.method("set_anchoredPosition").invoke(ap);
                if (pinLogs++ < 6) wlog("pinned a number drawn again: was " + before + " -> (" + px.toFixed(0) + ", " + py.toFixed(0) + ") on the boss");
              } catch (e) { if (pinLogs++ < 8) wlog("! pin number: " + e); }
            } });
        } catch (e) { wlog("! pin numbers: " + e); }
        // 11-04 (tester: after a skip the limit break's sounds play on - the game's audio (CRI) runs on its own clock, not
        // the game speed): every sound source a limit break plays on (CriSEAudioSource.PlayInternal) is noted; when a
        // skipped one ends, those sources fade out over SND_FADE_S. In a chain, a source last played after the next limit
        // break started belongs to that one and is left alone.
        var SND_FADE_S = 0.15, lbSnd = {}, lbAt = {}, lbSkipped = {}, curLB = null, sndLogs = 0;
        try {
          var seC = img.tryClass("Command.CriSEAudioSource") || img.tryClass("CriSEAudioSource") || img.classes.filter(function (c) { return c.name === "CriSEAudioSource"; })[0];
          if (!seC) throw new Error("no CriSEAudioSource");
          wlog("sound source class " + seC.namespace + "." + seC.name + ": " + seC.methods.filter(function (m) { return m.name === "PlayInternal"; }).length + " PlayInternal");
          seC.methods.filter(function (m) { return m.name === "PlayInternal" && !m.virtualAddress.isNull(); }).forEach(function (m) {
            safeAttach("CriSEAudioSource.PlayInternal/" + m.parameterCount, m.virtualAddress, { onEnter: function (a) {
              if (!curLB || !live[curLB]) return;
              var k = a[0].toString(), bag = lbSnd[curLB] || (lbSnd[curLB] = {});
              if (!bag[k]) { try { bag[k] = { o: new I.Object(a[0]), t: Date.now() }; } catch (e) { return; } } else bag[k].t = Date.now();
            } });
          });
        } catch (e) { wlog("! limit break sound watch: " + e); }
        var hush = function (s) {
          var bag = lbSnd[s]; delete lbSnd[s];
          var was = lbSkipped[s]; delete lbSkipped[s];
          var started = lbAt[s]; delete lbAt[s];
          if (!bag || !was) return;
          // a later limit break's start: sources it played on after that are its own
          var later = Infinity; for (var o2 in lbAt) if (lbAt[o2] > started) later = Math.min(later, lbAt[o2]);
          var n = 0, kept = 0;
          Object.keys(bag).forEach(function (k) {
            if (bag[k].t >= later) { kept++; return; }
            try { bag[k].o.method("Stop").invoke(SND_FADE_S); n++; } catch (e) { if (sndLogs++ < 6) wlog("! stop sound: " + e); }
          });
          if (sndLogs++ < 12) wlog("skipped limit break's sounds faded out (" + n + " source(s)" + (kept ? ", " + kept + " left to the next limit break" : "") + ")");
        };
        var replay = function (why) {
          var rs = recs; recs = [];
          if (!rs.length || !pdl) return;
          // 11-04 (tester: 22 of Omnislash's numbers drawn on one spot): only the newest number of each kind (hit / running
          // total) per target - the final hit and its total
          var seen = {}, lastOnes = [];
          for (var ri = rs.length - 1; ri >= 0; ri--) { var rk = rs[ri].x[1] + "|" + (rs[ri].x[5].toInt32() & 1); if (seen[rk]) continue; seen[rk] = 1; lastOnes.unshift(rs[ri]); }
          rs = lastOnes;
          var gen = replayGen;
          setTimeout(function () { I.perform(function () {
            if (gen !== replayGen) return;   // the fight ended in the meantime
            replaying = true;
            try {
              var tot = function (r) { try { return r.x[4].isNull() ? "-" : r.x[4].add(0x2c).readS32(); } catch (e) { return "?"; } };
              var before = rs.map(tot).join("/");
              var multi = rs.length > 1 && why === "limit break";
              rs.forEach(function (r) {
                pinY = !multi ? 0 : ((r.x[5].toInt32() & 1) ? 0 : TOTAL_DY);
                if (why !== "limit break") pinY = null;   // boss skills: one per party member, left over each of them
                try { pdl(r.x[0], r.x[1], r.x[2], r.x[3], r.x[4], r.x[5], r.x[6], r.x[7], r.ct, r.j, r.o, r.fx, pdlM.handle); } finally { pinY = null; }
              });
              wlog("showed the " + why + "'s last " + rs.length + " damage number(s) again (" + rs.map(function (r) { return r.x[6].toInt32(); }).join(", ") + "; chain hit " + rs.map(function (r) { return r.x[5].toInt32() & 1; }).join("") + ", chain total " + before + " -> " + rs.map(tot).join("/") + ")");
            } catch (e) { wlog("! replay: " + e); }
            replaying = false;
          }, "main"); }, REPLAY_DELAY_MS);
        };
        try {
          var bsk = img.class("Command.Battle.BossSkillCommandEntity");
          var bm = function (name, n) { return bsk.methods.filter(function (x) { return x.name === name && x.parameterCount === n; })[0]; };
          var bdone = function (s, why) { if (boss[s]) probe(why); delete ents[s]; if (!boss[s]) return; delete boss[s]; nBoss--; if (nBoss === 0) replay("enemy skill"); idle(); apply(why); };
          safeAttach("bm('OnStart', 0).virtualAddress", bm("OnStart", 0).virtualAddress, { onEnter: function (a) {
            try {
              var s = a[0].toString();
              ents[s] = new I.Object(a[0]);
              if (!boss[s]) { boss[s] = 1; nBoss++; }
              startOne("boss skill start");
              if (!bossMode()) return;
              bossVideo = false;
              setTimeout(function () { I.perform(function () {
                try { if (!boss[s] || bossVideo || !bossMode()) return; if (shown) showBtn(false); showBtn(true); } catch (e) { wlog("! boss show: " + e); }
              }, "main"); }, 250);
            } catch (e) { wlog("! boss OnStart: " + e); }
          } });
          ["OnFinish", "OnDispose"].forEach(function (n) {
            var m = bm(n, 0);
            if (m) safeAttach("m.virtualAddress", m.virtualAddress, { onEnter: function (a) { try { bdone(a[0].toString(), "boss skill " + n); } catch (e) { wlog("! boss " + n + ": " + e); } } });
          });
          // OnHit(owner, hitTargetIds, hitActionResults, isLastHit): the skip slows down for the last hit only
          var oh = bm("OnHit", 4);
          if (oh) safeAttach("oh.virtualAddress", oh.virtualAddress, { onEnter: function (a) {
            if (nBoss === 0 || !pressed) return;
            hit("boss skill hit");
          } });
          else wlog("! no BossSkillCommandEntity.OnHit: a boss skill skip races to the end without slowing for the hit");
        } catch (e) { wlog("! boss hooks: " + e); }
        safeAttach("img.class('Command.Battle.LimitBreakManager').method('OnDestroyInterna", img.class("Command.Battle.LimitBreakManager").method("OnDestroyInternal").virtualAddress, { onEnter: function () {
          live = {}; nLive = 0; boss = {}; nBoss = 0; ents = {}; reset(); recs = []; replayGen++; lbSnd = {}; lbAt = {}; lbSkipped = {}; curLB = null; globalThis.__ffecLB = false; shown = false; base = 1;
          curMulti = false; curLocal = false; curBs = null; lastMode = -1;
          try { setTS(1); } catch (e) {}
        } });
        // 11-04 (tester: racing through is a speed-up, not a skip): the skip asks the game's own skill skip ("ignore",
        // off for limit breaks and boss skills: _canIgnore false) - allowed, then requested. If the skill is still
        // running IGNORE_WAIT_MS later, it races to its end as before (never a stuck fight).
        var IGNORE_WAIT_MS = 500, ignoreLogs = 0;
        var askIgnore = function () {
          var n = 0;
          Object.keys(ents).forEach(function (k) {
            var o = ents[k];
            try {
              try { var rp = o.field("_canIgnore").value; if (!rp.isNull()) rp.method("set_Value").invoke(true); } catch (e) { if (ignoreLogs++ < 6) wlog("ignore: allow: " + e); }
              o.field("_ignoreRequest").value = true; n++;
            } catch (e) { if (ignoreLogs++ < 6) wlog("ignore: " + e); }
          });
          return n;
        };
        var doSkip = function () {
          var mode = activeMode();
          if (!mode || pressed) return;
          if (mode !== "skip") { pressed = { mode: mode, phase: "race" }; apply("SPEED-UP"); return; }
          // 11-04 test: the game's own skill skip ("ignore", askIgnore) never ended one - so the skip races to the hit
          pressed = { mode: "skip", phase: "race" }; probe("skip pressed");
          if (curLB && nLive > 0) lbSkipped[curLB] = true;
          showBtn(false);
          apply("SKIP - racing to the hit");
        };
        safeAttach("skc.method('<Awake>b__14_1').virtualAddress", skc.method("<Awake>b__14_1").virtualAddress, { onEnter: function () { doSkip(); } });
        // 11-26 (as iOS eae503c): "Press skip by itself" (pc_skips.js) calls this; true when a limit break / boss skill
        // skip or speed-up was started
        globalThis.ffecLbSkip = function () { if (!activeMode() || pressed) return false; doSkip(); return !!pressed; };
        bs.method("SkipCutscene").implementation = function () {
          if (activeMode()) { doSkip(); return; }
          return this.method("SkipCutscene").invoke();
        };
        wlog("limit break / boss skill skip and speed-up: hooks installed (skip races at " + FAST + "x to the end, then shows the final hit and total again, pinned on the boss)");
        var BTN = 1, mp = img.class("Command.MoviePlayer");
        var flip = function (name, skip, delay, btn) {
          var m = mp.method(name), mapA = slots(m), S = mapA[skip], D = mapA[delay], B = mapA[btn];
          if (!S || !B || S.arm < 0 || B.arm < 0 || !/Boolean/.test(S.type)) { wlog("movie " + name + ": arguments not as on the PC - not hooked"); return; }
          var dz = D && D.arm >= 0 ? D.arm : -1, dv = D && D.fv >= 0 && D.fv < 8 ? D.fv : -1, dvLogs = 0;
          safeAttach("m.virtualAddress", m.virtualAddress, { onEnter: function (args) {
            if ((args[S.arm].toUInt32() & 255) !== 0) return;
            if (!skipper || !enemyOn()) return;
            args[S.arm] = ptr(1); args[B.arm] = ptr(BTN); if (dz >= 0) args[dz] = ptr(0);
            // a float argument sits in v<n>: no delay before the skip button (Frida's arm64 context has d0..d7)
            if (dv >= 0) { try { this.context["d" + dv] = 0; } catch (e) { if (dvLogs++ < 2) wlog("movie " + name + ": skip delay not set (" + e + ")"); } }
            wlog("movie " + name + " in battle - skip button added");
            if (nBoss > 0) bossVideo = true;
            if (nBoss > 0 && shown) showBtn(false);
          } });
        };
        // 11-04: in-battle movie skip dropped - no enemy skill is a movie (asset list); the movies that do play in fights
        // (summons, limit break videos, story cutscenes between waves) are already skippable in the game.
        if (false) { flip("PlayAsync", 8, 9, 12); flip("PlayPreparedMovieAsync", 6, 7, 10); }
        wlog("ready (" + JSON.stringify(rd()) + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 25000);
})();
