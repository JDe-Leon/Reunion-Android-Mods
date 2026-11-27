// ---- ffec-atbeven (10-03): extra max ATB (memoria etc.) gets segments as wide as the normal ones. Square draws the base
// 7 in the ATB gauge (AtbGaugePresenter, 600 px on the main bar = 85.7 each) and bolts the extras on as a separate
// AddAtbGaugePresenter squeezed to about half that (128 px for 3 = 42.7). After the game's own AdjustSizeAndPosition
// (RVA 0x1376030) this splits the same total width evenly: the gauge root and the add-on gauge resized, the segment
// lines and max-ATB glows moved to match. Fills are Square's (both sliders stretch with their rects). A bar whose add-on
// gauge is off (no extra ATB) is left alone. Watches only (Interceptor.attach onLeave), never replaces a game method:
// the 14:43 live test that replaced AdjustSizeAndPosition crashed when the bars were rebuilt after a death.
// Any server. OFF unless "atbeven": true in ffec-features.json (Reunion > Battle checkbox, 1.6.50; tester: an option,
// not forced). 10-04: no segment-filled flash; shows at most 10 (the cap); laid out from the fill areas (no step between the base and extra fills); the segment-filled flash and max-ATB glows follow the even segments. Applied when a bar is built, so a change takes effect from the next fight. Logged to ffec-gadget.log as [atb-spacing].
(function () {
  // Android (11-04, ported from Reunion 1.6.152): the phone's ffec folder; the Mods tab's "ATB Segments" switch (on
  // unless "atbeven": false). The PC build's fixed offsets and its Windows address of the slider lambda are looked up by
  // name here. Applied when a bar is built, so a change takes effect from the next fight.
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function alog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [atb-spacing] " + s + "\n"); f.close(); } catch (e) {} }
  var on = false, readAt = 0;
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).atbeven !== false; } catch (e) { on = true; }
    return on;
  }
  var BARS = { "pfb_ui_battle_gauge_atb": 1, "pfb_ui_battle_gauge_atb_friend": 1 };
  var fails = 0, logs = 0;
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { alog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var Main = I.domain.assembly("Assembly-CSharp").image.class("Command.Battle.AtbGaugePresenter");
        var adj = Main.method("AdjustSizeAndPosition", 3);
        var AddC = I.domain.assembly("Assembly-CSharp").image.class("Command.Battle.AddAtbGaugePresenter");
        function off(c, f, pc) { for (var k = c; k; k = k.parent) { var x = k.tryField(f); if (x) return x.offset; } alog("no field " + c.name + "." + f + ": the PC's 0x" + pc.toString(16)); return pc; }
        var O_CUP = off(Main, "_costUpAnimationPosition", 0xB8) + 4, O_ACUP = off(AddC, "_costUpAnimationPosition", 0xA8) + 4;
        var O_ASL = off(AddC, "_atbGaugeSlider", 0x60), O_ADD = off(Main, "_addAtbGaugePresenter", 0xA0);
        alog("offsets: flash y 0x" + O_CUP.toString(16) + " / 0x" + O_ACUP.toString(16) + ", add-on slider 0x" + O_ASL.toString(16) + ", add-on gauge 0x" + O_ADD.toString(16) + " (PC: 0xbc / 0xac, 0x60, 0xa0)");
        // what we last wrote per transform+axis: if the game hasn't rewritten it since, our own write must not become the
        // new baseline (that would shrink the bar again on every call)
        var mine = {}, origArr = {};
        // 11-26 (swap pause): each character swap sets every bar up again and the game resets its layout, so the whole
        // relayout runs per bar per swap. Through the bridge (obj.method(..).invoke()) that was ~45-58 ms a swap on the
        // OnePlus 8 Pro. The handful of Unity calls it makes are called straight here instead (Frida NativeFunctions on the
        // managed wrappers, Vector2/3/Rect as float structs, MethodInfo NULL); the bridge path stays as the fallback.
        var NF = null;
        try {
          var core = I.domain.assembly("UnityEngine.CoreModule").image;
          var RTk = core.class("UnityEngine.RectTransform"), TRk = core.class("UnityEngine.Transform"), COk = core.class("UnityEngine.Component"),
              GOk = core.class("UnityEngine.GameObject"), OBk = core.class("UnityEngine.Object");
          var V2 = ["float", "float"], V3 = ["float", "float", "float"], R4 = ["float", "float", "float", "float"];
          var nf = function (k, n, ret, args) { var mm = k.method(n, args.length); return new NativeFunction(mm.virtualAddress, ret, ["pointer"].concat(args, ["pointer"])); };
          NF = { get_sizeDelta: nf(RTk, "get_sizeDelta", V2, []), set_sizeDelta: nf(RTk, "set_sizeDelta", "void", [V2]),
                 get_anchoredPosition: nf(RTk, "get_anchoredPosition", V2, []), set_anchoredPosition: nf(RTk, "set_anchoredPosition", "void", [V2]),
                 get_pivot: nf(RTk, "get_pivot", V2, []), rect: nf(RTk, "get_rect", R4, []), pos: nf(TRk, "get_position", V3, []),
                 lossy: nf(TRk, "get_lossyScale", V3, []), parent: nf(TRk, "get_parent", "pointer", []), gobj: nf(COk, "get_gameObject", "pointer", []),
                 activeSelf: nf(GOk, "get_activeSelf", "uint8", []), name: nf(OBk, "get_name", "pointer", []) };
          alog("direct Unity calls ready");
        } catch (e) { NF = null; alog("direct Unity calls not available (bridge calls instead): " + e); }
        function H(t) { return t instanceof NativePointer ? t : t.handle; }
        function go(t) { return t.method("get_gameObject").invoke(); }
        function nm(t) {
          if (NF) { var s0 = NF.name(NF.gobj(H(t), NULL), NULL); return s0.isNull() ? "" : s0.add(0x14).readUtf16String(s0.add(0x10).readS32()); }
          return go(t).method("get_name").invoke().content || "";
        }
        function act(t) { return NF ? !!NF.activeSelf(NF.gobj(H(t), NULL), NULL) : !!go(t).method("get_activeSelf").invoke(); }
        function getx(t, m) { return NF ? NF[m](H(t), NULL)[0] : t.method(m).invoke().field("x").value; }
        function setx(t, g, s, x) {
          if (NF) { var v = NF[g](H(t), NULL); NF[s](H(t), [x, v[1]], NULL); return; }
          var v2 = t.method(g).invoke(); v2.field("x").value = x; t.method(s).invoke(v2);
        }
        function baseline(t, g, tag) {        // the game's own value for this transform, even if we already moved it
          var k = t.handle + tag, cur = getx(t, g), m = mine[k];
          return (m && Math.abs(cur - m.wrote) < 0.01) ? m.orig : cur;
        }
        function put(t, g, s, tag, orig, x) { setx(t, g, s, x); mine[t.handle + tag] = { orig: orig, wrote: x }; }
        function parentIs(t, p) { try { return (NF ? NF.parent(H(t), NULL) : t.method("get_parent").invoke().handle).equals(H(p)); } catch (e) { return false; } }
        function fix(m) {
          var self = m.field("_selfRectTransform").value; if (!BARS[nm(self)]) return;
          // no segment-filled flash at all (tester 10-04): its width is (cost - before) * _gaugeOneUnitWidth everywhere
          m.field("_gaugeOneUnitWidth").value = 0; m.handle.add(O_CUP).writeFloat(-10000);   // _costUpAnimationPosition.y
          var add0 = m.field("_addAtbGaugePresenter").value;
          if (!add0.isNull()) { add0.field("_gaugeOneUnitWidth").value = 0; add0.handle.add(O_ACUP).writeFloat(-10000); }
          var add = m.field("_addAtbGaugePresenter").value; if (add.isNull()) return;
          var aself = add.field("_selfRectTransform").value;
          if (!act(aself)) {                        // no extra ATB now: give the flash back Square's tables if we changed them
            var kp = origArr[m.handle + "_gaugeOneUnitPosX"], kw = origArr[m.handle + "_gaugeOneUnitWidth"];
            if (kp) { var pa = m.field("_gaugeOneUnitPosX").value; for (var q = 0; q < kp.a.length && q < pa.length; q++) pa.set(q, kp.a[q]); }
            return;
          }
          var root = m.field("_gaugeRootRectTransform").value;
          var fr = m.field("_costFrames").value, afr = add.field("_costFrames").value;
          var base = 1, extra = 1, i;
          for (i = 0; i < fr.length; i++) if (act(fr.get(i))) base++;
          for (i = 0; i < afr.length; i++) if (act(afr.get(i))) extra++;
          var rootW = baseline(root, "get_sizeDelta", "w"), addW = baseline(aself, "get_sizeDelta", "w");
          var rootX = getx(root, "get_anchoredPosition");
          if (!(rootW > 0 && addW > 0)) return;
          // the add-on gauge isn't all segment: a lead-in L hides under the base gauge's end cap and a tail T trails the
          // last one (main bar L 16 / T 0, party bars L 3 / T 1: line 0's centre minus its first unit width, from the game's
          // own _gaugeOneUnitPosX). 14:50 v1 stretched those with the segments: party bars' last segment long, main bar's
          // middle extra short. Now only the segments stretch and L / T keep their size.
          function orig(owner, f) {               // the game's array / float before we rewrote it, per presenter
            var key = owner.handle + f;
            if (!origArr[key]) {
              var v = owner.field(f).value;
              if (typeof v === "number") origArr[key] = { n: v };
              else { var a = []; for (var q = 0; q < v.length; q++) a.push(v.get(q)); origArr[key] = { a: a }; }
            }
            return origArr[key];
          }
          var upxO = orig(add, "_gaugeOneUnitPosX").a, unitSum = 0;
          var upx = { length: upxO.length, get: function (q) { return upxO[q]; } };
          for (i = 1; i <= extra && i < upx.length; i++) unitSum += upx.get(i);
          var f0 = afr.get(0), f0w = getx(f0, "get_sizeDelta"), f0p = getx(f0, "get_pivot");
          var L = extra > 1 ? baseline(f0, "get_anchoredPosition", "x") + f0w * (0.5 - f0p) - upx.get(1) : 0;
          var T = addW - L - unitSum;
          if (!(L >= 0 && L < addW / 2 && T >= -2 && T < addW / 4)) { L = 0; T = 0; }
          // world-x extent of a rect: [left, right], scale
          function wx(t) {
            if (NF) { var r4 = NF.rect(H(t), NULL), sx = NF.lossy(H(t), NULL)[0], lx = NF.pos(H(t), NULL)[0] + r4[0] * sx; return { l: lx, r: lx + r4[2] * sx, s: sx }; }
            var rc = t.method("get_rect").invoke(), p = t.method("get_position").invoke().field("x").value,
                sc = t.method("get_lossyScale").invoke().field("x").value, l = p + rc.field("m_XMin").value * sc;
            return { l: l, r: l + rc.field("m_Width").value * sc, s: sc };
          }
          var mfa = wx(m.field("_atbGaugeSlider").value.method("get_fillRect").invoke().method("get_parent").invoke());
          var afaT = add.field("_atbGaugeSlider").value.method("get_fillRect").invoke().method("get_parent").invoke();
          var afa = wx(afaT), aw = wx(aself), sc = mfa.s;
          if (!(sc > 0)) return;
          var u = (afa.r - mfa.l) / sc / (base + extra);
          var rootCur = getx(root, "get_sizeDelta"), addCur = getx(aself, "get_sizeDelta");
          var newRoot = rootCur + (base * u - (mfa.r - mfa.l) / sc);
          var a1 = mfa.l + base * u * sc, newAdd = addCur + (afa.l - a1) / sc, F = (afa.l - aw.l) / sc;
          if (F < 0 && F > -1) F = 0;               // party bars: fill area starts at the add-on's edge (float noise)
          if (!(u > 0 && newRoot > 0 && newAdd > F && F >= 0 && F < newAdd / 2)) { if (fails++ < 8) alog("layout out of range: u " + u + " root " + newRoot + " add " + newAdd + " F " + F); return; }
          var k = newRoot / rootW;
          put(root, "get_sizeDelta", "set_sizeDelta", "w", rootW, newRoot);
          put(aself, "get_sizeDelta", "set_sizeDelta", "w", addW, newAdd);
          // the add-on's skill-effect layer is never resized: keep it off screen (it crept over the extras at ATB 10)
          try {
            var sep = add.field("_skillEffectParent").value;
            if (!sep.isNull()) { var sv = sep.method("get_anchoredPosition").invoke(); if (sv.field("y").value > -9000) { sv.field("y").value = -10000; sep.method("set_anchoredPosition").invoke(sv); } }
          } catch (e) { if (fails++ < 8) alog("skill layer hide failed: " + e); }
          function move(arr, kk, origin, wide) {
            for (var j = 0; j < arr.length; j++) {
              var t = arr.get(j), x = baseline(t, "get_anchoredPosition", "x"), o = origin === null ? (parentIs(t, root) ? 0 : rootX) : origin;
              put(t, "get_anchoredPosition", "set_anchoredPosition", "x", x, o + (x - o) * kk);
              if (wide) { var w0 = baseline(t, "get_sizeDelta", "w"); put(t, "get_sizeDelta", "set_sizeDelta", "w", w0, w0 * kk); }
            }
          }
          move(fr, k, null, false);
          move(m.field("_maxCostLoopEffects").value, k, null, true);
          move(m.field("_maxCostEffects").value, k, null, true);
          // the segment-filled flash (_costUpAnimator) is placed from these tables when it plays (10-04)
          function scaleArr(owner, f, kk, from) {
            var o = orig(owner, f).a, a = owner.field(f).value;
            for (var q = 0; q < o.length && q < a.length; q++) a.set(q, q < from ? o[q] : o[q] * kk);
          }
          function scaleNum(owner, f, kk) { owner.field(f).value = orig(owner, f).n * kk; }
          var r = u / ((addW - L - T) / extra);
          scaleArr(m, "_gaugeOneUnitPosX", k, 0); m.field("_gaugeOneUnitWidth").value = 0;
          scaleArr(add, "_gaugeOneUnitEffectPosX", r, 1); add.field("_gaugeOneUnitWidth").value = 0;
          for (var j = 0; j < afr.length; j++) {           // add-on lines: centre of line j at L + (j+1) units
            var t = afr.get(j), w = getx(t, "get_sizeDelta"), pv = getx(t, "get_pivot");
            put(t, "get_anchoredPosition", "set_anchoredPosition", "x", baseline(t, "get_anchoredPosition", "x"), F + (j + 1) * u - w * (0.5 - pv));
          }
          if (logs < 12) { var m2 = wx(m.field("_atbGaugeSlider").value.method("get_fillRect").invoke().method("get_parent").invoke()), a2 = wx(afaT);
            alog("  fill areas: base ends " + m2.r.toFixed(2) + ", extra starts " + a2.l.toFixed(2) + " (was " + mfa.r.toFixed(2) + " / " + afa.l.toFixed(2) + "), unit " + u.toFixed(1) + ", F " + F.toFixed(1)); }
          if (logs < 12) { var ue = add.field("_gaugeOneUnitEffectPosX").value; alog("  flash tables: main unit " + m.field("_gaugeOneUnitWidth").value.toFixed(1) + " pos1 " + m.field("_gaugeOneUnitPosX").value.get(1).toFixed(1) + "; add unit " + add.field("_gaugeOneUnitWidth").value.toFixed(1) + " pos " + ue.get(0).toFixed(1) + "/" + ue.get(1).toFixed(1) + " (k " + k.toFixed(3) + ", r " + r.toFixed(3) + ")"); }
          if (logs++ < 12) alog(nm(self) + ": base " + base + " + extra " + extra + " (lead " + L.toFixed(1) + ", tail " + T.toFixed(1) + "), segments " + (rootW / base).toFixed(1) + " / " + ((addW - L - T) / extra).toFixed(1) + " -> " + u.toFixed(1) + " px");
        }
        // AdjustSizeAndPosition runs when the bar is built and when max ATB changes; Setup too, in case a build path
        // sizes the bar without it (fix() is idempotent, so both firing is fine)
        // no cap (11-18): 10 was the most the game gave on 10-04 (cap 3 on top of the base 7); sub-weapons now give up to
        // 14, and the cap cut those off at 10. Same as the iOS port. The cap code stays, inert, should a limit be wanted again.
        var CAP = Infinity, realMax = {}, capLogs = 0;
        var Add = I.domain.assembly("Assembly-CSharp").image.class("Command.Battle.AddAtbGaugePresenter");
        Interceptor.attach(Add.method("Refresh", 1).virtualAddress, {
          onEnter: function (args) {
            if (!enabled()) return;
            var n = args[1].toInt32(); realMax[args[0].toString()] = n;
            if (n > CAP) { args[1] = ptr(CAP); if (capLogs++ < 6) alog("cap: add-on gauge " + n + " -> " + CAP); }
          }
        });
        Interceptor.attach(Add.method("PlayChargeCost", 6).virtualAddress, {
          onEnter: function (args) {
            if (!enabled() || args[3].toInt32() <= CAP) return;
            for (var q = 1; q <= 3; q++) if (args[q].toInt32() > CAP) args[q] = ptr(CAP);
          }
        });
        // add-on slider value = cost / real addMaxCost; rescale to the 3 shown (fast path: raw pointers + NativeFunctions)
        var SL = I.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.Slider");
        var slGet = new NativeFunction(SL.method("get_value").virtualAddress, "float", ["pointer", "pointer"]);
        var slSet = new NativeFunction(SL.method("set_value", 1).virtualAddress, "void", ["pointer", "float", "pointer"]);
        function rescale(addP) {
          if (addP.isNull()) return;
          var rm = realMax[addP.toString()]; if (!(rm > CAP)) return;
          var sl = addP.add(O_ASL).readPointer(); if (sl.isNull()) return;        // AddAtbGaugePresenter._atbGaugeSlider
          slSet(sl, Math.min(1, slGet(sl, NULL) * rm / CAP), NULL);
        }
        Interceptor.attach(Add.method("UpdateSlider", 2).virtualAddress, {
          onEnter: function (args) { this.p = args[0]; },
          onLeave: function () {
            if (!enabled()) return;
            try { rescale(this.p); } catch (e) { if (fails++ < 8) alog("slider rescale failed: " + e); }
          }
        });
        // AtbGaugePresenter.<>c__DisplayClass0_0.<Setup>b__0 sets the add-on slider inline (PC RVA 0x1387330; by name here)
        var dc = null, b0 = null, O_THIS = 0x18;
        Main.nestedClasses.forEach(function (c) { if (b0) return; var mm = c.methods.filter(function (x) { return x.name === "<Setup>b__0"; })[0]; if (mm && c.tryField("<>4__this")) { dc = c; b0 = mm; } });
        if (dc) O_THIS = dc.field("<>4__this").offset;
        alog(b0 ? "add-on slider lambda " + dc.name + "." + b0.name + " at il2cpp+0x" + b0.virtualAddress.sub(I.module.base).toString(16) + ", this at 0x" + O_THIS.toString(16) : "add-on slider lambda not found: not watched");
        if (b0) Interceptor.attach(b0.virtualAddress, {
          onEnter: function (args) { this.d = args[0]; },
          onLeave: function () {
            if (!enabled()) return;
            try {
              var pres = this.d.add(O_THIS).readPointer(); if (pres.isNull()) return;   // __4__this
              rescale(pres.add(O_ADD).readPointer());                                // _addAtbGaugePresenter
            } catch (e) { if (fails++ < 8) alog("slider rescale (b__0) failed: " + e); }
          }
        });
        // 11-04 (stall on character switch, as all-buff-icons 1.6.151): a bar sized or set up several times in one frame was
        // laid out again each time. Now it is marked and laid out once, just before the frame's UI is drawn
        // (Canvas.SendWillRenderCanvases) - same frame, so the game's own sizes are never drawn. A bar destroyed in between
        // is skipped (op_Implicit: still a live Unity object). Without that hook, at once as before.
        var dirty = {}, drawHooked = false, UOb = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object"), liveM = null;
        function flush() {
          var keys = Object.keys(dirty); if (!keys.length) return;
          var d = dirty; dirty = {};
          if (!liveM) liveM = UOb.method("op_Implicit", 1);
          keys.forEach(function (k) {
            try { var o = new I.Object(d[k]); if (!liveM.invoke(o)) return; fix(o); } catch (e) { if (fails++ < 8) alog("fix before drawing failed: " + e); }
          });
        }
        [adj, Main.method("Setup", 1)].forEach(function (mt) {
          Interceptor.attach(mt.virtualAddress, {
            onEnter: function (args) {
              this.p = args[0];
              if (mt === adj && enabled() && args[2].toInt32() > CAP) args[2] = ptr(CAP);
            },
            onLeave: function () {
              if (!enabled()) return;
              if (drawHooked) { dirty[this.p.toString()] = this.p; return; }
              try { fix(new I.Object(this.p)); } catch (e) { if (fails++ < 8) alog("fix after " + mt.name + " failed: " + e); }
            }
          });
        });
        try {
          var swr = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").tryMethod("SendWillRenderCanvases", 0);
          if (swr) {
            Interceptor.attach(swr.virtualAddress, { onEnter: function () { if (enabled()) { try { flush(); } catch (e) { if (fails++ < 8) alog("flush: " + e); } } else dirty = {}; } });
            drawHooked = true; alog("bars laid out once per frame, before drawing");
          } else alog("Canvas.SendWillRenderCanvases not found - bars laid out on every update as before");
        } catch (e) { alog("before drawing: not installed: " + e); }
        alog("ready (on=" + enabled() + ")");
      } catch (e) { alog("NOT installed: " + e); }
    });
  }
  setTimeout(install, 25000);
})();
