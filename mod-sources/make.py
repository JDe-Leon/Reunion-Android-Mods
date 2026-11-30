# Builds ffec-mods.js for the Android gadget: the frida-il2cpp-bridge out of Reunion's ffec-core.js bundle,
# then Ed's ffec-all-buff-icons.js with the PC-only bits swapped for Android ones.
import sys, re
core, mod, out, fastdl = sys.argv[1:5]
lines = open(core, encoding='utf-8').read().split('\n')
start = next(i for i, l in enumerate(lines) if l.startswith('var __create'))
end = next(i for i, l in enumerate(lines) if l.startswith('// msrc/lib/initonce.js'))
bridge = '\n'.join(lines[start:end])
# Emulators (MuMu: x86_64 running the arm64 game through a translator) load libil2cpp.so with the translator's own
# linker, so Frida's module list never shows it, though hooks and calls into it work. There the module is made from
# /proc/self/maps and the ELF's dynamic symbols (ilModule), and polled for, since no module observer ever fires.
IL_MODULE = r'''
// the bridge's warnings, errors and start-up lines also go to ffec-gadget.log (a gadget's console goes nowhere)
function bootLog(s) { try { var f = new File("/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-gadget.log", "a"); f.write(s + "\n"); f.close(); } catch (e) {} }
(function () {
  ["warn", "error"].forEach(function (k) { var o = console[k]; console[k] = function () { bootLog("[ffec] " + k + ": " + Array.prototype.join.call(arguments, " ")); o.apply(console, arguments); }; });
  bootLog("[ffec] script start, il2cpp " + (Process.findModuleByName("libil2cpp.so") ? "in the module list" : "not in the module list"));
})();
function ilModule() {
  if (ilModule.found) return ilModule.found;   // the translator maps the file again later, which would hide the image from the scan below
  var lines; try { lines = File.readAllText("/proc/self/maps").split("\n").filter(function (l) { return /\/libil2cpp\.so$/.test(l); }); } catch (e) { return null; }
  // the translator also maps the whole file once as plain data; the loaded image is the last mapping at offset 0
  var first = -1; lines.forEach(function (l, i) { if (l.split(/\s+/)[2] === "00000000") first = i; });
  if (first < 0) return null;
  lines = lines.slice(first);
  // not loaded yet (only that data copy, or the image without its data segment): wait
  if (!lines.some(function (l) { return / rw-p /.test(l); })) return null;
  var r = lines.map(function (l) { var a = l.split(" ")[0].split("-"); return [ptr("0x" + a[0]), ptr("0x" + a[1])]; });
  var base = r[0][0], end = r[r.length - 1][1], path = lines[0].substring(lines[0].indexOf("/"));
  if (base.readU32() !== 0x464c457f) return null;
  var ex = null;
  function exports() {
    if (ex) return ex; var out = {};
    var phoff = base.add(0x20).readU64().toNumber(), phnum = base.add(0x38).readU16(), dyn = null, symtab = null, strtab = null;
    for (var i = 0; i < phnum; i++) { var ph = base.add(phoff + i * 56); if (ph.readU32() === 2) dyn = base.add(ph.add(0x10).readU64().toNumber()); }
    for (var d = dyn; ; d = d.add(16)) { var tag = d.readU64().toNumber(); if (tag === 0) break; if (tag === 6) symtab = base.add(d.add(8).readU64().toNumber()); else if (tag === 5) strtab = base.add(d.add(8).readU64().toNumber()); }
    for (var s = symtab; s.compare(strtab) < 0; s = s.add(24)) { var v = s.add(8).readU64().toNumber(); if (v && (s.add(4).readU8() & 0xf) === 2) out[strtab.add(s.readU32()).readCString()] = base.add(v); }
    return (ex = out);
  }
  return ilModule.found = { name: "libil2cpp.so", path: path, base: base, size: end.sub(base).toUInt32(),
    findExportByName: function (n) { return exports()[n] || null; },
    getExportByName: function (n) { var p = exports()[n] || Module.findGlobalExportByName(n); if (!p) throw new Error("no export " + n); return p; },
    enumerateExports: function () { var e = exports(); return Object.keys(e).map(function (n) { return { type: "function", name: n, address: e[n] }; }); },
    enumerateSections: function () { return []; },
    enumerateRanges: function (prot) { return Process.enumerateRanges(prot).filter(function (x) { return x.base.compare(base) >= 0 && x.base.compare(end) < 0; }); } };
}
'''
FRAME = r'''
// ---- ffec-frame (11-30): ONE native listener on Canvas.SendWillRenderCanvases (runs every frame on UnityMain), shared
// by every mod that does work there. Seven mods used to attach their own, four of them 30 s in (draw-outfit x3,
// stamp-sheet), adding listeners to a function the game was inside at that moment. Rhenais's libffecmods SIGSEGVs
// (11-28..30: UnityMain in Frida's listener loop, reading a freed listener list whose memory now held /proc/self/maps
// text) all came within ~1 s of that 30 s burst. Now only the first caller adds a native hook; later ones join a JS list.
var ffecFrame = (function () {
  var lists = {};
  return function (addr, cb) {
    var k = addr.toString(), l = lists[k];
    if (!l) {
      l = lists[k] = [];
      Interceptor.attach(addr, { onEnter: function () { for (var i = 0; i < l.length; i++) try { l[i].call(this); } catch (e) {} } });
    }
    l.push(cb.onEnter);
  };
})();
'''
DIAG = r'''
setTimeout(function () {
  var s = []; try { var mm = Il2Cpp.module; s.push("module " + mm.name + " @" + mm.base); } catch (e) { s.push("module: " + e.message); }
  try { s.push("corlib " + Il2Cpp.exports.getCorlib()); } catch (e) { s.push("corlib: " + e.message); }
  try { s.push("unity " + Il2Cpp.unityVersion); } catch (e) { s.push("unity: " + e.message); }
  bootLog("[ffec] 20 s in: " + s.join(", "));
}, 20000);
'''
def bsub(old, new):
    global bridge
    assert bridge.count(old) == 1, old
    bridge = bridge.replace(old, new)
bsub('''        return Process.findModuleByName(moduleName) ?? Process.findModuleByName(fallback ?? moduleName) ??''',
     '''        return Process.findModuleByName(moduleName) ?? Process.findModuleByName(fallback ?? moduleName) ?? (moduleName == "libil2cpp.so" ? ilModule() : null) ??''')
bsub('''          const moduleObserver = Process.attachModuleObserver({''',
     '''          const poll = setInterval(() => { const m = tryModule(); if (m) { clearInterval(poll); clearInterval(timeout); try { moduleObserver.detach(); } catch (e) {} resolve(m); } }, 250);
          const moduleObserver = Process.attachModuleObserver({''')
# 11-03 (phone): a process Android started in the background (a Google job) loaded il2cpp 3.5 min later, when the game
# was opened, and no mod ever started - where the wait stands is logged now, to see which step never finished
bsub('''        Reflect.defineProperty(Il2Cpp3, "module", { value: module });''',
     '''        Reflect.defineProperty(Il2Cpp3, "module", { value: module });
        if (!globalThis.__ffecModLogged) { globalThis.__ffecModLogged = 1; try { bootLog("[ffec] il2cpp module found @" + module.base + " (" + module.path + "), corlib " + Il2Cpp3.exports.getCorlib()); } catch (e) { bootLog("[ffec] il2cpp module found, corlib: " + e); } }''')
bsub('''              if (module2.name == moduleName || fallbackModuleName && module2.name == fallbackModuleName) {
                clearTimeout(timeout);''', '''              if (module2.name == moduleName || fallbackModuleName && module2.name == fallbackModuleName) {
                clearInterval(timeout); clearInterval(poll);''')
bsub('''          const timeout = setTimeout(() => {
            warn(`after 10 seconds, IL2CPP module '${moduleName}' has not been loaded yet, is the app running?`);
          }, 1e4);''', '''          const t0 = Date.now(), timeout = setInterval(() => {
            if (!globalThis.__ffecWaitLog || Date.now() - globalThis.__ffecWaitLog > 25000) { globalThis.__ffecWaitLog = Date.now(); bootLog("[ffec] still waiting for il2cpp (" + Math.round((Date.now() - t0) / 1000) + " s)"); }
          }, 3e4);''')
bsub('''        } catch (error) {
          Script.nextTick((_) => {''', '''        } catch (error) {
          bootLog("[ffec] perform failed: " + (error && error.stack || error));
          Script.nextTick((_) => {''')
# found by polling, il2cpp may already be mid-initialize (its onEnter missed): keep checking for corlib, not once
bsub('''            const timeout = setTimeout(() => {
              if (!Il2Cpp3.exports.getCorlib().isNull()) {
                warn(`resuming execution despite IL2CPP initialization not being captured in time, please open an issue as this is suboptimal`);
                interceptor.detach();
                resolve(false);
              }
            }, 1e3);''', '''            const timeout = setInterval(() => {
              if (!Il2Cpp3.exports.getCorlib().isNull()) {
                clearInterval(timeout);
                bootLog("[ffec] il2cpp was already initializing; going on now it is ready");
                interceptor.detach();
                resolve(false);
              }
            }, 250);''')
bsub('''              onEnter() {
                clearTimeout(timeout);
              },''', '''              onEnter() {
                clearInterval(timeout);
              },''')
# Main-thread jobs (11-03, tester: crackling, lag, then a crash in the gadget itself after 10-20 min of play): the
# bridge's mainThread.schedule made a new SendOrPostCallback delegate - a NativeCallback plus a bindWeak entry, never
# freed - for every job, and the label timer schedules ~3 a second. Now one delegate, made once and pinned, runs a queue.
bsub("""          return new Promise((resolve) => {
            const delegate = Il2Cpp3.delegate(Il2Cpp3.corlib.class("System.Threading.SendOrPostCallback"), () => {
              const result = block();
              setImmediate(() => resolve(result));
            });
            Script.bindWeak(globalThis, () => {
              delegate.field("method_ptr").value = delegate.field("invoke_impl").value = Il2Cpp3.exports.domainGet;
            });
            Post.invoke(delegate, NULL);
          });""", """          const Q = globalThis.__ffecMainQ || (globalThis.__ffecMainQ = { jobs: [], posted: false, dlg: null, post: null, pin: null });
          if (!Q.dlg) {
            Q.dlg = Il2Cpp3.delegate(Il2Cpp3.corlib.class("System.Threading.SendOrPostCallback"), () => {
              Q.posted = false;
              const jobs = Q.jobs.splice(0);
              for (const j of jobs) { try { const r = j.block(); setImmediate(() => j.resolve(r)); } catch (e) { setImmediate(() => j.reject(e)); } }
            });
            Q.pin = Q.dlg.ref(true);
            Q.post = Post;
            Script.bindWeak(globalThis, () => { Q.dlg.field("method_ptr").value = Q.dlg.field("invoke_impl").value = Il2Cpp3.exports.domainGet; });
          }
          return new Promise((resolve, reject) => {
            Q.jobs.push({ block: block, resolve: resolve, reject: reject });
            if (!Q.posted) { Q.posted = true; Q.post.invoke(Q.dlg, NULL); }
          });""")
m = open(mod, encoding='utf-8').read()
def sub(old, new, count=1):
    global m
    assert m.count(old) >= 1, old
    m = m.replace(old, new) if count == 0 else m.replace(old, new, count)
sub('var GD = (function () { try { var p = Process.mainModule.path; return p.substring(0, p.lastIndexOf("\\\\")); } catch (e) { return "."; } })();',
    'var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";')
m = m.replace('GD + "\\', 'GD + "/')
sub('function ilog(s) { try {', 'function ilog(s) { console.log("[all-buff-icons] " + s); try {')
# phones: on unless "iconrows": false (no launcher there); no file = on with the defaults
sub('on = j.iconrows === true;', 'on = j.iconrows !== false;')
sub('} catch (e) { on = false; }', '} catch (e) { on = true; }')
sub('''  var PATCHES = [
    [0x138BAC0, [0x40], [0xC3]],                                                    // page timer lambda: ret
    [0x1381692, [0x44, 0x8D, 0x24, 0x40, 0x45, 0x03, 0xE4, 0x8D, 0x04, 0x40, 0x8D, 0x04, 0x45, 0x05, 0x00, 0x00, 0x00],
                [0x45, 0x31, 0xE4, 0xB8, 0xFF, 0xFF, 0xFF, 0x7F, 0x90, 0x90, 0x90, 0x90, 0x90, 0x90, 0x90, 0x90, 0x90]]  // window 0..max
  ];''', '''  // Android arm64 libil2cpp.so (game 4.0.0 / Play 4.0.10): UpdateIconsActive at 0x806CEF4 keeps icons
  // first = displayIndex*6 (w25) .. last = first+5 (w26); the page timer lambda is at 0x8071084.
  var PATCHES = [
    [0x8071084, [0xF4, 0x0F, 0x1E, 0xF8], [0xC0, 0x03, 0x5F, 0xD6]],                // page timer lambda: ret
    [0x806CFE0, [0x19, 0x79, 0x1F, 0x53], [0xF9, 0x03, 0x1F, 0x2A]],                // first: mov w25, wzr
    [0x806CFE8, [0x3A, 0x17, 0x00, 0x11], [0xFA, 0x7B, 0x00, 0x32]]                 // last: orr w26, wzr, #0x7fffffff
  ];''')
m = m.replace('"/\f', '"/f')
# a reloaded script (on_change) finds its own patched bytes: take them as "on" instead of refusing
sub('var b = new Uint8Array(at[i].readByteArray(p[1].length)); for (var k = 0; k < b.length; k++) if (b[k] !== p[1][k]) return false; return true; });',
    'var b = new Uint8Array(at[i].readByteArray(p[1].length)); return [p[1], p[2]].some(function (w) { for (var k = 0; k < b.length; k++) if (b[k] !== w[k]) return false; return true; }); });')
sub('        var patched = false;', '''        var patched = PATCHES.every(function (p, i) { var b = new Uint8Array(at[i].readByteArray(p[2].length)); for (var k = 0; k < b.length; k++) if (b[k] !== p[2][k]) return false; return true; });
        rpc.exports.dispose = function () { if (patched) PATCHES.forEach(function (p, i) { Memory.patchCode(at[i], p[1].length, function (code) { code.writeByteArray(p[1]); }); }); };''')
sub('Process.getModuleByName("GameAssembly.dll")', 'I.module')
sub('''        var at = PATCHES.map(''', '''        ilog("starting (libil2cpp at " + ga.base + ")");
        var at = PATCHES.map(''')
sub('the 4.0.0 bytes this was written for', 'the Android 4.0.0 arm64 bytes this was written for')
# a check that the addresses are the methods we think: UpdateIconsActive's own address from the bridge
sub('        var moved = {};', '''        try { var uia = P.method("UpdateIconsActive", 0).virtualAddress.sub(ga.base); ilog("UpdateIconsActive at " + uia + (uia.equals(ptr(0x806CEF4)) ? " (as expected)" : " - NOT the expected 0x806cef4"));
              P.methods.concat([].concat.apply([], P.nestedClasses.map(function (c) { return c.methods; }))).forEach(function (mm) { if (/Setup/.test(mm.name) && !mm.virtualAddress.isNull()) ilog("  " + mm.class.name + "." + mm.name + " at " + mm.virtualAddress.sub(ga.base)); });
        } catch (e) { ilog("address check: " + e); }
        var moved = {};''')
# ---- phone layout (11-03 tester): on phones the main panel (bottom) sits right of the party panels; line it up with
# them (worked out from the layout width, "mainx" nudges it, "mainalign": 0 makes mainx the whole shift) and move all three down ("alldown").
sub('limitdmgscale: [1, 0.5, 3],', 'limitdmgscale: [1, 0.5, 3], mainalign: [1, 0, 1], mainx: [0, -600, 600], alldown: [20, -200, 400],')
sub('        var moved = {};', '        var moved = {}, mainDXU = 0, alignW = null;')
sub('dxy: function () { return [L.targetdx, rise + L.targetup]; } };', 'dxy: function () { return [L.targetdx + mainDXU, rise + L.targetup]; } };')
sub('placeLabel(t, L.targetdx, rise + L.targetup, "main " + f);', 'placeLabel(t, L.targetdx + mainDXU, rise + L.targetup, "main " + f);')
# x and y of a sibling of the main panel, remembered like the rest (keys ox/wx beside orig/wrote)
sub('        function setScale(t, s) {', '''        function shiftXY(t, k, dx, rise) {
          var cur = v2(t, "get_anchoredPosition"), m = moved[k];
          var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1], want = base + rise;
          var bx = (m && m.wx !== undefined && Math.abs(cur[0] - m.wx) < 0.01) ? m.ox : cur[0], wx = bx + dx;
          if (Math.abs(cur[1] - want) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(t, wx, want);
          moved[k] = { orig: base, wrote: want, ox: bx, wx: wx };
          return [base, want];
        }
        function setScale(t, s) {''')
sub('''            var k = t.handle.toString(), cur = v2(t, "get_anchoredPosition"), m = moved[k];
            var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1], want = base + rise;
            if (Math.abs(cur[1] - want) > 0.01) setPos(t, cur[0], want);
            moved[k] = { orig: base, wrote: want };
            if (gaugeLogs++''', '''            var yy = shiftXY(t, t.handle.toString(), mainDXU, rise), base = yy[0], want = yy[1];
            if (gaugeLogs++''')
sub('''            var k = t.handle.toString(), cur = v2(t, "get_anchoredPosition"), m = moved[k];
            var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1], want = base + rise;
            if (Math.abs(cur[1] - want) > 0.01) setPos(t, cur[0], want);
            moved[k] = { orig: base, wrote: want };
            if (chargedLogs++ < 3)''', '''            var yy = shiftXY(t, t.handle.toString(), mainDXU, rise), base = yy[0], want = yy[1];
            if (chargedLogs++ < 3)''')
sub('''            var base = (m && Math.abs(y - m.wrote) < 0.01) ? m.orig : y;
            if (x >= 0) return;                          // the end, at the button: stays
            var want = base + rise;
            if (Math.abs(y - want) > 0.01) { v.field("y").value = want; tw.field(name).value = v; }
            moved[k] = { orig: base, wrote: want };''', '''            var base = (m && Math.abs(y - m.wrote) < 0.01) ? m.orig : y;
            var bx = (m && m.wx !== undefined && Math.abs(x - m.wx) < 0.01) ? m.ox : x;
            if (bx >= 0) return;                         // the end, at the button: stays
            var want = base + rise, wx = bx + mainDXU;
            if (Math.abs(y - want) > 0.01 || Math.abs(x - wx) > 0.01) { v.field("y").value = want; v.field("x").value = wx; tw.field(name).value = v; }
            moved[k] = { orig: base, wrote: want, ox: bx, wx: wx };''')
sub('''            var want = base + Math.max(1, maxRows - 1) * dy0 + L.mainup;
            if (Math.abs(cur[1] - want) > 0.01) setPos(ci, cur[0], want);
            moved[k] = { orig: base, wrote: want, t: ci };''', '''            var want = base + Math.max(1, maxRows - 1) * dy0 + L.mainup - L.alldown;
            var bx = (m && m.wx !== undefined && Math.abs(cur[0] - m.wx) < 0.01) ? m.ox : cur[0];
            // 11-03 (layout probe, phone + MuMu): the party panels hang off the screen's left edge, the main panel off its
            // centre, laid out for a 1334-unit (16:9) wide canvas. A wider screen pushes the main panel right by half the
            // extra width (phone 1586: 126); "mainx" nudges on top (0: the icon columns line up; the main frame is wider than the party frames, so frames never line up exactly).
            if (L.mainalign) {
              var W = ci.method("get_parent").invoke().method("get_parent").invoke().method("get_parent").invoke().method("get_rect").invoke().field("m_Width").value;
              if (alignW !== W) { alignW = W; ilog("main panel lined up for a " + W.toFixed(1) + "-wide layout: x " + ((1334 - W) / 2).toFixed(1) + " + mainx " + L.mainx); }
              mainDXU = (1334 - W) / 2 + L.mainx;
            } else mainDXU = L.mainx;
            var wx = bx + mainDXU;
            if (Math.abs(cur[1] - want) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(ci, wx, want);
            moved[k] = { orig: base, wrote: want, t: ci, ox: bx, wx: wx };''')
# 11-03 (tester; the top panel stays, a score sits above it in some fights; main down 12, as far as the screen's
# bottom allows; the compact main frame below frees 36 more; then tuned by eye to ~10 px clear per gap on the
# phone, the top panel lower than before): a third row of icons covered the "<boss>" targeting label above the panel below; 24 more between
# each pair of panels, all of it upward (the main panel's third row already reaches the bottom on phones).
sub('mainup: [20, -200, 400], party1up: [40, -200, 400], party2up: [60, -200, 400]', 'mainup: [8, -200, 400], party1up: [23, -200, 400], party2up: [27, -200, 400]')
sub('fwant = fbase + (panel.kind === "1" ? L.party1up : panel.kind === "2" ? L.party2up : 0);',
    'fwant = fbase + (panel.kind === "1" ? L.party1up : panel.kind === "2" ? L.party2up : 0) - L.alldown;')
sub('if (Math.abs(cur[1] - m.wrote) > 0.01) { setPos(m.t, cur[0], m.wrote); n++; }',
    'var wx = m.wx !== undefined ? m.wx : cur[0]; if (Math.abs(cur[1] - m.wrote) > 0.01 || Math.abs(cur[0] - wx) > 0.01) { setPos(m.t, wx, m.wrote); n++; }')
# ---- compact main panel (11-03 tester): the main frame (CharacterInfoRoot, 226x136) is taller than the party frames
# (220x100) only for its portrait window (CharacterThumbnail, 80 against 32). "maincompact" takes that many units out
# of the window: the frame's top and the name come down, the gauges, the frame's bottom and the icons stay, so the
# panel above gets the room. Worked out once per frame in its own coordinates (whatever the children's anchors) and
# then re-applied as absolute values, so a re-lay never takes it out twice.
sub('limitdmgscale: [1, 0.5, 3],', 'limitdmgscale: [1, 0.5, 3], maincompact: [36, 0, 70], mainportraitdown: [12, -100, 100],')
sub('        function setScale(t, s) {', """        var compacted = {};
        function ly(t) { return t.method("get_localPosition").invoke().field("y").value; }
        function setSdY(t, h) { var v = t.method("get_sizeDelta").invoke(); v.field("y").value = h; t.method("set_sizeDelta").invoke(v); }
        function setApY(t, y) { var v = t.method("get_anchoredPosition").invoke(); v.field("y").value = y; t.method("set_anchoredPosition").invoke(v); }
        function compactMain(ci) {
          var K = L.maincompact, key = ci.handle.toString(), st = compacted[key], sd = v2(ci, "get_sizeDelta");
          if (!st) {
            if (!K) return 0;
            var h0 = sd[1], kids = [], i, n = ci.method("get_childCount").invoke();
            for (i = 0; i < n; i++) {
              var c = ci.method("GetChild", 1).invoke(i); if (c.class.name !== "RectTransform") continue;
              var amin = v2(c, "get_anchorMin"), amax = v2(c, "get_anchorMax");
              if (Math.abs(amin[1] - amax[1]) > 0.001) continue;          // stretched with the frame: follows by itself
              kids.push({ t: c, name: nm(c), ly0: ly(c), h0: v2(c, "get_sizeDelta")[1], py: v2(c, "get_pivot")[1] });
            }
            setSdY(ci, h0 - K);
            st = compacted[key] = { K: K, h: h0 - K, kids: [] };
            kids.forEach(function (k) {
              var t = k.t, h = k.h0, want;
              if (k.name === "CharacterThumbnail") { h = Math.max(4, k.h0 - K); want = k.ly0 + (1 - k.py) * k.h0 - (1 - k.py) * h; }   // top stays
              else if (k.name === "pfb_ui_battle_player_name") want = k.ly0;                                                          // with the top
              else if (k.name === "pfb_ui_battle_select_button") { h = k.h0 - K; want = k.ly0 + (0.5 - k.py) * k.h0 + K / 2 - (0.5 - k.py) * h; }   // fills the frame
              else want = k.ly0 + K;                                                                                                     // with the bottom
              if (h !== k.h0) setSdY(t, h);
              setApY(t, v2(t, "get_anchoredPosition")[1] + want - ly(t));
              st.kids.push({ t: t, h: h, ap: v2(t, "get_anchoredPosition")[1] });
              if (k.name === "CharacterThumbnail") for (var j = 0, nj = t.method("get_childCount").invoke(); j < nj; j++) {
                var im = t.method("GetChild", 1).invoke(j); if (im.class.name !== "RectTransform") continue;
                var iy = v2(im, "get_anchoredPosition")[1] - L.mainportraitdown; setApY(im, iy);   // the face sat high in the shorter window
                st.kids.push({ t: im, h: v2(im, "get_sizeDelta")[1], ap: iy });
              }
            });
            ilog("main panel compact: frame " + h0.toFixed(0) + " -> " + (h0 - K).toFixed(0) + ", " + kids.map(function (k) { return k.name; }).join(", ") + "; portrait down " + L.mainportraitdown);
            return K;
          }
          if (Math.abs(sd[1] - st.h) > 0.01) setSdY(ci, st.h);
          st.kids.forEach(function (k) {
            if (Math.abs(v2(k.t, "get_sizeDelta")[1] - k.h) > 0.01) setSdY(k.t, k.h);
            if (Math.abs(v2(k.t, "get_anchoredPosition")[1] - k.ap) > 0.01) setApY(k.t, k.ap);
          });
          return st.K;
        }
        function setScale(t, s) {""")
# the frame (pivot at its top) comes down K so its bottom stays; the target label above it comes down too, the gauge
# effects beside the gauges don't
sub('''            if (Math.abs(cur[1] - want) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(ci, wx, want);
            moved[k] = { orig: base, wrote: want, t: ci, ox: bx, wx: wx };
            shiftTargets(ci, want - base);
            liftCharged(ci, want - base);''', '''            var KC = 0; try { KC = compactMain(ci); } catch (e) { if (fails++ < 8) ilog("main panel compact: " + e); }
            if (Math.abs(cur[1] - (want - KC)) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(ci, wx, want - KC);
            moved[k] = { orig: base, wrote: want - KC, t: ci, ox: bx, wx: wx };
            shiftTargets(ci, want - KC - base);
            liftCharged(ci, want - base);''')
# ---- perf probe (11-03, tester: lag, most on character switches): calls, total and longest ms per piece of the mod
# that runs in a fight, logged every 5 s that had any (60 lines at most). Remove once the cost is found.
sub('        var moved = {}, mainDXU = 0, alignW = null;', '''        var PF = {}, pfLines = 0;
        function pf(name, f) { var t0 = Date.now(); try { return f(); } finally { var d = Date.now() - t0, s = PF[name] || (PF[name] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += d; if (d > s.max) s.max = d; } }
        setInterval(function () {
          var ks = Object.keys(PF); if (!ks.length || pfLines >= 60) return; pfLines++;
          ilog("[perf 5s] " + ks.map(function (k) { var s = PF[k]; return k + " " + s.n + "x " + s.ms + "ms (max " + s.max + ")"; }).join(", ")); PF = {};
        }, 5000);
        var moved = {}, mainDXU = 0, alignW = null;''')
sub('              try { fix(new I.Object(this.p)); } catch (e)', '              try { var pp = this.p; pf("fix " + d[0], function () { fix(new I.Object(pp)); }); } catch (e)')
sub('''                    var jk = barJobs[this.b]; if (!jk || !patched) return;''', '''                    var jk = barJobs[this.b]; if (!jk || !patched) { PF["bar hook (not ours)"] = PF["bar hook (not ours)"] || { n: 0, ms: 0, max: 0 }; PF["bar hook (not ours)"].n++; return; }
                    var t0 = Date.now(), mname = m.name; try {''')
sub('''                      var d = j.dxy(); placeLabel(j.t, d[0], d[1], j.where);
                    } catch (e) {}''', '''                      var d = j.dxy(); placeLabel(j.t, d[0], d[1], j.where);
                    } catch (e) {}
                    } finally { var dd = Date.now() - t0, s = PF["bar " + mname] || (PF["bar " + mname] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += dd; if (dd > s.max) s.max = dd; }''')
sub('try { relabel(); } catch (e)', 'try { pf("relabel", relabel); } catch (e)')
sub('try { sizeTotal(); } catch (e)', 'try { pf("limit total", sizeTotal); } catch (e)')
sub('try { var n = reassertPanels();', 'try { var n = pf("lb reassert", reassertPanels);')
sub('var KC = 0; try { KC = compactMain(ci); }', 'var KC = 0; try { KC = pf("compact", function () { return compactMain(ci); }); }')
# ---- fast calls (11-03, perf probe on the phone: a panel re-lay took 7-8 ms, ~100 per 5 s, all in the game's frame;
# the cost was the bridge's per-call method lookup and boxing). RectTransform's position, size, anchors, pivot and
# scale are called directly (one NativeFunction per method, Vector2/Vector3 by value), the rest still go through the
# bridge; object names are cached for 30 s.
sub('        function v2(t, m) { var v = t.method(m).invoke(); return [v.field("x").value, v.field("y").value]; }',
    '''        var NF = {}, RTC = null;
        function nfun(name, ret, args) {
          var f = NF[name]; if (f !== undefined) return f;
          f = null;
          try {
            if (!RTC) RTC = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.RectTransform");
            var mm = null; for (var c = RTC; c && !mm; c = c.parent) mm = c.tryMethod(name, args.length - 2);
            if (mm && !mm.virtualAddress.isNull()) f = new NativeFunction(mm.virtualAddress, ret, args);
          } catch (e) { f = null; }
          return (NF[name] = f);
        }
        var V2 = ["float", "float"], V3 = ["float", "float", "float"];
        function isRT(t) { if (!RTC) nfun("get_anchoredPosition", V2, ["pointer", "pointer"]); return RTC && t.class.handle.equals(RTC.handle); }
        function v2(t, m) {
          var f = isRT(t) ? nfun(m, V2, ["pointer", "pointer"]) : null;
          if (f) return f(t.handle, NULL);
          var v = t.method(m).invoke(); return [v.field("x").value, v.field("y").value];
        }
        function setV2(t, m, x, y) {
          var f = isRT(t) ? nfun(m, "void", ["pointer", V2, "pointer"]) : null;
          if (f) { f(t.handle, [x, y], NULL); return; }
          var v = t.method(m.replace("set_", "get_")).invoke(); v.field("x").value = x; v.field("y").value = y; t.method(m).invoke(v);
        }
        function scaleX(t) {
          var f = isRT(t) ? nfun("get_localScale", V3, ["pointer", "pointer"]) : null;
          return f ? f(t.handle, NULL)[0] : t.method("get_localScale").invoke().field("x").value;
        }''')
sub('        function setPos(t, x, y) { var v = t.method("get_anchoredPosition").invoke(); v.field("x").value = x; v.field("y").value = y; t.method("set_anchoredPosition").invoke(v); }',
    '        function setPos(t, x, y) { setV2(t, "set_anchoredPosition", x, y); }')
sub('        function setScale(t, s) { var v = t.method("get_localScale").invoke();', '''        function setScale(t, s) {
          var g = isRT(t) ? nfun("get_localScale", V3, ["pointer", "pointer"]) : null, st = g ? nfun("set_localScale", "void", ["pointer", V3, "pointer"]) : null;
          if (g && st) { var c = g(t.handle, NULL); if (Math.abs(c[0] - s) < 0.001) return; st(t.handle, [s, s, c[2]], NULL); return; }
          var v = t.method("get_localScale").invoke();''')
sub('        function nm(t) { try { return', '''        var NMC = {}, nmcAt = 0;
        function nm(t) {
          var now = Date.now(); if (now - nmcAt > 30000) { NMC = {}; nmcAt = now; }
          var k = t.handle.toString(), v = NMC[k]; if (v !== undefined) return v;
          return (NMC[k] = nmRaw(t));
        }
        function nmRaw(t) { try { return''')
sub('var sc = t.method("get_localScale").invoke().field("x").value;', 'var sc = scaleX(t);')
# the compact frame's helpers
sub('function setSdY(t, h) { var v = t.method("get_sizeDelta").invoke(); v.field("y").value = h; t.method("set_sizeDelta").invoke(v); }',
    'function setSdY(t, h) { var v = v2(t, "get_sizeDelta"); setV2(t, "set_sizeDelta", v[0], h); }')
sub('function setApY(t, y) { var v = t.method("get_anchoredPosition").invoke(); v.field("y").value = y; t.method("set_anchoredPosition").invoke(v); }',
    'function setApY(t, y) { var v = v2(t, "get_anchoredPosition"); setV2(t, "set_anchoredPosition", v[0], y); }')
# relabel: the alive check's method looked up once
sub('if (!UOL.method("op_Implicit", 1).invoke(j.t))', 'if (!(UOLI || (UOLI = UOL.method("op_Implicit", 1))).invoke(j.t))')
sub('        function relabel() {', '        var UOLI = null;\n        function relabel() {')
# ---- fast calls, round 2 (11-03: a re-lay still took ~4 ms): per-icon transforms and each panel's parent cached
# (pooled objects, 30 s like the names); the labels/effects beside a panel (target labels, gauge effects, party
# labels) re-placed only when its lift changed or 300 ms after the last time - the label timer and the bar hooks catch
# the game's own moves in between; Unity's alive check called directly. Sub-steps timed by the perf probe.
sub('          for (i = 0; i < n; i++) { var icon = list.method("get_Item", 1).invoke(i).field("statusIcon").value; if (!icon.isNull()) rts.push(icon.method("get_transform").invoke()); }',
    '''          var T0 = Date.now(), now0 = T0; if (now0 - trcAt > 30000) { TRC = {}; trcAt = now0; }
          for (i = 0; i < n; i++) {
            var icon = list.method("get_Item", 1).invoke(i).field("statusIcon").value; if (icon.isNull()) continue;
            var ik = icon.handle.toString(), tr = TRC[ik]; if (!tr) tr = TRC[ik] = icon.method("get_transform").invoke();
            rts.push(tr);
          }
          pfAdd("fix: icon list", Date.now() - T0);''')
sub('          var ci = p.method("get_transform").invoke().method("get_parent").invoke(), panel = panelOf(ci);',
    '''          var T1 = Date.now(), pk0 = p.handle.toString(), pc = PCI[pk0];
          if (!pc || now0 - pc.at > 30000) pc = PCI[pk0] = { at: now0, ci: p.method("get_transform").invoke().method("get_parent").invoke() };
          var ci = pc.ci; if (!pc.panel) pc.panel = panelOf(ci);
          var panel = pc.panel;
          pfAdd("fix: panel", Date.now() - T1);''')
sub('''            shiftTargets(ci, want - KC - base);
            liftCharged(ci, want - base);''', '''            if (besideDue("main", want - base)) { pf("fix: main labels", function () { shiftTargets(ci, want - KC - base); }); pf("fix: gauge effects", function () { liftCharged(ci, want - base); }); }''')
sub('            try { partyTargets(t, panel.kind); } catch (e)', '            try { if (besideDue("party" + panel.kind + fk, fwant - fbase)) pf("fix: party labels", function () { partyTargets(t, panel.kind); }); } catch (e)')
sub('        var PF = {}, pfLines = 0;', '''        var PF = {}, pfLines = 0, TRC = {}, trcAt = 0, PCI = {}, BES = {};
        function pfAdd(name, d) { var s = PF[name] || (PF[name] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += d; if (d > s.max) s.max = d; }
        function besideDue(k, rise) { var b = BES[k], now = Date.now(); if (b && Math.abs(b.rise - rise) < 0.01 && now - b.at < 300) return false; BES[k] = { rise: rise, at: now }; return true; }''')
sub('if (!(UOLI || (UOLI = UOL.method("op_Implicit", 1))).invoke(j.t))', 'if (!alive2(j.t))')
sub('        var UOLI = null;\n', '''        var UOLI = null;
        function alive2(o) {
          if (UOLI === null) { UOLI = false; try { var mm = UOL.method("op_Implicit", 1); UOLI = new NativeFunction(mm.virtualAddress, "bool", ["pointer", "pointer"]); } catch (e) {} }
          if (UOLI) return !!UOLI(o.handle, NULL);
          return UOL.method("op_Implicit", 1).invoke(o);
        }
''')
# a presenter's Setup (fight start, character switch) may come with new objects at old addresses: caches start over
sub('              try { var pp = this.p; pf("fix " + d[0], function () { fix(new I.Object(pp)); }); } catch (e)',
    '              if (d[0] === "Setup") { TRC = {}; PCI = {}; NMC = {}; BES = {}; }\n              try { var pp = this.p; pf("fix " + d[0], function () { fix(new I.Object(pp)); }); } catch (e)')
# the label timer (now the largest steady cost, ~2.5 ms a run): every 300 ms instead of 150; the bar hooks still
# re-place a label at once when the game's own label code moves it
sub('ilog("relabel: " + e); } }, "main"); }, 150);', 'ilog("relabel: " + e); } }, "main"); }, 300);')
# perf probe done (11-03, tester: mobile feels as it did before mods): timing off, the wrappers stay as plain calls
sub('        function pf(name, f) { var t0 = Date.now(); try { return f(); } finally { var d = Date.now() - t0, s = PF[name] || (PF[name] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += d; if (d > s.max) s.max = d; } }',
    '        function pf(name, f) { return f(); }')
sub('        function pfAdd(name, d) { var s = PF[name] || (PF[name] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += d; if (d > s.max) s.max = d; }',
    '        function pfAdd(name, d) {}')
sub("""        setInterval(function () {
          var ks = Object.keys(PF); if (!ks.length || pfLines >= 60) return; pfLines++;""", """        if (false) setInterval(function () {
          var ks = Object.keys(PF); if (!ks.length || pfLines >= 60) return; pfLines++;""")
sub('PF["bar hook (not ours)"] = PF["bar hook (not ours)"] || { n: 0, ms: 0, max: 0 }; PF["bar hook (not ours)"].n++; return; }', 'return; }')
sub('} finally { var dd = Date.now() - t0, s = PF["bar " + mname] || (PF["bar " + mname] = { n: 0, ms: 0, max: 0 }); s.n++; s.ms += dd; if (dd > s.max) s.max = dd; }', '} finally {}')
# ---- 11-03 (tester, summon animation): a party-style panel for the main character showed up pushed down (cut off at
# the bottom) with a full-size target label. Each new panel is logged once (kind, names up its parents, position);
# a panel that is neither the main one nor party 1/2 stays where the game puts it until we know what it is.
sub("""          var panel = pc.panel;
""", """          var panel = pc.panel;
          try {
            var pn = (panel.t ? nm(panel.t) : nm(ci)) + "|" + panel.kind;
            if (!seenPanels[pn] && seenCount++ < 20) {
              seenPanels[pn] = true;
              var chain = [], tt = panel.t || ci;
              for (var q = 0; q < 5 && !tt.isNull(); q++) { chain.push(nm(tt)); tt = tt.method("get_parent").invoke(); }
              var pa = v2(panel.t || ci, "get_anchoredPosition");
              ilog("panel seen: kind '" + panel.kind + "' " + chain.join(" < ") + " at (" + pa[0].toFixed(1) + "," + pa[1].toFixed(1) + "), presenter " + nm(p.method("get_transform").invoke()));
            }
          } catch (e) {}
""")
sub("        var PF = {}, pfLines = 0,", "        var seenPanels = {}, seenCount = 0;\n        var PF = {}, pfLines = 0,")
sub("""          } else if (panel.kind) {""", """          } else if (panel.kind === "1" || panel.kind === "2") {""")
# ---- summon / limit-break pop-ups (11-03, tester; ported from Reunion's newer copy of this mod, 10-21 Ed): during a
# summon the column shows Over/PlayerStatusMini's three pop-up panels instead of the panels. Measured in Ed's fights:
# the party pop-ups sit 10 units lower than their panels and their labels 10 higher relative to their box, so the
# pop-ups get +10 and their labels -10; the main character's pop-up (pfb_ui_battle_player_status_mini, party style)
# had no lift at all - with the main panel's lift its top sits 22 above the main panel's, so here it gets the main
# lift - 22 - the compact frame's cut, meant to put its top on the compact main frame's - on the phone that was ~50
# units too low (tester, screenshots 11-03), so +28 instead of -22; its labels get the party ones'.
sub('fwant = fbase + (panel.kind === "1" ? L.party1up : panel.kind === "2" ? L.party2up : 0) - L.alldown;',
    'fwant = fbase + (panel.kind === "1" ? L.party1up : panel.kind === "2" ? L.party2up : 0) - L.alldown + (/_mini_/.test(nm(t)) ? MINI_PARTY_DY : 0);')
sub('          var dx = kind === "1" ? L.target1dx : L.target2dx, dy = kind === "1" ? L.target1up : L.target2up;',
    '''          var popDy = (kind === "m" || /_mini_/.test(nm(panelT))) ? MINI_LABEL_DY : 0;
          var dx = kind === "1" ? L.target1dx : L.target2dx, dy = (kind === "1" ? L.target1up : L.target2up) + popDy;''')
sub('return kind === "1" ? [L.target1dx, L.target1up] : [L.target2dx, L.target2up]; } };',
    'return kind === "1" ? [L.target1dx, L.target1up + popDy] : [L.target2dx, L.target2up + popDy]; } };')
sub('        function partyTargets(panelT, kind) {', '''        var MINI_PARTY_DY = 10, MINI_LABEL_DY = -10, MINI_MAIN_DY = 28, mainJob = null, miniLogs = 0;
        function childPath(root, path) {
          var t = root, parts = path.split("/");
          for (var i = 0; i < parts.length && t; i++) {
            var hit = null;
            for (var c = 0, n = t.method("get_childCount").invoke(); c < n && !hit; c++) { var ch = t.method("GetChild", 1).invoke(c); if (nm(ch) === parts[i]) hit = ch; }
            t = hit;
          }
          return t;
        }
        function liftMini(j) {
          if (!j.mini || !alive2(j.mini)) {
            j.mini = null;
            if (j.miniTried && Date.now() - j.miniTried < 2000) return;   // not there: look again every 2 s
            j.miniTried = Date.now();
            var safe = j.ci;
            for (var d = 0; d < 12 && safe && !safe.isNull() && nm(safe) !== "SafeArea"; d++) safe = safe.method("get_parent").invoke();
            if (!safe || safe.isNull()) return;
            j.mini = childPath(safe, "Over/PlayerStatusMini/pfb_ui_battle_player_status_mini");
            if (!j.mini) { if (miniLogs++ < 1) ilog("main pop-up panel: not found"); return; }
            try { partyTargets(j.mini, "m"); } catch (e) { if (fails++ < 8) ilog("main pop-up target label: " + e); }
          }
          var k = "mini:" + j.mini.handle.toString(), cur = v2(j.mini, "get_anchoredPosition"), m = moved[k];
          var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1], want = base + j.rise + MINI_MAIN_DY - j.kc;
          if (Math.abs(cur[1] - want) > 0.01) setPos(j.mini, cur[0], want);
          moved[k] = { orig: base, wrote: want, t: j.mini };
          if (miniLogs++ < 3) ilog("main pop-up panel: y " + base.toFixed(1) + " -> " + want.toFixed(1));
        }
        function partyTargets(panelT, kind) {''')
sub('''            moved[k] = { orig: base, wrote: want - KC, t: ci, ox: bx, wx: wx };''', '''            moved[k] = { orig: base, wrote: want - KC, t: ci, ox: bx, wx: wx };
            if (!mainJob || !mainJob.ci.handle.equals(ci.handle)) mainJob = { ci: ci, mini: null };
            mainJob.rise = want - base; mainJob.kc = KC;''')
sub('try { pf("relabel", relabel); } catch (e) { if (fails++ < 8) ilog("relabel: " + e); }',
    'try { pf("relabel", relabel); } catch (e) { if (fails++ < 8) ilog("relabel: " + e); } try { if (mainJob) liftMini(mainJob); } catch (e) { if (fails++ < 8) ilog("main pop-up: " + e); }')
# ---- pop-ups, round 2 (11-03, tester screenshot of a summon): the main pop-up ~16 px (13 units) too high, and the
# pop-ups' icon rows sit right under their frames where the panels' have a gap: party pop-ups' icons 7 units lower,
# the main pop-up's 13. The first icon's y where the game put it is remembered like its x, so it never adds up.
# Round 3 (tester): the summon layer is drawn larger (~1.6-1.8 px a unit on the phone, not 1.21) - main pop-up 18,
# party pop-up icons 5, main pop-up icons 2. Round 4: main pop-up frame 1 px and its icons 2 px higher - 18.6 and 1.4.
sub('var MINI_PARTY_DY = 10, MINI_LABEL_DY = -10, MINI_MAIN_DY = 28, mainJob = null', 'var MINI_PARTY_DY = 10, MINI_LABEL_DY = -10, MINI_MAIN_DY = 18.6, MINI_ICON_DY = 5, MINI_MAIN_ICON_DY = 1.4, mainJob = null')
sub('''          var x0 = (pm && Math.abs(p0[0] - pm.wrote) < 0.01) ? pm.orig : p0[0], xs = x0 + ox;
          if (rts.length) moved[pk] = { orig: x0, wrote: xs };
          for (i = 0; i < rts.length; i++) { setScale(rts[i], SCALE); setPos(rts[i], xs + (i % perRow) * dx, p0[1] - Math.floor(i / perRow) * dy); }''',
    '''          if (pc.icondy === undefined) {
            pc.icondy = 0;
            try {
              if (panel.t && /_mini_/.test(nm(panel.t))) pc.icondy = -MINI_ICON_DY;
              else if (!panel.kind) { var g = ci.method("get_parent").invoke(); if (!g.isNull()) g = g.method("get_parent").invoke(); if (!g.isNull() && nm(g) === "pfb_ui_battle_player_status_mini") pc.icondy = -MINI_MAIN_ICON_DY; }
            } catch (e) {}
          }
          var x0 = (pm && Math.abs(p0[0] - pm.wrote) < 0.01) ? pm.orig : p0[0], xs = x0 + ox;
          var y0 = (pm && pm.wy !== undefined && Math.abs(p0[1] - pm.wy) < 0.01) ? pm.oy : p0[1], ys = y0 + pc.icondy;
          if (rts.length) moved[pk] = { orig: x0, wrote: xs, oy: y0, wy: ys };
          for (i = 0; i < rts.length; i++) { setScale(rts[i], SCALE); setPos(rts[i], xs + (i % perRow) * dx, ys - Math.floor(i / perRow) * dy); }''')
# ---- on/off at start-up only (11-03, tester: turning the mod off or on while the game runs - the code patches written
# back - and the next fight load crashed, twice; off from start-up is fine): the switch takes effect next start.
sub('''          var want = enabled();
          if (want === patched) return;''', '''          var want = enabled();
          // 11-03: patching or un-patching later than start-up crashed the next scene every time (also via the "title screen"
          // hook, which fires on every return to Home), so the state read at start-up stays for the whole run
          var tg = globalThis.ffecTitleGen || 0;   // a real title screen (TitleSceneBehaviour.SetupEvent): a new start for this switch
          if (startWant === undefined || tg !== startGen) { if (startWant !== undefined && want !== startWant) ilog("title screen: switch now " + (want ? "on" : "off")); startWant = want; startGen = tg; if (!want && !tg) ilog("off from start-up (the switch takes effect next start)"); }
          want = startWant;
          if (want === patched) return;''')
sub('''        function applyPatches() {''', '''        var startWant, startGen = 0;
        function applyPatches() {''')
import os as _os
exec(open(_os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'labels_fix.txt'), encoding='utf-8').read())
f = open(fastdl, encoding='utf-8').read()
f = re.sub(r'var GD = \(function \(\) \{.*?\}\)\(\);', 'var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";', f, count=1)
f = f.replace('function glog(s) { try {', 'function glog(s) { console.log("[fastdl] " + s); try {')
f = f.replace('// x64: args[0]', '// x64 and arm64: args[0]')
# 11-03 (tester, phone): the game builds new downloaders later too (e.g. 2 while a fight loads), and with 32 there the
# loading wallpaper went missing and fights felt slower. The big asset download is set up at start-up, so only the
# downloaders built in the first WINDOW seconds get 32; later ones keep the game's own count.
f = f.replace('  var WANT = 32;', '  var WANT = 32, WINDOW = 90, T_START = Date.now();')
f = f.replace("if (dl < WANT && enabled()) {", "if (dl < WANT && enabled() && Date.now() - T_START < WINDOW * 1000) {")
f = f.replace('else glog("downloader built: max downloads " + dl + " (left as is)");', 'else glog("downloader built: max downloads " + dl + " (left as is" + (Date.now() - T_START >= WINDOW * 1000 ? ", after start-up" : "") + ")");')
m = m + '\n' + f
# every GD + "\..." path (one or two backslashes, or the "/\" the first pass left) -> GD + "/..."
m = re.sub(r'GD \+ "[\\/\f]+', 'GD + "/', m)
# extra modules (own Il2Cpp.perform each), from this folder
import os
# ---- 11-04: icon rows laid out once per frame (Reunion 1.6.151, Jabro). A character switch updates the same row many
# times in one frame; each update was a full re-lay. Now a row is only marked, and every marked row is laid out once
# just before Unity draws the frame (Canvas.SendWillRenderCanvases) - same frame, so nothing shows at the game's place.
# Without that hook, at once as before.
sub('''        [["UpdateIconsActive", 0], ["Setup", 1]].forEach(function (d) {
          Interceptor.attach(P.method(d[0], d[1]).virtualAddress, {''', '''        var dirtyRows = {}, drawHooked = false, nMark = 0, nFlush = 0, batchLogs = 0;
        globalThis.__ffecIconRowsClear = function () { dirtyRows = {}; };
        function flushRows() {
          var ks = Object.keys(dirtyRows); if (!ks.length) return;
          var rows = dirtyRows; dirtyRows = {};
          ks.forEach(function (k) { try { var pp = rows[k]; pf("fix (batched)", function () { fix(new I.Object(pp)); }); nFlush++; } catch (e) { if (fails++ < 8) ilog("re-lay before drawing failed: " + e); } });
        }
        setInterval(function () { if (nMark >= 20) { if (batchLogs++ < 10) ilog("[batch] " + nMark + " row updates laid out as " + nFlush); nMark = 0; nFlush = 0; } }, 2000);
        try {
          var CVc = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas"), swr = CVc.tryMethod("SendWillRenderCanvases", 0);
          if (swr) {
            ffecFrame(swr.virtualAddress, { onEnter: function () { if (patched && rowsSeen) try { flushRows(); } catch (e) { if (fails++ < 8) ilog("flush: " + e); } } });
            drawHooked = true; ilog("icon rows laid out once per frame (Canvas.SendWillRenderCanvases)");
          } else ilog("Canvas.SendWillRenderCanvases not found: icon rows laid out on every update");
        } catch (e) { ilog("before drawing: not installed: " + e); }
        [["UpdateIconsActive", 0], ["Setup", 1]].forEach(function (d) {
          Interceptor.attach(P.method(d[0], d[1]).virtualAddress, {''')
sub('''              if (d[0] === "Setup") { TRC = {}; PCI = {}; NMC = {}; BES = {}; }
              try { var pp = this.p;''', '''              if (d[0] === "Setup") { TRC = {}; PCI = {}; NMC = {}; BES = {}; }
              nMark++;
              if (drawHooked) { dirtyRows[this.p.toString()] = this.p; return; }
              try { var pp = this.p;''')
sub('''          moved = {}; compacted = {}; NMC = {};
          ilog("battle over: its objects let go");''', '''          moved = {}; compacted = {}; NMC = {};
          if (globalThis.__ffecIconRowsClear) globalThis.__ffecIconRowsClear();
          ilog("battle over: its objects let go");''')

for x in ['buff_timers.js', 'atb_spacing.js', 'lb_skip.js', 'battle_turbo.js', 'draw_outfit.js', 'stamp_sheet.js', 'notices.js', 'party_share.js', 'home_music.js', 'max_damage.js', 'score_dungeon.js', 'story_scenes.js', 'story_extras.js', 'menu_mods.js']: m = m + '\n' + open(os.path.join(os.path.dirname(os.path.abspath(__file__)), x), encoding='utf-8').read()
open(out, 'w', encoding='utf-8', newline='\n').write(IL_MODULE + bridge + '\ninit_dist();\nbootLog("[ffec] bridge loaded");\n' + DIAG + FRAME + m)
print('ok', len(bridge), len(m))
