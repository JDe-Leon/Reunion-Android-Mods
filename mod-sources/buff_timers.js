// ---- ffec-buff-timers (Reawakened-P, 10-20): a countdown on each buff/debuff/status icon for its last 9 seconds.
// The game's icon is Command.Battle.StatusEffectIcon: _restTime (float s; 9999 for effects that don't run out) is what
// its Update() counts down, and it blinks below _animationRestTime (5 s). The icons have no text of their own, so each
// gets a copy of a TextMeshPro text the battle UI already has (its font and outline), named "ffec-timer", centred on
// it, in its own CanvasGroup that ignores the icon's blink. The digits are floor(_restTime): 9 at 9.x s ... 0 in the
// last second; nothing at 10 s and more.
// The icons are collected where the game lays out an icon row (CharacterStatusEffectIconPresenter.UpdateIconsActive /
// Setup: its _activeIconInfos), for the party and the enemies alike; every 200 ms each one's digit is refreshed, and
// only written when it changes. ON unless "bufftimers": false in ffec-features.json (read every second).
(function () {
  // Android (11-03): the phone's ffec folder; the Mods tab's "Buff/Debuff Timers" switch (a key that isn't there means
  // on, as for every switch there). Display only, so it follows the switch at once - no return to the title screen.
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function ilog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [buff-timers] " + s + "\n"); f.close(); } catch (e) {} }
  var on = false, readAt = 0;
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).bufftimers !== false; } catch (e) { on = true; }
    return on;
  }
  var SHOW_BELOW = 10, TICK_MS = 200, NAME = "ffec-timer";
  // 10-20 (tester): light yellow digits on everything (green on buffs was harder to read); the stroke tells buffs
  // from debuffs / ailments (ActiveIconInfo.positive)
  var BUFF_RGB = [1, 1, 0.55], DEBUFF_RGB = [1, 1, 0.55];
  // 10-20 (tester): a dark blue / dark red stroke as the icons' stack arrows have, the digit at the icon's left edge
  // (TextAlignmentOptions.Left = 513), as large as before. TMP's outline eats into the face at this size (0.3 left
  // only the stroke), so the stroke is thinner and the face dilated, which puts the stroke outside the coloured digit.
  var BUFF_STROKE = [10, 45, 125], DEBUFF_STROKE = [125, 15, 25], STROKE_WIDTH = 0.15, FACE_DILATE = 0.25;
  var DIGIT_FONT = 20, DIGIT_NUDGE = [1, -2];
  // 10-20 (tester): at the icon's left edge, a little outside it. The alignment setting showed no effect (the digit
  // stayed centred), so the text's own box is placed instead: a narrow column on the icon's left edge (anchors
  // x 0..0, y 0..1), DIGIT_BOX wide, its centre DIGIT_X in from the edge - the digit centres in it.
  var DIGIT_BOX = 12, DIGIT_X = 3;
  var I = globalThis.Il2Cpp;
  if (!I) { ilog("NOT installed: no Il2Cpp bridge"); return; }
  // Android (11-03): started 25 s in, as the Mods tab is - a third perform waiting from load stalled every mod's start
  setTimeout(function () { I.perform(function () {
    try {
      var img = I.domain.assembly("Assembly-CSharp").image;
      var core = I.domain.assembly("UnityEngine.CoreModule").image;
      var P = img.class("Command.Battle.CharacterStatusEffectIconPresenter");
      var UOb = core.class("UnityEngine.Object");
      function findClass(name, first) {   // in the assemblies named first, else in any loaded one
        var found = null;
        first.some(function (a) { try { found = I.domain.assembly(a).image.tryClass(name); } catch (e) { found = null; } return !!found; });
        if (!found) I.domain.assemblies.some(function (a) { try { found = a.image.tryClass(name); } catch (e) { found = null; } return !!found; });
        return found;
      }
      var TMP = findClass("TMPro.TMP_Text", ["Unity.TextMeshPro"]);
      if (!TMP) throw new Error("no TMPro.TMP_Text class");
      var CG = findClass("UnityEngine.CanvasGroup", ["UnityEngine.UIModule"]);   // optional: else the digits blink with the icon
      if (!CG) ilog("no CanvasGroup class: the digits blink with the icon");
      var instantiate = UOb.method("Instantiate").overload("UnityEngine.Object", "UnityEngine.Transform");
      var icons = {};                 // icon handle -> {icon, text (TMP_Text), shown}
      // Android (11-03, tester: a crash after a fight, on the way Home): every object kept from one frame to the next is
      // held by a GC handle. Held only as raw pointers, a finished fight's icons were collected and their memory used for
      // other objects - the "still there?" test then passed on whatever lived there now, and the call after it threw.
      function hold(o) { return o && !o.isNull() ? o.ref(false) : null; }
      function drop(h) { if (h) try { h.free(); } catch (e) {} }
      function dropEntry(e) { drop(e.hIcon); drop(e.hText); drop(e.hGroup); drop(e.hRow); e.hIcon = e.hText = e.hGroup = e.hRow = null; e.row = null; }
      var sourceH = null;
      var source = null, logs = 0, fails = 0;
      var UOLI = new NativeFunction(UOb.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
      function alive(o) { return !!o && !o.isNull() && !!UOLI(o.handle, NULL); }
      var REST_OFF = img.class("Command.Battle.StatusEffectIcon").field("_restTime").offset;
      function nm(t) { try { return t.method("get_gameObject").invoke().method("get_name").invoke().content || ""; } catch (e) { return ""; } }
      function v2set(t, getter, setter, x, y) { var v = t.method(getter).invoke(); v.field("x").value = x; v.field("y").value = y; t.method(setter).invoke(v); }

      // a TextMeshPro text from the battle UI to copy: the first one under the presenter's own panel (names, HP...)
      function findSource(p) {
        if (alive(source)) return source;
        for (var t = p.method("get_transform").invoke(), d = 0; d < 6 && !t.isNull(); d++, t = t.method("get_parent").invoke()) {
          var found = t.method("GetComponentInChildren", 2).invoke(TMP.type.object, true);
          if (!found.isNull() && nm(found.method("get_transform").invoke()) !== NAME) {
            drop(sourceH); sourceH = hold(found); source = found;
            ilog("text to copy: " + nm(found.method("get_transform").invoke()) + " (" + found.class.name + ") under " + nm(t));
            return source;
          }
        }
        return null;
      }

      function makeText(icon) {
        var src = source, it = icon.method("get_transform").invoke();
        var go = instantiate.invoke(src.method("get_gameObject").invoke(), it);
        go.method("set_name").invoke(I.string(NAME));
        var tr = go.method("get_transform").invoke();
        var text = go.method("GetComponent", 1).invoke(TMP.type.object);
        v2set(tr, "get_anchorMin", "set_anchorMin", 0, 0);       // a column on the icon's left edge
        v2set(tr, "get_anchorMax", "set_anchorMax", 0, 1);
        v2set(tr, "get_pivot", "set_pivot", 0.5, 0.5);
        v2set(tr, "get_sizeDelta", "set_sizeDelta", DIGIT_BOX, 0);
        v2set(tr, "get_anchoredPosition", "set_anchoredPosition", DIGIT_X, DIGIT_NUDGE[1]);
        var s = tr.method("get_localScale").invoke(); s.field("x").value = 1; s.field("y").value = 1; s.field("z").value = 1; tr.method("set_localScale").invoke(s);
        try { text.method("set_enableAutoSizing").invoke(false); } catch (e) {}
        try { text.method("set_fontSize").invoke(DIGIT_FONT); } catch (e) {}
        try { text.method("set_enableWordWrapping").invoke(false); } catch (e) {}
        try { text.method("set_alignment").invoke(514); } catch (e) { if (fails++ < 4) ilog("alignment: " + e); }   // Center (in its column)
        try { text.method("set_raycastTarget").invoke(false); } catch (e) {}
        // Android (11-03, stall samples: on a character switch the game re-parents every icon, and each graphic under a
        // mask then re-registers its clipping and stencil - for a TextMeshPro text that means working out its corners):
        // the digit takes no part in masking
        try { text.method("set_maskable").invoke(false); } catch (e) { if (fails++ < 4) ilog("maskable: " + e); }
        if (CG) try {                                            // its own group: the icon's blink doesn't fade it
          var g = go.method("GetComponent", 1).invoke(CG.type.object);
          if (g.isNull()) g = go.method("AddComponent", 1).invoke(CG.type.object);
          g.method("set_ignoreParentGroups").invoke(true); g.method("set_alpha").invoke(1);
          g.method("set_blocksRaycasts").invoke(false); g.method("set_interactable").invoke(false);
        } catch (e) { if (fails++ < 4) ilog("canvas group: " + e); }
        text.method("set_text").invoke(I.string(""));
        go.method("SetActive", 1).invoke(true);
        return { text: text, group: (CG && g && !g.isNull()) ? g : null };
      }

      // Android (11-03): two stroke materials (buff / debuff) shared by every digit, made once from the copied text's
      // material, instead of a material instance per digit (each its own draw call and its own rebuild on a switch)
      var MATS = {}, MATH = {}, sharedOk = true;
      function sharedMat(positive) {
        var k = positive ? "b" : "d";
        if (MATS[k] && alive(MATS[k])) return MATS[k];
        var srcMat = source.method("get_fontSharedMaterial").invoke();
        var m = UOb.method("Instantiate").overload("UnityEngine.Object").invoke(srcMat);
        var st = positive ? BUFF_STROKE : DEBUFF_STROKE, getC = m.method("GetColor").overload("System.String");
        var oc = getC.invoke(I.string("_OutlineColor"));
        oc.field("r").value = st[0] / 255; oc.field("g").value = st[1] / 255; oc.field("b").value = st[2] / 255; oc.field("a").value = 1;
        m.method("SetColor").overload("System.String", "UnityEngine.Color").invoke(I.string("_OutlineColor"), oc);
        var setF = m.method("SetFloat").overload("System.String", "System.Single");
        setF.invoke(I.string("_OutlineWidth"), STROKE_WIDTH); setF.invoke(I.string("_FaceDilate"), FACE_DILATE);
        drop(MATH[k]); MATH[k] = hold(m); MATS[k] = m;
        ilog("shared " + (positive ? "buff" : "debuff") + " digit material made");
        return m;
      }
      function setColour(text, positive) {
        var c = text.method("get_color").invoke(), rgb = positive ? BUFF_RGB : DEBUFF_RGB;
        c.field("r").value = rgb[0]; c.field("g").value = rgb[1]; c.field("b").value = rgb[2]; c.field("a").value = 1;
        text.method("set_color").invoke(c);
        if (sharedOk) try { text.method("set_fontSharedMaterial").invoke(sharedMat(positive)); return; }
        catch (e) { sharedOk = false; ilog("shared material: " + e + " - a material per digit instead"); }
        try {                                                    // the stroke (its own material instance per text)
          var o = text.method("get_outlineColor").invoke(), st = positive ? BUFF_STROKE : DEBUFF_STROKE;
          o.field("r").value = st[0]; o.field("g").value = st[1]; o.field("b").value = st[2]; o.field("a").value = 255;
          text.method("set_outlineColor").invoke(o);
          text.method("set_outlineWidth").invoke(STROKE_WIDTH);
          var mat = text.method("get_fontMaterial").invoke();     // this text's own material instance
          mat.method("SetFloat").overload("System.String", "System.Single").invoke(I.string("_FaceDilate"), FACE_DILATE);
        } catch (e) { if (fails++ < 4) ilog("stroke: " + e); }
      }

      // 10-20 (tester): the digits ignore the icon's own CanvasGroup (its blink), so they also ignored the groups above
      // it that the game fades out to hide the battle UI (limit breaks, summons, cutscenes) and stayed on screen. So
      // each row's visibility is worked out from the CanvasGroups above its icons - their alphas multiplied, up to the
      // first that ignores its parents - and every digit in that row gets it as its own group's alpha.
      var rowGroups = {};             // row (icon parent) handle -> [CanvasGroup...] above it
      function groupsAbove(t) {
        var k = t.handle.toString(), have = rowGroups[k];
        if (have && have.every(alive)) return have;
        var out = [];
        for (var d = 0, x = t; d < 24 && !x.isNull(); d++, x = x.method("get_parent").invoke()) {
          var g = x.method("GetComponent", 1).invoke(CG.type.object);
          if (!g.isNull()) { out.push(g); if (g.method("get_ignoreParentGroups").invoke()) break; }
        }
        if (have) have.hs.forEach(drop);
        out.hs = out.map(hold);
        rowGroups[k] = out;
        return out;
      }
      // Android (11-03, tester: switching characters lagged while digits showed; crashes after fights): each tick did
      // several name lookups and calls into the game per icon on the game's main thread. Now the time left is read from
      // the icon's memory (_restTime at its field offset), "still there?" is one native call, and the game is only
      // called when a digit changes; a row's visibility is worked out at most every VIS_MS.
      var VIS_MS = 500, visAt = {}, visVal = {};
      function visibility(e) {
        if (!CG) return 1;
        if (!e.row) { var r = e.icon.method("get_transform").invoke().method("get_parent").invoke(); if (r.isNull()) return 1; e.row = r; e.hRow = hold(r); }
        if (!alive(e.row)) return 1;
        var k = e.row.handle.toString(), t = Date.now();
        if (!(k in visAt) || t - visAt[k] > VIS_MS) { visAt[k] = t; visVal[k] = groupsAbove(e.row).reduce(function (a, g) { return a * g.method("get_alpha").invoke(); }, 1); }
        return visVal[k];
      }

      // Android (11-03, tester: switching characters still lagged with the countdown on): every icon row the game lays
      // out again (each character switch re-lays them all) was read through several name lookups and calls per icon.
      // Now the row's List<ActiveIconInfo> is read from memory: _items / _size, each entry's statusIcon and positive
      // at their field offsets (found once). If that layout can't be worked out, the old way is used.
      var LIST_OFF = P.field("_activeIconInfos").offset, TL = null, slow = false;
      function trackLayout(list) {
        var lc = list.class, fi = lc.field("_items"), el = fi.type.class.elementClass, vt = el.isValueType, hdr = vt ? 0x10 : 0;
        var pf = el.tryField("positive");
        TL = { items: fi.offset, size: lc.field("_size").offset, vt: vt, stride: vt ? el.valueTypeSize : Process.pointerSize,
               icon: el.field("statusIcon").offset - hdr, pos: pf ? pf.offset - hdr : -1 };
        ilog("icon list read from memory (" + (vt ? "struct entries of " + TL.stride + " bytes" : "object entries") + ")");
      }
      // Android (11-03, tester: stray countdowns not on any buff, seen when retiring): the game keeps its icons in a pool
      // and never destroys them, so an icon taken off a row still held its last time left and its digit. Now an icon only
      // shows a digit while it is in the latest icon list its row's presenter laid out, and that presenter still exists.
      var pgen = {}, pres = {};
      function entry(ip, pos, pk, g) {
        var k = ip.toString(), e = icons[k];
        if (!e) { var icon = new I.Object(ip); e = icons[k] = { icon: icon, hIcon: hold(icon), text: null, group: null, row: null, hRow: null, shown: -2, alpha: -1, colour: null }; }
        if (pos !== undefined) e.positive = pos;
        e.pk = pk; e.gen = g;
      }
      function track(p) {
        var pk = p.handle.toString(), g = (pgen[pk] || 0) + 1; pgen[pk] = g;
        if (!pres[pk]) pres[pk] = { o: p, h: hold(p) };
        var lp = p.handle.add(LIST_OFF).readPointer(); if (lp.isNull()) return;
        if (!TL && !slow) try { trackLayout(new I.Object(lp)); } catch (e) { slow = true; ilog("icon list: the slow way (" + e + ")"); }
        if (slow) return trackSlow(new I.Object(lp), pk, g);
        var arr = lp.add(TL.items).readPointer(), n = lp.add(TL.size).readS32(); if (arr.isNull()) return;
        for (var i = 0; i < n; i++) {
          var at = arr.add(0x20 + i * TL.stride), base = TL.vt ? at : at.readPointer(); if (base.isNull()) continue;
          var ip = base.add(TL.icon).readPointer(); if (ip.isNull()) continue;
          entry(ip, TL.pos >= 0 ? base.add(TL.pos).readU8() !== 0 : undefined, pk, g);
        }
      }
      function trackSlow(list, pk, g) {
        for (var i = 0, n = list.method("get_Count").invoke(); i < n; i++) {
          var info = list.method("get_Item", 1).invoke(i), icon = info.field("statusIcon").value;
          if (icon.isNull()) continue;
          var pos; try { pos = !!info.field("positive").value; } catch (e) {}
          entry(icon.handle, pos, pk, g);
        }
      }

      // called by the limit break skip mod the moment a limit break starts: every digit hidden at once
      globalThis.__ffecTimersHide = function () {
        Object.keys(icons).forEach(function (k) { var e = icons[k]; try { if (e.group && e.alpha !== 0 && alive(e.group)) { e.group.method("set_alpha").invoke(0); e.alpha = 0; } } catch (x) {} });
        visAt = {};
      };
      function tick() {
        if (!enabled()) {                                        // off: hide what was shown
          Object.keys(icons).forEach(function (k) { var e = icons[k]; if (e.text && e.shown !== -1 && alive(e.text)) { e.text.method("set_text").invoke(I.string("")); if (e.act !== false) { e.text.method("get_gameObject").invoke().method("SetActive", 1).invoke(false); e.act = false; } e.shown = -1; } });
          return;
        }
        var pa = {};
        function presOk(pk) {
          if (!(pk in pa)) {
            var r = pres[pk]; pa[pk] = !!r && alive(r.o);
            if (r && !pa[pk]) { drop(r.h); delete pres[pk]; }
          }
          return pa[pk];
        }
        Object.keys(icons).forEach(function (k) {
          var e = icons[k];
          try {
            if (!alive(e.icon)) { dropEntry(e); delete icons[k]; return; }
            var listed = !!e.pk && pgen[e.pk] === e.gen && presOk(e.pk);
            if (!listed && !e.text) return;                      // off every row and never showed a digit: nothing to do
            var rest = e.icon.handle.add(REST_OFF).readFloat();
            var digit = (listed && rest > 0 && rest < SHOW_BELOW) ? Math.floor(rest) : -1;
            if (digit >= 0 && (!e.text || !alive(e.text))) {
              if (!alive(source)) return;
              var made = makeText(e.icon);
              drop(e.hText); drop(e.hGroup);
              e.text = made.text; e.group = made.group; e.hText = hold(e.text); e.hGroup = hold(e.group); e.shown = -2; e.alpha = -1; e.colour = null;
              if (logs++ < 3) ilog("timer added to an icon (" + rest.toFixed(1) + " s left)");
            }
            if (!e.text) return;
            if (digit >= 0 && e.colour !== e.positive) { setColour(e.text, e.positive); e.colour = e.positive; }
            if (digit !== e.shown) {
              if (!alive(e.text)) { drop(e.hText); e.text = null; return; }
              // Android (11-03): a digit not showing is switched off, not just emptied - the game never destroys its icons,
              // so every icon that once counted down kept a live text the game worked through on each character switch
              var want = digit >= 0;
              if (want) e.text.method("set_text").invoke(I.string(String(digit)));
              if (e.act !== want) { e.text.method("get_gameObject").invoke().method("SetActive", 1).invoke(want); e.act = want; }
              e.shown = digit;
            }
            if (digit >= 0 && e.group && alive(e.group)) {
              // 11-04 (tester: a stray "8" over Aerith's limit break): the battle UI is always hidden during a limit break,
              // and the half-second visibility cache let a digit linger there (3 s of animation at a 6x skip)
              var a = globalThis.__ffecLB ? 0 : visibility(e);
              if (Math.abs(a - e.alpha) > 0.01) { e.group.method("set_alpha").invoke(a); e.alpha = a; }
            }
          } catch (err) { if (fails++ < 8) ilog("tick: " + err); dropEntry(e); delete icons[k]; }
        });
      }

      var pendingRows = {}, nMarked = 0, nRead = 0, batchLogs = 0;
      function readPending() {
        var ks = Object.keys(pendingRows); if (!ks.length) return;
        var rows = pendingRows; pendingRows = {};
        ks.forEach(function (k) {
          var r = rows[k];
          try { if (alive(r.o)) { findSource(r.o); track(r.o); nRead++; } } catch (e) { if (fails++ < 8) ilog("track (batched): " + e); }
          drop(r.h);
        });
        if (nMarked >= 20 && batchLogs++ < 10) ilog("[batch] " + nMarked + " row updates read as " + nRead);
        if (nMarked >= 20) { nMarked = 0; nRead = 0; }
      }
      [["UpdateIconsActive", 0], ["Setup", 1]].forEach(function (d) {
        Interceptor.attach(P.method(d[0], d[1]).virtualAddress, {
          onEnter: function (args) { this.p = args[0]; },
          onLeave: function () {
            if (!enabled()) return;
            // 11-04 (as Reunion 1.6.152): the game updates a row many times in one frame on a character switch, and each
            // update re-read the whole row. Now the row is only marked (held, so it stays a valid object) and read once at
            // the next tick - when its digits are drawn anyway.
            var k = this.p.toString();
            if (!pendingRows[k]) { try { var o = new I.Object(this.p); pendingRows[k] = { o: o, h: hold(o) }; nMarked++; } catch (e) { if (fails++ < 8) ilog("mark after " + d[0] + ": " + e); } }
            else nMarked++;
          }
        });
      });
      var offShown = true;
      setInterval(function () {
        var n = 0; for (var k in icons) { n++; break; }
        for (var pk2 in pendingRows) { n++; break; }
        var en = enabled(); if (!n || (!en && offShown)) return; offShown = !en;
        I.perform(function () {
          try { readPending(); } catch (e) { if (fails++ < 8) ilog("rows: " + e); }
          try { tick(); } catch (e) { if (fails++ < 8) ilog("tick: " + e); }
        }, "main"); }, TICK_MS);
      ilog("ready (on=" + enabled() + ")");
    } catch (e) { ilog("NOT installed: " + e); }
  }); }, 25000);
})();
