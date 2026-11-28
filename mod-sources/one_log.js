// ---- ffec-onelog (11-26): ONE troubleshooting log, ffec/Reunion-log.txt (owner: one universal log with everything we
// could need to tell why a player's game crashed or a mod misbehaved; the same idea as iOS d051021, done the Android way).
// Every mod writes its lines here (the bundle's log path is this file; the PC-ported mods too). Each launch adds:
//   - a header: date, phone (maker, model, Android, SDK, build), the game's process id, Frida, which script ran (the
//     Reunion loader's line from ffec-update.log), the saved mod settings
//   - the PREVIOUS launch: how long it ran and when it was last alive (a heartbeat file, every 5 s), whether it left a
//     crash dump (Unity's tombstone_NN in files/: signal, fault, abort message, backtrace), and its ERRORS from the
//     phone's system log (logcat *:E - Unity exceptions, Java crashes, native aborts; warnings were 4000 lines of the
//     game's harmless "Record already exists") - the game may read its own lines
//   - later in the launch: the game version (Unity's Application.version) once il2cpp is up
// Trimmed to the last ~3 MB past 6 MB. The old per-mod files (ffec-gadget.log, ffec-reunionpc.log, ffec-pcskips.log,
// ffec-update.log) are deleted 30 s in - their lines are here. A copy for players: Download/Reunion-log.txt (the Files
// app can't open Android/data on Android 11+), refreshed 30 s in and every 2 minutes. globalThis.ffecLogPath / ffecLogText() / ffecLog(s) for a
// later "send log" button. Runs first in the mods part, synchronously, before any mod logs.
(function () {
  var FILES = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files";
  var GD = FILES + "/ffec", PATH = GD + "/Reunion-log.txt", ALIVE = GD + "/.ffec-alive";
  var MAX = 6 * 1024 * 1024, KEEP = 3 * 1024 * 1024;
  function z(n, w) { n = "" + n; while (n.length < (w || 2)) n = "0" + n; return n; }
  function ts() { var d = new Date(); return z(d.getUTCHours()) + ":" + z(d.getUTCMinutes()) + ":" + z(d.getUTCSeconds()) + "." + z(d.getUTCMilliseconds(), 3); }
  function nf(name, ret, args) { try { var p = Module.findGlobalExportByName(name); return p ? new NativeFunction(p, ret, args) : null; } catch (e) { return null; } }
  function readText(p) { try { return File.readAllText(p); } catch (e) { return null; } }
  function raw(s) { try { var f = new File(PATH, "a"); f.write(s); f.close(); } catch (e) {} }
  function line(s) { raw(ts() + " " + s + "\n"); }
  function head(p, n) { try { var f = new File(p, "rb"), b = f.readBytes(n); f.close(); return String.fromCharCode.apply(null, new Uint8Array(b)); } catch (e) { return null; } }
  try {
    // ---- trim
    try {
      var f0 = new File(PATH, "rb"); f0.seek(0, File.SEEK_END); var size = f0.tell();
      if (size > MAX) { f0.seek(size - KEEP); var keep = new Uint8Array(f0.readBytes()); f0.close(); var nl = keep.indexOf(10);
        var w0 = new File(PATH, "wb"); w0.write(keep.slice(nl + 1).buffer); w0.close(); }
      else f0.close();
    } catch (e) {}
    // ---- the old per-mod files go here: a mod that still writes ffec-gadget.log / ffec-reunionpc.log / ffec-pcskips.log
    // (11-28: Jabro's server-built Home music box and Home wisp do) writes these lines instead - the files were deleted 30 s in
    // and everything logged after that was lost. Frida's File is wrapped once, before any mod runs; other paths untouched.
    var redirected = false;
    try {
      var F0 = File, OLD = /\/ffec\/ffec-(gadget|reunionpc|pcskips)\.log$/;
      var FR = function (p, m) { if (typeof p === "string" && OLD.test(p)) p = PATH; return new F0(p, m); };
      Object.getOwnPropertyNames(F0).forEach(function (k) {
        if (k === "length" || k === "name" || k === "prototype" || k === "caller" || k === "arguments") return;
        try { var v = F0[k]; FR[k] = typeof v === "function" ? v.bind(F0) : v; } catch (e) {}
      });
      FR.prototype = F0.prototype;
      globalThis.File = FR;
      redirected = globalThis.File === FR;
    } catch (e) {}
    // the previous launch's start (its header), before this one's is written
    var prevStart = null;
    try { var t0 = readText(PATH) || "", hi = t0.lastIndexOf("========== "); if (hi >= 0) { var m0 = /========== (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)/.exec(t0.substr(hi, 60)); if (m0) prevStart = new Date(m0[1] + "T" + m0[2] + "Z"); } } catch (e) {}

    // ---- header
    var gp = nf("__system_property_get", "int", ["pointer", "pointer"]);
    function prop(k) { try { var b = Memory.alloc(128); gp(Memory.allocUtf8String(k), b); return b.readUtf8String() || "?"; } catch (e) { return "?"; } }
    var getpid = nf("getpid", "int", []), pid = getpid ? getpid() : 0;
    var d = new Date();
    raw("\n========== " + d.getUTCFullYear() + "-" + z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate()) + " " + ts() + " UTC launch ==========\n");
    line("[log] phone " + prop("ro.product.manufacturer") + " " + prop("ro.product.model") + ", Android " + prop("ro.build.version.release") +
         " (SDK " + prop("ro.build.version.sdk") + "), build " + prop("ro.build.display.id") + ", " + prop("ro.product.cpu.abi") +
         ", pid " + pid + ", Frida " + (typeof Frida !== "undefined" ? Frida.version : "?"));
    var up = readText(GD + "/ffec-update.log");
    if (up) { var ul = up.replace(/\s+$/, "").split("\n"); line("[loader] " + ul[ul.length - 1].replace(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d /, "")); }
    line(redirected ? "[log] mods writing the old per-mod files (ffec-gadget.log etc.) write here" : "[log] ! old per-mod files NOT redirected: their lines go to the old files (deleted 30 s in)");
    var ft = readText(GD + "/ffec-features.json");
    line("[settings] " + (ft ? ft.replace(/^\uFEFF/, "").replace(/\s+/g, " ") : "(none saved: defaults)"));

    // ---- the previous launch: heartbeat, crash dump, system log
    var al = readText(ALIVE), prevPid = 0;
    if (al) {
      var am = /pid (\d+) start (\d+) alive (\d+)/.exec(al);
      if (am) { prevPid = +am[1]; var st = +am[2], la = +am[3];
        line("[previous launch] pid " + prevPid + ", ran " + Math.round((la - st) / 1000) + " s, last alive " + new Date(la).toISOString().substr(0, 19).replace("T", " ") + " UTC" +
             " (" + Math.round((Date.now() - la) / 1000) + " s before this start; the game closed, was closed, or crashed then)"); }
    } else line("[previous launch] no heartbeat file (first launch with this log, or it never got going)");
    // crash dumps: Unity writes files/tombstone_00..; the newest one after the previous start is that launch's crash
    try {
      var best = null;
      for (var ti = 0; ti < 10; ti++) {
        var tp = FILES + "/tombstone_" + z(ti), th = head(tp, 1200); if (!th) continue;
        var tm = /Timestamp: (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)([+-]\d{4})?/.exec(th); if (!tm) continue;
        var tz = tm[2] ? tm[2].substr(0, 3) + ":" + tm[2].substr(3) : "Z", when = new Date(tm[1].replace(" ", "T") + tz);
        if (!best || when > best.when) best = { p: tp, when: when };
      }
      if (best && (!prevStart || best.when >= prevStart)) {
        var tt = readText(best.p) || "", tl = tt.split("\n"), outL = [], bt = 0;
        for (var li = 0; li < tl.length && outL.length < 60; li++) {
          var s = tl[li];
          if (/^(Timestamp|pid:|signal |Abort message|Cause:|Version |ABI:)/.test(s)) outL.push(s);
          else if (/^backtrace:/.test(s)) bt = 1;
          else if (bt && /^\s+#\d+/.test(s)) { if (bt++ <= 24) outL.push(s.replace(/\/data\/app\/[^ ]*\/lib\/arm64\//, "lib/")); }
          else if (bt && s.trim() === "") bt = 0;
        }
        line("[previous launch] CRASHED - " + best.p.split("/").pop() + ":");
        outL.forEach(function (s) { line("[crash] " + s.trim()); });
      } else line("[previous launch] no crash dump" + (best ? " (newest: " + best.when.toISOString().substr(0, 19).replace("T", " ") + " UTC, older)" : ""));
    } catch (e) { line("[log] crash dump read: " + e); }
    // the previous launch's warnings/errors from logcat (an app may read its own uid's lines; the ring buffer is shared,
    // so only recent launches are still in it)
    var popen = nf("popen", "pointer", ["pointer", "pointer"]), fgets = nf("fgets", "pointer", ["pointer", "int", "pointer"]), pclose = nf("pclose", "int", ["pointer"]);
    function sh(cmd, max) {
      var out = []; if (!popen) return out;
      var fp = popen(Memory.allocUtf8String(cmd), Memory.allocUtf8String("r")); if (fp.isNull()) return out;
      var buf = Memory.alloc(1024);
      while (out.length < max && !fgets(buf, 1024, fp).isNull()) out.push(buf.readUtf8String().replace(/\s+$/, ""));
      pclose(fp); return out;
    }
    if (prevPid) {
      try {
        var lc = sh("logcat -d -b main,system,crash -v time --pid=" + prevPid + " *:E 2>&1", 4000);
        // noisy, harmless lines out; the last 200 kept
        // 11-26: the game's ad SDKs and the phone's media/webview libraries log harmless errors every launch - left out
        var NOISE = /^-{9}|beginning of|chatty|identical \d+ lines|E\/(IntegrationHelper|IronSource|LevelPlaySDK|MULTIMEDIAConfig|OplusACodec|chromium|Surface|cr_|AdQuality)|hiddenapi:|No package ID|writable dex/;
        lc = lc.filter(function (s) { return s && !NOISE.test(s); });
        if (lc.length) { line("[previous launch] its errors from the system log (" + lc.length + (lc.length > 200 ? ", last 200" : "") + "):");
          lc.slice(-200).forEach(function (s) { line("[logcat] " + s); }); }
        else line("[previous launch] no errors in the system log for pid " + prevPid + " (ad-SDK / media noise left out)");
      } catch (e) { line("[log] logcat read: " + e); }
    }

    // ---- this launch: heartbeat every 5 s (pid, start, last alive)
    var startMs = Date.now(); globalThis.ffecStartMs = startMs;
    function beat() { try { var f = new File(ALIVE, "w"); f.write("pid " + pid + " start " + startMs + " alive " + Date.now() + "\n"); f.close(); } catch (e) {} }
    beat(); setInterval(beat, 5000);
    // the game's version once il2cpp is up (Application.version), and this launch's own logcat errors on request
    (function gameVersion(n) {
      setTimeout(function () {
        try {
          var I = globalThis.Il2Cpp;
          if (!I || !I.corlib || I.corlib.isNull && I.corlib.isNull()) { if (n < 30) gameVersion(n + 1); return; }
          I.perform(function () {
            try { var App = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Application");
              line("[log] game " + App.method("get_version").invoke().content + ", Unity " + App.method("get_unityVersion").invoke().content); }
            catch (e) { line("[log] game version: " + e); }
          }, "main");
        } catch (e) { if (n < 30) gameVersion(n + 1); }
      }, n ? 2000 : 20000);
    })(0);
    // ---- clean-up: the old separate files (their lines are here now)
    setTimeout(function () {
      var unlink = nf("unlink", "int", ["pointer"]), gone = [];
      ["ffec-gadget.log", "ffec-reunionpc.log", "ffec-pcskips.log", "ffec-update.log"].forEach(function (n) {
        try { if (unlink && unlink(Memory.allocUtf8String(GD + "/" + n)) === 0) gone.push(n); } catch (e) {}
      });
      if (gone.length) line("[log] old log files removed: " + gone.join(", "));
      copyOut("30 s in");
    }, 30000);
    // 11-26: a copy players can reach - Android/data is hidden from the Files app on Android 11+; Download/ isn't.
    // Download/Reunion-log.txt is refreshed 30 s into each launch and then every 2 minutes (one file, overwritten).
    var OUT = "/storage/emulated/0/Download/Reunion-log.txt", outLogged = false;
    function copyOut(why) {
      try {
        var t = readText(PATH); if (t === null) return;
        var w = new File(OUT, "w"); w.write(t); w.close();
        if (!outLogged) { outLogged = true; line("[log] copy for sending: " + OUT + " (" + why + ")"); }
      } catch (e) { if (!outLogged) { outLogged = true; line("[log] ! no copy in Download/: " + e); } }
    }
    setInterval(function () { copyOut("every 2 min"); }, 120000);
    globalThis.ffecLogPath = PATH;
    globalThis.ffecLogText = function () { return readText(PATH); };
    globalThis.ffecLog = function (s) { line(String(s)); };
    // this launch's errors so far, into the log (for a "send log" button, or a mod that hit trouble)
    globalThis.ffecLogcatNow = function (why) { try { var l = sh("logcat -d -v time --pid=" + pid + " *:E 2>&1", 4000).slice(-200); line("[log] logcat now (" + (why || "asked") + "): " + l.length + " line(s)"); l.forEach(function (s) { line("[logcat] " + s); }); } catch (e) {} };
  } catch (e) { raw(ts() + " [log] ! header: " + (e.stack || e) + "\n"); }
})();
