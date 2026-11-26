// ---- ffec-quietstart (11-26, owner: "try both"): a lighter start.
//  - quietlogs: the game logs its own harmless warnings by the thousand at each start ("Octo/DataManager: Record already
//    exists but state is 'ADD'", 8600+ in 2.6 s, each with a stack trace - building those is Unity logging's costly
//    part). Debug.unityLogger.filterLogType is set to Assert as soon as il2cpp can run code (raw il2cpp API, polled every
//    100 ms from script start - before the bridge is up): warnings and plain logs are dropped before Unity formats them;
//    errors, asserts and exceptions still go through (the one log's logcat section reads errors only anyway).
//  - noads: the ad SDK (IronSource / LevelPlay, ~15 ad-network adapters, a web view, config fetches from the ad servers)
//    started at every login, and login waited for it. There are no ads in this build: CommandIronSourceManager.Initialize
//    is replaced by "initialized" - the SDK never starts. (ads-guard, the older fix for a failed start, stays as is.)
//  - timing: "[timing]" lines - title ready, start tapped, Home - seconds since the script started, for comparing.
// Switches "quietlogs" and "noads" (on unless false) in ffec-features.json; read at start.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", LG = GD + "/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [quiet-start] " + s + "\n"); f.close(); } catch (e) {} }
  var J = {}; try { J = JSON.parse(File.readAllText(GD + "/ffec-features.json").replace(/^﻿/, "")); } catch (e) {}
  var T0 = globalThis.ffecStartMs || Date.now();
  function since() { return ((Date.now() - T0) / 1000).toFixed(1); }

  // ---- quietlogs: raw il2cpp API, as early as it answers
  if (J.quietlogs !== false) (function poll(n) {
    var done = false;
    try {
      var m = typeof ilModule === "function" ? ilModule() : null;
      if (m) {
        var fn = function (name, ret, args) { var p = m.findExportByName(name); if (!p) throw new Error("no " + name); return new NativeFunction(p, ret, args); };
        var corlib = fn("il2cpp_get_corlib", "pointer", [])();
        if (!corlib.isNull()) {
          var domain = fn("il2cpp_domain_get", "pointer", [])();
          fn("il2cpp_thread_attach", "pointer", ["pointer"])(domain);
          var asm = fn("il2cpp_domain_assembly_open", "pointer", ["pointer", "pointer"])(domain, Memory.allocUtf8String("UnityEngine.CoreModule"));
          if (!asm.isNull()) {
            var img = fn("il2cpp_assembly_get_image", "pointer", ["pointer"])(asm);
            var byName = fn("il2cpp_class_from_name", "pointer", ["pointer", "pointer", "pointer"]);
            var meth = fn("il2cpp_class_get_method_from_name", "pointer", ["pointer", "pointer", "int"]);
            var invoke = fn("il2cpp_runtime_invoke", "pointer", ["pointer", "pointer", "pointer", "pointer"]);
            var clsOf = fn("il2cpp_object_get_class", "pointer", ["pointer"]);
            var Debug = byName(img, Memory.allocUtf8String("UnityEngine"), Memory.allocUtf8String("Debug"));
            if (!Debug.isNull()) {
              var exc = Memory.alloc(8); exc.writePointer(NULL);
              var logger = invoke(meth(Debug, Memory.allocUtf8String("get_unityLogger"), 0), NULL, NULL, exc);
              if (!exc.readPointer().isNull() || logger.isNull()) throw new Error("get_unityLogger failed");
              var setF = meth(clsOf(logger), Memory.allocUtf8String("set_filterLogType"), 1);
              if (setF.isNull()) throw new Error("no set_filterLogType on the logger");
              var v = Memory.alloc(4); v.writeS32(1);                  // LogType.Assert: Error, Assert, Exception pass
              var args = Memory.alloc(8); args.writePointer(v);
              invoke(setF, logger, args, exc);
              if (!exc.readPointer().isNull()) throw new Error("set_filterLogType threw");
              log("quietlogs: Unity warnings and plain logs off from +" + since() + " s (errors and exceptions still logged)");
              done = true;
            }
          }
        }
      }
    } catch (e) { log("! quietlogs: " + e); done = true; }
    if (!done) { if (n < 600) setTimeout(function () { poll(n + 1); }, 100); else log("! quietlogs: il2cpp never answered in 60 s"); }
  })(0);
  else log("quietlogs: off (switch)");

  // ---- noads + timing: through the bridge, which answers by ~8 s (the ad SDK starts at login, much later)
  setTimeout(function () { Il2Cpp.perform(function () {
    var ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image;
    if (J.noads !== false) try {
      var K = ACS.class("Command.CommandIronSourceManager"), flag = K.field("_initialized"), calls = 0;
      var init = K.method("Initialize", 0);
      Interceptor.replace(init.virtualAddress, new NativeCallback(function () {
        try { flag.value = true; } catch (e) {}
        if (calls++ < 3) log("noads: the ad SDK's start skipped at +" + since() + " s (marked initialized; no ads in this build)");
      }, "void", ["pointer"]));
      log("noads: ready (CommandIronSourceManager.Initialize replaced)");
    } catch (e) { log("! noads: " + (e.stack || e)); }
    else log("noads: off (switch)");
    try {
      var mark = function (cls, m, what) { var k = ACS.classes.filter(function (x) { return x.name === cls; })[0]; if (!k) return; var mm = k.tryMethod(m); if (!mm) return;
        Interceptor.attach(mm.virtualAddress, { onEnter: function () { log("[timing] " + what + " at +" + since() + " s"); } }); };
      mark("TitleSceneBehaviour", "SetupEvent", "title ready");
      mark("TitleSceneBehaviour", "GameStartSequenceAsync", "start tapped");
      mark("HomeTopScreenPresenter", "ShowAnnouncementAsync", "Home");
    } catch (e) { log("! timing: " + e); }
  }); }, 8000);
})();
