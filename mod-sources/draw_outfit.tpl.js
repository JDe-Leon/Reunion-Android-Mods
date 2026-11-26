// ---- ffec-drawoutfit (phone, 11-04): the draw intro's swordsman. Reunion's "Random Cloud outfit + sword", extended:
//  * Who: Cloud, Zack, young Sephiroth, Sephiroth (Original), Angeal, Glenn or Matt (11-04) (young Sephiroth dropped 11-04: his face is distorted by Cloud's face animation) - each one switched on in the Mods
//    tab is in the pool, one picked at random per intro (none on: Cloud). They play Cloud's own intro moves.
//  * Outfit: a random outfit of that character. Sword: the outfit's own ("drawoutfit", on unless false) or any of that
//    character's swords ("drawoutfitmix", off unless true; Reunion's way). Pairs: the game's CharacterCostume table
//    (Cloud's New Year's Battle Garb gets the Murasame - tester; the Murasame garb itself is left out, as Reunion).
//  * Murasame draws (the game's own costume check says "wear the costume" already) are left alone when Cloud is picked;
//    another swordsman replaces them too. 11-04: swapping in the character's own moves (Zack's High Braver / Slash Combo)
//    was tried and dropped (tester: didn't look right) - everyone plays Cloud's moves.
// PC-only bit replaced: Reunion forces the answer of the "wear the costume?" check in GachaCutsceneMainBase.Setup at a
// fixed Windows address (cmp eax,1). Here the same check (blr to the draw info, then cmp w0,#1 / b.ne) is found by
// scanning Setup's arm64 code.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [draw-outfit] " + s + "\n"); f.close(); } catch (e) {} }
  // per character id: pairs [costume id, its weapon id], swords [every weapon id of the character] (from the master data)
  var DATA = __DRAWDATA__;
  var WHO = [["drawch_cloud", 1, "Cloud", true], ["drawch_zack", 20, "Zack", false], ["drawch_ysephiroth", 49, "young Sephiroth", false], ["drawch_sephiroth", 60, "Sephiroth", false], ["drawch_angeal", 56, "Angeal", false], ["drawch_glenn", 50, "Glenn", false], ["drawch_matt", 51, "Matt", false]];
  // 11-05 (tester): the intro's giant - Iron Giant, Astral Iron Giant or Unyielding Giant at random (same skeleton,
  // other colours; no switch). (Demon Masamune was tried - bone-by-bone copy, mirrored - and dropped: too far off.)
  var readAt = 0, cfg = { mode: "pair", who: [1] };
  function conf() {
    var t = Date.now(); if (t - readAt < 1000) return cfg; readAt = t;
    var j = {}; try { j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {}
    // 11-04 (tester): every swordsman switched on is in the pool, one picked at random per intro; nothing on: Cloud
    var who = WHO.filter(function (w) { return w[3] ? j[w[0]] !== false : j[w[0]] === true; }).map(function (w) { return w[1]; });
    // 11-26 (owner, as iOS 94ebf68): "Default" (both outfit switches off) still swaps in the picked swordsmen, each in his
    // default outfit + sword (the first CharacterCostume pair); with only Cloud picked that is the game's own intro, left alone
    if (!who.length) who = [1];
    var md = j.drawoutfitmix === true ? "mix" : j.drawoutfit !== false ? "pair" : "base";
    cfg = { mode: md === "base" && who.length === 1 && who[0] === 1 ? null : md, who: who, force: typeof j.drawforce === "string" ? j.drawforce : "" };
    return cfg;
  }
  var nameOfChar = function (id) { var w = WHO.filter(function (x) { return x[1] === id; })[0]; return w ? w[2] : "ch" + id; };
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var core = I.domain.assembly("UnityEngine.CoreModule").image;
        var p3 = function (n) { return ("00" + n).slice(-3); };
        var Base = img.class("Command.OutGame.Gacha.GachaCutsceneMainBase");
        var Setup = Base.method("Setup", 1);
        // the "wear the costume?" check: blr x8 ; cmp w0,#1 ; b.ne  (first one in Setup, +0x1a8 in 4.0.0)
        // 11-26: the scan starts 16 bytes in - another mod's hook on Setup (pc_skips.js) puts Frida's jump + its address
        // literal there, which made the scan stop and this mod not install. The check is far past the prologue.
        var chk = null, a = Setup.virtualAddress.add(16), prev = null;
        for (var i = 0; i < 400 && !chk; i++) {
          var ins; try { ins = Instruction.parse(a); } catch (e) { prev = null; a = a.add(4); continue; }
          if (prev && prev.mnemonic === "blr" && ins.mnemonic === "cmp" && /^w0, #1$/.test(ins.opStr) && Instruction.parse(ins.next).mnemonic === "b.ne") chk = a;
          if (ins.mnemonic === "ret") break;
          prev = ins; a = ins.next;
        }
        if (!chk) throw new Error("costume check not found in Setup");
        wlog("costume check at Setup+0x" + chk.sub(Setup.virtualAddress).toString(16));
        var APM = img.class("Command.Data.AssetPathManager");
        var charPath = APM.method("GetCharacter3DAssetPath", 2), weapPath = APM.method("GetWeapon3DAssetPath", 2);
        wlog("asset paths: " + charPath.parameters.map(function (p) { return p.type.name + " " + p.name; }).join(", ") + " / " + weapPath.parameters.map(function (p) { return p.type.name + " " + p.name; }).join(", "));
        var loadGeneric = img.class("Command.AssetManager").methods.filter(function (m) { return m.name === "LoadAssetAsync" && m.parameterCount === 2; })[0];
        var subGeneric = I.domain.assembly("UniRx").image.class("UniRx.ObservableExtensions").methods.filter(function (m) { return m.name === "Subscribe" && m.parameterCount === 2 && m.parameters[1].type.name.indexOf("System.Action") === 0; })[0];
        var Action1 = I.corlib.class("System.Action`1");
        var instantiate = core.class("UnityEngine.Object").methods.filter(function (m) { return m.name === "Instantiate" && m.parameterCount === 3 && m.parameters[1].type.name === "UnityEngine.Transform" && m.parameters[2].type.name === "System.Boolean"; })[0];
        var CAD = img.class("Command.Data.CharacterAssetData"), WAD = img.class("Command.Data.WeaponAssetData");
        // 11-04: the game's arrays have no forEach (that made the off-screen fixes fail with "not a function" - tester: the
        // first shot, only the foot in view, was missing); copied into a plain list
        var compsOf = function (o, t) { var a = o.method("GetComponentsInChildren", 2).overload("System.Type", "System.Boolean").invoke(t, true), out = []; for (var i = 0; i < a.length; i++) out.push(a.get(i)); return out; };
        var nameOf = function (t) { return t.method("get_gameObject").invoke().method("get_name").invoke().content || ""; };
        var findDeep = function (t, pred) {
          var n = t.method("get_childCount").invoke();
          for (var i = 0; i < n; i++) { var c = t.method("GetChild").invoke(i); if (pred(nameOf(c))) return c; var d = findDeep(c, pred); if (d) return d; }
          return null;
        };
        var countDeep = function (t) { var n = t.method("get_childCount").invoke(), k = n; for (var i = 0; i < n; i++) k += countDeep(t.method("GetChild").invoke(i)); return k; };
        var namesDeep = function (t, out) { var n = t.method("get_childCount").invoke(); for (var i = 0; i < n; i++) { var c = t.method("GetChild").invoke(i); out[nameOf(c)] = 1; namesDeep(c, out); } return out; };
        // 11-04 (tester: Zack's eyes just barely off): the intro's animation is generic - it puts Cloud's own bone positions
        // on bones of the same name, so another face gets its eye bones where Cloud's eyes are. After the animation, each
        // frame (Canvas.SendWillRenderCanvases, right before drawing), every eye bone is moved by the difference between the
        // character's own rest position and Cloud's; the animation's own motion is kept. A bone the animation doesn't
        // move is set once (no adding up). Switch "draweyefix" (on unless false). Logged: the bones, the offsets, and
        // whether the animation drives them.
        var UOBJ = core.class("UnityEngine.Object"), OPI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        var alive = function (o) { return o && !o.isNull() && !!OPI(o.handle, NULL); };
        var eyes = [], eyeGen = -1, eyeFrames = 0, eyeLogs = 0;
        var v3 = function (v) { return [v.field("x").value, v.field("y").value, v.field("z").value]; };
        var findAll = function (t, pred, out) { var n = t.method("get_childCount").invoke(); for (var i = 0; i < n; i++) { var c = t.method("GetChild").invoke(i); if (pred(nameOf(c))) out.push(c); findAll(c, pred, out); } return out; };
        var eyeOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).draweyefix !== false; } catch (e) { return true; } };
        var setupEyes = function (model, origT) {
          eyes = []; eyeGen = gen; eyeFrames = 0;
          // 11-04 (tester): only Angeal needs it ("perfect for Angeal"); no switch - always on for him, never for the others
          if (who === 1) return;   // every swordsman but Cloud (11-04: Angeal, young Sephiroth, Zack improved; Sephiroth on trial)
          // 11-04 (tester: no change on Angeal - eyes hidden until he looks up): every face bone, not just the eyes - all
          // bones under the head except hair (phy_*) and attached models; only those the animation moves get corrected
          var head = findDeep(model, function (n) { return /^(c_)?head$/i.test(n) || /^head/i.test(n) || /_head$/i.test(n); });
          if (!head) { if (eyeLogs++ < 8) wlog("eye fix: no head bone"); return; }
          // 11-18 (tester: Zack "Tropical Beach", bare feet squashed "like shoes too small"): Cloud's animation puts Cloud's
          // POSITIONS on every bone it drives, not just the face - legs, feet, toes, spine, arms, hands (log: 103 bones on
          // Zack). So the fix covers the whole body: Zack's foot is 3-4 cm longer, his shin ~6 cm, and both were squeezed to
          // Cloud's. Tester: "much better". (Testing: {"pos":"head"} in ffec/ffec-drawtest.json = the face only, as before.)
          var tcp = (typeof testConf === "function" && testConf()) || {}, root = tcp.pos === "head" ? head : model;
          var bones = findAll(root, function (n) { return !/^phy_|\(Clone\)|^pfb_/i.test(n); }, []), info = [];
          bones.forEach(function (b) {
            var nm = nameOf(b), cb = findDeep(origT, function (n) { return n === nm; }); if (!cb) return;
            var own = v3(b.method("get_localPosition").invoke()), cl = v3(cb.method("get_localPosition").invoke());
            var d = [own[0] - cl[0], own[1] - cl[1], own[2] - cl[2]];
            if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) < 1e-6) return;
            eyes.push({ t: b, d: d, own: own, last: null, nm: nm, moved: 0 });
            info.push(nm + " " + d.map(function (x) { return x.toFixed(4); }).join("/"));
          });
          if (eyeLogs++ < 8) wlog("eye fix (" + (root === head ? "face" : "whole body") + "): head " + nameOf(head) + ", " + bones.length + " bones under it, " + eyes.length + " differ from Cloud's: " + eyes.map(function (e) { return e.nm; }).join(", "));
        };
        try {
          var swr = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").tryMethod("SendWillRenderCanvases", 0);
          if (!swr) throw new Error("Canvas.SendWillRenderCanvases not found");
          Interceptor.attach(swr.virtualAddress, { onEnter: function () {
            if (!eyes.length) return;
            if (eyeGen !== gen) { eyes = []; return; }
            try {
              eyeFrames++;
              for (var i = 0; i < eyes.length; i++) {
                var e = eyes[i];
                if (!alive(e.t)) { eyes = []; return; }
                var lp = e.t.method("get_localPosition").invoke(), c = v3(lp);
                // only a bone the animation wrote this frame gets the offset: one still at what was set last frame, or (never
                // moved yet) still at the character's own rest position, is left alone. 11-04 (tester: eyeballs sunk in):
                // the eyeballs aren't animated, so they were at Zack's own place already - shifting them once sank them.
                var ref = e.last || e.own;
                if (Math.abs(c[0] - ref[0]) + Math.abs(c[1] - ref[1]) + Math.abs(c[2] - ref[2]) < 1e-7) continue;
                if (e.last) e.moved++;
                var n = [c[0] + e.d[0], c[1] + e.d[1], c[2] + e.d[2]];
                lp.field("x").value = n[0]; lp.field("y").value = n[1]; lp.field("z").value = n[2];
                e.t.method("set_localPosition").invoke(lp); e.last = n;
              }
              if (eyeFrames === 120 && eyeLogs++ < 8) wlog("eye fix: 2 s in, corrected " + eyes.filter(function (e) { return e.moved; }).map(function (e) { return e.nm; }).join(", ") + "; left alone " + eyes.filter(function (e) { return !e.moved; }).length);
            } catch (err) { eyes = []; wlog("! eye fix: " + err); }
          } });
        } catch (e) { wlog("! eye fix hook: " + e); }
        // 11-18 (tester: Zack 20016 "Festive Jacket", bangs swept to the side instead of over his face; PC log: bangs
        // 140 deg off their rest, the same every frame): the hair is the game's spring bones (SpringBone.Spring). Each
        // Spring keeps the rotation its bone had when it started (_defaultLocalRotation) as the rest it springs back to;
        // in the intro it can start after Cloud's animation has put Cloud's angles on the bones of his names, and then
        // the outfit's hair rests at Cloud's angles. The outfit's own hair rotations are read at setup (before the
        // animation runs) and put back as the springs' rest each frame they differ. Not for Cloud. Same as PC 2.2.
        var hairR = [], hairRGen = -1, hairRFrames = 0, hairRLogs = 0, hairRFixed = [], SPRK = undefined;
        var q4h = function (q) { return [q.field("x").value, q.field("y").value, q.field("z").value, q.field("w").value]; };
        var qAngH = function (x, y) { var d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3]; return 2 * Math.acos(Math.min(1, Math.abs(d))); };
        // 11-19 (tester log, PC 2.2, Zack 20016: "phy_hair01_01 142 deg (no Spring), phy_hair01_02 127 deg (no Spring)"):
        // the bang roots are plain bones - Cloud's animation sets them to Cloud's bang angle every frame. Hair bones without
        // a Spring that share a name with Cloud's are held at the outfit's own rest: right before the springs run
        // (SpringManager.ManualUpdate, which LateUpdate calls) and again before drawing. Same as PC 2.3.
        var hairH = [], hairHMax = 0, hairHHooked = false;
        var holdH = function () {
          for (var i = 0; i < hairH.length; i++) {
            var h = hairH[i]; if (!alive(h.t)) { hairH = []; return; }
            var q = h.t.method("get_localRotation").invoke(), c = q4h(q), ang = qAngH(c, h.rest);
            if (ang < 0.5 * Math.PI / 180) continue;
            if (ang > hairHMax) hairHMax = ang;
            q.field("x").value = h.rest[0]; q.field("y").value = h.rest[1]; q.field("z").value = h.rest[2]; q.field("w").value = h.rest[3];
            h.t.method("set_localRotation").invoke(q);
          }
        };
        var hookHoldH = function () {
          if (hairHHooked) return; hairHHooked = true;
          var SM = null, n = 0; I.domain.assemblies.forEach(function (asm) { if (SM) return; try { var k = asm.image.tryClass("SpringBone.SpringManager"); if (k) SM = k; } catch (e) {} });
          if (SM) // ManualUpdate only: LateUpdate is a tiny stub that tail-calls it (iOS: mov w1,#1 ; b ManualUpdate, 8 bytes - too
          // short to hook safely), so this one hook covers both
          [["ManualUpdate", 1]].forEach(function (d) {
            var m = SM.tryMethod(d[0], d[1]); if (!m) return;
            try { Interceptor.attach(m.virtualAddress, { onEnter: function () { if (hairH.length && hairRGen === gen) try { holdH(); } catch (e) { hairH = []; } } }); n++; } catch (e) { wlog("! hair hold hook " + d[0] + ": " + e); }
          });
          wlog("hair hold: " + (n ? "before the springs run (" + n + " SpringManager hook(s))" : "before drawing only"));
        };
        var setupHairRest = function (model, origT) {
          hairR = []; hairRGen = gen; hairRFrames = 0; hairRFixed = []; hairH = []; hairHMax = 0;
          if (who === 1) return;
          if (SPRK === undefined) { SPRK = null; I.domain.assemblies.forEach(function (asm) { if (SPRK) return; try { var k = asm.image.tryClass("SpringBone.Spring"); if (k) SPRK = k; } catch (e) {} }); }
          var dlr = SPRK && SPRK.tryField("_defaultLocalRotation");
          if (!dlr || dlr.isStatic) { if (hairRLogs++ < 8) wlog("hair rest fix: no SpringBone.Spring._defaultLocalRotation - skipped"); return; }
          compsOf(model, SPRK.type.object).forEach(function (c) {
            try {
              var t = c.method("get_transform").invoke(), nm = nameOf(t); if (!/^phy_hair/i.test(nm)) return;
              hairR.push({ c: c, p: c.handle.add(dlr.offset), rest: q4h(t.method("get_localRotation").invoke()), nm: nm });
            } catch (e) {}
          });
          if (hairRLogs++ < 8) wlog("hair rest fix: " + hairR.length + " hair springs (offset 0x" + dlr.offset.toString(16) + ")");
          try {
            var sprung = {}; hairR.forEach(function (h) { sprung[h.nm] = 1; });
            var cn = namesDeep(origT, {});
            findAll(model, function (n) { return /^phy_hair/i.test(n); }, []).forEach(function (t) {
              var nm = nameOf(t); if (sprung[nm] || !cn[nm]) return;
              hairH.push({ t: t, rest: q4h(t.method("get_localRotation").invoke()), nm: nm });
            });
            if (hairH.length) hookHoldH();
            if (hairRLogs++ < 8) wlog("hair hold: " + hairH.length + " hair bone(s) without a Spring, held at the outfit's own rest" + (hairH.length ? " (" + hairH.map(function (h) { return h.nm; }).slice(0, 10).join(", ") + ")" : ""));
          } catch (e) { wlog("! hair hold setup: " + e); }
        };
        try {
          var swrH = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").tryMethod("SendWillRenderCanvases", 0);
          Interceptor.attach(swrH.virtualAddress, { onEnter: function () {
            if (!hairR.length && !hairH.length) return;
            if (hairRGen !== gen) { hairR = []; hairH = []; return; }
            try {
              hairRFrames++;
              if (hairH.length) { holdH(); if (hairRFrames === 90 && hairRLogs++ < 8) wlog("hair hold: 1.5 s in, the held bone(s) had been turned up to " + (hairHMax * 180 / Math.PI).toFixed(0) + " deg off their own rest (0 = the animation left them alone)"); }
              for (var i = 0; i < hairR.length; i++) {
                var h = hairR[i]; if (!alive(h.c)) { hairR = []; return; }
                var p = h.p, d = [p.readFloat(), p.add(4).readFloat(), p.add(8).readFloat(), p.add(12).readFloat()];
                if (qAngH(d, h.rest) < 0.5 * Math.PI / 180) continue;
                if (!h.fixed) h.fixed = hairRFixed.push(h.nm + " " + (qAngH(d, h.rest) * 180 / Math.PI).toFixed(0));
                p.writeFloat(h.rest[0]); p.add(4).writeFloat(h.rest[1]); p.add(8).writeFloat(h.rest[2]); p.add(12).writeFloat(h.rest[3]);
              }
              if ((hairRFrames === 30 || hairRFrames === 300) && hairRLogs++ < 8) wlog("hair rest fix: " + hairRFrames + " frames in, rest put back on " + hairRFixed.length + (hairRFixed.length ? " (" + hairRFixed.slice(0, 12).join(" deg, ") + " deg)" : ""));
            } catch (err) { hairR = []; wlog("! hair rest fix: " + err); }
          } });
        } catch (e) { wlog("! hair rest fix hook: " + e); }
        // 11-18 (tester: Zack "Tropical Beach", bare feet, twisted foot / curled toes): Cloud's animation writes Cloud's
        // absolute local ROTATIONS, which drops another rig's own rest tilt (Zack's rest foot ~12 deg off Cloud's identity;
        // toe and thigh differ too). Each frame a leg bone the animation rotated gets the standard retarget:
        // own rest * inverse(Cloud's rest) * animation ("pre"; "post" = animation * inverse(Cloud's rest) * own rest).
        // Tried 11-18, did not fix it (feet still squashed; "post" made him float): OFF unless the test file asks for it.
        // Testing: ffec/ffec-drawtest.json {"legs":"pre"|"post"|"off","bones":"<regex on the bone name>","diag":true}
        var testConf = function () { try { return JSON.parse(File.readAllText(GD + "/ffec-drawtest.json")); } catch (e) { return null; } };
        var LEGB = "^(left|right)_(upleg|leg|foot|toe)$", legs = [], legGen = -1, legMode = "off";
        var q4 = function (q) { return [q.field("x").value, q.field("y").value, q.field("z").value, q.field("w").value]; };
        var qmul = function (a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
                                             a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; };
        var qinv = function (a) { return [-a[0], -a[1], -a[2], a[3]]; };
        var qdiff = function (a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]); };
        var f3 = function (v) { return v.map(function (x) { return x.toFixed(3); }).join(","); };
        var setupLegs = function (model, origT) {
          legs = []; legGen = gen;
          var tc = testConf() || {}; legMode = tc.legs || "off";   // off by default: the squashed feet were positions (above), not rotations
          var rx = new RegExp(tc.bones || LEGB);
          if (tc.diag) try {
            findAll(model, function (n) { return /foot|toe|leg|knee|ankle|heel|thigh|calf|hip/i.test(n) && !/^phy_/.test(n); }, []).forEach(function (b) {
              var bn = nameOf(b), cb = findDeep(origT, function (n) { return n === bn; });
              wlog("bone " + bn + (cb ? " rot " + f3(q4(b.method("get_localRotation").invoke())) + " vs Cloud " + f3(q4(cb.method("get_localRotation").invoke())) +
                   " pos " + f3(v3(b.method("get_localPosition").invoke())) + " vs " + f3(v3(cb.method("get_localPosition").invoke())) : " (not in Cloud's rig)"));
            });
          } catch (e) { wlog("! bone check: " + e); }
          if (legMode === "off") { wlog("leg fix: off (test)"); return; }
          findAll(model, function (n) { return rx.test(n); }, []).forEach(function (b) {
            var bn = nameOf(b), cb = findDeep(origT, function (n) { return n === bn; }); if (!cb) return;
            var own = q4(b.method("get_localRotation").invoke()), cl = q4(cb.method("get_localRotation").invoke());
            var fix = legMode === "post" ? qmul(qinv(cl), own) : qmul(own, qinv(cl));
            if (qdiff(fix, [0, 0, 0, 1]) < 1e-4) return;
            legs.push({ t: b, fix: fix, last: null, nm: bn });
          });
          wlog("leg fix (" + legMode + "): " + legs.map(function (l) { return l.nm; }).join(", "));
        };
        try {
          var swr2 = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").tryMethod("SendWillRenderCanvases", 0);
          Interceptor.attach(swr2.virtualAddress, { onEnter: function () {
            if (!legs.length) return;
            if (legGen !== gen) { legs = []; return; }
            try {
              for (var i = 0; i < legs.length; i++) {
                var L = legs[i]; if (!alive(L.t)) { legs = []; return; }
                var lr = L.t.method("get_localRotation").invoke(), c = q4(lr);
                if (L.last && qdiff(c, L.last) < 1e-7) continue;          // not animated since our last write
                var n = legMode === "post" ? qmul(c, L.fix) : qmul(L.fix, c);
                lr.field("x").value = n[0]; lr.field("y").value = n[1]; lr.field("z").value = n[2]; lr.field("w").value = n[3];
                L.t.method("set_localRotation").invoke(lr); L.last = n;
              }
            } catch (err) { legs = []; wlog("! leg fix: " + err); }
          } });
        } catch (e) { wlog("! leg fix hook: " + e); }
        // ---- the giant. A variant's model is its enemy 3D asset data's prefab (data/enemy/3d/dat_asset_enemy<id>.asset);
        // it has the intro Iron Giant's skeleton, so the timeline's Iron Giant animation track is bound to the new model's
        // Animator (and any track on the old object to the new one), and the old giant's meshes are hidden.
        var FOE = { 2509001: "Iron Giant", 2509002: "Astral Iron Giant", 2509003: "Unyielding Giant" };
        var foe = 0, foePre = {}, foeK = null;
        try { foeK = img.class("Command.Data.EnemyAssetData"); } catch (e) { wlog("! foe: no EnemyAssetData - " + e); }
        var loadEnemy = function (id) {
          var my = gen;
          var cb = I.delegate(Action1.inflate(foeK), function (d) {
            if (my !== gen) return;
            try { if (d.isNull()) { wlog("foe " + id + " - asset data NULL"); return; } foePre[id] = d.field("prefab").value.method("get_gameObject").invoke(); }
            catch (e) { wlog("! foe load " + id + ": " + e); }
          });
          keep.push(cb);
          subGeneric.inflate(foeK).invoke(loadGeneric.inflate(foeK).invoke(I.string("data/enemy/3d/dat_asset_enemy" + id + ".asset"), false), cb);
        };
        var loadFoe = function () {
          foePre = {};
          if (!foeK) { foe = 0; return; }
          foe = [2509001, 2509002, 2509003][Math.floor(Math.random() * 3)];
          if (foe === 2509001) return;          // the intro's own
          loadEnemy(foe);
        };
        var hideMeshes = function (t) {
          var off = 0;
          ["UnityEngine.SkinnedMeshRenderer", "UnityEngine.MeshRenderer"].forEach(function (k) { try { compsOf(t, core.class(k).type.object).forEach(function (r) { r.method("set_enabled").invoke(false); off++; }); } catch (e) {} });
          return off;
        };
        var swapFoe = function (me) {
          if (!foe || foe === 2509001) return;
          var pre = foePre[foe];
          if (!pre || pre.isNull()) { wlog("foe: " + FOE[foe] + " not loaded in time - Iron Giant kept"); return; }
          // the intro's Iron Giant: the Animator a timeline track drives, named pfb_mo509_*_cutscene
          var dirs = [];
          try { dirs.push(me.field("_playableDirector").value); } catch (e) {}
          try { var PD = I.domain.assembly("UnityEngine.DirectorModule").image.class("UnityEngine.Playables.PlayableDirector"); compsOf(me.method("get_transform").invoke().method("get_root").invoke(), PD.type.object).forEach(function (d) { if (!dirs.some(function (x) { return x.handle.equals(d.handle); })) dirs.push(d); }); } catch (e) {}
          var aT = I.domain.assembly("UnityEngine.AnimationModule").image.class("UnityEngine.Animator").type.object;
          var oldAn = null, old = null;
          dirs.forEach(function (d) { if (oldAn) return; try { var a = d.method("get_playableAsset").invoke(); for (var t = 0, n = a.method("get_outputTrackCount").invoke(); t < n && !oldAn; t++) { var b = d.method("GetGenericBinding").invoke(a.method("GetOutputTrack").invoke(t)); if (b.isNull()) continue; try { var nm = b.method("get_gameObject").invoke().method("get_name").invoke().content || ""; if (/^pfb_mo509_\d+_cutscene/.test(nm) && b.class.name === "Animator") { oldAn = b; old = b.method("get_transform").invoke(); } } catch (e) {} } } catch (e) {} });
          if (!old) { wlog("foe: no Iron Giant in the intro (" + dirs.length + " timelines looked at)"); return; }
          var off = hideMeshes(old);
          {
            var go = instantiate.invoke(pre, old.method("get_parent").invoke(), false), nt = go.method("get_transform").invoke();
            nt.method("set_localPosition").invoke(old.method("get_localPosition").invoke());
            nt.method("set_localRotation").invoke(old.method("get_localRotation").invoke());
            nt.method("set_localScale").invoke(old.method("get_localScale").invoke());
            var newAn = compsOf(nt, aT)[0];
            if (!newAn) { wlog("foe: " + FOE[foe] + " has no Animator"); return; }
            try { newAn.method("set_runtimeAnimatorController").invoke(NULL); } catch (e) {}
            try { newAn.method("set_applyRootMotion").invoke(false); } catch (e) {}
            compsOf(nt, aT).forEach(function (x) { x.method("set_cullingMode").invoke(0); });
            try { compsOf(nt, core.class("UnityEngine.SkinnedMeshRenderer").type.object).forEach(function (r) { r.method("set_updateWhenOffscreen").invoke(true); }); } catch (e) {}
            var oldGo = old.method("get_gameObject").invoke(), moved = [];
            dirs.forEach(function (d, di) {
              try {
                var a = d.method("get_playableAsset").invoke(), hit = false;
                for (var t = 0, n = a.method("get_outputTrackCount").invoke(); t < n; t++) {
                  var tr = a.method("GetOutputTrack").invoke(t), b = d.method("GetGenericBinding").invoke(tr); if (b.isNull()) continue;
                  if (b.handle.equals(oldAn.handle)) { d.method("SetGenericBinding").invoke(tr, newAn); moved.push(di + ":" + t + " animator"); hit = true; }
                  else if (b.handle.equals(oldGo.handle)) { d.method("SetGenericBinding").invoke(tr, go); moved.push(di + ":" + t + " object"); hit = true; }
                }
                if (hit) try { if (d.method("get_playableGraph").invoke().method("IsValid").invoke()) { d.method("RebuildGraph").invoke(); moved.push("graph rebuilt"); } } catch (e) { moved.push("graph? " + e); }
              } catch (e) { moved.push("! " + e); }
            });
            wlog("foe: " + FOE[foe] + " in place of the Iron Giant - tracks " + moved.join(", ") + "; " + off + " meshes hidden");
            return;
          }
        };
        var keep = [], gen = 0, own = false, who = 1, outfit = 0, weapon = 0, prefab = null, wprefab = null, pend = null, pathLogs = 0;
        var loadPrefab = function (k, p, what, done) {
          var my = gen;
          var cb = I.delegate(Action1.inflate(k), function (d) {
            if (my !== gen) return;
            try { if (d.isNull()) { wlog(what + " - asset data NULL"); return; } done(d.field("prefab").value.method("get_gameObject").invoke()); }
            catch (e) { wlog("! " + what + ": " + e); }
          });
          keep.push(cb);
          subGeneric.inflate(k).invoke(loadGeneric.inflate(k).invoke(I.string(p), false), cb);
        };
        // a weapon's model path: "we" + character + model number in it (the call's arguments tried both ways, as Reunion)
        var weaponPathFor = function (ch, wid) {
          var tag = "we" + p3(ch) + p3(wid % 1000);
          var a = weapPath.invoke(ch, wid).content || ""; if (a.indexOf(tag) >= 0) return a;
          var b = weapPath.invoke(ch, wid % 1000).content || ""; if (b.indexOf(tag) >= 0) return b;
          if (pathLogs++ < 6) wlog("no path with " + tag + " (got " + JSON.stringify(a) + " / " + JSON.stringify(b) + ")");
          return "";
        };
        Interceptor.attach(img.class("Command.OutGame.Gacha.GachaSceneBehaviour").method("OnBeginLoad").virtualAddress, { onEnter: function () {
          gen++; keep = []; prefab = null; wprefab = null; pend = null;
          try { loadFoe(); } catch (e) { wlog("! foe: " + e); }
          own = false;
          var c = conf(); if (!c.mode) return;
          who = c.who[Math.floor(Math.random() * c.who.length)];
          var d = DATA[who], pr = c.mode === "base" ? d.pairs[0] : d.pairs[Math.floor(Math.random() * d.pairs.length)];
          if (c.mode === "base" && who === 1 && !c.force) { own = true; wlog("next intro: Cloud in his default outfit - the game's own"); return; }
          // testing (as PC): "drawforce": "<character>:<outfit>" (e.g. "20:20016") picks that character and outfit every time
          if (c.force) {
            var fm = /^(\d+):(\d+)$/.exec(c.force), fd = fm && DATA[+fm[1]], fp = fd && fd.pairs.filter(function (x) { return x[0] === +fm[2]; })[0];
            if (fp) { who = +fm[1]; d = fd; pr = fp; wlog("drawforce " + c.force); } else wlog("drawforce " + JSON.stringify(c.force) + " - no such character:outfit, ignored");
          }
          outfit = pr[0]; weapon = c.mode === "mix" ? d.swords[Math.floor(Math.random() * d.swords.length)] : pr[1];
          // testing only: ffec/ffec-drawtest.json {"who":20,"outfit":20006,"weapon":20003} pins one outfit + sword
          var tc = testConf(); if (tc && DATA[tc.who] && tc.outfit) { who = tc.who; outfit = tc.outfit; weapon = tc.weapon || weapon; wlog("test pin: " + JSON.stringify(tc)); }
          try {
            var cp = charPath.invoke(who, outfit).content || "";
            wlog("draw: " + nameOfChar(who) + " outfit " + outfit + " path " + JSON.stringify(cp));
            loadPrefab(CAD, cp, "outfit " + outfit, function (go) { prefab = go; });
            var wp = weaponPathFor(who, weapon);
            if (wp) loadPrefab(WAD, wp, "sword " + weapon, function (go) { wprefab = go; });
          } catch (e) { wlog("! load: " + e); }
        } });
        var chkLogs = 0;
        Interceptor.attach(chk, function () {
          var p = pend; pend = null;
          if (chkLogs++ < 20) wlog("costume check reached (" + (p ? "swap pending" : "nothing pending") + ", game says " + (this.context.x0.toInt32() & 0xff) + ")");
          if (!p) return;
          // 11-04 (tester: a Zack-only pull showed Cloud in Murasame garb): the game's own costume draw is only left alone
          // when Cloud is the one picked; any other swordsman replaces it too
          if ((this.context.x0.toInt32() & 0xff) === 1 && who === 1) { wlog("Murasame draw - Cloud picked, left alone"); return; }
          if ((this.context.x0.toInt32() & 0xff) === 1) wlog("Murasame draw - " + nameOfChar(who) + " in place of it");
          try { p.me.field("_characterWearObject").value = prefab; this.context.x0 = ptr(1); p.go = true; }
          catch (e) { wlog("! swap: " + e); }
        });
        // the giant, on its own: done after Setup whether or not the swordsman was swapped
        Interceptor.attach(Setup.virtualAddress, {
          onEnter: function (a) { this.me = foe && foe !== 2509001 ? new I.Object(a[0]) : null; },
          onLeave: function () { if (this.me) try { swapFoe(this.me); } catch (e) { wlog("! foe swap: " + (e.stack || e)); } }
        });
        var probeLogs = 0, setupLogs = 0;
        Interceptor.attach(Setup.virtualAddress, {
          onEnter: function (a) {
            this.go = false;
            // 11-26: one line per intro, and errors logged (a draw with nothing after "draw: ..." could not be explained)
            if (setupLogs++ < 20) wlog("intro Setup: mode " + conf().mode + (own ? " (game's own)" : "") + ", outfit " + (prefab && !prefab.isNull() ? "loaded" : "NOT loaded") + ", sword " + (wprefab && !wprefab.isNull() ? "loaded" : "NOT loaded"));
            if (!conf().mode || own) return;
            if (!prefab || prefab.isNull() || !wprefab || wprefab.isNull()) { wlog("outfit/sword not loaded in time - this intro left as is"); return; }
            try { this.me = new I.Object(a[0]); this.orig = this.me.field("_characterObject").value; pend = this; }
            catch (e) { wlog("! Setup: " + (e.stack || e)); }
          },
          onLeave: function () {
            pend = null;
            if (!this.go) return;
            try {
              var origT = this.orig.method("get_transform").invoke();
              var sword = findDeep(origT, function (n) { return n.indexOf("pfb_we") === 0; });
              var tag = "pfb_ch" + p3(who);
              var model = findDeep(this.me.field("_offsetSpace").value, function (n) { return /\(Clone\)$/.test(n) && n.indexOf(tag) === 0; });
              if (!model) { wlog(nameOfChar(who) + " outfit " + outfit + " on, model not found"); return; }
              // how well the body fits Cloud's moves: bone names shared with the scene's Cloud
              if (who !== 1 && probeLogs++ < 8) try {
                var cn = namesDeep(origT, {}), mn = namesDeep(model, {}), shared = 0, total = 0, miss = [];
                for (var k in cn) { if (/^pfb_|\(Clone\)/.test(k)) continue; total++; if (mn[k]) shared++; else if (miss.length < 12) miss.push(k); }
                var aT0 = I.domain.assembly("UnityEngine.AnimationModule").image.class("UnityEngine.Animator");
                var an = compsOf(model, aT0.type.object), av = [];
                an.forEach(function (x) { try { var v = x.method("get_avatar").invoke(); av.push(v.isNull() ? "no avatar" : (v.method("get_isHuman").invoke() ? "humanoid " : "generic ") + (v.method("get_name").invoke().content || "")); } catch (e) { av.push("?"); } });
                wlog("fit " + nameOfChar(who) + ": " + shared + "/" + total + " of Cloud's bones by name; animators " + JSON.stringify(av) + (miss.length ? "; missing e.g. " + miss.join(", ") : ""));
              } catch (e) { wlog("! fit: " + e); }
              if (who !== 1) try { setupEyes(model, origT); } catch (e) { wlog("! eye fix setup: " + e); }
              if (who !== 1) try { setupLegs(model, origT); } catch (e) { wlog("! leg fix setup: " + e); }
              if (who !== 1) try { setupHairRest(model, origT); } catch (e) { wlog("! hair rest fix setup: " + e); }
              try {
                var aT = I.domain.assembly("UnityEngine.AnimationModule").image.class("UnityEngine.Animator").type.object;
                compsOf(model, aT).forEach(function (x) { x.method("set_cullingMode").invoke(0); });
              } catch (e) { wlog("! animator: " + e); }
              try { compsOf(model, core.class("UnityEngine.SkinnedMeshRenderer").type.object).forEach(function (r) { r.method("set_updateWhenOffscreen").invoke(true); }); } catch (e) { wlog("! meshes: " + e); }
              if (!sword) { wlog(nameOfChar(who) + " outfit " + outfit + " on, no sword on the scene's Cloud"); return; }
              var parentName = nameOf(sword.method("get_parent").invoke());
              var bone = findDeep(model, function (n) { return n === parentName; });
              if (!bone) { wlog(nameOfChar(who) + " outfit " + outfit + " on, no " + parentName + " bone for the sword"); return; }
              var nt = instantiate.invoke(wprefab, bone, false).method("get_transform").invoke();
              nt.method("set_localPosition").invoke(sword.method("get_localPosition").invoke());
              nt.method("set_localRotation").invoke(sword.method("get_localRotation").invoke());
              nt.method("set_localScale").invoke(sword.method("get_localScale").invoke());
              sword.method("get_gameObject").invoke().method("SetActive").invoke(false);
              wlog(nameOfChar(who) + " in outfit " + outfit + " with sword " + weapon + (conf().mode === "mix" ? " (mixed)" : conf().mode === "base" ? " (default)" : " (its own)"));
            } catch (e) { wlog("! " + e); }
          }
        });
        wlog("ready (" + WHO.map(function (w) { return w[2] + " " + DATA[w[1]].pairs.length; }).join(", ") + " outfits; Murasame draws kept only for Cloud; giant variants on)");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 30000);
})();
