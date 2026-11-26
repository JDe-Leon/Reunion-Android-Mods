// ---- port:pc_skips.js (port_ios.py from ff7ec-ios-build/diag/ffec-reunionpc-logic.js @94ebf68, dropped: no-wallpaper-flash, no-save-freeze, victory-draws, steady-tabs, fast-guild-records, event-bonus-tabs, keep-ally-limit, exchange-9999, skip-card-intros, mako-gem-header, synthesis-pages, close-tutorials, text-shadows, notices, the PC way)
// (port_ios.py) the iOS mods' hook wrapper is Frida's Interceptor itself here; their send() lines go to the log
if (!globalThis.HOOK) globalThis.HOOK = Interceptor;
if (!globalThis.__portSend) globalThis.__portSend = function (s) { try { var f = new File('/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-gadget.log', 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} };
if (!globalThis.__portReady) (function () { var t0 = Date.now(); globalThis.__portReady = function () {
  if (Date.now() - t0 < 20000) return false;
  try { return !Il2Cpp.exports.getCorlib().isNull(); } catch (e) { return false; } }; })();
if (!globalThis.__portIl2Cpp) globalThis.__portIl2Cpp = function () { var o = Object.create(Il2Cpp);
  o.perform = function (block, flag) { return Il2Cpp.perform(block, flag || 'main'); }; return o; };
/* pc_skips.js - Reunion PC ffec-core.js switches on Android, ported from the iOS ports (ff7ec-ios-build 94ebf68:
 * a11700d movie skip buttons, eae503c battle auto-skips etc., f3867bc draw options). HAND-EDITED after port_ios.py
 * convert: the iOS RVAs, iOS stack places and fixed iOS code addresses are replaced by Android lookups (marked
 * "Android:"), so don't regenerate it - port later iOS fixes into it by hand (git diff 94ebf68 HEAD on the iOS file).
 *   enemy / unlockskip / drawmovieskip - skip button on boss movies in battle / new limit break movie / weapon+outfit movies
 *   battleautoskip - limit breaks, boss skills and battle movies skip by themselves (solo)
 *   intro - battle entrance scene skipped (solo); stampskip - chocobo stamp movie skip goes to its end
 *   introautotap - draw standoff goes on by itself; menuspeed - menu animations 2x
 *   drawskipall - the draw's skip button skips new weapons too; drawautotap - draw taps; stampautotap - stamp sheet closes
 */
(function pcSkips() {
  if (!globalThis.Il2Cpp || !__portReady()) { setTimeout(pcSkips, 1000); return; }
  var I = __portIl2Cpp();
  function getenv(n) { try { var g = new NativeFunction(Module.findGlobalExportByName('getenv'), 'pointer', ['pointer']); var h = g(Memory.allocUtf8String(n)); return h.isNull() ? null : h.readUtf8String(); } catch (e) { return null; } }
  var FF = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-features.json';
  var LG = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-pcskips.log';
  function flog(s) { try { var f = new File(LG, 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} }
  function logger(tag) { var n = 0; return function (s) { if (n++ > 200) return; try { __portSend('[' + tag + '] ' + s); } catch (e) {} flog('[' + tag + '] ' + s); }; }
  var T = function (s) { flog('  . ' + s); };   // 11-25 step trace (written at once, so a hang shows where it stopped)
  var ON = {}, readAt = 0, DEF = { homeloop: true, fastsave: true, drawlist: true, steadytabs: false, guildtabs: true, bonustabs: true, lbkeep: true, exchangemax: true, eventseen: false, makoheader: true, synthpages: true, tutorialskip: false, exshadow: true, menuclean: true, noticesnew: true, enemy: true, unlockskip: false, drawmovieskip: false, battleautoskip: false, intro: false, stampskip: false, introautotap: false, menuspeed: false, drawskipall: false, drawautotap: false, stampautotap: false };
  function on(k) {
    var t = Date.now();
    if (t - readAt > 1000) {
      readAt = t;
      var j = {}; try { j = JSON.parse(File.readAllText(FF).replace(/^﻿/, '')); } catch (e) {}
      for (var key in DEF) ON[key] = (j[key] === undefined) ? DEF[key] : j[key] !== false;
    }
    return ON[k];
  }
  var prevOnFlag = globalThis.ffecOnFlag;
  globalThis.ffecOnFlag = function (k, v) { if (prevOnFlag) try { prevOnFlag(k, v); } catch (e) {} if (k in DEF) { on(k); ON[k] = v !== false; readAt = Date.now(); } };

  flog('=== loaded ' + new Date().toISOString());
  I.perform(function () {
    T('perform: bridge built, on main');
    var ACS = I.domain.assembly('Assembly-CSharp').image, CORE = I.domain.assembly('UnityEngine.CoreModule').image;
    // Android: code ranges, nested classes and code scans by name, in place of the iOS dump's RVAs
    function nextAfter(cls, at) {        // where the method at `at` ends: the next method of its class by address (as iOS's ranges)
      var best = null;
      cls.methods.forEach(function (m) { var v = m.virtualAddress; if (!v.isNull() && v.compare(at) > 0 && (!best || v.compare(best) < 0)) best = v; });
      return best || at.add(0x4000);
    }
    function codeOf(cls, name, argc) { var m = argc === undefined ? cls.method(name) : cls.method(name, argc); return [m.virtualAddress, nextAfter(cls, m.virtualAddress)]; }
    function nested(cls, part) { var k = cls.nestedClasses.filter(function (x) { return x.name.indexOf(part) >= 0; })[0]; if (!k) throw new Error(cls.name + ': no nested ' + part); return k; }
    function byShortName(nm) { var k = ACS.classes.filter(function (x) { return x.name === nm || x.name.indexOf(nm + '`') === 0; })[0]; if (!k) throw new Error('no class ' + nm); return k; }
    function inObj(k) { return k.isGeneric ? k.inflate.apply(k, k.generics.map(function () { return I.corlib.class('System.Object'); })) : k; }
    function scan(r, fn) { var p = r[0], i; while (p.compare(r[1]) < 0) { i = Instruction.parse(p); if (fn(i, p)) return; p = i.next; } }
    function within(a, r) { return a.compare(r[0]) >= 0 && a.compare(r[1]) < 0; }
    function fieldOff(cls, name, want) {   // a field's offset by name; the iOS number (same on both 64-bit builds) is only a check
      var f = null; for (var k = cls; k && !f; k = k.parent) f = k.tryField(name);
      if (!f) throw new Error(cls.name + ': no field ' + name);
      if (want !== undefined && f.offset !== want) T(cls.name + '.' + name + ' at 0x' + f.offset.toString(16) + ' (iOS 0x' + want.toString(16) + ')');
      return f.offset;
    }

    // ============ movie skip buttons (ffec-core.js movieskip, PC 10-xx): MoviePlayer.PlayAsync / PlayPreparedMovieAsync
    // called with skippable = false get skippable = true, skip delay 0 and SkipButtonType Display (1):
    //   - in battle (a CutsceneSkipperPresenter is alive), solo fights only: boss skill / battle movies ("enemy", on);
    //   - outside battle, by caller: a newly unlocked limit break (Status Stream's <OnReleaseSkillBranchesAsync> MoveNext,
    //     "unlockskip"), a new outfit (CostumeUtility.<PlayCosutumeAcquisitionAnimationAsync>, "drawmovieskip") and a new
    //     weapon in a draw (PlayableMovieBehaviour.PlayMovie while the draw scene runs, "drawmovieskip"); both off as on PC.
    // While the game blocks input (InputBlocker), the movie canvas goes above the blocker so the button can be tapped.
    // iOS argument places (disassembly of 0x1edff30 / 0x1ee0140): PlayAsync skippable [sp+0] (byte), skipButtonType
    // [sp+4], skipDelay s0, overrideSortOrder x5; PlayPreparedMovieAsync skippable x6, skipButtonType [sp+0], skipDelay
    // s0, overrideSortOrder x3. Caller ranges from the iOS dump (method start .. next method).
    (function () {
      var log = logger('movie-skip');
      try {
        // Android: the callers' code by name (iOS: dump RVAs). The limit break one is shared generic code (<object>).
        var lbSm = inObj(nested(byShortName('StatusStreamScreenPresenterBase'), '<OnReleaseSkillBranchesAsync>'));
        var CALLERS = [codeOf(lbSm, 'MoveNext').concat(['new limit break', 'unlockskip']),
                       codeOf(nested(byShortName('CostumeUtility'), '<PlayCosutumeAcquisitionAnimationAsync>'), 'MoveNext').concat(['new outfit', 'drawmovieskip'])];
        var DRAW_WEAPON = codeOf(byShortName('PlayableMovieBehaviour'), 'PlayMovie').concat(['draw weapon', 'drawmovieskip']);
        CALLERS.concat([DRAW_WEAPON]).forEach(function (c) { T('movie caller ' + c[2] + ': ' + c[0] + '..' + c[1] + ' (' + c[1].sub(c[0]) + ' bytes)'); });
        var drawScene = false, skipper = false, n = 0;
        var gsb = ACS.class('Command.OutGame.Gacha.GachaSceneBehaviour');
        HOOK.attach(gsb.method('OnBeginExecute', 1).virtualAddress, { onEnter: function () { drawScene = true; } });
        HOOK.attach(gsb.method('OnBeginCleanup', 1).virtualAddress, { onEnter: function () { drawScene = false; } });
        var skc = ACS.class('Command.Battle.CutsceneSkipperPresenter');
        HOOK.attach(skc.method('Awake', 0).virtualAddress, { onEnter: function () { skipper = true; } });
        HOOK.attach(skc.method('OnDestroy', 0).virtualAddress, { onEnter: function () { skipper = false; } });
        var IB = ACS.class('Command.InputBlocker');
        function realSolo() { try { return typeof globalThis.ffecRealSolo === 'function' && globalThis.ffecRealSolo(); } catch (e) { return false; } }
        function above(ctx, self, orderReg) {           // the movie canvas above an input blocker, if one is up
          try {
            if (!IB.method('get_Blocking', 0).invoke()) return 'input not blocked';
            var bo = IB.parent.method('get_Instance', 0).invoke().method('get_SortingOrder', 0).invoke();
            var asked = ctx[orderReg].toInt32(), now = asked >= 0 ? asked : new I.Object(self).field('_defaultSortOrder').value;
            if (now <= bo) { ctx[orderReg] = ptr(bo + 1); return 'input blocked at order ' + bo + ': movie canvas ' + now + ' -> ' + (bo + 1); }
            return 'input blocked at order ' + bo + ', movie canvas already ' + now;
          } catch (e) { return '! input-block check: ' + e; }
        }
        function flip(name, argc, skipAt, btnAt, orderReg, skipI, btnI) {
          var mm = ACS.class('Command.MoviePlayer').method(name, argc), at = mm.virtualAddress, pt = mm.parameters.map(function (p) { return p.type.name; });
          if (!/Boolean/.test(pt[skipI]) || !/SkipButtonType/.test(pt[btnI])) throw new Error(name + ': arguments not as expected (' + pt.join(', ') + ')');
          HOOK.attach(at, { onEnter: function (a) {
            try {
              var c = this.context, sp = c.sp;
              var skip = skipAt === 'x6' ? (c.x6.toUInt32() & 255) : sp.add(skipAt).readU8();
              // 11-26: a battle movie that already has the game's skip button (summons) - "Press skip by itself" presses it
              if (skip) { if (skipper && typeof globalThis.ffecAutoMovieSkip === 'function') { if (n++ < 30) log('battle movie (' + name + ') already skippable'); globalThis.ffecAutoMovieSkip(a[0]); } return; }
              var why = null, key = null;
              if (skipper) { if (!realSolo()) return; why = 'battle movie'; key = 'enemy'; }
              else {
                var ra = this.returnAddress.strip(), who = null;
                for (var i = 0; i < CALLERS.length && !who; i++) if (within(ra, CALLERS[i])) who = CALLERS[i];
                if (!who && drawScene && within(ra, DRAW_WEAPON)) who = DRAW_WEAPON;
                if (!who) return;
                why = who[2]; key = who[3];
              }
              if (!on(key)) return;
              if (skipAt === 'x6') c.x6 = ptr(1); else sp.add(skipAt).writeU8(1);
              sp.add(btnAt).writeS32(1);
              try { c.s0 = 0; } catch (e) { try { c.d0 = 0; } catch (e2) {} }
              var note = skipper ? '' : ' (' + above(c, a[0], orderReg) + ')';
              if (n++ < 30) log(why + ' movie (' + name + ') - skip button added' + note);
              if (skipper && typeof globalThis.ffecAutoMovieSkip === 'function') globalThis.ffecAutoMovieSkip(a[0]);
            } catch (e) { log('! ' + name + ': ' + e); }
          } });
        }
        // Android (AAPCS64: every stack argument in its own 8-byte slot; iOS packs them): PlayAsync skippable [sp+0],
        // enablePause [sp+8], skipButtonType [sp+16] (iOS +4), overrideSortOrder x5; PlayPreparedMovieAsync skippable x6,
        // skipButtonType [sp+0], overrideSortOrder x3 (as iOS). skipDelay is s0 on both.
        flip('PlayAsync', 16, 0, 16, 'x5', 7, 11);
        flip('PlayPreparedMovieAsync', 13, 'x6', 0, 'x3', 5, 9);
        log('ready (battle movies ' + on('enemy') + ', new limit break ' + on('unlockskip') + ', weapon/outfit ' + on('drawmovieskip') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ battle auto-skips, intro skip, stamp movie skip, draw standoff auto-tap, faster menus (ffec-core.js,
    // PC "battleautoskip" / "intro" / "stampskip" / "introautotap" / "menuspeed", all off by default as on PC).
    //  - battleautoskip: 300 ms after a limit break (SpecialSkillCommandEntity.OnStartForLimitBreak), a boss skill
    //    (BossSkillCommandEntity.OnStart) or the game's own cutscene skip button (CutsceneSkipperPresenter.Begin /
    //    <Awake>b__14_0) starts, BattleSystem.SkipCutscene is called - ffec-lbskip already turns that call into its
    //    race-to-the-end skip for limit breaks / boss skills, else it is the game's own skip. Solo fights only.
    //  - intro: a battle cutscene whose name holds "enter" (BattleSystem.PlayCutsceneAsyncInternal, iOS x2 = name) is
    //    skipped 500 ms after its director starts (Cutscene.OnPlayableDirectorPlayed). Solo fights only.
    //  - stampskip: the chocobo stamp movie's skip button (GachaStampAcquisitionMovieModalPresenter.<SetEvent>b__21_0)
    //    seeks the movie to 98.5% instead of the game's skip.
    //  - introautotap: in a draw, the standoff's slow-motion section (PlayableSpeedBehaviour.ProcessFrame) is ended when
    //    its curve slows (_necessarySpeedReset +0x30 = 1, as the standoff's "Tap" does).
    //  - menuspeed: TweenAnimator.Play / Resume (not looping) run at 2x (<TimeScale>k__BackingField +0x18), not in battle.
    (function () {
      var log = logger('skips');
      try {
        function realSolo() { try { return typeof globalThis.ffecRealSolo === 'function' && globalThis.ffecRealSolo(); } catch (e) { return false; } }
        var BS = ACS.class('Command.Battle.BattleSystem'), curBs = null, inBattle = false, n = 0;
        HOOK.attach(BS.method('Setup').virtualAddress, { onEnter: function (a) { curBs = a[0]; } });
        var skipCs = BS.method('SkipCutscene', 0);
        function skipLater(why, ms) {
          var bs = curBs;
          setTimeout(function () { I.perform(function () {
            try { if (!bs || bs.isNull() || !inBattle) return; skipCs.bind(new I.Object(bs)).invoke(); if (n++ < 40) log(why + ' - skip pressed'); }
            catch (e) { log('! ' + why + ': ' + e); }
          }); }, ms);
        }
        var skc = ACS.class('Command.Battle.CutsceneSkipperPresenter');
        HOOK.attach(skc.method('Awake', 0).virtualAddress, { onEnter: function () { inBattle = true; } });
        HOOK.attach(skc.method('OnDestroy', 0).virtualAddress, { onEnter: function () { inBattle = false; } });
        function auto(why) { if (on('battleautoskip') && realSolo()) skipLater('battleautoskip: ' + why, 300); }
        // 11-26: limit breaks / enemy skills go to ffec-lbskip's own skip (globalThis.ffecLbSkip): a SkipCutscene call from
        // here runs the game's original (hooks don't fire from inside the main-thread pump), which ignores them
        function autoLb(why) {
          if (!on('battleautoskip') || !realSolo()) return;
          setTimeout(function () { I.perform(function () {
            try { var r = typeof globalThis.ffecLbSkip === 'function' ? globalThis.ffecLbSkip() : 'no ffecLbSkip'; if (n++ < 40) log('battleautoskip: ' + why + ' - ' + (r === true ? 'skip pressed (racing to the end)' : 'not skipped (' + r + ': limit break skip off or not solo)')); }
            catch (e) { log('! battleautoskip ' + why + ': ' + e); }
          }); }, 300);
        }
        HOOK.attach(ACS.class('Command.Battle.SpecialSkillCommandEntity').method('OnStartForLimitBreak', 0).virtualAddress, { onEnter: function () { autoLb('limit break'); } });
        HOOK.attach(ACS.class('Command.Battle.BossSkillCommandEntity').method('OnStart', 0).virtualAddress, { onEnter: function () { autoLb('enemy skill'); } });
        HOOK.attach(ACS.class('Command.Battle.SpecialSkillCommandEntity').method('OnStartForSummonSkillOrAbilityEnemy', 0).virtualAddress, { onEnter: function () { if (on('battleautoskip') && n++ < 40) log('battleautoskip: summon started (its movie is pressed when it plays)'); } });
        // battle movies (skip button from movie-skip): MoviePlayer.ExecuteSkipAsync(token, endingDuration) 300 ms after
        // they start - what their skip button runs. ARM: this x0, CancellationToken x1, float s0; UniTask back in x0/x1.
        var MP = ACS.class('Command.MoviePlayer'), execSkip = new NativeFunction(MP.method('ExecuteSkipAsync', 2).virtualAddress, ['pointer', 'pointer'], ['pointer', 'pointer', 'float', 'pointer']);
        globalThis.ffecAutoMovieSkip = function (mp) {
          if (!on('battleautoskip') || !realSolo()) return;
          setTimeout(function () { I.perform(function () {
            try { execSkip(mp, NULL, 0, NULL); if (n++ < 40) log('battleautoskip: battle movie - skip pressed'); }
            catch (e) { log('! battleautoskip movie: ' + e); }
          }); }, 300);
        };
        HOOK.attach(skc.method('Begin', 0).virtualAddress, { onEnter: function () { auto('game skip button'); } });
        HOOK.attach(skc.method('<Awake>b__14_0', 1).virtualAddress, { onEnter: function () { auto('game skip button shown'); } });
        // intro
        var introPending = false, csName = '';
        HOOK.attach(BS.method('PlayCutsceneAsyncInternal', 9).virtualAddress, { onEnter: function (a) {
          try { curBs = a[0]; csName = a[2].isNull() ? '' : String(new I.String(a[2]).content || ''); introPending = on('intro') && realSolo() && csName.indexOf('enter') >= 0; }
          catch (e) { log('! intro name: ' + e); }
        } });
        var csCls = I.domain.assembly('Assembly-CSharp').image.class('Command.Cutscene.Cutscene');
        HOOK.attach(csCls.method('OnPlayableDirectorPlayed', 1).virtualAddress, { onEnter: function (a) {
          if (!introPending) return;
          try { var k = new I.Object(a[0]).class; if (!k.handle.equals(csCls.handle) && !k.isSubclassOf(csCls, false)) return; } catch (e) { return; }
          introPending = false;
          skipLater('intro "' + csName + '"', 500);
        } });
        // stamp movie
        var smp = ACS.class('Command.OutGame.Gacha.GachaStampAcquisitionMovieModalPresenter');
        var skAt = smp.method('<SetEvent>b__21_0', 1).virtualAddress, skOrig = new NativeFunction(skAt, 'void', ['pointer', 'pointer', 'pointer']);
        var skRepl = new NativeCallback(function (self, btn, mi) {
          if (!on('stampskip')) { skOrig(self, btn, mi); return; }
          try {
            var p = new I.Object(self), ms = p.field('_movieScreen').value;
            ms.method('SetSeekPosition', 1).overload('System.Single').bind(ms).invoke(0.985);
            var b = p.field('_skipButton').value, sd = b.class.tryMethod('SetDead', 2);
            if (sd) sd.bind(b).invoke(true, false); else b.method('SetDead', 1).invoke(true);
            log('stamp sheet movie - skipped to the end');
          } catch (e) { log('! stamp skip: ' + e + ' - game skip used'); skOrig(self, btn, mi); }
        }, 'void', ['pointer', 'pointer', 'pointer']);
        globalThis.__ffecStampSkipKeep = skRepl;
        HOOK.replace(skAt, skRepl);
        // draw standoff
        var drawScene = false, gsb = ACS.class('Command.OutGame.Gacha.GachaSceneBehaviour');
        HOOK.attach(gsb.method('OnBeginExecute', 1).virtualAddress, { onEnter: function () { drawScene = true; } });
        HOOK.attach(gsb.method('OnBeginCleanup', 1).virtualAddress, { onEnter: function () { drawScene = false; } });
        var spb = I.domain.assembly('Assembly-CSharp').image.class('Command.PlayableSpeedBehaviour'), seenSp = {};
        var SPEEDRESET = fieldOff(spb, '_necessarySpeedReset', 0x30);
        HOOK.attach(spb.method('ProcessFrame', 3).virtualAddress, { onEnter: function (a) {
          if (!drawScene || !on('introautotap')) return;
          var k = a[0].toString(), st = seenSp[k];
          try {
            if (st && (st.done || st.slowAt < 0)) return;
            var beh = new I.Object(a[0]), dir = beh.field('_director').value;
            if (!dir || dir.isNull()) return;
            var now = Number(dir.method('get_time', 0).invoke());
            if (!st) {
              var slowAt = -1, keys = beh.field('_speed').value.method('get_keys', 0).invoke();
              for (var i = 0; i < keys.length; i++) { var kf = keys.get(i), t = Number(kf.field('m_Time').value), v = Number(kf.field('m_Value').value); if (slowAt < 0 && v < 0.5) slowAt = t; }
              st = seenSp[k] = { start: now, slowAt: slowAt, done: false };
              log('introautotap: slow-motion section at ' + now.toFixed(2) + ', slows at +' + slowAt.toFixed(2));
            }
            if (st.slowAt >= 0 && now - st.start >= st.slowAt) { a[0].add(SPEEDRESET).writeU8(1); st.done = true; log('introautotap: standoff "Tap" at ' + now.toFixed(2)); }
          } catch (e) { log('! introautotap: ' + e); seenSp[k] = { done: true }; }
        } });
        HOOK.attach(spb.method('OnPlayableCreate', 1).virtualAddress, { onEnter: function (a) { delete seenSp[a[0].toString()]; } });
        // faster menus
        var MENU_X = 2, sped = 0, menuLogs = 0, TWA = ACS.class('Command.Tween.TweenAnimator');
        var TSCALE = fieldOff(TWA, '<TimeScale>k__BackingField', 0x18), LOOPF = fieldOff(TWA, '_loopPlay', 0x4A);
        function onPlay(p, loopArg) {
          try {
            var cur = p.add(TSCALE).readFloat(), loop = (loopArg !== null && (loopArg.toUInt32() & 255) !== 0) || p.add(LOOPF).readU8() !== 0;
            if (!on('menuspeed') || inBattle || loop) { if (cur === MENU_X) p.add(TSCALE).writeFloat(1); return; }
            if (cur !== 1 && cur !== MENU_X) return;
            p.add(TSCALE).writeFloat(MENU_X);
            if (sped++ < 3 || (sped % 200 === 0 && menuLogs++ < 10)) log('menuspeed: ' + sped + ' menu animations at ' + MENU_X + 'x');
          } catch (e) { log('! menuspeed: ' + e); }
        }
        ACS.class('Command.Tween.TweenAnimator').methods.filter(function (m) { return m.name === 'Play' || m.name === 'Resume'; }).forEach(function (m) {
          var li = (m.name === 'Play' && m.parameterCount === 3) || (m.name === 'Resume' && m.parameterCount === 2) ? 2 : -1;
          HOOK.attach(m.virtualAddress, { onEnter: function (a) { onPlay(a[0], li > 0 ? a[li] : null); } });
        });
        log('ready (battleautoskip ' + on('battleautoskip') + ', intro ' + on('intro') + ', stampskip ' + on('stampskip') + ', introautotap ' + on('introautotap') + ', menuspeed ' + on('menuspeed') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ draw options (ffec-core.js "drawskipall" / "drawautotap" / "stampautotap", all off by default as on PC)
    //  - drawskipall: GachaSceneBehaviour.<PlaySequenceAsync>d__21.MoveNext clears _skipFlag (+0x70) at a new weapon and
    //    jumps past its "skip?" test (iOS 0x2db464 strb wzr,[x20,#0x70]; 0x2db468 b 0x2db474). PC NOPs the clear; on ARM
    //    0x2db464 becomes "b 0x2db46c" (the test) - one instruction, put back when the switch is off.
    //  - drawautotap: a draw's "Tap" (PlayableWaitForTapBehaviour) is pressed 350 ms after it waits (and again 1.5 s later):
    //    its handler closure <>c__DisplayClass4_0 is caught where ProcessFrame allocates it (0x71ea40, x0; <>4__this
    //    +0x18) and <ProcessFrame>b__0(Unit) (0x71ed74) is called with it. "Tap to skip" (PlayableTapToSkipBehaviour,
    //    closure <>c__DisplayClass6_0 caught at 0x71e15c, <>4__this +0x10) is pressed through <SetEvent>b__0 (0x71e29c),
    //    except in the draw intro's own director (GachaCutsceneMainBase._playableDirector).
    //  - stampautotap: 350 ms after the stamp sheet enables its tap area (SetTapDead(false)) the sheet is closed with
    //    ModalBase<Unit>.Cancel - its result is Unit either way, as a tap gives.
    (function () {
      var log = logger('draws');
      try {
        var n = 0, gsb = ACS.class('Command.OutGame.Gacha.GachaSceneBehaviour'), SKIPF = fieldOff(gsb, '_skipFlag', 0x70);
        // skip-all. Android (this build's code, read 11-26): in MoveNext a card that isn't a new weapon branches to the skip
        // test "ldrb wN, [x20, #_skipFlag]; cbnz" (+0x1778); a new weapon falls through to "strb wzr, [x20, #_skipFlag]"
        // (+0x1598) and plays without a test. That clear becomes "b <the test>", so new weapons get the same skip check -
        // iOS's patch (its clear is followed by a jump past the test) with this build's layout. Both found by pattern.
        var SITE = null, ORIG = 0, JUMP = 0, patched = false, clears = [], tests = [], prev = null, prevAt = null;
        var seq = nested(gsb, '<PlaySequenceAsync>'), seqR = codeOf(seq, 'MoveNext');
        function fOff(o) { var m = /^w(?:zr|\d+), \[(x\d+), #0x([0-9a-f]+)\]$/.exec(o); return m && parseInt(m[2], 16) === SKIPF ? m[1] : null; }
        scan(seqR, function (ins, at) {
          if (ins.mnemonic === 'strb' && /^wzr,/.test(ins.opStr) && fOff(ins.opStr)) clears.push(at);
          if (ins.mnemonic === 'cbnz' && prev && prev.mnemonic === 'ldrb' && fOff(prev.opStr)) tests.push(prevAt);
          prev = ins; prevAt = at;
        });
        T('drawskipall: MoveNext ' + seqR[0] + ', flag clears ' + clears.map(function (a) { return '+' + a.sub(seqR[0]); }).join(' ') + ', tests ' + tests.map(function (a) { return '+' + a.sub(seqR[0]); }).join(' '));
        if (clears.length !== 1 || tests.length !== 1) throw new Error('skip flag: ' + clears.length + ' clears / ' + tests.length + ' tests in MoveNext (want 1 / 1)');
        SITE = clears[0]; ORIG = SITE.readU32(); JUMP = (0x14000000 | ((tests[0].sub(SITE).toInt32() >> 2) & 0x3ffffff)) >>> 0;
        function applySkipAll() {
          var want = !!on('drawskipall'); if (want === patched) return;
          Memory.patchCode(SITE, 4, function (c) { c.writeU32(want ? JUMP : ORIG); });
          patched = want; log('drawskipall: ' + (want ? "on - the draw's skip button skips new weapons too" : 'off - new weapons play again'));
        }
        applySkipAll(); setInterval(applySkipAll, 1000);
        // draw scene + intro director
        var drawScene = false, scene = null;
        HOOK.attach(gsb.method('OnBeginExecute', 1).virtualAddress, { onEnter: function (a) { drawScene = true; scene = a[0]; } });
        // 11-26 (owner): auto-tap presses the draw's own skip first - its button only sets _skipFlag (+0x70, <SetSkipButtonAction>
        // b__25_0) - so only what the game won't skip (a new weapon clears the flag) is tapped through; set again at every tap
        function gameSkip() { try { if (scene && !scene.isNull() && !scene.add(SKIPF).readU8()) { scene.add(SKIPF).writeU8(1); return true; } } catch (e) {} return false; }
        HOOK.attach(gsb.method('OnBeginCleanup', 1).virtualAddress, { onEnter: function () { drawScene = false; } });
        // 11-26 (owner: Zack's foot missing from the first shot): no hook on GachaCutsceneMainBase.Setup - a second listener
        // there stopped draw outfit's after-Setup fixes (foot, eyes, legs, hair, sword). The intro's own director is told
        // apart by reading: its GameObject (or a parent) carries the GachaCutsceneMainBase. Unsure = treated as the intro.
        var mainBaseT = ACS.class('Command.OutGame.Gacha.GachaCutsceneMainBase').type.object;
        function isIntroDir(dir) { try { var c = dir.method('get_gameObject', 0).invoke().method('GetComponentInParent', 1).overload('System.Type').invoke(mainBaseT); return !c.isNull(); } catch (e) { return true; } }
        function clsName(o) { try { return o.readPointer().add(0x10).readPointer().readUtf8String(); } catch (e) { return ''; } }
        // Android: a closure is caught right after the call that allocates it (iOS: fixed addresses). Every call in the
        // method gets a probe after it; the first that hands back the closure class stays, the others are taken off.
        function catchAfterCalls(r, part, cb) {
          var hooks = [], found = null, skipped = 0;
          scan(r, function (ins) {
            if (ins.mnemonic !== 'bl') return;
            // 11-26: a probe site Frida can't take (it threw "unable to intercept" on one start in three) is skipped, not fatal
            var at = ins.next, h;
            try {
              h = HOOK.attach(at, function () {
                var c = this.context.x0; if (c.isNull() || clsName(c).indexOf(part) < 0) return;
                if (!found) { found = at; T(part + ' caught at ' + at + ' (method +' + at.sub(r[0]) + ')'); setTimeout(function () { hooks.forEach(function (x) { if (!x.at.equals(found)) x.h.detach(); }); }, 0); }
                cb(c);
              });
            } catch (e) { skipped++; return; }
            hooks.push({ at: at, h: h });
          });
          T(part + ': ' + hooks.length + ' call sites probed' + (skipped ? ', ' + skipped + ' could not be hooked' : ''));
          if (!hooks.length) throw new Error(part + ': no calls found');
        }
        // "Tap"
        var wft = I.domain.assembly('Assembly-CSharp').image.class('Command.PlayableWaitForTapBehaviour');
        var dc4 = nested(wft, 'DisplayClass4_0'), THIS4 = fieldOff(dc4, '<>4__this', 0x18);
        var tapFn = new NativeFunction(dc4.method('<ProcessFrame>b__0', 1).virtualAddress, 'void', ['pointer', 'uint8', 'pointer']);
        var tapClos = [], waits = {};
        // 11-26 (owner: a draw intro lost its opening walk): the probes go in only once draw auto-tap is switched on, so with it
        // off the game's tap code is untouched
        var armers = [], armed = false;
        function armProbes() { if (armed || !on('drawautotap')) return; armed = true; armers.forEach(function (f) { try { f(); } catch (e) { log('! drawautotap probes: ' + e); } }); }
        armers.push(function () { catchAfterCalls(codeOf(wft, 'ProcessFrame', 3), 'DisplayClass4_0', function (c) { tapClos.push(c); if (tapClos.length > 32) tapClos.shift(); }); });
        function closureFor(beh, list, off) { for (var i = list.length - 1; i >= 0; i--) try { if (list[i].add(off).readPointer().equals(beh)) return list[i]; } catch (e) {} return null; }
        function tapLater(k, i) {
          setTimeout(function () { I.perform(function () {
            if (!waits[k] || !on('drawautotap') || !drawScene) return;
            try { var sk = gameSkip(), c = closureFor(ptr(k), tapClos, THIS4); if (c) tapFn(c, 0, NULL); if (n++ < 40) log('drawautotap: ' + (sk ? "game's skip pressed, " : '') + '"Tap" ' + (c ? 'pressed' : 'handler not caught') + ' (' + i + ')'); }
            catch (e) { log('! drawautotap: ' + e); }
            if (i < 2) tapLater(k, i + 1);
          }); }, i === 1 ? 350 : 1500);
        }
        HOOK.attach(wft.method('ProcessFrame', 3).virtualAddress, { onEnter: function (a) {
          if (!on('drawautotap') || !drawScene) return;
          var k = a[0].toString(); if (waits[k]) return; waits[k] = Date.now(); tapLater(k, 1);
        } });
        HOOK.attach(wft.method('OnPlayableDestroy', 1).virtualAddress, { onEnter: function (a) { delete waits[a[0].toString()]; } });
        // "Tap to skip"
        var tts = ACS.classes.filter(function (x) { return x.name === 'PlayableTapToSkipBehaviour'; })[0];
        var dc6 = nested(tts, 'DisplayClass6_0'), THIS6 = fieldOff(dc6, '<>4__this', 0x10);
        var skipFn = new NativeFunction(dc6.method('<SetEvent>b__0', 1).virtualAddress, 'void', ['pointer', 'uint8', 'pointer']);
        armers.push(function () { catchAfterCalls(codeOf(tts, 'SetEvent', 2), 'DisplayClass6_0', function (c) {
          if (!on('drawautotap') || !drawScene) return;
          setTimeout(function () { I.perform(function () {
            if (!on('drawautotap') || !drawScene) return;
            try {
              var beh = c.add(THIS6).readPointer(); if (beh.isNull()) return;
              gameSkip();
              var dir = new I.Object(beh).field('_director').value;
              if (!dir || dir.isNull() || isIntroDir(dir)) return;
              var dn = ''; try { dn = String(dir.method('get_gameObject', 0).invoke().method('get_name', 0).invoke().content); } catch (e) {}
              skipFn(c, 0, NULL);
              if (n++ < 40) log('drawautotap: "tap to skip" pressed in ' + dn);
            } catch (e) { log('! drawautotap skip: ' + e); }
          }); }, 350);
        }); });
        armProbes(); setInterval(function () { I.perform(armProbes); }, 1000);
        // stamp sheet
        var ssm = ACS.class('Command.OutGame.Gacha.GachaStampSheetModalPresenter'), sheets = {};
        HOOK.attach(ssm.method('OnDestroy', 0).virtualAddress, { onEnter: function (a) { delete sheets[a[0].toString()]; } });
        HOOK.attach(ssm.method('SetTapDead', 1).virtualAddress, { onEnter: function (a) {
          if ((a[1].toUInt32() & 255) !== 0 || !on('stampautotap')) return;
          var me = a[0]; sheets[me.toString()] = 1;
          setTimeout(function () { I.perform(function () {
            if (!sheets[me.toString()] || !on('stampautotap')) return;
            try { var o = new I.Object(me); if (o.method('get_IsClosed', 0).invoke()) return; o.method('Cancel', 0).invoke(); log('stampautotap: stamp sheet closed (as a tap)'); }
            catch (e) { log('! stampautotap: ' + e); }
          }); }, 350);
        } });
        log('ready (drawskipall ' + on('drawskipall') + ', drawautotap ' + on('drawautotap') + ', stampautotap ' + on('stampautotap') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
  });
})();
