// ---- port:gc_skip.js (port_ios.py from ff7ec-ios-build/diag/ffec-gcskip-logic.js @eae503c)
// (port_ios.py) the iOS mods' hook wrapper is Frida's Interceptor itself here; their send() lines go to the log
if (!globalThis.HOOK) globalThis.HOOK = Interceptor;
if (!globalThis.__portSend) globalThis.__portSend = function (s) { try { var f = new File('/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt', 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} };
if (!globalThis.__portReady) (function () { var t0 = Date.now(); globalThis.__portReady = function () {
  if (Date.now() - t0 < 20000) return false;
  try { return !Il2Cpp.exports.getCorlib().isNull(); } catch (e) { return false; } }; })();
if (!globalThis.__portIl2Cpp) globalThis.__portIl2Cpp = function () { var o = Object.create(Il2Cpp);
  o.perform = function (block, flag) { return Il2Cpp.perform(block, flag || 'main'); }; return o; };
/* gcskip - iOS port of Reunion's PC mod ffec-fast-scene-changes.js (Jabro, 09-28 / 10-04), through ffec-bridge.js.
 * Skip the game's extra GC.Collect() when Unity's own Resources.UnloadUnusedAssets ran < 2 s earlier (that unload already
 * does a full collection). PC trace: every scene change does unload -> GC.Collect 0.65-0.9 s later, blocking 94-254 ms;
 * any other GC.Collect still runs. Off with "gcskip": false in Documents/ffec/ffec-features.json (or the live switch).
 * Changed from the PC file only where iOS differs: paths/logging, the live switch, HOOK.replace (Interceptor.replaceFast
 * isn't wrapped by the prelude's hook guard); the original GC.Collect is called through a NativeFunction on its address,
 * which Frida routes to the original code from inside the replacement. The bridge logic is the PC file's, unchanged. */
(function gcskip() {
  if (!globalThis.Il2Cpp || !__portReady()) { setTimeout(gcskip, 1000); return; }
  function getenv(n) { try { var g = new NativeFunction(Module.findGlobalExportByName('getenv'), 'pointer', ['pointer']); var h = g(Memory.allocUtf8String(n)); return h.isNull() ? null : h.readUtf8String(); } catch (e) { return null; } }
  var FF = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-features.json';
  function glog(s) { try { __portSend('[fast-scene-changes] ' + s); } catch (e) {} }
  var on = true, readAt = 0;
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, '')); on = j.gcskip !== false; } catch (e) { on = true; }
    return on;
  }
  var prevOnFlag = globalThis.ffecOnFlag;
  globalThis.ffecOnFlag = function (k, v) { if (prevOnFlag) try { prevOnFlag(k, v); } catch (e) {} if (k === 'gcskip') { on = v !== false; readAt = Date.now(); } };

  __portIl2Cpp().perform(function () {
    try {
      var core = Il2Cpp.domain.assembly('UnityEngine.CoreModule').image;
      var unload = core.class('UnityEngine.Resources').method('UnloadUnusedAssets');
      var lastUnload = 0;
      HOOK.attach(unload.virtualAddress, { onEnter: function () { lastUnload = Date.now(); } });
      var collect = Il2Cpp.domain.assembly('mscorlib').image.class('System.GC').methods.find(function (m) { return m.name === 'Collect' && m.parameterCount === 0; });
      if (!collect || collect.virtualAddress.isNull()) throw new Error('GC.Collect() not found');
      var orig = new NativeFunction(collect.virtualAddress, 'void', ['pointer']), skipped = 0;
      var repl = new NativeCallback(function (mi) {
        var last = Math.max(lastUnload, globalThis.__ffecUnloadAsked || 0), dt = Date.now() - last;
        if (last && dt < 2000 && enabled()) { skipped++; glog('skipped GC.Collect ' + dt + ' ms after UnloadUnusedAssets (#' + skipped + ')'); return; }
        orig(mi);
      }, 'void', ['pointer']);
      globalThis.__ffecGcskipKeep = repl;
      HOOK.replace(collect.virtualAddress, repl);
      glog('ready (on=' + enabled() + ', GC.Collect at UF+0x' + collect.relativeVirtualAddress.toString(16) + ')');
    } catch (e) { glog('NOT installed: ' + e); }
  });
})();
