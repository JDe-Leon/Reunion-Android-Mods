// ---- port of Reunion PC's ffec-shop-4col.js (Jabro, PC install 11-26, "ready v7"): Shop items per row 3 / 4 / 5
// (Mods > Menus > Menu Behaviour, pips; key "shopcols", 3 = the game's). Android changes only: the log is the one log
// (Reunion-log.txt), the features file is the Android one, the "our server" check is always true (the Android build
// only runs against the Reunion server) and it starts 8 s in, as the other bridge mods. The rest is PC's code as is.
// ---- ffec-shop-4col (11-26): shop pages built from "multiple_product_cell" / "single_product_cell" rows show 3, 4 or 5 items per
// row, picked in the Mods menu (Menus > Menu Behaviour > "Shop items per row", key "shopcols" in ffec-features.json; 3 = the game
// as it is). The file keeps its first name so the launcher and mod lists need no change.
// ShopProductModelFactory.CreateModels(items, shopInfo, prefabKey, productColNum = 3) (RVA 0x1B5C150, build 4.0.0) chunks a
// shop's items into rows of productColNum; every caller passes a literal 3. For those two prefab keys we pass N.
// The row prefabs (ShopMultipleProductCell / ShopSingleProductCell) have exactly 3 columns in their column array; RefreshView and
// SetupEvent loop over that array's length, so each row gets columns cloned from its 3rd up to N, the array is replaced, and the
// N columns are shrunk (0.741 at 4, ~0.59 at 5 on the single row) and re-spaced edge to edge across the old 3-column span.
// - row height: ShopProductList.IInfiniteScroller.GetCellSize returns the old height minus what the shrink saved, from the row
//   prefab's own geometry; the columns keep the prefab's top margin.
// - a clone copies the 3rd column's already-created reward thumbnail and RewardThumbnail (whose cache is not serialized) makes
//   another, so two stacked count texts: copies under _thumbnailParentTransoform that are not the current ThumbnailBase go.
// - taps: a row grown after its SetupEvent (pooled rows, earlier loads) gets the added columns' Index set and its events rewired
//   once (old LiteDisposable disposed, new one, SetupEvent again).
// - N follows the value at the shop's last row build (CreateModels), so a change shows when the shop page is reopened; rows that
//   have more columns than that lose the extras (and at 3 get the prefab's own placement back).
// Only while the game points at our server. Logged as [shop-cols].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  var logs = 0;
  function slog(s) { if (logs++ > 400) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [shop-cols] " + s + "\n"); f.close(); } catch (e) {} }
  var want = 3, readAt = 0;
  function wanted() {
    var t = Date.now(); if (t - readAt < 1000) return want; readAt = t;
    try { var n = Number(JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).shopcols); want = (n === 4 || n === 5) ? n : 3; } catch (e) { }
    return want;
  }
  function ourServer() { return true; }   // Android: always the Reunion server
  var BUILT = 3, KEYS = ["multiple_product_cell", "single_product_cell"];   // BUILT: columns per row at the last row build
  BUILT = ourServer() ? wanted() : 3;   // a reload while a shop is open: its rows were built with the current value
  var I = globalThis.Il2Cpp;
  if (!I) { slog("NOT installed: no Il2Cpp bridge"); return; }
  setTimeout(function () { I.perform(function () {
    try {
      var ACS = I.domain.assembly("Assembly-CSharp").image, CORE = I.domain.assembly("UnityEngine.CoreModule").image;
      var UI = I.domain.assembly("UnityEngine.UI").image;
      function find(name) { var k = ACS.classes.filter(function (c) { return c.name === name; })[0]; if (!k) throw new Error("no class " + name); return k; }
      var FAC = find("ShopProductModelFactory"), LIST = find("ShopProductList"), RTH = find("RewardThumbnail");
      var KINDS = [
        { key: "multiple_product_cell", cell: find("ShopMultipleProductCell"), col: find("ShopMultipleProductCellColumn"), field: "_shopMultipleProductCellColumns" },
        { key: "single_product_cell", cell: find("ShopSingleProductCell"), col: find("ShopSingleProductCellColumn"), field: "_shopSingleProductCellColumns" }
      ];
      var UOBJ = CORE.class("UnityEngine.Object"), RT = CORE.class("UnityEngine.RectTransform"), LG_ = UI.class("UnityEngine.UI.LayoutGroup");
      var GOBJ = CORE.class("UnityEngine.GameObject");
      var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
      var DESTROY = UOBJ.methods.filter(function (m) { return m.name === "Destroy" && m.parameterCount === 1; })[0];
      var GCIC = GOBJ.methods.filter(function (m) { return m.name === "GetComponentsInChildren" && m.isGeneric && m.parameterCount === 1 && m.parameters[0].type.name === "System.Boolean"; })[0];
      function comp(go, k) { return go.method("GetComponent", 1).inflate(k).invoke(); }
      function goOf(c) { return c.method("get_gameObject").invoke(); }
      function rtOf(c) { return comp(goOf(c), RT); }
      function vec(o, g) { return o.method(g).invoke(); }

      // 1) rows of N
      var cm = FAC.methods.filter(function (m) { return m.name === "CreateModels" && m.parameterCount === 4; })[0];
      var o = cm.isStatic ? 0 : 1, hits = 0, diag = 0;
      Interceptor.attach(cm.virtualAddress, {
        onEnter: function (a) {
          try {
            if (a[o + 2].isNull()) return;
            var key = new I.String(a[o + 2]).content;
            if (KEYS.indexOf(key) < 0) { if (diag++ < 10) slog("left alone: CreateModels(" + key + ")"); return; }
            if (a[o + 3].toInt32() !== 3) return;
            var n = ourServer() ? wanted() : 3;
            if (n !== BUILT) slog("rows now " + n + " per row (was " + BUILT + ")");
            BUILT = n;
            if (n === 3) return;
            a[o + 3] = ptr(n);
            if (hits++ < 8) slog("CreateModels(" + key + "): 3 -> " + n + " per row");
          } catch (e) { slog("! CreateModels: " + e); }
        }
      });

      // 2) row height. SIZE[cell class name] = { H0, h, w, span, g0, m } from the row prefab: the 3 columns (scale 1, pivots
      // left / centre / right) span the row edge to edge with gap g0; n of them at scale sOf(n) keep that gap. The row loses
      // h*(1-s) of height and the columns keep the prefab's top margin m.
      var SIZE = {}, KEYFIELD = {}, sized = 0;
      function sOf(sz, n) { return Math.min(1, (sz.span - (n - 1) * sz.g0) / (n * sz.w)); }
      function hOf(sz, n) { return sz.H0 - sz.h * (1 - sOf(sz, n)); }
      function sizeFrom(K, cellComp, H0) {
        var arr = cellComp.field(K.field).value;
        if (arr.isNull() || arr.length < 3) return null;
        var rts = [0, 1, 2].map(function (i) { return rtOf(arr.get(i)); });
        var r0 = vec(rts[0], "get_rect"), w = r0.field("m_Width").value, h = r0.field("m_Height").value;
        var xs = [0, 1, 2].map(function (i) { return vec(arr.get(i).method("get_transform").invoke(), "get_localPosition").field("x").value; });
        var pv = rts.map(function (r) { return vec(r, "get_pivot").field("x").value; });
        var span = (xs[2] + (1 - pv[2]) * w) - (xs[0] - pv[0] * w), g0 = (span - 3 * w) / 2;
        var piy = vec(rts[0], "get_pivot").field("y").value, any = vec(rts[0], "get_anchorMin").field("y").value, ay0 = vec(rts[0], "get_anchoredPosition").field("y").value;
        var m = -((any - 1) * H0 + ay0 + (1 - piy) * h);
        var sz = { H0: H0, h: h, w: w, span: span, g0: g0, m: m };
        var s4 = sOf(sz, 4), s5 = sOf(sz, 5);
        sz.info = "w " + w.toFixed(0) + " h " + h.toFixed(0) + " span " + span.toFixed(0) + " gap " + g0.toFixed(1) + " top margin " + m.toFixed(1) + " height " + H0.toFixed(0) + " -> " + hOf(sz, 4).toFixed(1) + " at 4 (scale " + s4.toFixed(3) + "), " + hOf(sz, 5).toFixed(1) + " at 5 (scale " + s5.toFixed(3) + ")";
        if (!(s4 < 1 && s5 > 0.3 && m >= 0 && m < H0 && hOf(sz, 5) > 0)) { slog("! row geometry out of range, height left alone: " + sz.info); return null; }
        return sz;
      }
      // the prefab key of a row model: the string field holding one of KEYS (field name cached per model class)
      function keyOf(model) {
        var cn = model.class.name, fn = KEYFIELD[cn];
        if (fn === null) return null;
        if (fn) { var v = model.field(fn).value; return v.isNull() ? null : v.content; }
        for (var k = model.class; k; k = k.parent) {
          var fs = k.fields;
          for (var i = 0; i < fs.length; i++) {
            if (fs[i].isStatic || fs[i].type.name !== "System.String") continue;
            var sv = model.field(fs[i].name).value;
            if (!sv.isNull() && KEYS.indexOf(sv.content) >= 0) { KEYFIELD[cn] = fs[i].name; slog("row model " + cn + ": prefab key in " + fs[i].name); return sv.content; }
          }
        }
        return null;   // not cached as "none": a model of this class may hold a key on a later call
      }
      // the row prefab inside ShopProductList's prefab setting for a key (a field holding the cell component or its GameObject)
      function prefabCell(list, key) {
        var st = list.method("GetShopProductCellPrefabSetting").invoke(I.string(key));
        if (!st || (st.isNull && st.isNull())) return null;
        var klass = st.class || st.type.class, seenF = [];
        for (var k = klass; k; k = k.parent) {
          var fs = k.fields;
          for (var i = 0; i < fs.length; i++) {
            if (fs[i].isStatic) continue;
            var v = st.field(fs[i].name).value;
            seenF.push(fs[i].name + ":" + fs[i].type.name.split(".").pop());
            if (!(v instanceof I.Object) || v.isNull()) continue;
            var obj = new I.Object(v.handle), cn = obj.class.name;
            for (var j = 0; j < KINDS.length; j++) {
              if (cn === KINDS[j].cell.name) return { K: KINDS[j], c: obj };
              if (cn === "GameObject") { var c = comp(obj, KINDS[j].cell); if (!c.isNull()) return { K: KINDS[j], c: c }; }
            }
          }
        }
        slog("! no row prefab in " + klass.name + " (" + seenF.join(", ") + ")");
        return null;
      }
      var gcs = LIST.methods.filter(function (m) { return /IInfiniteScroller\.GetCellSize$/.test(m.name); })[0];
      var gcsOrig = new NativeFunction(gcs.virtualAddress, "float", ["pointer", "pointer", "int", "pointer"]);
      var TRIED = {};
      Interceptor.replace(gcs.virtualAddress, new NativeCallback(function (self, sc, idx, mi) {
        var v = gcsOrig(self, sc, idx, mi);   // calls through to the original from inside the replacement
        try {
          if (BUILT === 3 || self.isNull()) return v;
          var list = new I.Object(self), models = list.field("_cellModels").value;
          if (models.isNull()) return v;
          var model = models.method("get_Item").invoke(idx);
          if (model.isNull()) return v;
          var key = keyOf(model);
          if (!key) return v;
          var K = KINDS.filter(function (x) { return x.key === key; })[0], sz = SIZE[K.cell.name];
          if (!sz && !TRIED[key]) {
            TRIED[key] = true;
            var pc = prefabCell(list, key);
            if (pc) { sz = sizeFrom(pc.K, pc.c, v); if (sz) { SIZE[pc.K.cell.name] = sz; K = pc.K; slog(K.cell.name + " (" + key + ") row size from prefab: " + sz.info); } }
          }
          if (!sz || Math.abs(v - sz.H0) > 0.5) return v;
          var h1 = hOf(sz, BUILT);
          if (sized++ < 6) slog("GetCellSize(" + idx + ", " + key + "): " + v.toFixed(1) + " -> " + h1.toFixed(1) + " (" + BUILT + " per row)");
          return h1;
        } catch (e) { slog("! GetCellSize: " + e); }
        return v;
      }, "float", ["pointer", "pointer", "int", "pointer"]));

      // 3) an added column's thumbnail: keep only each RewardThumbnail's current ThumbnailBase under its thumbnail parent
      var dedupes = 0;
      function dedupe(col) {
        var rths = GCIC.inflate(RTH).bind(goOf(col)).invoke(true), killed = 0;
        for (var i = 0; i < rths.length; i++) {
          var rt = rths.get(i), par = rt.field("_thumbnailParentTransoform").value;
          if (par.isNull()) continue;
          var keep = rt.field("<ThumbnailBase>k__BackingField").value, kt = keep.isNull() ? null : keep.method("get_transform").invoke();
          var n = par.method("get_childCount").invoke(), kids = [], hasKeep = false;
          for (var j = 0; j < n; j++) { var ch = par.method("GetChild").invoke(j); if (kt && ch.handle.equals(kt.handle)) hasKeep = true; else kids.push(ch); }
          if (kt && !hasKeep) { slog("! thumbnail not a direct child of its parent, left alone"); continue; }
          kids.forEach(function (ch) { var g = goOf(ch); g.method("SetActive").invoke(false); DESTROY.invoke(g); killed++; });
        }
        if (killed && dedupes++ < 6) slog("removed " + killed + " copied thumbnail(s) from an added column");
      }

      // 4) columns 4 and 5 on each row
      var grown = 0, LAYOUT = {}, WIRED = {}, FIXED = {}, ORIG = {}, seen = 0;
      function place(ts, L) {
        for (var i = 0; i < ts.length && i < L.xs.length; i++) {
          setV3(ts[i], "get_localPosition", "set_localPosition", L.xs[i], L.y, L.z);
          setV3(ts[i], "get_localScale", "set_localScale", L.sx, L.sy, L.sz);
          if (L.ay) { var r = comp(ts[i].method("get_gameObject").invoke(), RT), ap = vec(r, "get_anchoredPosition"); ap.field("y").value = L.ay[i]; r.method("set_anchoredPosition").invoke(ap); }
        }
      }
      function v3(t, g) { var v = t.method(g).invoke(); return [v.field("x").value, v.field("y").value, v.field("z").value]; }
      function setV3(t, g, s, x, y, z) { var v = t.method(g).invoke(); v.field("x").value = x; v.field("y").value = y; v.field("z").value = z; t.method(s).invoke(v); }
      KINDS.forEach(function (K) {
        var CELL = K.cell, COL = K.col, FIELD = K.field;
        var SETUPEV = CELL.tryMethod("SetupEvent"), DISP = CELL.tryField("_eventDisposable");
        var LITE = DISP ? DISP.type.class : null;
        // the row's column count to BUILT: clones of the 3rd column added, or extras removed
        function fit(cp, why) {
          try {
            var cell = new I.Object(cp), f = cell.field(FIELD), arr = f.value, k = cp.toString();
            if (arr.isNull() || arr.length < 3 || arr.length === BUILT) return;
            var cols = [], ts;
            for (var i = 0; i < arr.length; i++) cols.push(arr.get(i));
            if (arr.length > BUILT) {
              var keep = cols.slice(0, BUILT);
              cols.slice(BUILT).forEach(function (c) { var g = goOf(c); g.method("SetActive").invoke(false); DESTROY.invoke(g); });
              f.value = I.array(COL, keep);
              ts = keep.map(function (c) { return c.method("get_transform").invoke(); });
              if (BUILT === 3) { if (ORIG[k]) place(ts, ORIG[k]); else place(ts, layoutFor(cell, ts, 3)); delete LAYOUT[k]; }
              else { LAYOUT[k] = layoutFor(cell, ts, BUILT); place(ts, LAYOUT[k]); }
              FIXED[k] = BUILT; WIRED[k] = false;
              slog(CELL.name + " row cut to " + BUILT + " columns at " + why);
              return;
            }
            ts = cols.map(function (c) { return c.method("get_transform").invoke(); });
            if (arr.length === 3 && !ORIG[k]) {   // the prefab's own placement, for going back to 3
              var r = ts.map(function (t) { return comp(t.method("get_gameObject").invoke(), RT); }), p0 = v3(ts[0], "get_localPosition"), s0 = v3(ts[0], "get_localScale");
              ORIG[k] = { xs: ts.map(function (t) { return v3(t, "get_localPosition")[0]; }), y: p0[1], z: p0[2], sx: s0[0], sy: s0[1], sz: s0[2], ay: r.map(function (x) { return vec(x, "get_anchoredPosition").field("y").value; }) };
            }
            var parent = ts[2].method("get_parent").invoke();
            var lg = comp(parent.method("get_gameObject").invoke(), LG_);
            if (!lg.isNull()) lg.method("set_enabled").invoke(false);
            while (cols.length < BUILT) {
              var go = INST.invoke(goOf(cols[2]), parent);
              var c = comp(go, COL);
              if (c.isNull()) { slog("! clone has no column component"); return; }
              dedupe(c);
              cols.push(c); ts.push(c.method("get_transform").invoke());
            }
            var L = layoutFor(cell, ts, BUILT);
            LAYOUT[k] = L; WIRED[k] = false; FIXED[k] = BUILT;
            place(ts, L);
            f.value = I.array(COL, cols);
            if (grown++ < 8) slog(CELL.name + " row grown to " + BUILT + " columns at " + why + " (" + L.info + ")");
          } catch (e) { slog("! fit (" + why + "): " + e + (e.stack ? " " + e.stack.split("\n")[1] : "")); }
        }
        // x: edge layout from the live row rect (also fixes rows moved by an earlier load). y: the prefab's top margin, in
        // anchored terms against the row height the scroller now gives (SIZE), so it holds whatever the anchors are.
        function layoutFor(cell, ts, n) {
          var cr = vec(rtOf(cell), "get_rect");
          var left = cr.field("m_XMin").value, span = cr.field("m_Width").value;
          var rts = ts.map(function (t) { return comp(t.method("get_gameObject").invoke(), RT); });
          var pv = rts.map(function (r) { return vec(r, "get_pivot").field("x").value; });
          var w = vec(rts[0], "get_rect").field("m_Width").value;
          var y = v3(ts[0], "get_localPosition");
          var g0 = (span - 3 * w) / 2, s = Math.min(1, (span - (n - 1) * g0) / (n * w)), nw = w * s;
          var L = { xs: [], y: y[1], z: y[2], sx: s, sy: s, sz: 1, ay: null };
          for (var i = 0; i < n; i++) L.xs.push(left + i * (nw + g0) + pv[i] * nw);
          var sz = SIZE[CELL.name];
          if (sz) { var H = n === 3 ? sz.H0 : hOf(sz, n); L.ay = rts.map(function (r) { return -sz.m - (1 - vec(r, "get_pivot").field("y").value) * sz.h * s - (vec(r, "get_anchorMin").field("y").value - 1) * H; }); }
          L.info = n + " per row, row " + left.toFixed(0) + "+" + span.toFixed(0) + ", gap " + g0.toFixed(1) + ", scale " + s.toFixed(3) + ", xs " + L.xs.map(function (x) { return x.toFixed(0); }).join(" ") + (L.ay ? ", ys " + L.ay.map(function (x) { return x.toFixed(1); }).join(" ") : ", height not known yet");
          return L;
        }
        // events for every column, for a row changed after its own SetupEvent: dispose the old subscriptions, fresh holder, again
        function rewire(cp, arr) {
          if (!SETUPEV || !LITE) { slog("! " + CELL.name + ": no SetupEvent/_eventDisposable, added columns not tappable"); WIRED[cp.toString()] = true; return; }
          var cell = new I.Object(cp), old = cell.field("_eventDisposable").value;
          var i3 = arr.get(2).method("get_Index").invoke();
          for (var i = 3; i < arr.length; i++) arr.get(i).method("set_Index").invoke(i3 + i - 2);
          if (!old.isNull()) old.method("Dispose").invoke();
          cell.field("_eventDisposable").value = LITE.new();
          cell.method("SetupEvent").invoke();
          WIRED[cp.toString()] = true;   // our own call does not trip the SetupEvent hook (Frida skips calls made from a hook)
          if (seen < 12) slog(CELL.name + " events rewired for " + arr.length + " columns (3rd Index " + i3 + ")");
        }
        // the game's own SetupEvent loops over whatever array the row has then
        if (SETUPEV) Interceptor.attach(SETUPEV.virtualAddress, { onEnter: function (a) { WIRED[a[0].toString()] = true; } });
        Interceptor.attach(CELL.method("SetupInternal").virtualAddress, {
          onEnter: function (a) { this.c = a[0]; fit(a[0], "setup"); },
          onLeave: function () {
            try { var k = this.c.toString(), arr = new I.Object(this.c).field(FIELD).value; if (!arr.isNull() && arr.length === BUILT && WIRED[k] === false) rewire(this.c, arr); }
            catch (e) { slog("! after setup: " + e); }
          }
        });
        // fit pooled rows before they draw, put the columns back after every redraw, fix rows from an earlier load
        Interceptor.attach(CELL.method("RefreshView").virtualAddress, {
          onEnter: function (a) { this.c = a[0]; fit(a[0], "redraw"); },
          onLeave: function () {
            try {
              var k = this.c.toString(), L = LAYOUT[k];
              var cell = new I.Object(this.c), arr = cell.field(FIELD).value;
              if (arr.isNull() || arr.length !== BUILT) return;
              if (BUILT === 3) { if (WIRED[k] === false) rewire(this.c, arr); return; }
              var ts = [];
              for (var i = 0; i < BUILT; i++) ts.push(arr.get(i).method("get_transform").invoke());
              // always from the live rect: a row grown at setup was measured before layout (the prefab's 968, not 958)
              var L2 = layoutFor(cell, ts, BUILT);
              if (!L || L2.info !== L.info) { if (seen < 12) slog(CELL.name + " row re-laid: " + L2.info); }
              L = LAYOUT[k] = L2;
              for (var j = FIXED[k] || 3; j < BUILT; j++) dedupe(arr.get(j));
              FIXED[k] = BUILT;
              place(ts, L);
              if (WIRED[k] !== true) rewire(this.c, arr);
              seen++;
            } catch (e) { slog("! RefreshView: " + e); }
          }
        });
      });
      slog("ready v7 (3-5 per row from \"shopcols\") (wanted " + wanted() + ", our server " + ourServer() + ")");
    } catch (e) { slog("NOT installed: " + e + (e.stack ? " " + e.stack.split("\n")[1] : "")); }
  }); }, 8000);
})();
