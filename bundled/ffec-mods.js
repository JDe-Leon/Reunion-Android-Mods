(function () {
  try {
    var mk = new NativeFunction(Module.findGlobalExportByName("mkdir"), "int", ["pointer", "int"]);
    var base = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files";
    var go = function () { try { mk(Memory.allocUtf8String(base), 0x1f8); mk(Memory.allocUtf8String(base + "/ffec"), 0x1f8); } catch (e) {} };
    go(); [2000, 8000, 20000].forEach(function (t) { setTimeout(go, t); });
  } catch (e) {}
})();

// >>> port:one_log.js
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
// <<< port:one_log.js
// the bridge's warnings, errors and start-up lines also go to the one log, Reunion-log.txt (a gadget's console goes nowhere)
function bootLog(s) { try { var f = new File("/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt", "a"); f.write(new Date().toISOString().substr(11, 12) + " " + s + "\n"); f.close(); } catch (e) {} }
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
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// frida-builtins:/node-globals.js
var init_node_globals = __esm({
  "frida-builtins:/node-globals.js"() {
  }
});

// node_modules/frida-il2cpp-bridge/dist/index.js
function raise(message) {
  const error = new Error(message);
  error.name = "Il2CppError";
  error.stack = error.stack?.replace(/^(Il2Cpp)?Error/, "\x1B[0m\x1B[38;5;9mil2cpp\x1B[0m")?.replace(/\n    at (.+) \((.+):(.+)\)/, "\x1B[3m\x1B[2m")?.concat("\x1B[0m");
  throw error;
}
function warn(message) {
  globalThis.console.log(`\x1B[38;5;11mil2cpp\x1B[0m: ${message}`);
}
function inform(message) {
  globalThis.console.log(`\x1B[38;5;12mil2cpp\x1B[0m: ${message}`);
}
function decorate(target, decorator, descriptors = Object.getOwnPropertyDescriptors(target)) {
  for (const key in descriptors) {
    descriptors[key] = decorator(target, key, descriptors[key]);
  }
  Object.defineProperties(target, descriptors);
  return target;
}
function getter(target, key, get, decorator) {
  globalThis.Object.defineProperty(target, key, decorator?.(target, key, { get, configurable: true }) ?? { get, configurable: true });
}
function lazy(_, propertyKey, descriptor) {
  const getter2 = descriptor.get;
  if (!getter2) {
    throw new Error("@lazy can only be applied to getter accessors");
  }
  descriptor.get = function() {
    const value = getter2.call(this);
    Object.defineProperty(this, propertyKey, {
      value,
      configurable: descriptor.configurable,
      enumerable: descriptor.enumerable,
      writable: false
    });
    return value;
  };
  return descriptor;
}
function addFlippedEntries(obj) {
  return Object.keys(obj).reduce((obj2, key) => (obj2[obj2[key]] = key, obj2), obj);
}
function readNativeIterator(block) {
  const array = [];
  const iterator = Memory.alloc(Process.pointerSize);
  let handle = block(iterator);
  while (!handle.isNull()) {
    array.push(handle);
    handle = block(iterator);
  }
  return array;
}
function readNativeList(block) {
  const lengthPointer = Memory.alloc(Process.pointerSize);
  const startPointer = block(lengthPointer);
  if (startPointer.isNull()) {
    return [];
  }
  const array = new Array(lengthPointer.readInt());
  for (let i = 0; i < array.length; i++) {
    array[i] = startPointer.add(i * Process.pointerSize).readPointer();
  }
  return array;
}
function recycle(Class) {
  return new Proxy(Class, {
    cache: /* @__PURE__ */ new Map(),
    construct(Target, argArray) {
      const handle = argArray[0].toUInt32();
      if (!this.cache.has(handle)) {
        this.cache.set(handle, new Target(argArray[0]));
      }
      return this.cache.get(handle);
    }
  });
}
var __decorate, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Android, NativeStruct, UnityVersion, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2, Il2Cpp2;
var init_dist = __esm({
  "node_modules/frida-il2cpp-bridge/dist/index.js"() {
    "use strict";
    init_node_globals();
    __decorate = function(decorators, target, key, desc) {
      var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
      if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
      else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
      return c > 3 && r && Object.defineProperty(target, key, r), r;
    };
    (function(Il2Cpp3) {
      Il2Cpp3.application = {
        /**
         * Gets the data path name of the current application, e.g.
         * `/data/emulated/0/Android/data/com.example.application/files`
         * on Android.
         *
         * **This information is not guaranteed to exist.**
         *
         * ```ts
         * Il2Cpp.perform(() => {
         *     // prints /data/emulated/0/Android/data/com.example.application/files
         *     console.log(Il2Cpp.application.dataPath);
         * });
         * ```
         */
        get dataPath() {
          return unityEngineCall("get_persistentDataPath");
        },
        /**
         * Gets the identifier name of the current application, e.g.
         * `com.example.application` on Android.
         *
         * In case the identifier cannot be retrieved, the main module name is
         * returned instead, which typically is the process name.
         *
         * ```ts
         * Il2Cpp.perform(() => {
         *     // prints com.example.application
         *     console.log(Il2Cpp.application.identifier);
         * });
         * ```
         */
        get identifier() {
          return unityEngineCall("get_identifier") ?? unityEngineCall("get_bundleIdentifier") ?? Process.mainModule.name;
        },
        /**
         * Gets the version name of the current application, e.g. `4.12.8`.
         *
         * In case the version cannot be retrieved, an hash of the IL2CPP
         * module is returned instead.
         *
         * ```ts
         * Il2Cpp.perform(() => {
         *     // prints 4.12.8
         *     console.log(Il2Cpp.application.version);
         * });
         * ```
         */
        get version() {
          return unityEngineCall("get_version") ?? Il2Cpp3.module.enumerateSections().reduce((checksum, section) => {
            return [".text", "__text"].includes(section.name) ? checksum.update(ArrayBuffer.wrap(section.address, section.size)) : checksum;
          }, new Checksum("md5")).getString();
        }
      };
      getter(Il2Cpp3, "unityVersion", () => {
        try {
          const unityVersion = Il2Cpp3.$config.unityVersion ?? unityEngineCall("get_unityVersion");
          if (unityVersion != null) {
            return unityVersion;
          }
        } catch (_) {
        }
        const rangeProvider = function* () {
          yield* Il2Cpp3.module.enumerateSections().filter((_) => _.name == ".rodata" || _.name == ".rdata" || _.name == "__TEXT").map((_) => ({ base: _.address, size: _.size }));
          yield* Il2Cpp3.module.enumerateRanges("r--");
          yield* Process.enumerateRanges("r--").filter((_) => _.file != void 0 && _.file.path != Il2Cpp3.module.path);
        };
        for (const range of rangeProvider()) {
          let matches;
          try {
            matches = Memory.scanSync(range.base, range.size, "69 6c 32 63 70 70");
          } catch (_) {
            continue;
          }
          for (let { address } of matches) {
            while (address.readU8() != 0) {
              address = address.sub(1);
            }
            const match = UnityVersion.find(address.add(1).readCString());
            if (match != void 0) {
              return match;
            }
          }
        }
        raise("couldn't determine the Unity version, please specify it manually");
      }, lazy);
      function unityEngineCall(method) {
        const icallHandle = Il2Cpp3.exports.resolveInternalCall(Memory.allocUtf8String("UnityEngine.Application::" + method));
        return (icallHandle.isNull() ? Il2Cpp3.domain.tryAssembly("UnityEngine.CoreModule")?.image?.tryClass("UnityEngine.Application")?.tryMethod(method)?.invoke() : new Il2Cpp3.String(new NativeFunction(icallHandle, "pointer", [])()))?.asNullable()?.content ?? null;
      }
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      function boxed(value, type) {
        const mapping = {
          int8: "System.SByte",
          uint8: "System.Byte",
          int16: "System.Int16",
          uint16: "System.UInt16",
          int32: "System.Int32",
          uint32: "System.UInt32",
          int64: "System.Int64",
          uint64: "System.UInt64",
          char: "System.Char",
          intptr: "System.IntPtr",
          uintptr: "System.UIntPtr"
        };
        const className = typeof value == "boolean" ? "System.Boolean" : typeof value == "number" ? mapping[type ?? "int32"] : value instanceof Int64 ? "System.Int64" : value instanceof UInt64 ? "System.UInt64" : value instanceof NativePointer ? mapping[type ?? "intptr"] : raise(`Cannot create boxed primitive using value of type '${typeof value}'`);
        const object = Il2Cpp3.corlib.class(className ?? raise(`Unknown primitive type name '${type}'`)).alloc();
        (object.tryField("m_value") ?? object.tryField("_pointer") ?? raise(`Could not find primitive field in class '${className}'`)).value = value;
        return object;
      }
      Il2Cpp3.boxed = boxed;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      Il2Cpp3.$config = {
        moduleName: void 0,
        unityVersion: void 0,
        exports: void 0
      };
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      function installExceptionListener(targetThread = "current") {
        const currentThread = Il2Cpp3.exports.threadGetCurrent();
        return Interceptor.attach(Il2Cpp3.module.getExportByName("__cxa_throw"), function(args) {
          if (targetThread == "current" && !Il2Cpp3.exports.threadGetCurrent().equals(currentThread)) {
            return;
          }
          inform(new Il2Cpp3.Object(args[0].readPointer()));
        });
      }
      Il2Cpp3.installExceptionListener = installExceptionListener;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      Il2Cpp3.exports = {
        get alloc() {
          return r("il2cpp_alloc", "pointer", ["size_t"]);
        },
        get arrayGetLength() {
          return r("il2cpp_array_length", "uint32", ["pointer"]);
        },
        get arrayNew() {
          return r("il2cpp_array_new", "pointer", ["pointer", "uint32"]);
        },
        get assemblyGetImage() {
          return r("il2cpp_assembly_get_image", "pointer", ["pointer"]);
        },
        get classForEach() {
          return r("il2cpp_class_for_each", "void", ["pointer", "pointer"]);
        },
        get classFromName() {
          return r("il2cpp_class_from_name", "pointer", ["pointer", "pointer", "pointer"]);
        },
        get classFromObject() {
          return r("il2cpp_class_from_system_type", "pointer", ["pointer"]);
        },
        get classGetArrayClass() {
          return r("il2cpp_array_class_get", "pointer", ["pointer", "uint32"]);
        },
        get classGetArrayElementSize() {
          return r("il2cpp_class_array_element_size", "int", ["pointer"]);
        },
        get classGetAssemblyName() {
          return r("il2cpp_class_get_assemblyname", "pointer", ["pointer"]);
        },
        get classGetBaseType() {
          return r("il2cpp_class_enum_basetype", "pointer", ["pointer"]);
        },
        get classGetDeclaringType() {
          return r("il2cpp_class_get_declaring_type", "pointer", ["pointer"]);
        },
        get classGetElementClass() {
          return r("il2cpp_class_get_element_class", "pointer", ["pointer"]);
        },
        get classGetFieldFromName() {
          return r("il2cpp_class_get_field_from_name", "pointer", ["pointer", "pointer"]);
        },
        get classGetFields() {
          return r("il2cpp_class_get_fields", "pointer", ["pointer", "pointer"]);
        },
        get classGetFlags() {
          return r("il2cpp_class_get_flags", "int", ["pointer"]);
        },
        get classGetImage() {
          return r("il2cpp_class_get_image", "pointer", ["pointer"]);
        },
        get classGetInstanceSize() {
          return r("il2cpp_class_instance_size", "int32", ["pointer"]);
        },
        get classGetInterfaces() {
          return r("il2cpp_class_get_interfaces", "pointer", ["pointer", "pointer"]);
        },
        get classGetMethodFromName() {
          return r("il2cpp_class_get_method_from_name", "pointer", ["pointer", "pointer", "int"]);
        },
        get classGetMethods() {
          return r("il2cpp_class_get_methods", "pointer", ["pointer", "pointer"]);
        },
        get classGetName() {
          return r("il2cpp_class_get_name", "pointer", ["pointer"]);
        },
        get classGetNamespace() {
          return r("il2cpp_class_get_namespace", "pointer", ["pointer"]);
        },
        get classGetNestedClasses() {
          return r("il2cpp_class_get_nested_types", "pointer", ["pointer", "pointer"]);
        },
        get classGetParent() {
          return r("il2cpp_class_get_parent", "pointer", ["pointer"]);
        },
        get classGetStaticFieldData() {
          return r("il2cpp_class_get_static_field_data", "pointer", ["pointer"]);
        },
        get classGetValueTypeSize() {
          return r("il2cpp_class_value_size", "int32", ["pointer", "pointer"]);
        },
        get classGetType() {
          return r("il2cpp_class_get_type", "pointer", ["pointer"]);
        },
        get classHasReferences() {
          return r("il2cpp_class_has_references", "bool", ["pointer"]);
        },
        get classInitialize() {
          return r("il2cpp_runtime_class_init", "void", ["pointer"]);
        },
        get classIsAbstract() {
          return r("il2cpp_class_is_abstract", "bool", ["pointer"]);
        },
        get classIsAssignableFrom() {
          return r("il2cpp_class_is_assignable_from", "bool", ["pointer", "pointer"]);
        },
        get classIsBlittable() {
          return r("il2cpp_class_is_blittable", "bool", ["pointer"]);
        },
        get classIsEnum() {
          return r("il2cpp_class_is_enum", "bool", ["pointer"]);
        },
        get classIsGeneric() {
          return r("il2cpp_class_is_generic", "bool", ["pointer"]);
        },
        get classIsInflated() {
          return r("il2cpp_class_is_inflated", "bool", ["pointer"]);
        },
        get classIsInterface() {
          return r("il2cpp_class_is_interface", "bool", ["pointer"]);
        },
        get classIsSubclassOf() {
          return r("il2cpp_class_is_subclass_of", "bool", ["pointer", "pointer", "bool"]);
        },
        get classIsValueType() {
          return r("il2cpp_class_is_valuetype", "bool", ["pointer"]);
        },
        get domainGetAssemblyFromName() {
          return r("il2cpp_domain_assembly_open", "pointer", ["pointer", "pointer"]);
        },
        get domainGet() {
          return r("il2cpp_domain_get", "pointer", []);
        },
        get domainGetAssemblies() {
          return r("il2cpp_domain_get_assemblies", "pointer", ["pointer", "pointer"]);
        },
        get fieldGetClass() {
          return r("il2cpp_field_get_parent", "pointer", ["pointer"]);
        },
        get fieldGetFlags() {
          return r("il2cpp_field_get_flags", "int", ["pointer"]);
        },
        get fieldGetName() {
          return r("il2cpp_field_get_name", "pointer", ["pointer"]);
        },
        get fieldGetOffset() {
          return r("il2cpp_field_get_offset", "int32", ["pointer"]);
        },
        get fieldGetStaticValue() {
          return r("il2cpp_field_static_get_value", "void", ["pointer", "pointer"]);
        },
        get fieldGetType() {
          return r("il2cpp_field_get_type", "pointer", ["pointer"]);
        },
        get fieldSetStaticValue() {
          return r("il2cpp_field_static_set_value", "void", ["pointer", "pointer"]);
        },
        get free() {
          return r("il2cpp_free", "void", ["pointer"]);
        },
        get gcCollect() {
          return r("il2cpp_gc_collect", "void", ["int"]);
        },
        get gcCollectALittle() {
          return r("il2cpp_gc_collect_a_little", "void", []);
        },
        get gcDisable() {
          return r("il2cpp_gc_disable", "void", []);
        },
        get gcEnable() {
          return r("il2cpp_gc_enable", "void", []);
        },
        get gcForEachHeap() {
          return r("il2cpp_gc_foreach_heap", "void", ["pointer", "pointer"]);
        },
        get gcGetHeapSize() {
          return r("il2cpp_gc_get_heap_size", "int64", []);
        },
        get gcGetMaxTimeSlice() {
          return r("il2cpp_gc_get_max_time_slice_ns", "int64", []);
        },
        get gcGetUsedSize() {
          return r("il2cpp_gc_get_used_size", "int64", []);
        },
        get gcHandleGetTarget() {
          return r("il2cpp_gchandle_get_target", "pointer", ["uint32"]);
        },
        get gcHandleFree() {
          return r("il2cpp_gchandle_free", "void", ["uint32"]);
        },
        get gcHandleNew() {
          return r("il2cpp_gchandle_new", "uint32", ["pointer", "bool"]);
        },
        get gcHandleNewWeakRef() {
          return r("il2cpp_gchandle_new_weakref", "uint32", ["pointer", "bool"]);
        },
        get gcIsDisabled() {
          return r("il2cpp_gc_is_disabled", "bool", []);
        },
        get gcIsIncremental() {
          return r("il2cpp_gc_is_incremental", "bool", []);
        },
        get gcSetMaxTimeSlice() {
          return r("il2cpp_gc_set_max_time_slice_ns", "void", ["int64"]);
        },
        get gcStartIncrementalCollection() {
          return r("il2cpp_gc_start_incremental_collection", "void", []);
        },
        get gcStartWorld() {
          return r("il2cpp_start_gc_world", "void", []);
        },
        get gcStopWorld() {
          return r("il2cpp_stop_gc_world", "void", []);
        },
        get getCorlib() {
          return r("il2cpp_get_corlib", "pointer", []);
        },
        get imageGetAssembly() {
          return r("il2cpp_image_get_assembly", "pointer", ["pointer"]);
        },
        get imageGetClass() {
          return r("il2cpp_image_get_class", "pointer", ["pointer", "uint"]);
        },
        get imageGetClassCount() {
          return r("il2cpp_image_get_class_count", "uint32", ["pointer"]);
        },
        get imageGetName() {
          return r("il2cpp_image_get_name", "pointer", ["pointer"]);
        },
        get initialize() {
          return r("il2cpp_init", "void", ["pointer"]);
        },
        get livenessAllocateStruct() {
          return r("il2cpp_unity_liveness_allocate_struct", "pointer", ["pointer", "int", "pointer", "pointer", "pointer"]);
        },
        get livenessCalculationBegin() {
          return r("il2cpp_unity_liveness_calculation_begin", "pointer", ["pointer", "int", "pointer", "pointer", "pointer", "pointer"]);
        },
        get livenessCalculationEnd() {
          return r("il2cpp_unity_liveness_calculation_end", "void", ["pointer"]);
        },
        get livenessCalculationFromStatics() {
          return r("il2cpp_unity_liveness_calculation_from_statics", "void", ["pointer"]);
        },
        get livenessFinalize() {
          return r("il2cpp_unity_liveness_finalize", "void", ["pointer"]);
        },
        get livenessFreeStruct() {
          return r("il2cpp_unity_liveness_free_struct", "void", ["pointer"]);
        },
        get memorySnapshotCapture() {
          return r("il2cpp_capture_memory_snapshot", "pointer", []);
        },
        get memorySnapshotFree() {
          return r("il2cpp_free_captured_memory_snapshot", "void", ["pointer"]);
        },
        get memorySnapshotGetClasses() {
          return r("il2cpp_memory_snapshot_get_classes", "pointer", ["pointer", "pointer"]);
        },
        get memorySnapshotGetObjects() {
          return r("il2cpp_memory_snapshot_get_objects", "pointer", ["pointer", "pointer"]);
        },
        get methodGetClass() {
          return r("il2cpp_method_get_class", "pointer", ["pointer"]);
        },
        get methodGetFlags() {
          return r("il2cpp_method_get_flags", "uint32", ["pointer", "pointer"]);
        },
        get methodGetName() {
          return r("il2cpp_method_get_name", "pointer", ["pointer"]);
        },
        get methodGetObject() {
          return r("il2cpp_method_get_object", "pointer", ["pointer", "pointer"]);
        },
        get methodGetParameterCount() {
          return r("il2cpp_method_get_param_count", "uint8", ["pointer"]);
        },
        get methodGetParameterName() {
          return r("il2cpp_method_get_param_name", "pointer", ["pointer", "uint32"]);
        },
        get methodGetParameters() {
          return r("il2cpp_method_get_parameters", "pointer", ["pointer", "pointer"]);
        },
        get methodGetParameterType() {
          return r("il2cpp_method_get_param", "pointer", ["pointer", "uint32"]);
        },
        get methodGetReturnType() {
          return r("il2cpp_method_get_return_type", "pointer", ["pointer"]);
        },
        get methodIsGeneric() {
          return r("il2cpp_method_is_generic", "bool", ["pointer"]);
        },
        get methodIsInflated() {
          return r("il2cpp_method_is_inflated", "bool", ["pointer"]);
        },
        get methodIsInstance() {
          return r("il2cpp_method_is_instance", "bool", ["pointer"]);
        },
        get monitorEnter() {
          return r("il2cpp_monitor_enter", "void", ["pointer"]);
        },
        get monitorExit() {
          return r("il2cpp_monitor_exit", "void", ["pointer"]);
        },
        get monitorPulse() {
          return r("il2cpp_monitor_pulse", "void", ["pointer"]);
        },
        get monitorPulseAll() {
          return r("il2cpp_monitor_pulse_all", "void", ["pointer"]);
        },
        get monitorTryEnter() {
          return r("il2cpp_monitor_try_enter", "bool", ["pointer", "uint32"]);
        },
        get monitorTryWait() {
          return r("il2cpp_monitor_try_wait", "bool", ["pointer", "uint32"]);
        },
        get monitorWait() {
          return r("il2cpp_monitor_wait", "void", ["pointer"]);
        },
        get objectGetClass() {
          return r("il2cpp_object_get_class", "pointer", ["pointer"]);
        },
        get objectGetVirtualMethod() {
          return r("il2cpp_object_get_virtual_method", "pointer", ["pointer", "pointer"]);
        },
        get objectInitialize() {
          return r("il2cpp_runtime_object_init_exception", "void", ["pointer", "pointer"]);
        },
        get objectNew() {
          return r("il2cpp_object_new", "pointer", ["pointer"]);
        },
        get objectGetSize() {
          return r("il2cpp_object_get_size", "uint32", ["pointer"]);
        },
        get objectUnbox() {
          return r("il2cpp_object_unbox", "pointer", ["pointer"]);
        },
        get resolveInternalCall() {
          return r("il2cpp_resolve_icall", "pointer", ["pointer"]);
        },
        get stringGetChars() {
          return r("il2cpp_string_chars", "pointer", ["pointer"]);
        },
        get stringGetLength() {
          return r("il2cpp_string_length", "int32", ["pointer"]);
        },
        get stringNew() {
          return r("il2cpp_string_new", "pointer", ["pointer"]);
        },
        get valueTypeBox() {
          return r("il2cpp_value_box", "pointer", ["pointer", "pointer"]);
        },
        get threadAttach() {
          return r("il2cpp_thread_attach", "pointer", ["pointer"]);
        },
        get threadDetach() {
          return r("il2cpp_thread_detach", "void", ["pointer"]);
        },
        get threadGetAttachedThreads() {
          return r("il2cpp_thread_get_all_attached_threads", "pointer", ["pointer"]);
        },
        get threadGetCurrent() {
          return r("il2cpp_thread_current", "pointer", []);
        },
        get threadIsVm() {
          return r("il2cpp_is_vm_thread", "bool", ["pointer"]);
        },
        get typeEquals() {
          return r("il2cpp_type_equals", "bool", ["pointer", "pointer"]);
        },
        get typeGetClass() {
          return r("il2cpp_class_from_type", "pointer", ["pointer"]);
        },
        get typeGetName() {
          return r("il2cpp_type_get_name", "pointer", ["pointer"]);
        },
        get typeGetObject() {
          return r("il2cpp_type_get_object", "pointer", ["pointer"]);
        },
        get typeGetTypeEnum() {
          return r("il2cpp_type_get_type", "int", ["pointer"]);
        }
      };
      decorate(Il2Cpp3.exports, lazy);
      getter(Il2Cpp3, "memorySnapshotExports", () => new CModule("#include <stdint.h>\n#include <string.h>\n\ntypedef struct Il2CppManagedMemorySnapshot Il2CppManagedMemorySnapshot;\ntypedef struct Il2CppMetadataType Il2CppMetadataType;\n\nstruct Il2CppManagedMemorySnapshot\n{\n  struct Il2CppManagedHeap\n  {\n    uint32_t section_count;\n    void * sections;\n  } heap;\n  struct Il2CppStacks\n  {\n    uint32_t stack_count;\n    void * stacks;\n  } stacks;\n  struct Il2CppMetadataSnapshot\n  {\n    uint32_t type_count;\n    Il2CppMetadataType * types;\n  } metadata_snapshot;\n  struct Il2CppGCHandles\n  {\n    uint32_t tracked_object_count;\n    void ** pointers_to_objects;\n  } gc_handles;\n  struct Il2CppRuntimeInformation\n  {\n    uint32_t pointer_size;\n    uint32_t object_header_size;\n    uint32_t array_header_size;\n    uint32_t array_bounds_offset_in_header;\n    uint32_t array_size_offset_in_header;\n    uint32_t allocation_granularity;\n  } runtime_information;\n  void * additional_user_information;\n};\n\nstruct Il2CppMetadataType\n{\n  uint32_t flags;\n  void * fields;\n  uint32_t field_count;\n  uint32_t statics_size;\n  uint8_t * statics;\n  uint32_t base_or_element_type_index;\n  char * name;\n  const char * assembly_name;\n  uint64_t type_info_address;\n  uint32_t size;\n};\n\nuintptr_t\nil2cpp_memory_snapshot_get_classes (\n    const Il2CppManagedMemorySnapshot * snapshot, Il2CppMetadataType ** iter)\n{\n  const int zero = 0;\n  const void * null = 0;\n\n  if (iter != NULL && snapshot->metadata_snapshot.type_count > zero)\n  {\n    if (*iter == null)\n    {\n      *iter = snapshot->metadata_snapshot.types;\n      return (uintptr_t) (*iter)->type_info_address;\n    }\n    else\n    {\n      Il2CppMetadataType * metadata_type = *iter + 1;\n\n      if (metadata_type < snapshot->metadata_snapshot.types +\n                              snapshot->metadata_snapshot.type_count)\n      {\n        *iter = metadata_type;\n        return (uintptr_t) (*iter)->type_info_address;\n      }\n    }\n  }\n  return 0;\n}\n\nvoid **\nil2cpp_memory_snapshot_get_objects (\n    const Il2CppManagedMemorySnapshot * snapshot, uint32_t * size)\n{\n  *size = snapshot->gc_handles.tracked_object_count;\n  return snapshot->gc_handles.pointers_to_objects;\n}\n"), lazy);
      function r(exportName, retType, argTypes) {
        const handle = Il2Cpp3.$config.exports?.[exportName]?.() ?? Il2Cpp3.module.findExportByName(exportName) ?? Il2Cpp3.memorySnapshotExports[exportName];
        const target = new NativeFunction(handle ?? NULL, retType, argTypes);
        return target.isNull() ? new Proxy(target, {
          get(value, name) {
            const property = value[name];
            return typeof property === "function" ? property.bind(value) : property;
          },
          apply() {
            if (handle == null) {
              raise(`couldn't resolve export ${exportName}`);
            } else if (handle.isNull()) {
              raise(`export ${exportName} points to NULL IL2CPP library has likely been stripped, obfuscated, or customized`);
            }
          }
        }) : target;
      }
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      function is(klass) {
        return (element) => {
          if (element instanceof Il2Cpp3.Class) {
            return klass.isAssignableFrom(element);
          } else {
            return klass.isAssignableFrom(element.class);
          }
        };
      }
      Il2Cpp3.is = is;
      function isExactly(klass) {
        return (element) => {
          if (element instanceof Il2Cpp3.Class) {
            return element.equals(klass);
          } else {
            return element.class.equals(klass);
          }
        };
      }
      Il2Cpp3.isExactly = isExactly;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      Il2Cpp3.gc = {
        /**
         * Gets the allocated heap sections managed by IL2CPP.
         */
        get heapSections() {
          const ranges = [];
          Il2Cpp3.exports.gcForEachHeap(new NativeCallback((data, _) => {
            ranges.push({
              base: data.readPointer(),
              size: data.add(Process.pointerSize).readU32()
            });
          }, "void", ["pointer", "pointer"]), NULL);
          return ranges;
        },
        /**
         * Gets the heap size in bytes.
         */
        get heapSize() {
          return Il2Cpp3.exports.gcGetHeapSize();
        },
        /**
         * Determines whether the garbage collector is enabled.
         */
        get isEnabled() {
          return !Il2Cpp3.exports.gcIsDisabled();
        },
        /**
         * Determines whether the garbage collector is incremental
         * ([source](https://docs.unity3d.com/Manual/performance-incremental-garbage-collection.html)).
         */
        get isIncremental() {
          return !!Il2Cpp3.exports.gcIsIncremental();
        },
        /**
         * Gets the number of nanoseconds the garbage collector can spend in a
         * collection step.
         */
        get maxTimeSlice() {
          return Il2Cpp3.exports.gcGetMaxTimeSlice();
        },
        /**
         * Gets the used heap size in bytes.
         */
        get usedHeapSize() {
          return Il2Cpp3.exports.gcGetUsedSize();
        },
        /**
         * Enables or disables the garbage collector.
         */
        set isEnabled(value) {
          value ? Il2Cpp3.exports.gcEnable() : Il2Cpp3.exports.gcDisable();
        },
        /**
         *  Sets the number of nanoseconds the garbage collector can spend in
         * a collection step.
         */
        set maxTimeSlice(nanoseconds) {
          Il2Cpp3.exports.gcSetMaxTimeSlice(nanoseconds);
        },
        /**
         * Returns the heap allocated objects of the specified class. \
         * This variant reads GC descriptors.
         */
        choose(klass) {
          const matches = [];
          const callback = (objects, size) => {
            for (let i = 0; i < size; i++) {
              matches.push(new Il2Cpp3.Object(objects.add(i * Process.pointerSize).readPointer()));
            }
          };
          const chooseCallback = new NativeCallback(callback, "void", ["pointer", "int", "pointer"]);
          if (!Il2Cpp3.exports.livenessCalculationBegin.isNull()) {
            const onWorld = new NativeCallback(() => {
            }, "void", []);
            const state = Il2Cpp3.exports.livenessCalculationBegin(klass, 0, chooseCallback, NULL, onWorld, onWorld);
            Il2Cpp3.exports.livenessCalculationFromStatics(state);
            Il2Cpp3.exports.livenessCalculationEnd(state);
          } else {
            const realloc = (handle, size) => {
              if (!handle.isNull() && size.compare(0) == 0) {
                Il2Cpp3.free(handle);
                return NULL;
              } else {
                return Il2Cpp3.alloc(size);
              }
            };
            const reallocCallback = new NativeCallback(realloc, "pointer", ["pointer", "size_t", "pointer"]);
            this.stopWorld();
            const state = Il2Cpp3.exports.livenessAllocateStruct(klass, 0, chooseCallback, NULL, reallocCallback);
            Il2Cpp3.exports.livenessCalculationFromStatics(state);
            Il2Cpp3.exports.livenessFinalize(state);
            this.startWorld();
            Il2Cpp3.exports.livenessFreeStruct(state);
          }
          return matches;
        },
        /**
         * Forces a garbage collection of the specified generation.
         */
        collect(generation) {
          Il2Cpp3.exports.gcCollect(generation < 0 ? 0 : generation > 2 ? 2 : generation);
        },
        /**
         * Forces a garbage collection.
         */
        collectALittle() {
          Il2Cpp3.exports.gcCollectALittle();
        },
        /**
         *  Resumes all the previously stopped threads.
         */
        startWorld() {
          return Il2Cpp3.exports.gcStartWorld();
        },
        /**
         * Performs an incremental garbage collection.
         */
        startIncrementalCollection() {
          return Il2Cpp3.exports.gcStartIncrementalCollection();
        },
        /**
         * Stops all threads which may access the garbage collected heap, other
         * than the caller.
         */
        stopWorld() {
          return Il2Cpp3.exports.gcStopWorld();
        }
      };
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Android2) {
      getter(Android2, "apiLevel", () => {
        const value = getProperty("ro.build.version.sdk");
        return value ? parseInt(value) : null;
      }, lazy);
      function getProperty(name) {
        const handle = Process.findModuleByName("libc.so")?.findExportByName("__system_property_get");
        if (handle) {
          const __system_property_get = new NativeFunction(handle, "void", ["pointer", "pointer"]);
          const value = Memory.alloc(92).writePointer(NULL);
          __system_property_get(Memory.allocUtf8String(name), value);
          return value.readCString() ?? void 0;
        }
      }
    })(Android || (Android = {}));
    NativeStruct = class {
      handle;
      constructor(handleOrWrapper) {
        if (handleOrWrapper instanceof NativePointer) {
          this.handle = handleOrWrapper;
        } else {
          this.handle = handleOrWrapper.handle;
        }
      }
      equals(other) {
        return this.handle.equals(other.handle);
      }
      isNull() {
        return this.handle.isNull();
      }
      asNullable() {
        return this.isNull() ? null : this;
      }
    };
    NativePointer.prototype.offsetOf = function(condition, depth) {
      depth ??= 512;
      for (let i = 0; depth > 0 ? i < depth : i < -depth; i++) {
        if (condition(depth > 0 ? this.add(i) : this.sub(i))) {
          return i;
        }
      }
      return null;
    };
    (function(UnityVersion2) {
      const pattern = /(6\d{3}|20\d{2}|\d)\.(\d)\.(\d{1,2})(?:[abcfp]|rc){0,2}\d?/;
      function find(string) {
        return string?.match(pattern)?.[0];
      }
      UnityVersion2.find = find;
      function gte(a, b) {
        return compare(a, b) >= 0;
      }
      UnityVersion2.gte = gte;
      function lt(a, b) {
        return compare(a, b) < 0;
      }
      UnityVersion2.lt = lt;
      function compare(a, b) {
        const aMatches = a.match(pattern);
        const bMatches = b.match(pattern);
        for (let i = 1; i <= 3; i++) {
          const a2 = Number(aMatches?.[i] ?? -1);
          const b2 = Number(bMatches?.[i] ?? -1);
          if (a2 > b2)
            return 1;
          else if (a2 < b2)
            return -1;
        }
        return 0;
      }
    })(UnityVersion || (UnityVersion = {}));
    (function(Il2Cpp3) {
      function alloc(size = Process.pointerSize) {
        return Il2Cpp3.exports.alloc(size);
      }
      Il2Cpp3.alloc = alloc;
      function free(pointer) {
        return Il2Cpp3.exports.free(pointer);
      }
      Il2Cpp3.free = free;
      function read(pointer, type) {
        switch (type.enumValue) {
          case Il2Cpp3.Type.Enum.BOOLEAN:
            return !!pointer.readS8();
          case Il2Cpp3.Type.Enum.BYTE:
            return pointer.readS8();
          case Il2Cpp3.Type.Enum.UBYTE:
            return pointer.readU8();
          case Il2Cpp3.Type.Enum.SHORT:
            return pointer.readS16();
          case Il2Cpp3.Type.Enum.USHORT:
            return pointer.readU16();
          case Il2Cpp3.Type.Enum.INT:
            return pointer.readS32();
          case Il2Cpp3.Type.Enum.UINT:
            return pointer.readU32();
          case Il2Cpp3.Type.Enum.CHAR:
            return pointer.readU16();
          case Il2Cpp3.Type.Enum.LONG:
            return pointer.readS64();
          case Il2Cpp3.Type.Enum.ULONG:
            return pointer.readU64();
          case Il2Cpp3.Type.Enum.FLOAT:
            return pointer.readFloat();
          case Il2Cpp3.Type.Enum.DOUBLE:
            return pointer.readDouble();
          case Il2Cpp3.Type.Enum.NINT:
          case Il2Cpp3.Type.Enum.NUINT:
            return pointer.readPointer();
          case Il2Cpp3.Type.Enum.POINTER:
            return new Il2Cpp3.Pointer(pointer.readPointer(), type.class.baseType);
          case Il2Cpp3.Type.Enum.VALUE_TYPE:
            return new Il2Cpp3.ValueType(pointer, type);
          case Il2Cpp3.Type.Enum.OBJECT:
          case Il2Cpp3.Type.Enum.CLASS:
            return new Il2Cpp3.Object(pointer.readPointer());
          case Il2Cpp3.Type.Enum.GENERIC_INSTANCE:
            return type.class.isValueType ? new Il2Cpp3.ValueType(pointer, type) : new Il2Cpp3.Object(pointer.readPointer());
          case Il2Cpp3.Type.Enum.STRING:
            return new Il2Cpp3.String(pointer.readPointer());
          case Il2Cpp3.Type.Enum.ARRAY:
          case Il2Cpp3.Type.Enum.NARRAY:
            return new Il2Cpp3.Array(pointer.readPointer());
        }
        raise(`couldn't read the value from ${pointer} using an unhandled or unknown type ${type.name} (${type.enumValue}), please file an issue`);
      }
      Il2Cpp3.read = read;
      function write(pointer, value, type) {
        switch (type.enumValue) {
          case Il2Cpp3.Type.Enum.BOOLEAN:
            return pointer.writeS8(+value);
          case Il2Cpp3.Type.Enum.BYTE:
            return pointer.writeS8(value);
          case Il2Cpp3.Type.Enum.UBYTE:
            return pointer.writeU8(value);
          case Il2Cpp3.Type.Enum.SHORT:
            return pointer.writeS16(value);
          case Il2Cpp3.Type.Enum.USHORT:
            return pointer.writeU16(value);
          case Il2Cpp3.Type.Enum.INT:
            return pointer.writeS32(value);
          case Il2Cpp3.Type.Enum.UINT:
            return pointer.writeU32(value);
          case Il2Cpp3.Type.Enum.CHAR:
            return pointer.writeU16(value);
          case Il2Cpp3.Type.Enum.LONG:
            return pointer.writeS64(value);
          case Il2Cpp3.Type.Enum.ULONG:
            return pointer.writeU64(value);
          case Il2Cpp3.Type.Enum.FLOAT:
            return pointer.writeFloat(value);
          case Il2Cpp3.Type.Enum.DOUBLE:
            return pointer.writeDouble(value);
          case Il2Cpp3.Type.Enum.NINT:
          case Il2Cpp3.Type.Enum.NUINT:
          case Il2Cpp3.Type.Enum.POINTER:
          case Il2Cpp3.Type.Enum.STRING:
          case Il2Cpp3.Type.Enum.ARRAY:
          case Il2Cpp3.Type.Enum.NARRAY:
            return pointer.writePointer(value);
          case Il2Cpp3.Type.Enum.VALUE_TYPE:
            return Memory.copy(pointer, value, type.class.valueTypeSize), pointer;
          case Il2Cpp3.Type.Enum.OBJECT:
          case Il2Cpp3.Type.Enum.CLASS:
          case Il2Cpp3.Type.Enum.GENERIC_INSTANCE:
            return value instanceof Il2Cpp3.ValueType ? (Memory.copy(pointer, value, type.class.valueTypeSize), pointer) : pointer.writePointer(value);
        }
        raise(`couldn't write value ${value} to ${pointer} using an unhandled or unknown type ${type.name} (${type.enumValue}), please file an issue`);
      }
      Il2Cpp3.write = write;
      function fromFridaValue(value, type) {
        if (globalThis.Array.isArray(value)) {
          const handle = Memory.alloc(type.class.valueTypeSize);
          const fields = type.class.fields.filter((_) => !_.isStatic);
          for (let i = 0; i < fields.length; i++) {
            const convertedValue = fromFridaValue(value[i], fields[i].type);
            write(handle.add(fields[i].offset).sub(Il2Cpp3.Object.headerSize), convertedValue, fields[i].type);
          }
          return new Il2Cpp3.ValueType(handle, type);
        } else if (value instanceof NativePointer) {
          if (type.isByReference) {
            return new Il2Cpp3.Reference(value, type);
          }
          switch (type.enumValue) {
            case Il2Cpp3.Type.Enum.POINTER:
              return new Il2Cpp3.Pointer(value, type.class.baseType);
            case Il2Cpp3.Type.Enum.STRING:
              return new Il2Cpp3.String(value);
            case Il2Cpp3.Type.Enum.CLASS:
            case Il2Cpp3.Type.Enum.GENERIC_INSTANCE:
            case Il2Cpp3.Type.Enum.OBJECT:
              return new Il2Cpp3.Object(value);
            case Il2Cpp3.Type.Enum.ARRAY:
            case Il2Cpp3.Type.Enum.NARRAY:
              return new Il2Cpp3.Array(value);
            default:
              return value;
          }
        } else if (type.enumValue == Il2Cpp3.Type.Enum.BOOLEAN) {
          return !!value;
        } else if (type.enumValue == Il2Cpp3.Type.Enum.VALUE_TYPE && type.class.isEnum) {
          return fromFridaValue([value], type);
        } else {
          return value;
        }
      }
      Il2Cpp3.fromFridaValue = fromFridaValue;
      function toFridaValue(value) {
        if (typeof value == "boolean") {
          return +value;
        } else if (value instanceof Il2Cpp3.ValueType) {
          if (value.type.class.isEnum) {
            return value.field("value__").value;
          } else {
            const _ = value.type.class.fields.filter((_2) => !_2.isStatic).map((_2) => toFridaValue(_2.bind(value).value));
            return _.length == 0 ? [0] : _;
          }
        } else {
          return value;
        }
      }
      Il2Cpp3.toFridaValue = toFridaValue;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      getter(Il2Cpp3, "module", () => {
        return tryModule() ?? raise("Could not find IL2CPP module");
      });
      async function initialize(blocking = false) {
        const module = tryModule() ?? await new Promise((resolve) => {
          const [moduleName, fallbackModuleName] = getExpectedModuleNames();
          const t0 = Date.now(), timeout = setInterval(() => {
            if (!globalThis.__ffecWaitLog || Date.now() - globalThis.__ffecWaitLog > 25000) { globalThis.__ffecWaitLog = Date.now(); bootLog("[ffec] still waiting for il2cpp (" + Math.round((Date.now() - t0) / 1000) + " s)"); }
          }, 3e4);
          const poll = setInterval(() => { const m = tryModule(); if (m) { clearInterval(poll); clearInterval(timeout); try { moduleObserver.detach(); } catch (e) {} resolve(m); } }, 250);
          const moduleObserver = Process.attachModuleObserver({
            onAdded(module2) {
              if (module2.name == moduleName || fallbackModuleName && module2.name == fallbackModuleName) {
                clearInterval(timeout); clearInterval(poll);
                setImmediate(() => {
                  resolve(module2);
                  moduleObserver.detach();
                });
              }
            }
          });
        });
        Reflect.defineProperty(Il2Cpp3, "module", { value: module });
        if (!globalThis.__ffecModLogged) { globalThis.__ffecModLogged = 1; try { bootLog("[ffec] il2cpp module found @" + module.base + " (" + module.path + "), corlib " + Il2Cpp3.exports.getCorlib()); } catch (e) { bootLog("[ffec] il2cpp module found, corlib: " + e); } }
        if (Il2Cpp3.exports.getCorlib().isNull()) {
          return await new Promise((resolve) => {
            const timeout = setInterval(() => {
              if (!Il2Cpp3.exports.getCorlib().isNull()) {
                clearInterval(timeout);
                bootLog("[ffec] il2cpp was already initializing; going on now it is ready");
                interceptor.detach();
                resolve(false);
              }
            }, 250);
            const interceptor = Interceptor.attach(Il2Cpp3.exports.initialize, {
              onEnter() {
                clearInterval(timeout);
              },
              onLeave() {
                interceptor.detach();
                blocking ? resolve(true) : setImmediate(() => resolve(false));
              }
            });
          });
        }
        return false;
      }
      Il2Cpp3.initialize = initialize;
      function tryModule() {
        const [moduleName, fallback] = getExpectedModuleNames();
        return Process.findModuleByName(moduleName) ?? Process.findModuleByName(fallback ?? moduleName) ?? (moduleName == "libil2cpp.so" ? ilModule() : null) ?? (Process.platform == "darwin" ? Process.findModuleByAddress(DebugSymbol.fromName("il2cpp_init").address) : void 0) ?? void 0;
      }
      function getExpectedModuleNames() {
        if (Il2Cpp3.$config.moduleName) {
          return [Il2Cpp3.$config.moduleName];
        }
        switch (Process.platform) {
          case "linux":
            return [Android.apiLevel ? "libil2cpp.so" : "GameAssembly.so"];
          case "windows":
            return ["GameAssembly.dll"];
          case "darwin":
            return ["UnityFramework", "GameAssembly.dylib"];
        }
        raise(`${Process.platform} is not supported yet`);
      }
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      function nullable(valueOrNull, klass) {
        const actualClass = typeof valueOrNull == "boolean" ? Il2Cpp3.corlib.class("System.Boolean") : typeof valueOrNull == "number" ? klass ?? Il2Cpp3.corlib.class("System.Int32") : valueOrNull instanceof Int64 ? Il2Cpp3.corlib.class("System.Int64") : valueOrNull instanceof UInt64 ? Il2Cpp3.corlib.class("System.UInt64") : valueOrNull instanceof NativePointer ? klass ?? Il2Cpp3.corlib.class("System.IntPtr") : valueOrNull instanceof Il2Cpp3.ValueType ? valueOrNull.type.class : klass ?? raise(`A class must be specified when constructing a nullable for value '${valueOrNull}'`);
        if (actualClass.isValueType == false) {
          raise(`Cannot create nullable value type out of a reference type '${actualClass.type.name}'`);
        }
        const inflatedClass = Il2Cpp3.corlib.class("System.Nullable`1").inflate(actualClass);
        const struct = new Il2Cpp3.ValueType(Memory.alloc(inflatedClass.valueTypeSize), inflatedClass.type);
        (struct.tryField("hasValue") ?? struct.field("has_value")).value = valueOrNull != null;
        if (valueOrNull != null) {
          struct.field("value").value = valueOrNull;
        }
        return struct;
      }
      Il2Cpp3.nullable = nullable;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      async function perform(block, flag = "bind") {
        let attachedThread = null;
        try {
          const isInMainThread = await Il2Cpp3.initialize(flag == "main");
          if (flag == "main" && !isInMainThread) {
            return perform(() => Il2Cpp3.mainThread.schedule(block), "free");
          }
          if (Il2Cpp3.currentThread == null) {
            attachedThread = Il2Cpp3.domain.attach();
          }
          if (flag == "bind" && attachedThread != null) {
            Script.bindWeak(globalThis, () => attachedThread?.detach());
          }
          const result = block();
          return result instanceof Promise ? await result : result;
        } catch (error) {
          bootLog("[ffec] perform failed: " + (error && error.stack || error));
          Script.nextTick((_) => {
            throw _;
          }, error);
          return Promise.reject(error);
        } finally {
          if (flag == "free" && attachedThread != null) {
            attachedThread.detach();
          }
        }
      }
      Il2Cpp3.perform = perform;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Tracer {
        /** @internal */
        #state = {
          depth: 0,
          buffer: [],
          history: /* @__PURE__ */ new Set(),
          flush: () => {
            if (this.#state.depth == 0) {
              const message = `
${this.#state.buffer.join("\n")}
`;
              if (this.#verbose) {
                inform(message);
              } else {
                const hash = Checksum.compute("md5", message);
                if (!this.#state.history.has(hash)) {
                  this.#state.history.add(hash);
                  inform(message);
                }
              }
              this.#state.buffer.length = 0;
            }
          }
        };
        /** @internal */
        #threadId = Il2Cpp3.mainThread.id;
        /** @internal */
        #verbose = false;
        /** @internal */
        #applier;
        /** @internal */
        #targets = [];
        /** @internal */
        #domain;
        /** @internal */
        #assemblies;
        /** @internal */
        #classes;
        /** @internal */
        #methods;
        /** @internal */
        #assemblyFilter;
        /** @internal */
        #classFilter;
        /** @internal */
        #methodFilter;
        /** @internal */
        #parameterFilter;
        constructor(applier) {
          this.#applier = applier;
        }
        /** */
        thread(thread) {
          this.#threadId = thread.id;
          return this;
        }
        /** Determines whether print duplicate logs. */
        verbose(value) {
          this.#verbose = value;
          return this;
        }
        /** Sets the application domain as the place where to find the target methods. */
        domain() {
          this.#domain = Il2Cpp3.domain;
          return this;
        }
        /** Sets the passed `assemblies` as the place where to find the target methods. */
        assemblies(...assemblies) {
          this.#assemblies = assemblies;
          return this;
        }
        /** Sets the passed `classes` as the place where to find the target methods. */
        classes(...classes) {
          this.#classes = classes;
          return this;
        }
        /** Sets the passed `methods` as the target methods. */
        methods(...methods) {
          this.#methods = methods;
          return this;
        }
        /** Filters the assemblies where to find the target methods. */
        filterAssemblies(filter) {
          this.#assemblyFilter = filter;
          return this;
        }
        /** Filters the classes where to find the target methods. */
        filterClasses(filter) {
          this.#classFilter = filter;
          return this;
        }
        /** Filters the target methods. */
        filterMethods(filter) {
          this.#methodFilter = filter;
          return this;
        }
        /** Filters the target methods. */
        filterParameters(filter) {
          this.#parameterFilter = filter;
          return this;
        }
        /** Commits the current changes by finding the target methods. */
        and() {
          const filterMethod = (method) => {
            if (this.#parameterFilter == void 0) {
              this.#targets.push(method);
              return;
            }
            for (const parameter of method.parameters) {
              if (this.#parameterFilter(parameter)) {
                this.#targets.push(method);
                break;
              }
            }
          };
          const filterMethods = (values) => {
            for (const method of values) {
              filterMethod(method);
            }
          };
          const filterClass = (klass) => {
            if (this.#methodFilter == void 0) {
              filterMethods(klass.methods);
              return;
            }
            for (const method of klass.methods) {
              if (this.#methodFilter(method)) {
                filterMethod(method);
              }
            }
          };
          const filterClasses = (values) => {
            for (const klass of values) {
              filterClass(klass);
            }
          };
          const filterAssembly = (assembly) => {
            if (this.#classFilter == void 0) {
              filterClasses(assembly.image.classes);
              return;
            }
            for (const klass of assembly.image.classes) {
              if (this.#classFilter(klass)) {
                filterClass(klass);
              }
            }
          };
          const filterAssemblies = (assemblies) => {
            for (const assembly of assemblies) {
              filterAssembly(assembly);
            }
          };
          const filterDomain = (domain) => {
            if (this.#assemblyFilter == void 0) {
              filterAssemblies(domain.assemblies);
              return;
            }
            for (const assembly of domain.assemblies) {
              if (this.#assemblyFilter(assembly)) {
                filterAssembly(assembly);
              }
            }
          };
          this.#methods ? filterMethods(this.#methods) : this.#classes ? filterClasses(this.#classes) : this.#assemblies ? filterAssemblies(this.#assemblies) : this.#domain ? filterDomain(this.#domain) : void 0;
          this.#assemblies = void 0;
          this.#classes = void 0;
          this.#methods = void 0;
          this.#assemblyFilter = void 0;
          this.#classFilter = void 0;
          this.#methodFilter = void 0;
          this.#parameterFilter = void 0;
          return this;
        }
        /** Starts tracing. */
        attach() {
          for (const target of this.#targets) {
            if (!target.virtualAddress.isNull()) {
              try {
                this.#applier(target, this.#state, this.#threadId);
              } catch (e) {
                switch (e.message) {
                  case /unable to intercept function at \w+; please file a bug/.exec(e.message)?.input:
                  case "already replaced this function":
                    break;
                  default:
                    throw e;
                }
              }
            }
          }
        }
      }
      Il2Cpp3.Tracer = Tracer;
      function trace(parameters = false) {
        const applier = () => (method, state, threadId) => {
          const paddedVirtualAddress = method.relativeVirtualAddress.toString(16).padStart(8, "0");
          Interceptor.attach(method.virtualAddress, {
            onEnter() {
              if (this.threadId == threadId) {
                state.buffer.push(`\x1B[2m0x${paddedVirtualAddress}\x1B[0m ${`\u2502 `.repeat(state.depth++)}\u250C\u2500\x1B[35m${method.class.type.name}::\x1B[1m${method.name}\x1B[0m\x1B[0m`);
              }
            },
            onLeave() {
              if (this.threadId == threadId) {
                state.buffer.push(`\x1B[2m0x${paddedVirtualAddress}\x1B[0m ${`\u2502 `.repeat(--state.depth)}\u2514\u2500\x1B[33m${method.class.type.name}::\x1B[1m${method.name}\x1B[0m\x1B[0m`);
                state.flush();
              }
            }
          });
        };
        const applierWithParameters = () => (method, state, threadId) => {
          const paddedVirtualAddress = method.relativeVirtualAddress.toString(16).padStart(8, "0");
          const parameterStartIndex = +method.nativeSignatureHasInstanceSlot;
          const callback = function(...args) {
            if (this.threadId == threadId) {
              const thisParameter = method.isStatic ? void 0 : new Il2Cpp3.Parameter("this", -1, method.class.type);
              const parameters2 = thisParameter ? [thisParameter].concat(method.parameters) : method.parameters;
              state.buffer.push(`\x1B[2m0x${paddedVirtualAddress}\x1B[0m ${`\u2502 `.repeat(state.depth++)}\u250C\u2500\x1B[35m${method.class.type.name}::\x1B[1m${method.name}\x1B[0m\x1B[0m(${parameters2.map((e) => `\x1B[32m${e.name}\x1B[0m = \x1B[31m${Il2Cpp3.fromFridaValue(args[e.position + parameterStartIndex], e.type)}\x1B[0m`).join(", ")})`);
            }
            const returnValue = method.nativeFunction(...args);
            if (this.threadId == threadId) {
              state.buffer.push(`\x1B[2m0x${paddedVirtualAddress}\x1B[0m ${`\u2502 `.repeat(--state.depth)}\u2514\u2500\x1B[33m${method.class.type.name}::\x1B[1m${method.name}\x1B[0m\x1B[0m${returnValue == void 0 ? "" : ` = \x1B[36m${Il2Cpp3.fromFridaValue(returnValue, method.returnType)}`}\x1B[0m`);
              state.flush();
            }
            return returnValue;
          };
          method.revert();
          const nativeCallback = new NativeCallback(callback, method.returnType.fridaAlias, method.fridaSignature);
          Interceptor.replace(method.virtualAddress, nativeCallback);
        };
        return new Il2Cpp3.Tracer(parameters ? applierWithParameters() : applier());
      }
      Il2Cpp3.trace = trace;
      function backtrace(mode) {
        const methods = Il2Cpp3.domain.assemblies.flatMap((_) => _.image.classes.flatMap((_2) => _2.methods.filter((_3) => !_3.virtualAddress.isNull()))).sort((_, __) => _.virtualAddress.compare(__.virtualAddress));
        const searchInsert = (target) => {
          let left = 0;
          let right = methods.length - 1;
          while (left <= right) {
            const pivot = Math.floor((left + right) / 2);
            const comparison = methods[pivot].virtualAddress.compare(target);
            if (comparison == 0) {
              return methods[pivot];
            } else if (comparison > 0) {
              right = pivot - 1;
            } else {
              left = pivot + 1;
            }
          }
          return methods[right];
        };
        const applier = () => (method, state, threadId) => {
          Interceptor.attach(method.virtualAddress, function() {
            if (this.threadId == threadId) {
              const handles = globalThis.Thread.backtrace(this.context, mode);
              handles.unshift(method.virtualAddress);
              for (const handle of handles) {
                if (handle.compare(Il2Cpp3.module.base) > 0 && handle.compare(Il2Cpp3.module.base.add(Il2Cpp3.module.size)) < 0) {
                  const method2 = searchInsert(handle);
                  if (method2) {
                    const offset = handle.sub(method2.virtualAddress);
                    if (offset.compare(4095) < 0) {
                      state.buffer.push(`\x1B[2m0x${method2.relativeVirtualAddress.toString(16).padStart(8, "0")}\x1B[0m\x1B[2m+0x${offset.toString(16).padStart(3, `0`)}\x1B[0m ${method2.class.type.name}::\x1B[1m${method2.name}\x1B[0m`);
                    }
                  }
                }
              }
              state.flush();
            }
          });
        };
        return new Il2Cpp3.Tracer(applier());
      }
      Il2Cpp3.backtrace = backtrace;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Array2 extends NativeStruct {
        /** Gets the Il2CppArray struct size, possibly equal to `Process.pointerSize * 4`. */
        static get headerSize() {
          return Il2Cpp3.corlib.class("System.Array").instanceSize;
        }
        /** @internal Gets a pointer to the first element of the current array. */
        get elements() {
          const array2 = Il2Cpp3.string("vfsfitvnm").object.method("ToCharArray", 0).invoke();
          const offset = Memory.scanSync(array2.handle, 255, "76 00 66 00 73 00 66 00 69 00 74 00 76 00 6e 00 6d 00")[0]?.address?.sub(array2.handle) ?? raise("couldn't find the elements offset in the native array struct");
          getter(Il2Cpp3.Array.prototype, "elements", function() {
            return new Il2Cpp3.Pointer(this.handle.add(offset), this.elementType);
          }, lazy);
          return this.elements;
        }
        /** Gets the size of the object encompassed by the current array. */
        get elementSize() {
          return this.elementType.class.arrayElementSize;
        }
        /** Gets the type of the object encompassed by the current array. */
        get elementType() {
          return this.object.class.type.class.baseType;
        }
        /** Gets the total number of elements in all the dimensions of the current array. */
        get length() {
          return Il2Cpp3.exports.arrayGetLength(this);
        }
        /** Gets the encompassing object of the current array. */
        get object() {
          return new Il2Cpp3.Object(this);
        }
        /** Gets the element at the specified index of the current array. */
        get(index) {
          if (index < 0 || index >= this.length) {
            raise(`cannot get element at index ${index} as the array length is ${this.length}`);
          }
          return this.elements.get(index);
        }
        /** Sets the element at the specified index of the current array. */
        set(index, value) {
          if (index < 0 || index >= this.length) {
            raise(`cannot set element at index ${index} as the array length is ${this.length}`);
          }
          this.elements.set(index, value);
        }
        /** */
        toString() {
          return this.isNull() ? "null" : `[${this.elements.read(this.length, 0)}]`;
        }
        /** Iterable. */
        *[Symbol.iterator]() {
          for (let i = 0; i < this.length; i++) {
            yield this.elements.get(i);
          }
        }
      }
      __decorate([
        lazy
      ], Array2.prototype, "elementSize", null);
      __decorate([
        lazy
      ], Array2.prototype, "elementType", null);
      __decorate([
        lazy
      ], Array2.prototype, "length", null);
      __decorate([
        lazy
      ], Array2.prototype, "object", null);
      __decorate([
        lazy
      ], Array2, "headerSize", null);
      Il2Cpp3.Array = Array2;
      function array(klass, lengthOrElements) {
        const length = typeof lengthOrElements == "number" ? lengthOrElements : lengthOrElements.length;
        const array2 = new Il2Cpp3.Array(Il2Cpp3.exports.arrayNew(klass, length));
        if (globalThis.Array.isArray(lengthOrElements)) {
          array2.elements.write(lengthOrElements);
        }
        return array2;
      }
      Il2Cpp3.array = array;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      let Assembly = class Assembly extends NativeStruct {
        /** Gets the image of this assembly. */
        get image() {
          if (Il2Cpp3.exports.assemblyGetImage.isNull()) {
            const runtimeModule = this.object.tryMethod("GetType", 1)?.invoke(Il2Cpp3.string("<Module>"))?.asNullable()?.tryMethod("get_Module")?.invoke() ?? this.object.tryMethod("GetModules", 1)?.invoke(false)?.get(0) ?? raise(`couldn't find the runtime module object of assembly ${this.name}`);
            return new Il2Cpp3.Image(runtimeModule.field("_impl").value);
          }
          return new Il2Cpp3.Image(Il2Cpp3.exports.assemblyGetImage(this));
        }
        /** Gets the name of this assembly. */
        get name() {
          return this.image.name.replace(".dll", "");
        }
        /** Gets the encompassing object of the current assembly. */
        get object() {
          for (const _ of Il2Cpp3.domain.object.method("GetAssemblies", 1).invoke(false)) {
            if (_.field("_mono_assembly").value.equals(this)) {
              return _;
            }
          }
          raise("couldn't find the object of the native assembly struct");
        }
      };
      __decorate([
        lazy
      ], Assembly.prototype, "name", null);
      __decorate([
        lazy
      ], Assembly.prototype, "object", null);
      Assembly = __decorate([
        recycle
      ], Assembly);
      Il2Cpp3.Assembly = Assembly;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      let Class = class Class extends NativeStruct {
        /** Gets the actual size of the instance of the current class. */
        get actualInstanceSize() {
          const SystemString = Il2Cpp3.corlib.class("System.String");
          const offset = SystemString.handle.offsetOf((_) => _.readInt() == SystemString.instanceSize - 2) ?? raise("couldn't find the actual instance size offset in the native class struct");
          getter(Il2Cpp3.Class.prototype, "actualInstanceSize", function() {
            return this.handle.add(offset).readS32();
          }, lazy);
          return this.actualInstanceSize;
        }
        /** Gets the array class which encompass the current class. */
        get arrayClass() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.classGetArrayClass(this, 1));
        }
        /** Gets the size of the object encompassed by the current array class. */
        get arrayElementSize() {
          return Il2Cpp3.exports.classGetArrayElementSize(this);
        }
        /** Gets the name of the assembly in which the current class is defined. */
        get assemblyName() {
          return Il2Cpp3.exports.classGetAssemblyName(this).readUtf8String().replace(".dll", "");
        }
        /** Gets the class that declares the current nested class. */
        get declaringClass() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.classGetDeclaringType(this)).asNullable();
        }
        /** Gets the encompassed type of this array, reference, pointer or enum type. */
        get baseType() {
          return new Il2Cpp3.Type(Il2Cpp3.exports.classGetBaseType(this)).asNullable();
        }
        /** Gets the class of the object encompassed or referred to by the current array, pointer or reference class. */
        get elementClass() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.classGetElementClass(this)).asNullable();
        }
        /** Gets the fields of the current class. */
        get fields() {
          return readNativeIterator((_) => Il2Cpp3.exports.classGetFields(this, _)).map((_) => new Il2Cpp3.Field(_));
        }
        /** Gets the flags of the current class. */
        get flags() {
          return Il2Cpp3.exports.classGetFlags(this);
        }
        /** Gets the full name (namespace + name) of the current class. */
        get fullName() {
          return this.namespace ? `${this.namespace}.${this.name}` : this.name;
        }
        /** Gets the generic class of the current class if the current class is inflated. */
        get genericClass() {
          const klass = this.image.tryClass(this.fullName)?.asNullable();
          return klass?.equals(this) ? null : klass ?? null;
        }
        /** Gets the generics parameters of this generic class. */
        get generics() {
          if (!this.isGeneric && !this.isInflated) {
            return [];
          }
          const types = this.type.object.method("GetGenericArguments").invoke();
          return globalThis.Array.from(types).map((_) => new Il2Cpp3.Class(Il2Cpp3.exports.classFromObject(_)));
        }
        /** Determines whether the GC has tracking references to the current class instances. */
        get hasReferences() {
          return !!Il2Cpp3.exports.classHasReferences(this);
        }
        /** Determines whether ther current class has a valid static constructor. */
        get hasStaticConstructor() {
          const staticConstructor = this.tryMethod(".cctor");
          return staticConstructor != null && !staticConstructor.virtualAddress.isNull();
        }
        /** Gets the image in which the current class is defined. */
        get image() {
          return new Il2Cpp3.Image(Il2Cpp3.exports.classGetImage(this));
        }
        /** Gets the size of the instance of the current class. */
        get instanceSize() {
          return Il2Cpp3.exports.classGetInstanceSize(this);
        }
        /** Determines whether the current class is abstract. */
        get isAbstract() {
          return !!Il2Cpp3.exports.classIsAbstract(this);
        }
        /** Determines whether the current class is blittable. */
        get isBlittable() {
          return !!Il2Cpp3.exports.classIsBlittable(this);
        }
        /** Determines whether the current class is an enumeration. */
        get isEnum() {
          return !!Il2Cpp3.exports.classIsEnum(this);
        }
        /** Determines whether the current class is a generic one. */
        get isGeneric() {
          return !!Il2Cpp3.exports.classIsGeneric(this);
        }
        /** Determines whether the current class is inflated. */
        get isInflated() {
          return !!Il2Cpp3.exports.classIsInflated(this);
        }
        /** Determines whether the current class is an interface. */
        get isInterface() {
          return !!Il2Cpp3.exports.classIsInterface(this);
        }
        /** Determines whether the current class is a struct. */
        get isStruct() {
          return this.isValueType && !this.isEnum;
        }
        /** Determines whether the current class is a value type. */
        get isValueType() {
          return !!Il2Cpp3.exports.classIsValueType(this);
        }
        /** Gets the interfaces implemented or inherited by the current class. */
        get interfaces() {
          return readNativeIterator((_) => Il2Cpp3.exports.classGetInterfaces(this, _)).map((_) => new Il2Cpp3.Class(_));
        }
        /** Gets the methods implemented by the current class. */
        get methods() {
          return readNativeIterator((_) => Il2Cpp3.exports.classGetMethods(this, _)).map((_) => new Il2Cpp3.Method(_));
        }
        /** Gets the name of the current class. */
        get name() {
          return Il2Cpp3.exports.classGetName(this).readUtf8String();
        }
        /** Gets the namespace of the current class. */
        get namespace() {
          return Il2Cpp3.exports.classGetNamespace(this).readUtf8String() || void 0;
        }
        /** Gets the classes nested inside the current class. */
        get nestedClasses() {
          return readNativeIterator((_) => Il2Cpp3.exports.classGetNestedClasses(this, _)).map((_) => new Il2Cpp3.Class(_));
        }
        /** Gets the class from which the current class directly inherits. */
        get parent() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.classGetParent(this)).asNullable();
        }
        /** Gets the pointer class of the current class. */
        get pointerClass() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.classFromObject(this.type.object.method("MakePointerType").invoke()));
        }
        /** Gets the rank (number of dimensions) of the current array class. */
        get rank() {
          let rank = 0;
          const name = this.name;
          for (let i = this.name.length - 1; i > 0; i--) {
            const c = name[i];
            if (c == "]")
              rank++;
            else if (c == "[" || rank == 0)
              break;
            else if (c == ",")
              rank++;
            else
              break;
          }
          return rank;
        }
        /** Gets a pointer to the static fields of the current class. */
        get staticFieldsData() {
          return Il2Cpp3.exports.classGetStaticFieldData(this);
        }
        /** Gets the size of the instance - as a value type - of the current class. */
        get valueTypeSize() {
          return Il2Cpp3.exports.classGetValueTypeSize(this, NULL);
        }
        /** Gets the type of the current class. */
        get type() {
          return new Il2Cpp3.Type(Il2Cpp3.exports.classGetType(this));
        }
        /** Allocates a new object of the current class. */
        alloc() {
          return new Il2Cpp3.Object(Il2Cpp3.exports.objectNew(this));
        }
        /** Gets the field identified by the given name. */
        field(name) {
          return this.tryField(name) ?? raise(`couldn't find field ${name} in class ${this.type.name}`);
        }
        /** Gets the hierarchy of the current class. */
        *hierarchy(options) {
          let klass = options?.includeCurrent ?? true ? this : this.parent;
          while (klass) {
            yield klass;
            klass = klass.parent;
          }
        }
        /** Builds a generic instance of the current generic class. */
        inflate(...classes) {
          if (!this.isGeneric) {
            raise(`cannot inflate class ${this.type.name} as it has no generic parameters`);
          }
          if (this.generics.length != classes.length) {
            raise(`cannot inflate class ${this.type.name} as it needs ${this.generics.length} generic parameter(s), not ${classes.length}`);
          }
          const types = classes.map((_) => _.type.object);
          const typeArray = Il2Cpp3.array(Il2Cpp3.corlib.class("System.Type"), types);
          const inflatedType = this.type.object.method("MakeGenericType", 1).invoke(typeArray);
          return new Il2Cpp3.Class(Il2Cpp3.exports.classFromObject(inflatedType));
        }
        /** Calls the static constructor of the current class. */
        initialize() {
          Il2Cpp3.exports.classInitialize(this);
          return this;
        }
        /** Determines whether an instance of `other` class can be assigned to a variable of the current type. */
        isAssignableFrom(other) {
          return !!Il2Cpp3.exports.classIsAssignableFrom(this, other);
        }
        /** Determines whether the current class derives from `other` class. */
        isSubclassOf(other, checkInterfaces) {
          return !!Il2Cpp3.exports.classIsSubclassOf(this, other, +checkInterfaces);
        }
        /** Gets the method identified by the given name and parameter count. */
        method(name, parameterCount = -1) {
          return this.tryMethod(name, parameterCount) ?? raise(`couldn't find method ${name} in class ${this.type.name}`);
        }
        /** Gets the nested class with the given name. */
        nested(name) {
          return this.tryNested(name) ?? raise(`couldn't find nested class ${name} in class ${this.type.name}`);
        }
        /** Allocates a new object of the current class and calls its default constructor. */
        new() {
          const object = this.alloc();
          const exceptionArray = Memory.alloc(Process.pointerSize);
          Il2Cpp3.exports.objectInitialize(object, exceptionArray);
          const exception = exceptionArray.readPointer();
          if (!exception.isNull()) {
            raise(new Il2Cpp3.Object(exception).toString());
          }
          return object;
        }
        /** Gets the field with the given name. */
        tryField(name) {
          return new Il2Cpp3.Field(Il2Cpp3.exports.classGetFieldFromName(this, Memory.allocUtf8String(name))).asNullable();
        }
        /** Gets the method with the given name and parameter count. */
        tryMethod(name, parameterCount = -1) {
          return new Il2Cpp3.Method(Il2Cpp3.exports.classGetMethodFromName(this, Memory.allocUtf8String(name), parameterCount)).asNullable();
        }
        /** Gets the nested class with the given name. */
        tryNested(name) {
          return this.nestedClasses.find((_) => _.name == name);
        }
        /** */
        toString() {
          const inherited = [this.parent].concat(this.interfaces);
          return `// ${this.assemblyName}
${this.isEnum ? `enum` : this.isStruct ? `struct` : this.isInterface ? `interface` : `class`} ${this.type.name}${inherited ? ` : ${inherited.map((_) => _?.type.name).join(`, `)}` : ``}
{
    ${this.fields.join(`
    `)}
    ${this.methods.join(`
    `)}
}`;
        }
        /** Executes a callback for every defined class. */
        static enumerate(block) {
          const callback = new NativeCallback((_) => block(new Il2Cpp3.Class(_)), "void", ["pointer", "pointer"]);
          return Il2Cpp3.exports.classForEach(callback, NULL);
        }
      };
      __decorate([
        lazy
      ], Class.prototype, "arrayClass", null);
      __decorate([
        lazy
      ], Class.prototype, "arrayElementSize", null);
      __decorate([
        lazy
      ], Class.prototype, "assemblyName", null);
      __decorate([
        lazy
      ], Class.prototype, "declaringClass", null);
      __decorate([
        lazy
      ], Class.prototype, "baseType", null);
      __decorate([
        lazy
      ], Class.prototype, "elementClass", null);
      __decorate([
        lazy
      ], Class.prototype, "fields", null);
      __decorate([
        lazy
      ], Class.prototype, "flags", null);
      __decorate([
        lazy
      ], Class.prototype, "fullName", null);
      __decorate([
        lazy
      ], Class.prototype, "generics", null);
      __decorate([
        lazy
      ], Class.prototype, "hasReferences", null);
      __decorate([
        lazy
      ], Class.prototype, "hasStaticConstructor", null);
      __decorate([
        lazy
      ], Class.prototype, "image", null);
      __decorate([
        lazy
      ], Class.prototype, "instanceSize", null);
      __decorate([
        lazy
      ], Class.prototype, "isAbstract", null);
      __decorate([
        lazy
      ], Class.prototype, "isBlittable", null);
      __decorate([
        lazy
      ], Class.prototype, "isEnum", null);
      __decorate([
        lazy
      ], Class.prototype, "isGeneric", null);
      __decorate([
        lazy
      ], Class.prototype, "isInflated", null);
      __decorate([
        lazy
      ], Class.prototype, "isInterface", null);
      __decorate([
        lazy
      ], Class.prototype, "isValueType", null);
      __decorate([
        lazy
      ], Class.prototype, "interfaces", null);
      __decorate([
        lazy
      ], Class.prototype, "methods", null);
      __decorate([
        lazy
      ], Class.prototype, "name", null);
      __decorate([
        lazy
      ], Class.prototype, "namespace", null);
      __decorate([
        lazy
      ], Class.prototype, "nestedClasses", null);
      __decorate([
        lazy
      ], Class.prototype, "parent", null);
      __decorate([
        lazy
      ], Class.prototype, "pointerClass", null);
      __decorate([
        lazy
      ], Class.prototype, "rank", null);
      __decorate([
        lazy
      ], Class.prototype, "staticFieldsData", null);
      __decorate([
        lazy
      ], Class.prototype, "valueTypeSize", null);
      __decorate([
        lazy
      ], Class.prototype, "type", null);
      Class = __decorate([
        recycle
      ], Class);
      Il2Cpp3.Class = Class;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      function delegate(klass, block) {
        const SystemDelegate = Il2Cpp3.corlib.class("System.Delegate");
        const SystemMulticastDelegate = Il2Cpp3.corlib.class("System.MulticastDelegate");
        if (!SystemDelegate.isAssignableFrom(klass)) {
          raise(`cannot create a delegate for ${klass.type.name} as it's a non-delegate class`);
        }
        if (klass.equals(SystemDelegate) || klass.equals(SystemMulticastDelegate)) {
          raise(`cannot create a delegate for neither ${SystemDelegate.type.name} nor ${SystemMulticastDelegate.type.name}, use a subclass instead`);
        }
        const delegate2 = klass.alloc();
        const key = delegate2.handle.toString();
        const Invoke = delegate2.tryMethod("Invoke") ?? raise(`cannot create a delegate for ${klass.type.name}, there is no Invoke method`);
        delegate2.method(".ctor").invoke(delegate2, Invoke.handle);
        const callback = Invoke.wrap(block);
        delegate2.field("method_ptr").value = callback;
        delegate2.field("invoke_impl").value = callback;
        Il2Cpp3._callbacksToKeepAlive[key] = callback;
        return delegate2;
      }
      Il2Cpp3.delegate = delegate;
      Il2Cpp3._callbacksToKeepAlive = {};
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      let Domain = class Domain extends NativeStruct {
        /** Gets the assemblies that have been loaded into the execution context of the application domain. */
        get assemblies() {
          let handles = readNativeList((_) => Il2Cpp3.exports.domainGetAssemblies(this, _));
          if (handles.length == 0) {
            const assemblyObjects = this.object.method("GetAssemblies").overload().invoke();
            handles = globalThis.Array.from(assemblyObjects).map((_) => _.field("_mono_assembly").value);
          }
          return handles.map((_) => new Il2Cpp3.Assembly(_));
        }
        /** Gets the encompassing object of the application domain. */
        get object() {
          return Il2Cpp3.corlib.class("System.AppDomain").method("get_CurrentDomain").invoke();
        }
        /** Opens and loads the assembly with the given name. */
        assembly(name) {
          return this.tryAssembly(name) ?? raise(`couldn't find assembly ${name}`);
        }
        /** Attached a new thread to the application domain. */
        attach() {
          return new Il2Cpp3.Thread(Il2Cpp3.exports.threadAttach(this));
        }
        /** Opens and loads the assembly with the given name. */
        tryAssembly(name) {
          return new Il2Cpp3.Assembly(Il2Cpp3.exports.domainGetAssemblyFromName(this, Memory.allocUtf8String(name))).asNullable();
        }
      };
      __decorate([
        lazy
      ], Domain.prototype, "assemblies", null);
      __decorate([
        lazy
      ], Domain.prototype, "object", null);
      Domain = __decorate([
        recycle
      ], Domain);
      Il2Cpp3.Domain = Domain;
      getter(Il2Cpp3, "domain", () => {
        return new Il2Cpp3.Domain(Il2Cpp3.exports.domainGet());
      }, lazy);
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Field extends NativeStruct {
        /** Gets the class in which this field is defined. */
        get class() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.fieldGetClass(this));
        }
        /** Gets the flags of the current field. */
        get flags() {
          return Il2Cpp3.exports.fieldGetFlags(this);
        }
        /** Determines whether this field value is known at compile time. */
        get isLiteral() {
          return (this.flags & 64) != 0;
        }
        /** Determines whether this field is static. */
        get isStatic() {
          return (this.flags & 16) != 0;
        }
        /** Determines whether this field is thread static. */
        get isThreadStatic() {
          const offset = Il2Cpp3.corlib.class("System.AppDomain").field("type_resolve_in_progress").offset;
          getter(Il2Cpp3.Field.prototype, "isThreadStatic", function() {
            return this.offset == offset;
          }, lazy);
          return this.isThreadStatic;
        }
        /** Gets the access modifier of this field. */
        get modifier() {
          switch (this.flags & 7) {
            case 1:
              return "private";
            case 2:
              return "private protected";
            case 3:
              return "internal";
            case 4:
              return "protected";
            case 5:
              return "protected internal";
            case 6:
              return "public";
          }
        }
        /** Gets the name of this field. */
        get name() {
          return Il2Cpp3.exports.fieldGetName(this).readUtf8String();
        }
        /** Gets the offset of this field, calculated as the difference with its owner virtual address. */
        get offset() {
          return Il2Cpp3.exports.fieldGetOffset(this);
        }
        /** Gets the type of this field. */
        get type() {
          return new Il2Cpp3.Type(Il2Cpp3.exports.fieldGetType(this));
        }
        /** Gets the value of this field. */
        get value() {
          if (!this.isStatic) {
            raise(`cannot access instance field ${this.class.type.name}::${this.name} from a class, use an object instead`);
          }
          const handle = Memory.alloc(Process.pointerSize);
          Il2Cpp3.exports.fieldGetStaticValue(this.handle, handle);
          return Il2Cpp3.read(handle, this.type);
        }
        /** Sets the value of this field. Thread static or literal values cannot be altered yet. */
        set value(value) {
          if (!this.isStatic) {
            raise(`cannot access instance field ${this.class.type.name}::${this.name} from a class, use an object instead`);
          }
          if (this.isThreadStatic || this.isLiteral) {
            raise(`cannot write the value of field ${this.name} as it's thread static or literal`);
          }
          const handle = (
            // pointer-like values should be passed as-is, but boxed
            // value types (primitives included) must be unboxed first
            value instanceof Il2Cpp3.Object && this.type.class.isValueType ? value.unbox() : value instanceof NativeStruct ? value.handle : value instanceof NativePointer ? value : Il2Cpp3.write(Memory.alloc(this.type.class.valueTypeSize), value, this.type)
          );
          Il2Cpp3.exports.fieldSetStaticValue(this.handle, handle);
        }
        /** */
        toString() {
          return `${this.isThreadStatic ? `[ThreadStatic] ` : ``}${this.isStatic ? `static ` : ``}${this.type.name} ${this.name}${this.isLiteral ? ` = ${this.type.class.isEnum ? Il2Cpp3.read(this.value.handle, this.type.class.baseType) : this.value}` : ``};${this.isThreadStatic || this.isLiteral ? `` : ` // 0x${this.offset.toString(16)}`}`;
        }
        /**
         * @internal
         * Binds the current field to a {@link Il2Cpp.Object} or a
         * {@link Il2Cpp.ValueType} (also known as *instances*), so that it is
         * possible to retrieve its value - see {@link Il2Cpp.Field.value} for
         * details. \
         * Binding a static field is forbidden.
         */
        bind(instance) {
          if (this.isStatic) {
            raise(`cannot bind static field ${this.class.type.name}::${this.name} to an instance`);
          }
          const offset = this.offset - (instance instanceof Il2Cpp3.ValueType ? Il2Cpp3.Object.headerSize : 0);
          return new Proxy(this, {
            get(target, property) {
              if (property == "value") {
                return Il2Cpp3.read(instance.handle.add(offset), target.type);
              }
              return Reflect.get(target, property);
            },
            set(target, property, value) {
              if (property == "value") {
                Il2Cpp3.write(instance.handle.add(offset), value, target.type);
                return true;
              }
              return Reflect.set(target, property, value);
            }
          });
        }
      }
      __decorate([
        lazy
      ], Field.prototype, "class", null);
      __decorate([
        lazy
      ], Field.prototype, "flags", null);
      __decorate([
        lazy
      ], Field.prototype, "isLiteral", null);
      __decorate([
        lazy
      ], Field.prototype, "isStatic", null);
      __decorate([
        lazy
      ], Field.prototype, "isThreadStatic", null);
      __decorate([
        lazy
      ], Field.prototype, "modifier", null);
      __decorate([
        lazy
      ], Field.prototype, "name", null);
      __decorate([
        lazy
      ], Field.prototype, "offset", null);
      __decorate([
        lazy
      ], Field.prototype, "type", null);
      Il2Cpp3.Field = Field;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class GCHandle {
        handle;
        /** @internal */
        constructor(handle) {
          this.handle = handle;
        }
        /** Gets the object associated to this handle. */
        get target() {
          return new Il2Cpp3.Object(Il2Cpp3.exports.gcHandleGetTarget(this.handle)).asNullable();
        }
        /** Frees this handle. */
        free() {
          return Il2Cpp3.exports.gcHandleFree(this.handle);
        }
      }
      Il2Cpp3.GCHandle = GCHandle;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      let Image = class Image extends NativeStruct {
        /** Gets the assembly in which the current image is defined. */
        get assembly() {
          return new Il2Cpp3.Assembly(Il2Cpp3.exports.imageGetAssembly(this));
        }
        /** Gets the amount of classes defined in this image. */
        get classCount() {
          if (Il2Cpp3.exports.imageGetClassCount.isNull()) {
            return this.classes.length;
          } else {
            return Il2Cpp3.exports.imageGetClassCount(this);
          }
        }
        /** Gets the classes defined in this image. */
        get classes() {
          if (Il2Cpp3.exports.imageGetClass.isNull()) {
            const types = this.assembly.object.method("GetTypes").invoke(false);
            const classes = globalThis.Array.from(types, (_) => new Il2Cpp3.Class(Il2Cpp3.exports.classFromObject(_)));
            const Module = this.tryClass("<Module>");
            if (Module) {
              classes.unshift(Module);
            }
            return classes;
          } else {
            return globalThis.Array.from(globalThis.Array(this.classCount), (_, i) => new Il2Cpp3.Class(Il2Cpp3.exports.imageGetClass(this, i)));
          }
        }
        /** Gets the name of this image. */
        get name() {
          return Il2Cpp3.exports.imageGetName(this).readUtf8String();
        }
        /** Gets the class with the specified name defined in this image. */
        class(name) {
          return this.tryClass(name) ?? raise(`couldn't find class ${name} in assembly ${this.name}`);
        }
        /** Gets the class with the specified name defined in this image. */
        tryClass(name) {
          const dotIndex = name.lastIndexOf(".");
          const classNamespace = Memory.allocUtf8String(dotIndex == -1 ? "" : name.slice(0, dotIndex));
          const className = Memory.allocUtf8String(name.slice(dotIndex + 1));
          return new Il2Cpp3.Class(Il2Cpp3.exports.classFromName(this, classNamespace, className)).asNullable();
        }
      };
      __decorate([
        lazy
      ], Image.prototype, "assembly", null);
      __decorate([
        lazy
      ], Image.prototype, "classCount", null);
      __decorate([
        lazy
      ], Image.prototype, "classes", null);
      __decorate([
        lazy
      ], Image.prototype, "name", null);
      Image = __decorate([
        recycle
      ], Image);
      Il2Cpp3.Image = Image;
      getter(Il2Cpp3, "corlib", () => {
        return new Il2Cpp3.Image(Il2Cpp3.exports.getCorlib());
      }, lazy);
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class MemorySnapshot extends NativeStruct {
        /** Captures a memory snapshot. */
        static capture() {
          return new Il2Cpp3.MemorySnapshot();
        }
        /** Creates a memory snapshot with the given handle. */
        constructor(handle = Il2Cpp3.exports.memorySnapshotCapture()) {
          super(handle);
        }
        /** Gets any initialized class. */
        get classes() {
          return readNativeIterator((_) => Il2Cpp3.exports.memorySnapshotGetClasses(this, _)).map((_) => new Il2Cpp3.Class(_));
        }
        /** Gets the objects tracked by this memory snapshot. */
        get objects() {
          return readNativeList((_) => Il2Cpp3.exports.memorySnapshotGetObjects(this, _)).filter((_) => !_.isNull()).map((_) => new Il2Cpp3.Object(_));
        }
        /** Frees this memory snapshot. */
        free() {
          Il2Cpp3.exports.memorySnapshotFree(this);
        }
      }
      __decorate([
        lazy
      ], MemorySnapshot.prototype, "classes", null);
      __decorate([
        lazy
      ], MemorySnapshot.prototype, "objects", null);
      Il2Cpp3.MemorySnapshot = MemorySnapshot;
      function memorySnapshot(block) {
        const memorySnapshot2 = Il2Cpp3.MemorySnapshot.capture();
        const result = block(memorySnapshot2);
        memorySnapshot2.free();
        return result;
      }
      Il2Cpp3.memorySnapshot = memorySnapshot;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Method extends NativeStruct {
        /** Gets the class in which this method is defined. */
        get class() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.methodGetClass(this));
        }
        /** Gets the flags of the current method. */
        get flags() {
          return Il2Cpp3.exports.methodGetFlags(this, NULL);
        }
        /** Gets the implementation flags of the current method. */
        get implementationFlags() {
          const implementationFlagsPointer = Memory.alloc(Process.pointerSize);
          Il2Cpp3.exports.methodGetFlags(this, implementationFlagsPointer);
          return implementationFlagsPointer.readU32();
        }
        /** */
        get fridaSignature() {
          const types = [];
          for (const parameter of this.parameters) {
            types.push(parameter.type.fridaAlias);
          }
          if (this.nativeSignatureHasInstanceSlot) {
            types.unshift("pointer");
          }
          if (this.isInflated) {
            types.push("pointer");
          }
          return types;
        }
        /** Gets the generic parameters of this generic method. */
        get generics() {
          if (!this.isGeneric) {
            return [];
          }
          const types = this.object.method("GetGenericArguments").invoke();
          return globalThis.Array.from(types).map((_) => new Il2Cpp3.Class(Il2Cpp3.exports.classFromObject(_)));
        }
        /** Determines whether this method is external. */
        get isExternal() {
          return (this.implementationFlags & 4096) != 0;
        }
        /** Determines whether this method is generic. */
        get isGeneric() {
          return !!Il2Cpp3.exports.methodIsGeneric(this);
        }
        /** Determines whether this method is inflated (generic with a concrete type parameter). */
        get isInflated() {
          return !!Il2Cpp3.exports.methodIsInflated(this);
        }
        /** Determines whether this method is static. */
        get isStatic() {
          return !Il2Cpp3.exports.methodIsInstance(this);
        }
        /** Determines whether this method is synchronized. */
        get isSynchronized() {
          return (this.implementationFlags & 32) != 0;
        }
        /** Gets the access modifier of this method. */
        get modifier() {
          switch (this.flags & 7) {
            case 1:
              return "private";
            case 2:
              return "private protected";
            case 3:
              return "internal";
            case 4:
              return "protected";
            case 5:
              return "protected internal";
            case 6:
              return "public";
          }
        }
        /** Gets the name of this method. */
        get name() {
          return Il2Cpp3.exports.methodGetName(this).readUtf8String();
        }
        /** @internal */
        get nativeFunction() {
          return new NativeFunction(this.virtualAddress, this.returnType.fridaAlias, this.fridaSignature);
        }
        /** @internal */
        get nativeSignatureHasInstanceSlot() {
          return !this.isStatic || staticMethodsRequireInstanceParam();
        }
        /** Gets the encompassing object of the current method. */
        get object() {
          return new Il2Cpp3.Object(Il2Cpp3.exports.methodGetObject(this, NULL));
        }
        /** Gets the amount of parameters of this method. */
        get parameterCount() {
          return Il2Cpp3.exports.methodGetParameterCount(this);
        }
        /** Gets the parameters of this method. */
        get parameters() {
          return globalThis.Array.from(globalThis.Array(this.parameterCount), (_, i) => {
            const parameterName = Il2Cpp3.exports.methodGetParameterName(this, i).readUtf8String();
            const parameterType = Il2Cpp3.exports.methodGetParameterType(this, i);
            return new Il2Cpp3.Parameter(parameterName, i, new Il2Cpp3.Type(parameterType));
          });
        }
        /** Gets the relative virtual address (RVA) of this method. */
        get relativeVirtualAddress() {
          return this.virtualAddress.sub(Il2Cpp3.module.base);
        }
        /** Gets the return type of this method. */
        get returnType() {
          return new Il2Cpp3.Type(Il2Cpp3.exports.methodGetReturnType(this));
        }
        /** Gets the virtual address (VA) of this method. */
        get virtualAddress() {
          const offset = virtualAddressOffset();
          getter(Il2Cpp3.Method.prototype, "virtualAddress", function() {
            return this.handle.add(offset).readPointer();
          }, lazy);
          Il2Cpp3.corlib.class("System.Reflection.Module").method(".cctor").invoke();
          return this.virtualAddress;
        }
        /** Replaces the body of this method. */
        set implementation(block) {
          try {
            Interceptor.replace(this.virtualAddress, this.wrap(block));
          } catch (e) {
            switch (e.message) {
              case "access violation accessing 0x0":
                raise(`couldn't set implementation for method ${this.name} as it has a NULL virtual address`);
              case /unable to intercept function at \w+; please file a bug/.exec(e.message)?.input:
                warn(`couldn't set implementation for method ${this.name} as it may be a thunk`);
                break;
              case "already replaced this function":
                warn(`couldn't set implementation for method ${this.name} as it has already been replaced by a thunk`);
                break;
              default:
                throw e;
            }
          }
        }
        /** Creates a generic instance of the current generic method. */
        inflate(...classes) {
          if (!this.isGeneric || this.generics.length != classes.length) {
            for (const method of this.overloads()) {
              if (method.isGeneric && method.generics.length == classes.length) {
                return method.inflate(...classes);
              }
            }
            raise(`could not find inflatable signature of method ${this.name} with ${classes.length} generic parameter(s)`);
          }
          const types = classes.map((_) => _.type.object);
          const typeArray = Il2Cpp3.array(Il2Cpp3.corlib.class("System.Type"), types);
          const inflatedMethodObject = this.object.method("MakeGenericMethod", 1).invoke(typeArray);
          return new Il2Cpp3.Method(inflatedMethodObject.field("mhandle").value);
        }
        /** Invokes this method. */
        invoke(...parameters) {
          if (!this.isStatic) {
            raise(`cannot invoke non-static method ${this.name} as it must be invoked throught a Il2Cpp.Object, not a Il2Cpp.Class`);
          }
          return this.invokeRaw(NULL, ...parameters);
        }
        /** @internal */
        invokeRaw(instance, ...parameters) {
          const allocatedParameters = parameters.map(Il2Cpp3.toFridaValue);
          if (this.nativeSignatureHasInstanceSlot) {
            allocatedParameters.unshift(instance);
          }
          if (this.isInflated) {
            allocatedParameters.push(this.handle);
          }
          try {
            const returnValue = this.nativeFunction(...allocatedParameters);
            return Il2Cpp3.fromFridaValue(returnValue, this.returnType);
          } catch (e) {
            if (e == null) {
              raise("an unexpected native invocation exception occurred, this is due to parameter types mismatch");
            }
            switch (e.message) {
              case "bad argument count":
                raise(`couldn't invoke method ${this.name} as it needs ${this.parameterCount} parameter(s), not ${parameters.length}`);
              case "expected a pointer":
              case "expected number":
              case "expected array with fields":
                raise(`couldn't invoke method ${this.name} using incorrect parameter types`);
            }
            throw e;
          }
        }
        /** Gets the overloaded method with the given parameter types. */
        overload(...typeNamesOrClasses) {
          const method = this.tryOverload(...typeNamesOrClasses);
          return method ?? raise(`couldn't find overloaded method ${this.name}(${typeNamesOrClasses.map((_) => _ instanceof Il2Cpp3.Class ? _.type.name : _)})`);
        }
        /** @internal */
        *overloads() {
          for (const klass of this.class.hierarchy()) {
            for (const method of klass.methods) {
              if (this.name == method.name) {
                yield method;
              }
            }
          }
        }
        /** Gets the parameter with the given name. */
        parameter(name) {
          return this.tryParameter(name) ?? raise(`couldn't find parameter ${name} in method ${this.name}`);
        }
        /** Restore the original method implementation. */
        revert() {
          Interceptor.revert(this.virtualAddress);
          Interceptor.flush();
        }
        /** Gets the overloaded method with the given parameter types. */
        tryOverload(...typeNamesOrClasses) {
          const minScore = typeNamesOrClasses.length * 1;
          const maxScore = typeNamesOrClasses.length * 2;
          let candidate = void 0;
          loop: for (const method of this.overloads()) {
            if (method.parameterCount != typeNamesOrClasses.length)
              continue;
            let score = 0;
            let i = 0;
            for (const parameter of method.parameters) {
              const desiredTypeNameOrClass = typeNamesOrClasses[i];
              if (desiredTypeNameOrClass instanceof Il2Cpp3.Class) {
                if (parameter.type.is(desiredTypeNameOrClass.type)) {
                  score += 2;
                } else if (parameter.type.class.isAssignableFrom(desiredTypeNameOrClass)) {
                  score += 1;
                } else {
                  continue loop;
                }
              } else if (parameter.type.name == desiredTypeNameOrClass) {
                score += 2;
              } else {
                continue loop;
              }
              i++;
            }
            if (score < minScore) {
              continue;
            } else if (score == maxScore) {
              return method;
            } else if (candidate == void 0 || score > candidate[0]) {
              candidate = [score, method];
            } else if (score == candidate[0]) {
              let i2 = 0;
              for (const parameter of candidate[1].parameters) {
                if (parameter.type.class.isAssignableFrom(method.parameters[i2].type.class)) {
                  candidate = [score, method];
                  continue loop;
                }
                i2++;
              }
            }
          }
          return candidate?.[1];
        }
        /** Gets the parameter with the given name. */
        tryParameter(name) {
          return this.parameters.find((_) => _.name == name);
        }
        /** */
        toString() {
          return `${this.isStatic ? `static ` : ``}${this.returnType.name} ${this.name}${this.generics.length > 0 ? `<${this.generics.map((_) => _.type.name).join(",")}>` : ""}(${this.parameters.join(`, `)});${this.virtualAddress.isNull() ? `` : ` // 0x${this.relativeVirtualAddress.toString(16).padStart(8, `0`)}`}`;
        }
        /**
         * @internal
         * Binds the current method to a {@link Il2Cpp.Object} or a
         * {@link Il2Cpp.ValueType} (also known as *instances*), so that it is
         * possible to invoke it - see {@link Il2Cpp.Method.invoke} for
         * details. \
         * Binding a static method is forbidden.
         */
        bind(instance) {
          if (this.isStatic) {
            raise(`cannot bind static method ${this.class.type.name}::${this.name} to an instance`);
          }
          return new Proxy(this, {
            get(target, property, receiver) {
              switch (property) {
                case "invoke":
                  const handle = instance instanceof Il2Cpp3.ValueType ? target.class.isValueType ? instance.handle.sub(structMethodsRequireObjectInstances() ? Il2Cpp3.Object.headerSize : 0) : raise(`cannot invoke method ${target.class.type.name}::${target.name} against a value type, you must box it first`) : target.class.isValueType ? instance.handle.add(structMethodsRequireObjectInstances() ? 0 : Il2Cpp3.Object.headerSize) : instance.handle;
                  return target.invokeRaw.bind(target, handle);
                case "overloads":
                  return function* () {
                    for (const method of target[property]()) {
                      if (!method.isStatic) {
                        yield method;
                      }
                    }
                  };
                case "inflate":
                case "overload":
                case "tryOverload":
                  const member = Reflect.get(target, property).bind(receiver);
                  return function(...args) {
                    return member(...args)?.bind(instance);
                  };
              }
              return Reflect.get(target, property);
            }
          });
        }
        /** @internal */
        wrap(block) {
          const parameterStartIndex = +this.nativeSignatureHasInstanceSlot;
          return new NativeCallback((...args) => {
            const thisObject = this.isStatic ? this.class : this.class.isValueType ? new Il2Cpp3.ValueType(args[0].add(structMethodsRequireObjectInstances() ? Il2Cpp3.Object.headerSize : 0), this.class.type) : new Il2Cpp3.Object(args[0]);
            const parameters = this.parameters.map((_, i) => Il2Cpp3.fromFridaValue(args[i + parameterStartIndex], _.type));
            const result = block.call(thisObject, ...parameters);
            return Il2Cpp3.toFridaValue(result);
          }, this.returnType.fridaAlias, this.fridaSignature);
        }
        /**
         * Attempts to find a {@link Il2Cpp.Method} given its virtual address, that is, the native
         * function's first instruction address.
         *
         * Please note that different generic methods (or methods belonging to generic classes) may
         * share the same virtual address due to IL2CPP generic sharing: as a consequence, an
         * unexpected `Il2Cpp.Method` might be returned. However, such shared virtual addresses are
         * not actually invocable, so any address taken from runtime execution (e.g. from tracing)
         * is not affected.
         *
         * To resolve a method from any address within the native function body, use
         * {@link Il2Cpp.Method.fromAnyAddress}.
         * ```ts
         * const virtualAddress: NativePointer = ...;
         * Il2Cpp.Method.fromVirtualAddress(virtualAddress);
         * ```
         */
        static fromVirtualAddress(virtualAddress) {
          return this.tryFromVirtualAddress(virtualAddress) ?? raise(`couldn't find method at virtual address ${virtualAddress}`);
        }
        /**
         * Just like {@link Il2Cpp.Method.fromVirtualAddress}, but returns `undefined` if no method
         * is found.
         * ```ts
         * const virtualAddress: NativePointer = ...;
         * Il2Cpp.Method.tryFromVirtualAddress(virtualAddress);
         * ```
         */
        static tryFromVirtualAddress(virtualAddress) {
          if (virtualAddress.isNull()) {
            raise("method virtual address cannot be null");
          }
          const rangeProvider = function* () {
            yield* rangesHavingMethodDefinitionsCache.values();
            yield* Process.enumerateRanges("rw-").filter((_) => _.file == void 0);
          };
          for (const range of rangeProvider()) {
            let matches;
            try {
              matches = Memory.scanSync(range.base, range.size, virtualAddress.toMatchPattern());
            } catch (_) {
              continue;
            }
            for (const { address } of matches) {
              const method = new Il2Cpp3.Method(address.sub(virtualAddressOffset()));
              try {
                if (method.name == null) {
                  continue;
                }
              } catch (_) {
                continue;
              }
              const currentRange = rangesHavingMethodDefinitionsCache.get(range.base.toInt32());
              if (currentRange == void 0 || currentRange.size != range.size) {
                rangesHavingMethodDefinitionsCache.set(range.base.toInt32(), range);
              }
              return method;
            }
          }
        }
        /**
         * Attempts to find a {@link Il2Cpp.Method} given its relative virtual address, that is,
         * the native function's first instruction offset from the IL2CPP module base.
         * ```ts
         * Il2Cpp.Method.fromRelativeVirtualAddress("0x004ac1e");
         * ```
         */
        static fromRelativeVirtualAddress(relativeVirtualAddress) {
          return this.tryFromRelativeVirtualAddress(relativeVirtualAddress) ?? raise(`couldn't find method with RVA 0x${relativeVirtualAddress.toString(16)}`);
        }
        /**
         * Just like {@link Il2Cpp.Method.fromRelativeVirtualAddress}, but returns `undefined`
         * if no method is found.
         * ```ts
         * Il2Cpp.Method.tryFromVirtualAddress("0x004ac1e");
         * ```
         */
        static tryFromRelativeVirtualAddress(relativeVirtualAddress) {
          return this.tryFromVirtualAddress(Il2Cpp3.module.base.add(ptr(relativeVirtualAddress)));
        }
        /**
         * Attempts to find the {@link Il2Cpp.Method} whose native function contains the given
         * address.
         * Unlike {@link Il2Cpp.Method.fromVirtualAddress}, this accepts any address within the
         * native function body, not only its first instruction address.
         *
         * This combines {@link Process.findFunctionRange} and
         * {@link Il2Cpp.Method.fromVirtualAddress}.
         * ```ts
         * const address: NativePointer = ...;
         * Il2Cpp.Method.fromAnyAddress(address);
         * ```
         */
        static fromAnyAddress(address) {
          return this.tryFromAnyAddress(address) ?? raise(`couldn't find method containing address ${address}`);
        }
        /**
         * Just like {@link Il2Cpp.Method.fromAnyAddress}, but returns `undefined` if no method
         * is found.
         * ```ts
         * const address: NativePointer = ...;
         * Il2Cpp.Method.tryFromAnyAddress(address);
         * ```
         */
        static tryFromAnyAddress(address) {
          const range = Process.findFunctionRange(address);
          return range == null ? void 0 : this.tryFromVirtualAddress(range.base);
        }
      }
      __decorate([
        lazy
      ], Method.prototype, "class", null);
      __decorate([
        lazy
      ], Method.prototype, "flags", null);
      __decorate([
        lazy
      ], Method.prototype, "implementationFlags", null);
      __decorate([
        lazy
      ], Method.prototype, "fridaSignature", null);
      __decorate([
        lazy
      ], Method.prototype, "generics", null);
      __decorate([
        lazy
      ], Method.prototype, "isExternal", null);
      __decorate([
        lazy
      ], Method.prototype, "isGeneric", null);
      __decorate([
        lazy
      ], Method.prototype, "isInflated", null);
      __decorate([
        lazy
      ], Method.prototype, "isStatic", null);
      __decorate([
        lazy
      ], Method.prototype, "isSynchronized", null);
      __decorate([
        lazy
      ], Method.prototype, "modifier", null);
      __decorate([
        lazy
      ], Method.prototype, "name", null);
      __decorate([
        lazy
      ], Method.prototype, "nativeFunction", null);
      __decorate([
        lazy
      ], Method.prototype, "object", null);
      __decorate([
        lazy
      ], Method.prototype, "parameterCount", null);
      __decorate([
        lazy
      ], Method.prototype, "parameters", null);
      __decorate([
        lazy
      ], Method.prototype, "relativeVirtualAddress", null);
      __decorate([
        lazy
      ], Method.prototype, "returnType", null);
      Il2Cpp3.Method = Method;
      let staticMethodsRequireInstanceParam = () => {
        const SystemObject = Il2Cpp3.corlib.class("System.Object");
        const Equals = new NativeFunction(SystemObject.method("Equals", 2).virtualAddress, "bool", ["pointer", "pointer"]);
        const sentinel = SystemObject.new();
        const equality = Equals(sentinel, sentinel);
        const result = !equality;
        return (staticMethodsRequireInstanceParam = () => result)();
      };
      let structMethodsRequireObjectInstances = () => {
        const object = Il2Cpp3.corlib.class("System.Int64").alloc();
        object.field("m_value").value = 3735928559;
        const result = object.method("Equals", 1).overload(object.class).invokeRaw(object, 3735928559);
        return (structMethodsRequireObjectInstances = () => result)();
      };
      let virtualAddressOffset = () => {
        const FilterTypeName = Il2Cpp3.corlib.class("System.Reflection.Module").initialize().field("FilterTypeName").value;
        const FilterTypeNameMethodPointer = FilterTypeName.field("method_ptr").value;
        const FilterTypeNameMethod = FilterTypeName.field("method").value;
        const offset = FilterTypeNameMethod.offsetOf((_) => _.readPointer().equals(FilterTypeNameMethodPointer)) ?? raise("couldn't find the virtual address offset in the native method struct");
        return (virtualAddressOffset = () => offset)();
      };
      const rangesHavingMethodDefinitionsCache = /* @__PURE__ */ new Map();
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Object2 extends NativeStruct {
        /** Gets the Il2CppObject struct size, possibly equal to `Process.pointerSize * 2`. */
        static get headerSize() {
          return Il2Cpp3.corlib.class("System.Object").instanceSize;
        }
        /**
         * Returns the same object, but having its parent class as class.
         * It basically is the C# `base` keyword, so that parent members can be
         * accessed.
         *
         * **Example** \
         * Consider the following classes:
         * ```csharp
         * class Foo
         * {
         *     int foo()
         *     {
         *          return 1;
         *     }
         * }
         * class Bar : Foo
         * {
         *     new int foo()
         *     {
         *          return 2;
         *     }
         * }
         * ```
         * then:
         * ```ts
         * const Bar: Il2Cpp.Class = ...;
         * const bar = Bar.new();
         *
         * console.log(bar.foo()); // 2
         * console.log(bar.base.foo()); // 1
         * ```
         */
        get base() {
          if (this.class.parent == null) {
            raise(`class ${this.class.type.name} has no parent`);
          }
          return new Proxy(this, {
            get(target, property, receiver) {
              if (property == "class") {
                return Reflect.get(target, property).parent;
              } else if (property == "base") {
                return Reflect.getOwnPropertyDescriptor(Il2Cpp3.Object.prototype, property).get.bind(receiver)();
              }
              return Reflect.get(target, property);
            }
          });
        }
        /** Gets the class of this object. */
        get class() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.objectGetClass(this));
        }
        /** Returns a monitor for this object. */
        get monitor() {
          return new Il2Cpp3.Object.Monitor(this);
        }
        /** Gets the size of the current object. */
        get size() {
          return Il2Cpp3.exports.objectGetSize(this);
        }
        /** Gets the non-static field with the given name of the current class hierarchy. */
        field(name) {
          return this.tryField(name) ?? raise(`couldn't find non-static field ${name} in hierarchy of class ${this.class.type.name}`);
        }
        /** Gets the non-static method with the given name (and optionally parameter count) of the current class hierarchy. */
        method(name, parameterCount = -1) {
          return this.tryMethod(name, parameterCount) ?? raise(`couldn't find non-static method ${name} in hierarchy of class ${this.class.type.name}`);
        }
        /** Creates a reference to this object. */
        ref(pin) {
          return new Il2Cpp3.GCHandle(Il2Cpp3.exports.gcHandleNew(this, +pin));
        }
        /** Gets the correct virtual method from the given virtual method. */
        virtualMethod(method) {
          return new Il2Cpp3.Method(Il2Cpp3.exports.objectGetVirtualMethod(this, method)).bind(this);
        }
        /** Gets the non-static field with the given name of the current class hierarchy, if it exists. */
        tryField(name) {
          const field = this.class.tryField(name);
          if (field?.isStatic) {
            for (const klass of this.class.hierarchy({ includeCurrent: false })) {
              for (const field2 of klass.fields) {
                if (field2.name == name && !field2.isStatic) {
                  return field2.bind(this);
                }
              }
            }
            return void 0;
          }
          return field?.bind(this);
        }
        /** Gets the non-static method with the given name (and optionally parameter count) of the current class hierarchy, if it exists. */
        tryMethod(name, parameterCount = -1) {
          const method = this.class.tryMethod(name, parameterCount);
          if (method?.isStatic) {
            for (const klass of this.class.hierarchy()) {
              for (const method2 of klass.methods) {
                if (method2.name == name && !method2.isStatic && (parameterCount < 0 || method2.parameterCount == parameterCount)) {
                  return method2.bind(this);
                }
              }
            }
            return void 0;
          }
          return method?.bind(this);
        }
        /** */
        toString() {
          return this.isNull() ? "null" : this.method("ToString", 0).invoke().content ?? "null";
        }
        /** Unboxes the value type (either a primitive, a struct or an enum) out of this object. */
        unbox() {
          return this.class.isValueType ? new Il2Cpp3.ValueType(Il2Cpp3.exports.objectUnbox(this), this.class.type) : raise(`couldn't unbox instances of ${this.class.type.name} as they are not value types`);
        }
        /** Creates a weak reference to this object. */
        weakRef(trackResurrection) {
          return new Il2Cpp3.GCHandle(Il2Cpp3.exports.gcHandleNewWeakRef(this, +trackResurrection));
        }
      }
      __decorate([
        lazy
      ], Object2.prototype, "class", null);
      __decorate([
        lazy
      ], Object2.prototype, "size", null);
      __decorate([
        lazy
      ], Object2, "headerSize", null);
      Il2Cpp3.Object = Object2;
      (function(Object3) {
        class Monitor {
          handle;
          /** @internal */
          constructor(handle) {
            this.handle = handle;
          }
          /** Acquires an exclusive lock on the current object. */
          enter() {
            return Il2Cpp3.exports.monitorEnter(this.handle);
          }
          /** Release an exclusive lock on the current object. */
          exit() {
            return Il2Cpp3.exports.monitorExit(this.handle);
          }
          /** Notifies a thread in the waiting queue of a change in the locked object's state. */
          pulse() {
            return Il2Cpp3.exports.monitorPulse(this.handle);
          }
          /** Notifies all waiting threads of a change in the object's state. */
          pulseAll() {
            return Il2Cpp3.exports.monitorPulseAll(this.handle);
          }
          /** Attempts to acquire an exclusive lock on the current object. */
          tryEnter(timeout) {
            return !!Il2Cpp3.exports.monitorTryEnter(this.handle, timeout);
          }
          /** Releases the lock on an object and attempts to block the current thread until it reacquires the lock. */
          tryWait(timeout) {
            return !!Il2Cpp3.exports.monitorTryWait(this.handle, timeout);
          }
          /** Releases the lock on an object and blocks the current thread until it reacquires the lock. */
          wait() {
            return Il2Cpp3.exports.monitorWait(this.handle);
          }
        }
        Object3.Monitor = Monitor;
      })(Object2 = Il2Cpp3.Object || (Il2Cpp3.Object = {}));
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Parameter {
        /** Name of this parameter. */
        name;
        /** Position of this parameter. */
        position;
        /** Type of this parameter. */
        type;
        constructor(name, position, type) {
          this.name = name;
          this.position = position;
          this.type = type;
        }
        /** */
        toString() {
          return `${this.type.name} ${this.name}`;
        }
      }
      Il2Cpp3.Parameter = Parameter;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Pointer extends NativeStruct {
        type;
        constructor(handle, type) {
          super(handle);
          this.type = type;
        }
        /** Gets the element at the given index. */
        get(index) {
          return Il2Cpp3.read(this.handle.add(index * this.type.class.arrayElementSize), this.type);
        }
        /** Reads the given amount of elements starting at the given offset. */
        read(length, offset = 0) {
          const values = new globalThis.Array(length);
          for (let i = 0; i < length; i++) {
            values[i] = this.get(i + offset);
          }
          return values;
        }
        /** Sets the given element at the given index */
        set(index, value) {
          Il2Cpp3.write(this.handle.add(index * this.type.class.arrayElementSize), value, this.type);
        }
        /** */
        toString() {
          return this.handle.toString();
        }
        /** Writes the given elements starting at the given index. */
        write(values, offset = 0) {
          for (let i = 0; i < values.length; i++) {
            this.set(i + offset, values[i]);
          }
        }
      }
      Il2Cpp3.Pointer = Pointer;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Reference extends NativeStruct {
        type;
        constructor(handle, type) {
          super(handle);
          this.type = type;
        }
        /** Gets the element referenced by the current reference. */
        get value() {
          return Il2Cpp3.read(this.handle, this.type);
        }
        /** Sets the element referenced by the current reference. */
        set value(value) {
          Il2Cpp3.write(this.handle, value, this.type);
        }
        /** */
        toString() {
          return this.isNull() ? "null" : `->${this.value}`;
        }
      }
      Il2Cpp3.Reference = Reference;
      function reference(value, type) {
        const handle = Memory.alloc(Process.pointerSize);
        switch (typeof value) {
          case "boolean":
            return new Il2Cpp3.Reference(handle.writeS8(+value), Il2Cpp3.corlib.class("System.Boolean").type);
          case "number":
            switch (type?.enumValue) {
              case Il2Cpp3.Type.Enum.UBYTE:
                return new Il2Cpp3.Reference(handle.writeU8(value), type);
              case Il2Cpp3.Type.Enum.BYTE:
                return new Il2Cpp3.Reference(handle.writeS8(value), type);
              case Il2Cpp3.Type.Enum.CHAR:
              case Il2Cpp3.Type.Enum.USHORT:
                return new Il2Cpp3.Reference(handle.writeU16(value), type);
              case Il2Cpp3.Type.Enum.SHORT:
                return new Il2Cpp3.Reference(handle.writeS16(value), type);
              case Il2Cpp3.Type.Enum.UINT:
                return new Il2Cpp3.Reference(handle.writeU32(value), type);
              case Il2Cpp3.Type.Enum.INT:
                return new Il2Cpp3.Reference(handle.writeS32(value), type);
              case Il2Cpp3.Type.Enum.ULONG:
                return new Il2Cpp3.Reference(handle.writeU64(value), type);
              case Il2Cpp3.Type.Enum.LONG:
                return new Il2Cpp3.Reference(handle.writeS64(value), type);
              case Il2Cpp3.Type.Enum.FLOAT:
                return new Il2Cpp3.Reference(handle.writeFloat(value), type);
              case Il2Cpp3.Type.Enum.DOUBLE:
                return new Il2Cpp3.Reference(handle.writeDouble(value), type);
            }
          case "object":
            if (value instanceof Il2Cpp3.ValueType || value instanceof Il2Cpp3.Pointer) {
              return new Il2Cpp3.Reference(value.handle, value.type);
            } else if (value instanceof Il2Cpp3.Object) {
              return new Il2Cpp3.Reference(handle.writePointer(value), value.class.type);
            } else if (value instanceof Il2Cpp3.String || value instanceof Il2Cpp3.Array) {
              return new Il2Cpp3.Reference(handle.writePointer(value), value.object.class.type);
            } else if (value instanceof NativePointer) {
              switch (type?.enumValue) {
                case Il2Cpp3.Type.Enum.NUINT:
                case Il2Cpp3.Type.Enum.NINT:
                  return new Il2Cpp3.Reference(handle.writePointer(value), type);
              }
            } else if (value instanceof Int64) {
              return new Il2Cpp3.Reference(handle.writeS64(value), Il2Cpp3.corlib.class("System.Int64").type);
            } else if (value instanceof UInt64) {
              return new Il2Cpp3.Reference(handle.writeU64(value), Il2Cpp3.corlib.class("System.UInt64").type);
            }
          default:
            raise(`couldn't create a reference to ${value} using an unhandled type ${type?.name}`);
        }
      }
      Il2Cpp3.reference = reference;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class String2 extends NativeStruct {
        /** Gets the content of this string. */
        get content() {
          return Il2Cpp3.exports.stringGetChars(this).readUtf16String(this.length);
        }
        /** @unsafe Sets the content of this string - it may write out of bounds! */
        set content(value) {
          const offset = Il2Cpp3.string("vfsfitvnm").handle.offsetOf((_) => _.readInt() == 9) ?? raise("couldn't find the length offset in the native string struct");
          globalThis.Object.defineProperty(Il2Cpp3.String.prototype, "content", {
            set(value2) {
              Il2Cpp3.exports.stringGetChars(this).writeUtf16String(value2 ?? "");
              this.handle.add(offset).writeS32(value2?.length ?? 0);
            }
          });
          this.content = value;
        }
        /** Gets the length of this string. */
        get length() {
          return Il2Cpp3.exports.stringGetLength(this);
        }
        /** Gets the encompassing object of the current string. */
        get object() {
          return new Il2Cpp3.Object(this);
        }
        /** */
        toString() {
          return this.isNull() ? "null" : `"${this.content}"`;
        }
      }
      Il2Cpp3.String = String2;
      function string(content) {
        return new Il2Cpp3.String(Il2Cpp3.exports.stringNew(Memory.allocUtf8String(content ?? "")));
      }
      Il2Cpp3.string = string;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class Thread extends NativeStruct {
        /**
         * Gets the managed thread associated with the given native thread id (if any).
         *
         * This is an alternative to {@link Il2Cpp.attachedThreads}:
         * ```ts
         * async function findAllThreads() {
         *     const promises = Process.enumerateThreads().map(thread => Il2Cpp.Thread.fromId(thread.id));
         *     return (await Promise.all(promises)).filter(thread => thread != null);
         * }
         * ```
         */
        static fromId(threadId) {
          return Process.runOnThread(threadId, () => Il2Cpp3.currentThread);
        }
        /**
         * Gets the native (operative system) thread id of this thread, or a negative number if
         * it's not available.
         */
        get id() {
          let get = function() {
            return this.internal.field("thread_id").value.toNumber();
          };
          if (Process.platform != "windows") {
            const currentThreadId = Process.getCurrentThreadId();
            const currentPosixThread = ptr(get.apply(Il2Cpp3.currentThread));
            const offset = currentPosixThread.offsetOf((_) => _.readS32() == currentThreadId, 1024) ?? raise(`couldn't find the offset for determining the kernel id of a posix thread`);
            const getPosixThreadHandle = get;
            get = function() {
              const handle = ptr(getPosixThreadHandle.apply(this));
              if (handle.isNull()) {
                warn(`couldn't find thread id for ${this.handle}; returning a negative number, expect breakage`);
                return -1;
              }
              return handle.add(offset).readS32();
            };
          }
          getter(Il2Cpp3.Thread.prototype, "id", get, lazy);
          return this.id;
        }
        /**
         * Gets the internal managed thread (`System.Threading.InternalThread`) of this thread - actually a
         * [`MonoInternalThread`](https://github.com/mono/mono/blob/0f53e9e151d92944cacab3e24ac359410c606df6/mono/metadata/object-internals.h#L575).
         */
        get internal() {
          return this.object.tryField("internal_thread")?.value ?? // in older Unity versions, `System.Threading.Thread` already was a `MonoInternalThread`
          this.object;
        }
        /** Determines whether the current thread is the garbage collector finalizer one. */
        get isFinalizer() {
          return !Il2Cpp3.exports.threadIsVm(this);
        }
        /** Gets the managed id of the current thread. */
        get managedId() {
          return this.object.method("get_ManagedThreadId").invoke();
        }
        /** Gets the encompassing object of the current thread. */
        get object() {
          return new Il2Cpp3.Object(this);
        }
        /** @internal */
        get staticData() {
          return this.internal.field("static_data").value;
        }
        /** @internal */
        get synchronizationContext() {
          const get_ExecutionContext = this.object.tryMethod("GetMutableExecutionContext") ?? this.object.method("get_ExecutionContext");
          const executionContext = get_ExecutionContext.invoke();
          const synchronizationContext = executionContext.tryField("_syncContext")?.value ?? executionContext.tryMethod("get_SynchronizationContext")?.invoke() ?? this.tryLocalValue(Il2Cpp3.corlib.class("System.Threading.SynchronizationContext"));
          return synchronizationContext?.asNullable() ?? null;
        }
        /** Detaches the thread from the application domain. */
        detach() {
          return Il2Cpp3.exports.threadDetach(this);
        }
        /** Schedules a callback on the current thread. */
        schedule(block) {
          const Post = this.synchronizationContext?.tryMethod("Post");
          if (Post == null) {
            return Process.runOnThread(this.id, block);
          }
          const Q = globalThis.__ffecMainQ || (globalThis.__ffecMainQ = { jobs: [], posted: false, dlg: null, post: null, pin: null });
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
          });
        }
        /** @internal */
        tryLocalValue(klass) {
          for (let i = 0; i < 16; i++) {
            const base = this.staticData.add(i * Process.pointerSize).readPointer();
            if (!base.isNull()) {
              const object = new Il2Cpp3.Object(base.readPointer()).asNullable();
              if (object?.class?.isSubclassOf(klass, false)) {
                return object;
              }
            }
          }
        }
      }
      __decorate([
        lazy
      ], Thread.prototype, "internal", null);
      __decorate([
        lazy
      ], Thread.prototype, "isFinalizer", null);
      __decorate([
        lazy
      ], Thread.prototype, "managedId", null);
      __decorate([
        lazy
      ], Thread.prototype, "object", null);
      __decorate([
        lazy
      ], Thread.prototype, "staticData", null);
      __decorate([
        lazy
      ], Thread.prototype, "synchronizationContext", null);
      Il2Cpp3.Thread = Thread;
      getter(Il2Cpp3, "attachedThreads", () => {
        if (Il2Cpp3.exports.threadGetAttachedThreads.isNull()) {
          const currentThread = Il2Cpp3.currentThread ?? raise("current thread is not attached to IL2CPP");
          const pattern = currentThread.handle.toMatchPattern();
          const rangeProvider = function* () {
            try {
              yield* Il2Cpp3.gc.heapSections;
            } catch (_) {
            }
            yield Process.getRangeByAddress(Il2Cpp3.corlib.assembly.object);
            yield Process.getRangeByAddress(Il2Cpp3.corlib.class("System.Threading.Thread").staticFieldsData);
            yield* Process.enumerateRanges("rw-").filter((_) => _.file == void 0);
          };
          for (const range of rangeProvider()) {
            let matches = [];
            try {
              matches = Memory.scanSync(range.base, range.size, pattern);
            } catch (_) {
            }
            if (matches.length == 1) {
              const threads = [];
              const iter = (index) => {
                const handle = matches[0].address.add(index * Process.pointerSize).readPointer();
                if (!handle.isNull() && Process.findRangeByAddress(handle) != null) {
                  const thread = new Il2Cpp3.Thread(handle);
                  if (thread.object.class.equals(currentThread.object.class)) {
                    return threads.push(thread);
                  }
                }
              };
              for (let i = 0; iter(i); i--)
                ;
              threads.reverse();
              for (let i = 1; iter(i); i++)
                ;
              return threads;
            }
          }
          raise("couldn't collect attached threads");
        }
        return readNativeList(Il2Cpp3.exports.threadGetAttachedThreads).map((_) => new Il2Cpp3.Thread(_));
      });
      getter(Il2Cpp3, "currentThread", () => {
        return new Il2Cpp3.Thread(Il2Cpp3.exports.threadGetCurrent()).asNullable();
      });
      getter(Il2Cpp3, "mainThread", () => {
        return Il2Cpp3.attachedThreads[0];
      });
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      let Type = class Type extends NativeStruct {
        /** */
        static get Enum() {
          const _ = (_2, block = (_3) => _3) => block(Il2Cpp3.corlib.class(_2)).type.enumValue;
          const initial = {
            VOID: _("System.Void"),
            BOOLEAN: _("System.Boolean"),
            CHAR: _("System.Char"),
            BYTE: _("System.SByte"),
            UBYTE: _("System.Byte"),
            SHORT: _("System.Int16"),
            USHORT: _("System.UInt16"),
            INT: _("System.Int32"),
            UINT: _("System.UInt32"),
            LONG: _("System.Int64"),
            ULONG: _("System.UInt64"),
            NINT: _("System.IntPtr"),
            NUINT: _("System.UIntPtr"),
            FLOAT: _("System.Single"),
            DOUBLE: _("System.Double"),
            POINTER: _("System.IntPtr", (_2) => _2.field("m_value")),
            VALUE_TYPE: _("System.Decimal"),
            OBJECT: _("System.Object"),
            STRING: _("System.String"),
            CLASS: _("System.Array"),
            ARRAY: _("System.Void", (_2) => _2.arrayClass),
            NARRAY: _("System.Void", (_2) => new Il2Cpp3.Class(Il2Cpp3.exports.classGetArrayClass(_2, 2))),
            GENERIC_INSTANCE: _("System.Int32", (_2) => _2.interfaces.find((_3) => _3.name.endsWith("`1")))
          };
          Reflect.defineProperty(this, "Enum", { value: initial });
          return addFlippedEntries({
            ...initial,
            VAR: _("System.Action`1", (_2) => _2.generics[0]),
            MVAR: _("System.Array", (_2) => _2.method("AsReadOnly", 1).generics[0])
          });
        }
        /** Gets the class of this type. */
        get class() {
          return new Il2Cpp3.Class(Il2Cpp3.exports.typeGetClass(this));
        }
        /** */
        get fridaAlias() {
          function getValueTypeFields(type) {
            const instanceFields = type.class.fields.filter((_) => !_.isStatic);
            return instanceFields.length == 0 ? ["char"] : instanceFields.map((_) => _.type.fridaAlias);
          }
          if (this.isByReference) {
            return "pointer";
          }
          switch (this.enumValue) {
            case Il2Cpp3.Type.Enum.VOID:
              return "void";
            case Il2Cpp3.Type.Enum.BOOLEAN:
              return "bool";
            case Il2Cpp3.Type.Enum.CHAR:
              return "uchar";
            case Il2Cpp3.Type.Enum.BYTE:
              return "int8";
            case Il2Cpp3.Type.Enum.UBYTE:
              return "uint8";
            case Il2Cpp3.Type.Enum.SHORT:
              return "int16";
            case Il2Cpp3.Type.Enum.USHORT:
              return "uint16";
            case Il2Cpp3.Type.Enum.INT:
              return "int32";
            case Il2Cpp3.Type.Enum.UINT:
              return "uint32";
            case Il2Cpp3.Type.Enum.LONG:
              return "int64";
            case Il2Cpp3.Type.Enum.ULONG:
              return "uint64";
            case Il2Cpp3.Type.Enum.FLOAT:
              return "float";
            case Il2Cpp3.Type.Enum.DOUBLE:
              return "double";
            case Il2Cpp3.Type.Enum.NINT:
            case Il2Cpp3.Type.Enum.NUINT:
            case Il2Cpp3.Type.Enum.POINTER:
            case Il2Cpp3.Type.Enum.STRING:
            case Il2Cpp3.Type.Enum.ARRAY:
            case Il2Cpp3.Type.Enum.NARRAY:
              return "pointer";
            case Il2Cpp3.Type.Enum.VALUE_TYPE:
              return this.class.isEnum ? this.class.baseType.fridaAlias : getValueTypeFields(this);
            case Il2Cpp3.Type.Enum.CLASS:
            case Il2Cpp3.Type.Enum.OBJECT:
            case Il2Cpp3.Type.Enum.GENERIC_INSTANCE:
              return this.class.isStruct ? getValueTypeFields(this) : this.class.isEnum ? this.class.baseType.fridaAlias : "pointer";
            default:
              return "pointer";
          }
        }
        /** Determines whether this type is passed by reference. */
        get isByReference() {
          return this.name.endsWith("&");
        }
        /** Determines whether this type is primitive. */
        get isPrimitive() {
          switch (this.enumValue) {
            case Il2Cpp3.Type.Enum.BOOLEAN:
            case Il2Cpp3.Type.Enum.CHAR:
            case Il2Cpp3.Type.Enum.BYTE:
            case Il2Cpp3.Type.Enum.UBYTE:
            case Il2Cpp3.Type.Enum.SHORT:
            case Il2Cpp3.Type.Enum.USHORT:
            case Il2Cpp3.Type.Enum.INT:
            case Il2Cpp3.Type.Enum.UINT:
            case Il2Cpp3.Type.Enum.LONG:
            case Il2Cpp3.Type.Enum.ULONG:
            case Il2Cpp3.Type.Enum.FLOAT:
            case Il2Cpp3.Type.Enum.DOUBLE:
            case Il2Cpp3.Type.Enum.NINT:
            case Il2Cpp3.Type.Enum.NUINT:
              return true;
            default:
              return false;
          }
        }
        /** Gets the name of this type. */
        get name() {
          const handle = Il2Cpp3.exports.typeGetName(this);
          try {
            return handle.readUtf8String();
          } finally {
            Il2Cpp3.free(handle);
          }
        }
        /** Gets the encompassing object of the current type. */
        get object() {
          return new Il2Cpp3.Object(Il2Cpp3.exports.typeGetObject(this));
        }
        /** Gets the {@link Il2Cpp.Type.Enum} value of the current type. */
        get enumValue() {
          return Il2Cpp3.exports.typeGetTypeEnum(this);
        }
        is(other) {
          if (Il2Cpp3.exports.typeEquals.isNull()) {
            return this.object.method("Equals").invoke(other.object);
          }
          return !!Il2Cpp3.exports.typeEquals(this, other);
        }
        /** */
        toString() {
          return this.name;
        }
      };
      __decorate([
        lazy
      ], Type.prototype, "class", null);
      __decorate([
        lazy
      ], Type.prototype, "fridaAlias", null);
      __decorate([
        lazy
      ], Type.prototype, "isByReference", null);
      __decorate([
        lazy
      ], Type.prototype, "isPrimitive", null);
      __decorate([
        lazy
      ], Type.prototype, "name", null);
      __decorate([
        lazy
      ], Type.prototype, "object", null);
      __decorate([
        lazy
      ], Type.prototype, "enumValue", null);
      __decorate([
        lazy
      ], Type, "Enum", null);
      Type = __decorate([
        recycle
      ], Type);
      Il2Cpp3.Type = Type;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    (function(Il2Cpp3) {
      class ValueType extends NativeStruct {
        type;
        constructor(handle, type) {
          super(handle);
          this.type = type;
        }
        /** Boxes the current value type in a object. */
        box() {
          return new Il2Cpp3.Object(Il2Cpp3.exports.valueTypeBox(this.type.class, this));
        }
        /** Gets the non-static field with the given name of the current class hierarchy. */
        field(name) {
          return this.tryField(name) ?? raise(`couldn't find non-static field ${name} in hierarchy of class ${this.type.name}`);
        }
        /** Gets the non-static method with the given name (and optionally parameter count) of the current class hierarchy. */
        method(name, parameterCount = -1) {
          return this.tryMethod(name, parameterCount) ?? raise(`couldn't find non-static method ${name} in hierarchy of class ${this.type.name}`);
        }
        /** Gets the non-static field with the given name of the current class hierarchy, if it exists. */
        tryField(name) {
          const field = this.type.class.tryField(name);
          if (field?.isStatic) {
            for (const klass of this.type.class.hierarchy()) {
              for (const field2 of klass.fields) {
                if (field2.name == name && !field2.isStatic) {
                  return field2.bind(this);
                }
              }
            }
            return void 0;
          }
          return field?.bind(this);
        }
        /** Gets the non-static method with the given name (and optionally parameter count) of the current class hierarchy, if it exists. */
        tryMethod(name, parameterCount = -1) {
          const method = this.type.class.tryMethod(name, parameterCount);
          if (method?.isStatic) {
            for (const klass of this.type.class.hierarchy()) {
              for (const method2 of klass.methods) {
                if (method2.name == name && !method2.isStatic && (parameterCount < 0 || method2.parameterCount == parameterCount)) {
                  return method2.bind(this);
                }
              }
            }
            return void 0;
          }
          return method?.bind(this);
        }
        /** */
        toString() {
          const ToString = this.method("ToString", 0);
          return this.isNull() ? "null" : (
            // If ToString is defined within a value type class, we can
            // avoid a boxing operation.
            ToString.class.isValueType ? ToString.invoke().content ?? "null" : this.box().toString() ?? "null"
          );
        }
      }
      Il2Cpp3.ValueType = ValueType;
    })(Il2Cpp2 || (Il2Cpp2 = {}));
    globalThis.Il2Cpp = Il2Cpp2;
  }
});

init_dist();
bootLog("[ffec] bridge loaded");

setTimeout(function () {
  var s = []; try { var mm = Il2Cpp.module; s.push("module " + mm.name + " @" + mm.base); } catch (e) { s.push("module: " + e.message); }
  try { s.push("corlib " + Il2Cpp.exports.getCorlib()); } catch (e) { s.push("corlib: " + e.message); }
  try { s.push("unity " + Il2Cpp.unityVersion); } catch (e) { s.push("unity: " + e.message); }
  bootLog("[ffec] 20 s in: " + s.join(", "));
}, 20000);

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
// ---- ffec-iconrows (10-03): every buff / debuff / status icon at once, in rows, instead of Square's 6-at-a-time pages.
// Square: CharacterStatusEffectIconPresenter (MaxDisplayCount = 6). A timer lambda (<Setup>b__15, RVA 0x138BAC0) bumps
// displayIndex and calls UpdateIconsActive (RVA 0x1381610) every few seconds - for EVERY icon row, even with <= 6 icons;
// UpdateIconsActive shows icons displayIndex*6 .. +5, hides the rest, and lays the visible ones out in one line.
// v2 (16:03, tester: "janky", "only re-lay icons when the set of icons actually changes"): while on, two code patches:
//   * the page timer lambda returns at once (C3) - no more flips, no per-tick work;
//   * UpdateIconsActive's page window becomes 0 .. 0x7fffffff, so the game itself shows every icon (no SetActive from us).
// UpdateIconsActive then runs only when an icon is added / removed / changed (the game's own subject) and at Setup; after it
// (Interceptor.attach onLeave, game thread) the icons are laid out PER_ROW to a row (default 7, "iconsperrow" 6..8) at 90%,
// extra rows below, and the main character's panel (CharacterInfoRoot in pfb_ui_battle_player_status) sits one row higher
// from the start (+1 per extra row). Bytes are checked before patching; off -> original bytes back.
// v3 (10-06, tester: "I like it" on the partyup test): the whole left column moves up so every panel has room for more
// rows - main character one more row (2 from the start, +1 per row past 3) with its target label, the middle party
// panel (friend_status_2) 3 rows, the top one (friend_status_1) 4 rows; the F1/F2 pop-ups (friend_status_mini_N) follow.
// Any server. OFF unless "iconrows": true in ffec-features.json (Reunion > Battle). Takes effect next fight.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function ilog(s) { console.log("[all-buff-icons] " + s); try { var k = String(s).replace(/\d+(\.\d+)?/g, "#"), r = ilog.seen || (ilog.seen = {}); r[k] = (r[k] || 0) + 1; if (r[k] > 3) return; if (r[k] === 3) s += "  (repeats not logged after this)"; var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [all-buff-icons] " + s + "\n"); f.close(); } catch (e) {} }
  // Reawakened (10-17): the layout is adjustable from Reawakened's Battle layout panel, which writes these keys to
  // ffec-features.json while the game runs; a change re-lays every icon row on screen at once (relayoutAll), so the
  // fight in progress is the preview. Defaults are the layout above. Canvas units; "up" values are added to y.
  var LAYOUT = {   // key: [default, min, max]
    iconsperrow: [7, 3, 12], maxrows: [3, 1, 6], iconscale: [0.9, 0.5, 1.5], icongapx: [6, 0, 30], icongapy: [2, 0, 30],
    mainup: [8, -200, 400], party1up: [23, -200, 400], party2up: [27, -200, 400], targetdx: [-18, -600, 600],
    party1iconsx: [0, -300, 300], party2iconsx: [0, -300, 300], mainiconsx: [8, -300, 300], limitdmgscale: [1, 0.5, 3], maincompact: [36, 0, 70], mainportraitdown: [12, -100, 100], mainalign: [1, 0, 1], mainx: [0, -600, 600], alldown: [20, -200, 400],
    // 10-20 (tester): the target labels ("Ultima Weapon Majeure" above each character) - a size for all, and each
    // panel's own up / right (the main one's right is targetdx). Defaults: the tester's tuned values (10-20).
    targetscale: [0.65, 0.5, 1.5], targetup: [-16, -150, 150], target1up: [-10, -150, 150], target1dx: [0, -300, 300],
    target2up: [-10, -150, 150], target2dx: [0, -300, 300]
  };
  // 10-17 (tester): defaults are the tester's tuned, evenly spaced layout (was mainup 27, party1up 108, party2up 81,
  // mainiconsx 0: Reunion's original fixed values).
  var L = {}; Object.keys(LAYOUT).forEach(function (k) { L[k] = LAYOUT[k][0]; });
  var on = false, readAt = 0, layoutSig = null;   // null until the first read: saved values at start-up are not a "change"
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try {
      var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); on = j.iconrows !== false;
      Object.keys(LAYOUT).forEach(function (k) {
        var v = parseFloat(j[k]), d = LAYOUT[k];
        L[k] = (isFinite(v) && v >= d[1] && v <= d[2]) ? (k === "iconsperrow" || k === "maxrows" ? Math.round(v) : v) : d[0];
      });
    } catch (e) { on = true; }
    return on;
  }
  var fails = 0, logs = 0;
  // code patches (game 4.0.0): [RVA, original bytes, patched bytes]
  // Android arm64 libil2cpp.so (game 4.0.0 / Play 4.0.10): UpdateIconsActive at 0x806CEF4 keeps icons
  // first = displayIndex*6 (w25) .. last = first+5 (w26); the page timer lambda is at 0x8071084.
  var PATCHES = [
    [0x8071084, [0xF4, 0x0F, 0x1E, 0xF8], [0xC0, 0x03, 0x5F, 0xD6]],                // page timer lambda: ret
    [0x806CFE0, [0x19, 0x79, 0x1F, 0x53], [0xF9, 0x03, 0x1F, 0x2A]],                // first: mov w25, wzr
    [0x806CFE8, [0x3A, 0x17, 0x00, 0x11], [0xFA, 0x7B, 0x00, 0x32]]                 // last: orr w26, wzr, #0x7fffffff
  ];
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { ilog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var ga = I.module;
        ilog("starting (libil2cpp at " + ga.base + ")");
        var at = PATCHES.map(function (p) { return ga.base.add(p[0]); });
        var ok = PATCHES.every(function (p, i) { var b = new Uint8Array(at[i].readByteArray(p[1].length)); return [p[1], p[2]].some(function (w) { for (var k = 0; k < b.length; k++) if (b[k] !== w[k]) return false; return true; }); });
        if (!ok) { ilog("NOT installed: game code is not the Android 4.0.0 arm64 bytes this was written for"); return; }
        var patched = PATCHES.every(function (p, i) { var b = new Uint8Array(at[i].readByteArray(p[2].length)); for (var k = 0; k < b.length; k++) if (b[k] !== p[2][k]) return false; return true; });
        rpc.exports.dispose = function () { if (patched) PATCHES.forEach(function (p, i) { Memory.patchCode(at[i], p[1].length, function (code) { code.writeByteArray(p[1]); }); }); };
        var startWant, startGen = 0;
        function applyPatches() {
          var want = enabled();
          // 11-03: patching or un-patching later than start-up crashed the next scene every time (also via the "title screen"
          // hook, which fires on every return to Home), so the state read at start-up stays for the whole run
          var tg = globalThis.ffecTitleGen || 0;   // a real title screen (TitleSceneBehaviour.SetupEvent): a new start for this switch
          if (startWant === undefined || tg !== startGen) { if (startWant !== undefined && want !== startWant) ilog("title screen: switch now " + (want ? "on" : "off")); startWant = want; startGen = tg; if (!want && !tg) ilog("off from start-up (the switch takes effect next start)"); }
          want = startWant;
          if (want === patched) return;
          PATCHES.forEach(function (p, i) { var bytes = want ? p[2] : p[1]; Memory.patchCode(at[i], bytes.length, function (code) { code.writeByteArray(bytes); }); });
          patched = want; ilog(want ? "on (page flips off, all icons shown, " + L.iconsperrow + " per row)" : "off (Square's pages of 6)");
        }
        var P = I.domain.assembly("Assembly-CSharp").image.class("Command.Battle.CharacterStatusEffectIconPresenter");
        try { var uia = P.method("UpdateIconsActive", 0).virtualAddress.sub(ga.base); ilog("UpdateIconsActive at " + uia + (uia.equals(ptr(0x806CEF4)) ? " (as expected)" : " - NOT the expected 0x806cef4"));
              P.methods.concat([].concat.apply([], P.nestedClasses.map(function (c) { return c.methods; }))).forEach(function (mm) { if (/Setup/.test(mm.name) && !mm.virtualAddress.isNull()) ilog("  " + mm.class.name + "." + mm.name + " at " + mm.virtualAddress.sub(ga.base)); });
        } catch (e) { ilog("address check: " + e); }
        var seenPanels = {}, seenCount = 0;
        var PF = {}, pfLines = 0, TRC = {}, trcAt = 0, PCI = {}, BES = {};
        function pfAdd(name, d) {}
        function besideDue(k, rise) { var b = BES[k], now = Date.now(); if (b && Math.abs(b.rise - rise) < 0.01 && now - b.at < 300) return false; BES[k] = { rise: rise, at: now }; return true; }
        function pf(name, f) { return f(); }
        if (false) setInterval(function () {
          var ks = Object.keys(PF); if (!ks.length || pfLines >= 60) return; pfLines++;
          ilog("[perf 5s] " + ks.map(function (k) { var s = PF[k]; return k + " " + s.n + "x " + s.ms + "ms (max " + s.max + ")"; }).join(", ")); PF = {};
        }, 5000);
        var moved = {}, mainDXU = 0, alignW = null;
        var NF = {}, RTC = null;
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
        }
        function setPos(t, x, y) { setV2(t, "set_anchoredPosition", x, y); }
        function shiftXY(t, k, dx, rise) {
          var cur = v2(t, "get_anchoredPosition"), m = moved[k];
          var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1], want = base + rise;
          var bx = (m && m.wx !== undefined && Math.abs(cur[0] - m.wx) < 0.01) ? m.ox : cur[0], wx = bx + dx;
          if (Math.abs(cur[1] - want) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(t, wx, want);
          moved[k] = { orig: base, wrote: want, ox: bx, wx: wx };
          return [base, want];
        }
        var compacted = {};
        function ly(t) { return t.method("get_localPosition").invoke().field("y").value; }
        function setSdY(t, h) { var v = v2(t, "get_sizeDelta"); setV2(t, "set_sizeDelta", v[0], h); }
        function setApY(t, y) { var v = v2(t, "get_anchoredPosition"); setV2(t, "set_anchoredPosition", v[0], y); }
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
        function setScale(t, s) {
          var g = isRT(t) ? nfun("get_localScale", V3, ["pointer", "pointer"]) : null, st = g ? nfun("set_localScale", "void", ["pointer", V3, "pointer"]) : null;
          if (g && st) { var c = g(t.handle, NULL); if (Math.abs(c[0] - s) < 0.001) return; st(t.handle, [s, s, c[2]], NULL); return; }
          var v = t.method("get_localScale").invoke(); if (Math.abs(v.field("x").value - s) < 0.001) return; v.field("x").value = s; v.field("y").value = s; t.method("set_localScale").invoke(v); }
        var NMC = {}, nmcAt = 0;
        function nm(t) {
          var now = Date.now(); if (now - nmcAt > 30000) { NMC = {}; nmcAt = now; }
          var k = t.handle.toString(), v = NMC[k]; if (v !== undefined) return v;
          return (NMC[k] = nmRaw(t));
        }
        function nmRaw(t) { try { return t.method("get_gameObject").invoke().method("get_name").invoke().content || ""; } catch (e) { return ""; } }
        // 21:58 (tester): with the main panel raised, its target label ("Bahamut" etc.) sits on the portrait; move it right.
        // The label is PlayerStatusPresenter._lookTargetDisplayBar / _phaseTargetDisplayBar (outside CharacterInfoRoot).
        var PST = null, shiftLogs = 0, lastPS = null, lastCI = null;   // TARGET_DX: "targetdx" in ffec-features.json, default -18 (10-07 tester: above the main panel, its left edge in line with the party labels' - measured 13 px at 960 wide)
        function shiftTargets(ci, rise) {
          if (!PST) PST = I.domain.assembly("Assembly-CSharp").image.class("Command.Battle.PlayerStatusPresenter").type.object;
          var ps = ci.method("GetComponentInParent", 1).invoke(PST); if (ps.isNull()) { if (shiftLogs++ < 3) ilog("target label: no PlayerStatusPresenter above CharacterInfoRoot"); return; }
          lastPS = ps; lastCI = ci;
          ["_lookTargetDisplayBar", "_phaseTargetDisplayBar"].forEach(function (f) {
            var bar = ps.field(f).value; if (bar.isNull()) return;
            // 10-07: rises with the main panel, so it keeps Square's place above it; 10-20: + targetup, x targetscale
            var t = bar.method("get_transform").invoke();
            putJob("label:" + t.handle.toString(), { t: t, where: "main " + f, dxy: function () { return [L.targetdx + mainDXU, rise + L.targetup]; } });
            watchLayout("label:" + t.handle.toString(), t);
            watchBar(bar, "label:" + t.handle.toString());
            placeLabel(t, L.targetdx + mainDXU, rise + L.targetup, "main " + f);
          });
        }
        // A target label: moved by (dx, dy) from where the game put it and scaled by targetscale, both remembered like
        // the panels' positions, so a re-lay never adds them twice.
        var labelLogs = {};
        function placeLabel(t, dx, dy, where) {
          var k = "label:" + t.handle.toString(), cur = v2(t, "get_anchoredPosition"), m = moved[k];
          var sc = scaleX(t);
          var ox = (m && Math.abs(cur[0] - m.wx) < 0.01) ? m.ox : cur[0], oy = (m && Math.abs(cur[1] - m.wy) < 0.01) ? m.oy : cur[1];
          var os = (m && Math.abs(sc - m.ws) < 0.001) ? m.os : sc;
          var wx = ox + dx, wy = oy + dy, ws = os * L.targetscale;
          if (Math.abs(cur[0] - wx) > 0.01 || Math.abs(cur[1] - wy) > 0.01) setPos(t, wx, wy);
          setScale(t, ws);
          moved[k] = { ox: ox, oy: oy, wx: wx, wy: wy, os: os, ws: ws };
          var lk = where + ":" + nm(t);
          if (!labelLogs[lk]) {
            labelLogs[lk] = true;
            var comps = "";
            try { var arr = t.method("get_gameObject").invoke().method("GetComponents", 1).invoke(I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component").type.object);
                  for (var ci = 0; ci < arr.length; ci++) comps += (ci ? ", " : "") + arr.get(ci).class.name; } catch (e) { comps = "?"; }
            ilog("target label " + where + " (" + nm(t) + "): (" + ox.toFixed(1) + "," + oy.toFixed(1) + ") x" + os.toFixed(2) + " -> (" + wx.toFixed(1) + "," + wy.toFixed(1) + ") x" + ws.toFixed(2) + " [" + comps + "]");
          } else if (Math.abs(cur[1] - wy) > 0.01 && m && (labelLogs[lk + ":moved"] = (labelLogs[lk + ":moved"] || 0) + 1) <= 3) {
            ilog("target label " + where + ": the game moved it to y " + cur[1].toFixed(1) + "; offset applied again");
          }
        }
        // the party panels' own target labels: the same bar classes, found inside the panel
        var BAR_TYPES = null, partyLabels = {};
        var MINI_PARTY_DY = 10, MINI_LABEL_DY = -10, MINI_MAIN_DY = 18.6, MINI_ICON_DY = 5, MINI_MAIN_ICON_DY = 1.4, mainJob = null, miniLogs = 0;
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
        function partyTargets(panelT, kind) {
          if (!BAR_TYPES) {
            var img = I.domain.assembly("Assembly-CSharp").image;
            BAR_TYPES = ["Command.Battle.LookTargetDisplayBar", "Command.Battle.PhaseTargetDisplayBar"]
              .map(function (n) { return img.tryClass(n); }).filter(function (c) { return !!c; });
          }
          var k = panelT.handle.toString(), list = partyLabels[k];
          if (list && !list.every(function (x) { return aliveFast(x.t) && aliveFast(x.bar); })) { (list.hs || []).forEach(function (h) { try { h.free(); } catch (e) {} }); list = null; }
          if (!list) {
            list = [];
            BAR_TYPES.forEach(function (c) {
              var arr = panelT.method("GetComponentsInChildren", 2).invoke(c.type.object, true);
              for (var i = 0; i < arr.length; i++) list.push({ t: arr.get(i).method("get_transform").invoke(), cls: c.name, bar: arr.get(i) });
            });
            list.hs = []; list.forEach(function (x) { list.hs.push(x.t.ref(false), x.bar.ref(false)); });
            partyLabels[k] = list;
            if (!list.length) ilog("target label: none found in " + nm(panelT));
          }
          var popDy = (kind === "m" || /_mini_/.test(nm(panelT))) ? MINI_LABEL_DY : 0;
          var dx = kind === "1" ? L.target1dx : L.target2dx, dy = (kind === "1" ? L.target1up : L.target2up) + popDy;
          list.forEach(function (x) {
            try {
              putJob("label:" + x.t.handle.toString(), { t: x.t, where: "party " + kind + " " + x.cls, dxy: function () {
                return kind === "1" ? [L.target1dx, L.target1up + popDy] : [L.target2dx, L.target2up + popDy]; } });
              watchLayout("label:" + x.t.handle.toString(), x.t);
              watchBar(x.bar, "label:" + x.t.handle.toString());
              placeLabel(x.t, dx, dy, "party " + kind + " " + x.cls);
            } catch (e) { delete partyLabels[k]; }
          });
        }
        // 10-20 (tester): when an enemy first targets someone, the game shows the label at its own height and it kept
        // that until the next icon re-lay (a couple of seconds later). So every label placed once is placed again
        // every 150 ms: placeLabel sees the game's new position (not what we wrote) and applies the offset to it.
        var labelJobs = {}, UOL = null, UOLF = null;
        function aliveFast(o) {
          if (!o || o.isNull()) return false;
          if (!UOLF) UOLF = new NativeFunction(I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object").method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
          return !!UOLF(o.handle, NULL);
        }
        function putJob(k, j) {
          var o = labelJobs[k];
          if (o && o.h && o.t.handle.equals(j.t.handle)) j.h = o.h;
          else { if (o && o.h) try { o.h.free(); } catch (e) {} j.h = j.t.ref(false); }
          labelJobs[k] = j;
        }
        function dropJob(k) { var o = labelJobs[k]; if (o && o.h) try { o.h.free(); } catch (e) {} delete labelJobs[k]; }
        // 10-20 (tester: "a fraction of a second up"): the labels carry a LayoutElement - their container's layout group
        // puts them back whenever it rebuilds (a label shown, hidden...). So the label is placed again right after that
        // group lays out its children: Unity runs layout before it draws the frame, so the game's position is never
        // seen. The group's own SetLayoutVertical / SetLayoutHorizontal is hooked once per class (found at run time),
        // and filtered by the group object (only the label containers). The 150 ms timer stays as a fallback.
        // 10-20: there is no layout group above them (no hook was made) - it is the bar itself: every reset was a
        // PhaseTargetDisplayBar going back to y 0. So after any instance method of the two bar classes runs on one of
        // our labels, the label is placed again on the spot (and the method that moved it is logged, 6 times at most).
        var barJobs = {}, barHooked = false, barMoves = 0;
        function watchBar(bar, jobKey) {
          barJobs[bar.handle.toString()] = jobKey;
          if (barHooked) return;
          barHooked = true;
          var img = I.domain.assembly("Assembly-CSharp").image, n = 0;
          ["Command.Battle.LookTargetDisplayBar", "Command.Battle.PhaseTargetDisplayBar"].forEach(function (cn) {
            var c = img.tryClass(cn); if (!c) return;
            c.methods.forEach(function (m) {
              if (m.isStatic || m.name === ".ctor" || m.virtualAddress.isNull()) return;
              if (m.name === "OnDestroy") {   // going away: its label is dropped, nothing of it is touched
                Interceptor.attach(m.virtualAddress, { onEnter: function (a) { var b = a[0].toString(), jk = barJobs[b]; delete barJobs[b]; if (jk) dropJob(jk); } });
                return;
              }
              if (m.name === "OnDisable") return;
              try {
                Interceptor.attach(m.virtualAddress, {
                  onEnter: function (a) { this.b = a[0].toString(); },
                  onLeave: function () {
                    var jk = barJobs[this.b]; if (!jk || !patched) { return; }
                    var t0 = Date.now(), mname = m.name; try {
                    var j = labelJobs[jk]; if (!j) return;
                    if (!aliveFast(j.t)) { dropJob(jk); return; }
                    try {
                      var mv = moved[jk], before = v2(j.t, "get_anchoredPosition");
                      if (mv && (Math.abs(before[0] - mv.wx) > 0.01 || Math.abs(before[1] - mv.wy) > 0.01) && barMoves++ < 6)
                        ilog("target label moved by " + cn.split(".").pop() + "." + m.name + " to (" + before[0].toFixed(1) + "," + before[1].toFixed(1) + "); placed again");
                      var d = j.dxy(); placeLabel(j.t, d[0], d[1], j.where);
                    } catch (e) {}
                    } finally {}
                  }
                });
                n++;
              } catch (e) {}
            });
          });
          ilog("target labels: " + n + " bar methods watched");
        }
        var groupJobs = {}, hookedLayout = {}, COMP = null;
        function watchLayout(jobKey, t) {
          var parent = t.method("get_parent").invoke(); if (parent.isNull()) return;
          if (!COMP) COMP = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component").type.object;
          var arr = parent.method("get_gameObject").invoke().method("GetComponents", 1).invoke(COMP);
          for (var i = 0; i < arr.length; i++) {
            var c = arr.get(i); if (!/LayoutGroup$/.test(c.class.name)) continue;
            var gk = c.handle.toString(); groupJobs[gk] = groupJobs[gk] || {}; groupJobs[gk][jobKey] = true;
            ["SetLayoutVertical", "SetLayoutHorizontal"].forEach(function (mname) {
              var m = null;
              for (var k = c.class; k && !m; k = k.parent) m = k.tryMethod(mname, 0);
              if (!m || hookedLayout[m.virtualAddress.toString()]) return;
              hookedLayout[m.virtualAddress.toString()] = true;
              Interceptor.attach(m.virtualAddress, {
                onEnter: function (a) { this.g = a[0].toString(); },
                onLeave: function () {
                  var jobs = groupJobs[this.g]; if (!jobs || !patched) return;
                  Object.keys(jobs).forEach(function (jk) {
                    var j = labelJobs[jk]; if (!j) { delete jobs[jk]; return; }
                    if (!aliveFast(j.t)) { dropJob(jk); delete jobs[jk]; return; }
                    try { var d = j.dxy(); placeLabel(j.t, d[0], d[1], j.where); } catch (e) { delete jobs[jk]; }
                  });
                }
              });
              ilog("target labels: re-placed after " + m.class.name + "." + mname + " (container " + nm(parent) + ")");
            });
          }
        }
        var UOLI = null;
        function alive2(o) {
          if (UOLI === null) { UOLI = false; try { var mm = UOL.method("op_Implicit", 1); UOLI = new NativeFunction(mm.virtualAddress, "bool", ["pointer", "pointer"]); } catch (e) {} }
          if (UOLI) return !!UOLI(o.handle, NULL);
          return UOL.method("op_Implicit", 1).invoke(o);
        }
        function relabel() {
          if (!patched) return;
          if (!UOL) UOL = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object");
          Object.keys(labelJobs).forEach(function (k) {
            var j = labelJobs[k];
            try {
              if (!aliveFast(j.t)) { dropJob(k); return; }
              var d = j.dxy(); placeLabel(j.t, d[0], d[1], j.where);
            } catch (e) { dropJob(k); }
          });
        }
        // 10-19 (tester + layout probe): when the limit gauge fills, the game plays a trail effect along the limit bar
        // (StatusRoot/LimitBreakChargedAnimation/pfb_eff_ui_battle_lb_trail). LimitBreakChargedAnimation is a sibling of
        // CharacterInfoRoot, so it stayed where the bar was before the panel was lifted; it now rises with the panel.
        // 10-19 (charged probe): that alone does nothing - the holder carries a Command.Tween.AnchoredPositionTweenBehaviour
        // that flies the trail from a fixed start by the gauges (-300,-54) to the button on the right, setting the
        // position itself. So the tween's start (each of its Vector2/3 values on the left, x < 0) rises with the panel too.
        var chargedLogs = 0, tweenFieldsLogged = false;
        function tweenFields(k) {   // every instance Vector2 / Vector3 field of the class and its bases
          var out = [];
          for (var c = k; c && c.name !== "Object" && c.name !== "MonoBehaviour"; c = c.parent)
            c.fields.forEach(function (f) { if (!f.isStatic && /^UnityEngine\.Vector[23]$/.test(f.type.name)) out.push(f.name); });
          return out;
        }
        function liftTween(holder, rise) {
          var Tw = I.domain.assembly("Assembly-CSharp").image.tryClass("Command.Tween.AnchoredPositionTweenBehaviour");
          if (!Tw) { if (chargedLogs++ < 3) ilog("limit charged effect: no AnchoredPositionTweenBehaviour class"); return; }
          var tw = holder.method("GetComponent", 1).invoke(Tw.type.object); if (tw.isNull()) return;
          tw = new I.Object(tw.handle);
          var names = tweenFields(tw.class);
          if (!tweenFieldsLogged) {
            tweenFieldsLogged = true;
            var all = []; for (var c = tw.class; c && c.name !== "MonoBehaviour"; c = c.parent) c.fields.forEach(function (f) { if (!f.isStatic) all.push(c.name + "." + f.name + ":" + f.type.name); });
            ilog("limit charged effect: tween fields " + all.join(", "));
          }
          names.forEach(function (name) {
            var v = tw.field(name).value, x = v.field("x").value, y = v.field("y").value;
            var k = tw.handle.toString() + ":" + name, m = moved[k];
            var base = (m && Math.abs(y - m.wrote) < 0.01) ? m.orig : y;
            var bx = (m && m.wx !== undefined && Math.abs(x - m.wx) < 0.01) ? m.ox : x;
            if (bx >= 0) return;                         // the end, at the button: stays
            var want = base + rise, wx = bx + mainDXU;
            if (Math.abs(y - want) > 0.01 || Math.abs(x - wx) > 0.01) { v.field("y").value = want; v.field("x").value = wx; tw.field(name).value = v; }
            moved[k] = { orig: base, wrote: want, ox: bx, wx: wx };
            if (chargedLogs++ < 8) ilog("limit charged effect: tween " + name + " (" + x.toFixed(1) + "," + base.toFixed(1) + ") -> y " + want.toFixed(1));
          });
        }
        // 10-19 (tester): also the flash along the bar itself, StatusRoot/EffectParticle/pfb_eff_ui_battle_lb_gauge (and
        // any other "..._gauge" effect there); the button effects beside them (pfb_eff_ui_battle_lb_icon...) stay.
        var gaugeLogs = 0;
        function liftGaugeEffects(ep, rise) {
          for (var i = 0, n = ep.method("get_childCount").invoke(); i < n; i++) {
            var t = ep.method("GetChild", 1).invoke(i), name = nm(t); if (!/_gauge$/.test(name)) continue;
            var yy = shiftXY(t, t.handle.toString(), mainDXU, rise), base = yy[0], want = yy[1];
            if (gaugeLogs++ < 6) ilog("gauge effect " + name + ": y " + base.toFixed(1) + " -> " + want.toFixed(1));
          }
        }
        function liftCharged(ci, rise) {
          var root = ci.method("get_parent").invoke(); if (root.isNull()) return;
          for (var j = 0, nj = root.method("get_childCount").invoke(); j < nj; j++) {
            var ep = root.method("GetChild", 1).invoke(j);
            if (nm(ep) === "EffectParticle") { try { liftGaugeEffects(ep, rise); } catch (e) { if (gaugeLogs++ < 6) ilog("gauge effects: " + e); } }
          }
          for (var i = 0, n = root.method("get_childCount").invoke(); i < n; i++) {
            var t = root.method("GetChild", 1).invoke(i); if (nm(t) !== "LimitBreakChargedAnimation") continue;
            var yy = shiftXY(t, t.handle.toString(), mainDXU, rise), base = yy[0], want = yy[1];
            if (chargedLogs++ < 3) ilog("limit charged effect: y " + base.toFixed(1) + " -> " + want.toFixed(1));
            try { liftTween(t, rise); } catch (e) { if (chargedLogs++ < 8) ilog("limit charged effect: tween " + e); }
            return;
          }
        }
        // Which panel an icon row belongs to: "main" (CharacterInfoRoot in pfb_ui_battle_player_status), "1" / "2" (the
        // party panels pfb_ui_battle_friend_status_N or their _mini_N pop-ups, found walking up), or "" (anything else).
        function panelOf(ci) {
          if (ci.isNull()) return { kind: "", t: null };
          if (nm(ci) === "CharacterInfoRoot") return { kind: "main", t: ci };
          for (var d = 0, t = ci; d < 4 && !t.isNull(); d++) {
            var mm = /^pfb_ui_battle_friend_status_(?:mini_)?(\d)$/.exec(nm(t));
            if (mm) return { kind: mm[1], t: t };
            t = t.method("get_parent").invoke();
          }
          return { kind: "", t: null };
        }
        function fix(p) {
          var list = p.field("_activeIconInfos").value; if (list.isNull()) return;
          var n = list.method("get_Count").invoke(), rts = [], i;
          var T0 = Date.now(), now0 = T0; if (now0 - trcAt > 30000) { TRC = {}; trcAt = now0; }
          for (i = 0; i < n; i++) {
            var icon = list.method("get_Item", 1).invoke(i).field("statusIcon").value; if (icon.isNull()) continue;
            var ik = icon.handle.toString(), tr = TRC[ik]; if (!tr) tr = TRC[ik] = icon.method("get_transform").invoke();
            rts.push(tr);
          }
          pfAdd("fix: icon list", Date.now() - T0);
          var sz = rts.length ? v2(rts[0], "get_sizeDelta") : [28, 28], p0 = rts.length ? v2(rts[0], "get_anchoredPosition") : [0, 0];
          var perRow = L.iconsperrow, SCALE = L.iconscale, maxRows = L.maxrows;
          var dy0 = (sz[1] + L.icongapy) * SCALE;   // a row's height at the chosen size: the main panel's fixed lift is counted in these
          // 10-17 (tester): never more than maxrows rows, and the block always fills the area of perRow x maxRows icons at
          // the chosen size. More icons than that: every icon of the character shrinks alike and the rows get longer, so a
          // row keeps its width (8 to a row at 7/8 the size, and so on), while the rows keep their usual spacing (dy0), so
          // the block keeps its height too.
          if (rts.length > perRow * maxRows) { var fit = Math.ceil(rts.length / maxRows); SCALE = SCALE * perRow / fit; perRow = fit; }
          var dx = (sz[0] + L.icongapx) * SCALE, dy = dy0;   // Square's slot = icon + 6 (28 -> 34)
          var T1 = Date.now(), pk0 = p.handle.toString(), pc = PCI[pk0];
          if (!pc || now0 - pc.at > 30000) pc = PCI[pk0] = { at: now0, ci: p.method("get_transform").invoke().method("get_parent").invoke() };
          var ci = pc.ci; if (!pc.panel) pc.panel = panelOf(ci);
          var panel = pc.panel;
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
          pfAdd("fix: panel", Date.now() - T1);
          // Reawakened: "... icons right" per panel. The first icon's x where the game put it is remembered like the panels'
          // y, so a re-lay (ours, or the game's own) never adds the offset twice.
          var ox = panel.kind === "main" ? L.mainiconsx : panel.kind === "1" ? L.party1iconsx : panel.kind === "2" ? L.party2iconsx : 0;
          var pk = "icons:" + p.handle.toString(), pm = moved[pk];
          if (pc.icondy === undefined) {
            pc.icondy = 0;
            try {
              if (panel.t && /_mini_/.test(nm(panel.t))) pc.icondy = -MINI_ICON_DY;
              else if (!panel.kind) { var g = ci.method("get_parent").invoke(); if (!g.isNull()) g = g.method("get_parent").invoke(); if (!g.isNull() && nm(g) === "pfb_ui_battle_player_status_mini") pc.icondy = -MINI_MAIN_ICON_DY; }
            } catch (e) {}
          }
          var x0 = (pm && Math.abs(p0[0] - pm.wrote) < 0.01) ? pm.orig : p0[0], xs = x0 + ox;
          var y0 = (pm && pm.wy !== undefined && Math.abs(p0[1] - pm.wy) < 0.01) ? pm.oy : p0[1], ys = y0 + pc.icondy;
          if (rts.length) moved[pk] = { orig: x0, wrote: xs, oy: y0, wy: ys };
          for (i = 0; i < rts.length; i++) { setScale(rts[i], SCALE); setPos(rts[i], xs + (i % perRow) * dx, ys - Math.floor(i / perRow) * dy); }
          if (panel.kind === "main") {
            var k = ci.handle.toString(), cur = v2(ci, "get_anchoredPosition"), m = moved[k];
            var base = (m && Math.abs(cur[1] - m.wrote) < 0.01) ? m.orig : cur[1];
            // 10-17 (tester): the portrait and all attached to it stay put - a fixed lift with room for maxRows rows (was
            // +1 row per extra row, so the panel jumped up as icons came in). "Main panel up" fine-tunes it.
            var want = base + Math.max(1, maxRows - 1) * dy0 + L.mainup - L.alldown;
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
            var KC = 0; try { KC = pf("compact", function () { return compactMain(ci); }); } catch (e) { if (fails++ < 8) ilog("main panel compact: " + e); }
            if (Math.abs(cur[1] - (want - KC)) > 0.01 || Math.abs(cur[0] - wx) > 0.01) setPos(ci, wx, want - KC);
            moved[k] = { orig: base, wrote: want - KC, t: ci, ox: bx, wx: wx };
            if (!mainJob || !mainJob.ci.handle.equals(ci.handle)) mainJob = { ci: ci, mini: null };
            mainJob.rise = want - base; mainJob.kc = KC;
            if (besideDue("main", want - base)) { pf("fix: main labels", function () { shiftTargets(ci, want - KC - base); }); pf("fix: gauge effects", function () { liftCharged(ci, want - base); }); }
          } else if (panel.kind === "1" || panel.kind === "2") {
            // party panels (or their pop-ups) move up as a whole
            var t = panel.t, fk = t.handle.toString(), fy = v2(t, "get_anchoredPosition"), fm = moved[fk];
            var fbase = (fm && Math.abs(fy[1] - fm.wrote) < 0.01) ? fm.orig : fy[1], fwant = fbase + (panel.kind === "1" ? L.party1up : panel.kind === "2" ? L.party2up : 0) - L.alldown + (/_mini_/.test(nm(t)) ? MINI_PARTY_DY : 0);
            if (Math.abs(fy[1] - fwant) > 0.01) setPos(t, fy[0], fwant);
            moved[fk] = { orig: fbase, wrote: fwant, t: t };
            try { if (besideDue("party" + panel.kind + fk, fwant - fbase)) pf("fix: party labels", function () { partyTargets(t, panel.kind); }); } catch (e) { if (fails++ < 8) ilog("party target labels: " + e); }
          }
          if (timerProbe) { try { probeTimers(p, list, n); } catch (e) { if (timerLogs++ < 60) ilog("[timer probe] " + e); } }
          if (rts.length > 6 && logs++ < 10) ilog(rts.length + " icons -> " + Math.ceil(rts.length / perRow) + " rows of " + perRow);
          if (measuring && panel.kind) { try { measureNote(panel, panel.kind === "main" ? ci : panel.t, p, rts, dy0, maxRows); } catch (e) { if (fails++ < 8) ilog("measure: " + e); } }
        }
        // ---- Measurement (10-17): to space the three character panels evenly, each with room for maxRows rows. Dormant
        // unless <game>\ffec-measure-layout.txt exists. Once main, middle (2) and top (1) panels have all been laid out,
        // logs one [measure] JSON line per panel, in world (screen) units: the panel's on-screen extent (every active
        // RectTransform under the object we move), the icon area for maxRows rows, the current lift, and the scale that
        // turns world units back into the panel's own position units. Again after a layout change; 6 times at most.
        var measuring = false; try { File.readAllText(GD + "/ffec-measure-layout.txt"); measuring = true; } catch (e) {}
        var measured = {}, measureLogs = 0, measureAt = 0, V3 = null;
        function vec3(x, y) { if (!V3) V3 = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Vector3"); var v = V3.alloc().unbox(); v.field("x").value = x; v.field("y").value = y; v.field("z").value = 0; return v; }
        function yRange(t) {   // world y extent of a RectTransform's rect, or null
          if (t.class.name !== "RectTransform") return null;
          var r = t.method("get_rect").invoke(), x0 = r.field("m_XMin").value, y0 = r.field("m_YMin").value, w = r.field("m_Width").value, h = r.field("m_Height").value;
          if (w <= 0 || h <= 0) return null;
          var a = t.method("TransformPoint", 1).invoke(vec3(x0, y0)).field("y").value, b = t.method("TransformPoint", 1).invoke(vec3(x0 + w, y0 + h)).field("y").value;
          return [Math.min(a, b), Math.max(a, b)];
        }
        function extent(t, depth, acc, skip) {   // union of active rects under t, skipping the icon presenter's own subtree
          if (acc.n++ > 400 || (skip && t.handle.equals(skip.handle))) return;
          if (!t.method("get_gameObject").invoke().method("get_activeInHierarchy").invoke()) return;
          var r = yRange(t); if (r) { acc.lo = Math.min(acc.lo, r[0]); acc.hi = Math.max(acc.hi, r[1]); }
          if (depth < 8) for (var i = 0, n = t.method("get_childCount").invoke(); i < n; i++) extent(t.method("GetChild", 1).invoke(i), depth + 1, acc, skip);
        }
        function measureNote(panel, moveT, p, rts, dy0, maxRows) {
          var name = nm(moveT); if (/_mini_/.test(name)) return;   // the pop-ups are not the panels
          var pt = p.method("get_transform").invoke(), ps = pt.method("get_lossyScale").invoke().field("y").value;
          var acc = { lo: 1e9, hi: -1e9, n: 0 }; extent(moveT, 0, acc, pt);
          var icons = null;
          if (rts.length) { var r0 = yRange(rts[0]); if (r0) icons = { top: r0[1], firstBottom: r0[0], bottomAtMaxRows: r0[0] - (maxRows - 1) * dy0 * ps }; }
          else { var pr = yRange(pt); if (pr) icons = { presenter: pr }; }
          var cur = v2(moveT, "get_anchoredPosition"), m = moved[moveT.handle.toString()];
          var children = [];
          for (var i = 0, n = moveT.method("get_childCount").invoke(); i < n && i < 16; i++) {
            var c = moveT.method("GetChild", 1).invoke(i), ca = { lo: 1e9, hi: -1e9, n: 0 }; extent(c, 0, ca, pt);
            if (ca.hi > ca.lo) children.push(nm(c) + " " + ca.lo.toFixed(1) + ".." + ca.hi.toFixed(1));
          }
          measured[panel.kind] = {
            kind: panel.kind, name: name, parent: nm(moveT.method("get_parent").invoke()),
            panel: [acc.lo, acc.hi], icons: icons, iconCount: rts.length, rowPitchWorld: dy0 * ps,
            y: cur[1], base: m ? m.orig : cur[1], unitsPerWorld: 1 / moveT.method("get_parent").invoke().method("get_lossyScale").invoke().field("y").value,
            children: children
          };
          var now = Date.now();
          if (measured.main && measured["1"] && measured["2"] && measureLogs < 6 && now - measureAt > 3000) {
            measureAt = now; measureLogs++;
            var S = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Screen");
            ilog("[measure] screen " + S.method("get_width").invoke() + "x" + S.method("get_height").invoke() + ", layout " + JSON.stringify(L));
            ["main", "2", "1"].forEach(function (k) { ilog("[measure] " + JSON.stringify(measured[k])); });
          }
        }
        var dirtyRows = {}, drawHooked = false, nMark = 0, nFlush = 0, batchLogs = 0;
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
          Interceptor.attach(P.method(d[0], d[1]).virtualAddress, {
            onEnter: function (args) { this.p = args[0]; },
            onLeave: function () {
              if (!patched) return;
              rowsSeen = true;
              if (d[0] === "Setup") { TRC = {}; PCI = {}; NMC = {}; BES = {}; }
              nMark++;
              if (drawHooked) { dirtyRows[this.p.toString()] = this.p; return; }
              try { var pp = this.p; pf("fix " + d[0], function () { fix(new I.Object(pp)); }); } catch (e) { if (fails++ < 8) ilog("fix after " + d[0] + " failed: " + e); }
            }
          });
        });
        // Reawakened (10-17): "Limit damage size" (limitdmgscale). A limit break runs from SpecialSkillCommandEntity.
        // OnStartForLimitBreak to its OnFinish / OnDispose (the hooks Reunion's limit break speed-up uses), +LB_GRACE ms.
        // First version scaled the DamageLabels the pool hands out then - the hit numbers over the enemies; the tester
        // meant the top-left total (below). DamageLabelManager is only looked up by the diagnostic.
        try {
          var img = I.domain.assembly("Assembly-CSharp").image, lbLive = {}, lbCount = 0, lbEnd = 0, LB_GRACE = 1500;
          var lbActive = function () { return lbCount > 0 || Date.now() - lbEnd < LB_GRACE; };
          var sse = img.class("Command.Battle.SpecialSkillCommandEntity");
          var m0 = function (n) { return sse.methods.find(function (x) { return x.name === n && x.parameterCount === 0; }); };
          Interceptor.attach(m0("OnStartForLimitBreak").virtualAddress, { onEnter: function (a) { var k = a[0].toString(); if (!lbLive[k]) { lbLive[k] = 1; lbCount++; } } });
          ["OnFinish", "OnDispose"].forEach(function (n) {
            var m = m0(n); if (!m) return;
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) { var k = a[0].toString(); if (lbLive[k]) { delete lbLive[k]; lbCount--; lbEnd = Date.now(); } } });
          });
          // 10-17 (tester + probe): the number wanted is the limit break's running total at the top left, which is
          // LimitComboPresenter._totalDamageText - not the DamageLabels over the enemies.
          // Every 500 ms while a battle screen exists, that text gets its original scale x limitdmgscale. The presenter is
          // looked up by Unity only when the cached one is gone; its text's scale is read back once to see if the game
          // animates it.
          var LCP = img.class("Command.Battle.LimitComboPresenter"), UOb = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object");
          var lcp = null, lcpText = null, lcpOrig = null, lcpLogged = false, lcpChecked = false, lastSearch = 0;
          globalThis.__ffecLcpReset = function () { lcp = null; lcpText = null; };
          function alive(o) { try { return !!o && !o.isNull() && UOb.method("op_Implicit", 1).invoke(o); } catch (e) { return false; } }
          function sizeTotal() {
            if (!alive(lcp)) {
              lcp = null; lcpText = null;
              if (Date.now() - lastSearch < 5000 && !lbActive()) return;   // no presenter: look again every 5 s, or at once in a limit break
              lastSearch = Date.now();
              var arr = UOb.method("FindObjectsOfType", 1).invoke(LCP.type.object);
              if (!arr.length) return;
              lcp = arr.get(0);
              var tx = lcp.field("_totalDamageText").value; if (tx.isNull()) { lcp = null; return; }
              lcpText = tx.method("get_transform").invoke();
              lcpOrig = lcpText.method("get_localScale").invoke().field("x").value;
              // 10-17 (tester): a long total wrapped its last digit onto a second line - the text box is a fixed width and
              // scaling shrinks the box with the text. One line always: no word wrap, and run past the box (Overflow = 0).
              try {
                tx.method("set_enableWordWrapping", 1).invoke(false);
                var om = tx.tryMethod("set_overflowMode", 1); if (om) om.invoke(0);
                if (!lcpLogged) ilog("limit damage size: total text set to one line (no wrap, overflow)");
              } catch (e) { if (fails++ < 8) ilog("limit damage size: one-line: " + e); }
              if (!lcpLogged) { lcpLogged = true; ilog("limit damage size: total text found (" + nm(lcpText) + " < " + nm(lcpText.method("get_parent").invoke()) + "), scale " + lcpOrig.toFixed(2)); }
            }
            var want = lcpOrig * (patched ? L.limitdmgscale : 1), v = lcpText.method("get_localScale").invoke();
            if (Math.abs(v.field("x").value - want) < 0.001) return;
            v.field("x").value = want; v.field("y").value = want; lcpText.method("set_localScale").invoke(v);
            if (!lcpChecked && Math.abs(want - lcpOrig) > 0.01) {
              lcpChecked = true;
              var t = lcpText;
              setTimeout(function () { I.perform(function () { try { var now = t.method("get_localScale").invoke().field("x").value; ilog("limit damage size: total text x" + L.limitdmgscale + ", 300 ms later scale " + now.toFixed(2) + (Math.abs(now - want) > 0.01 ? " (the game animates it)" : " (kept)")); } catch (e) {} }, "main"); }, 300);
            }
          }
          setInterval(function () {
            if (!rowsSeen) return;   // only once a battle screen exists (Unity lookups crash the game during start-up)
            I.perform(function () { try { pf("limit total", sizeTotal); } catch (e) { lcp = null; if (fails++ < 8) ilog("limit damage size: " + e); } }, "main");
          }, 500);
          ilog("limit damage size: watching " + LCP.type.name + "._totalDamageText");
          // 10-24 (tester): at the end of a limit break the game slides the character panels back in at its own default
          // places - our lift is only re-applied when their icon rows are laid out again. So from a limit break's start
          // until 3 s after its end, every 50 ms, each panel we moved (main CharacterInfoRoot, party panels) is put back
          // at our y if the game moved it.
          var panelLogs = 0;
          function reassertPanels() {
            var n = 0;
            Object.keys(moved).forEach(function (k) {
              var m = moved[k];
              if (!m.t) return;
              if (!alive(m.t)) { delete m.t; return; }
              var cur = v2(m.t, "get_anchoredPosition");
              var wx = m.wx !== undefined ? m.wx : cur[0]; if (Math.abs(cur[1] - m.wrote) > 0.01 || Math.abs(cur[0] - wx) > 0.01) { setPos(m.t, wx, m.wrote); n++; }
            });
            return n;
          }
          setInterval(function () {
            if (!rowsSeen || !patched || !(lbCount > 0 || Date.now() - lbEnd < 3000)) return;
            I.perform(function () {
              try { var n = pf("lb reassert", reassertPanels); if (n && panelLogs++ < 12) ilog("limit break: " + n + " panel(s) back at the layout's place"); }
              catch (e) { if (fails++ < 8) ilog("limit break panels: " + e); }
            }, "main");
          }, 50);
          // ---- Diagnostic (10-17): scaling DamageLabel's transform is kept but changes nothing on screen, so find what
          // actually draws a limit break's numbers. Dormant unless <game>\ffec-probe-damage.txt exists. Writes
          // [probe] lines: the DamageLabel class, the classes holding the damage-number fields seen in the metadata,
          // every call into them during a limit break (+1.5 s), and the object tree under the first labels shown.
          var probeOn = false; try { File.readAllText(GD + "/ffec-probe-damage.txt"); probeOn = true; } catch (e) {}
          if (probeOn) setTimeout(function () {
            I.perform(function () {
              try {
                var mgr = img.tryClass("Command.Battle.DamageLabelManager");
                var getters = mgr ? mgr.methods.filter(function (m) { return m.name === "GetDamageLabel"; }) : [];
                if (!getters.length) { ilog("[probe] no Command.Battle.DamageLabelManager.GetDamageLabel"); return; }
                probeDamage(img, mgr, getters, lbActive);
              } catch (e) { ilog("[probe] " + e); }
            });
          }, 3000);
        } catch (e) { ilog("limit damage size NOT installed: " + e); }
        function probeDamage(img, mgr, getters, lbActive) {
          function plog(s) { ilog("[probe] " + s); }
          try {
            var DL = getters[0].returnType.class, hooked = 0, calls = 0, perMethod = {};
            var desc = function (c) { return c.type.name + " : " + (c.parent ? c.parent.type.name : "-") + " | fields " + c.fields.map(function (f) { return f.name + ":" + f.type.name; }).join(", ") + " | methods " + c.methods.map(function (m) { return m.name + "(" + m.parameterCount + ")"; }).join(", "); };
            plog("label class " + desc(DL));
            plog("manager class " + desc(mgr));
            // 10-17 (tester): the number wanted is the limit break's running total at the TOP LEFT of the screen, not the
            // hit numbers on enemies - so look for total-damage / hit-counter displays first.
            var WANT = ["_totalDamageText", "totalDamageLabel", "_hitCounter", "_totalDamage", "beforeTotalDamage", "_limitComboBonusText",
                        "_limitComboBonusTransform", "chainDamageLabels", "_firstDamageLabelRoot", "_hpNumberDamageAnimator"];
            var WANT_M = ["AddTotalDamage", "CountUpHitCount", "SetHitCount", "AddHitCount"];
            var owners = [], t0 = Date.now();
            img.classes.forEach(function (c) {
              try {
                var hit = c.fields.filter(function (f) { return WANT.indexOf(f.name) >= 0; }).map(function (f) { return f.name + ":" + f.type.name; })
                  .concat(c.methods.filter(function (m) { return WANT_M.indexOf(m.name) >= 0; }).map(function (m) { return m.name + "()"; }));
                if (hit.length) { owners.push(c); plog("owner " + c.type.name + ": " + hit.join(", ")); }
              } catch (e) {}
            });
            plog("scanned classes in " + (Date.now() - t0) + " ms; " + owners.length + " owners");
            owners.slice(0, 12).forEach(function (c) { plog("owner detail " + desc(c)); });
            // the first time each owner is used during a limit break, its object tree (if it is a component on screen)
            var treed = {}, Comp = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component");
            function ownerTree(c, self) {
              if (treed[c.name] || !c.isSubclassOf(Comp, false)) return;
              treed[c.name] = true;
              setTimeout(function () {
                I.perform(function () {
                  try {
                    var t = new I.Object(self).method("get_transform").invoke(), path = [], p = t;
                    for (var d = 0; d < 8 && !p.isNull(); d++) { path.push(p.method("get_gameObject").invoke().method("get_name").invoke().content); p = p.method("get_parent").invoke(); }
                    var out = []; tree(t, 0, out);
                    plog(c.name + " object path " + path.join(" < ") + "\n" + out.join("\n"));
                  } catch (e) { plog(c.name + " tree: " + e); }
                }, "main");
              }, 50);
            }
            [DL, mgr].concat(owners.slice(0, 12)).forEach(function (c) {
              c.methods.forEach(function (m) {
                if (hooked >= 160 || m.virtualAddress.isNull() || m.isGeneric) return;
                var name = c.name + "." + m.name + "(" + m.parameterCount + ")";
                try {
                  Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
                    if (!lbActive() || calls >= 400) return;
                    perMethod[name] = (perMethod[name] || 0) + 1;
                    if (perMethod[name] <= 5) { calls++; plog("LB call " + name + " #" + perMethod[name]); }
                    if (!m.isStatic && c !== DL && c !== mgr) { try { ownerTree(c, a[0]); } catch (e) {} }
                  } });
                  hooked++;
                } catch (e) {}
              });
            });
            plog(hooked + " methods hooked; logging calls during limit breaks");
            var trees = 0;
            function tree(t, depth, out) {
              var v = t.method("get_localScale").invoke(), go = t.method("get_gameObject").invoke();
              out.push(new Array(depth + 1).join("  ") + (go.method("get_name").invoke().content || "?") + " scale " + v.field("x").value.toFixed(2) + (go.method("get_activeSelf").invoke() ? "" : " (inactive)"));
              var n = t.method("get_childCount").invoke();
              if (depth < 3) for (var i = 0; i < Math.min(n, 12); i++) tree(t.method("GetChild", 1).invoke(i), depth + 1, out);
            }
            getters.forEach(function (m) {
              Interceptor.attach(m.virtualAddress, { onLeave: function (r) {
                if (r.isNull() || !lbActive() || trees >= 2) return;
                trees++;
                try {
                  var t = new I.Object(r).method("get_transform").invoke(), path = [], p = t;
                  for (var d = 0; d < 8 && !p.isNull(); d++) { path.push(p.method("get_gameObject").invoke().method("get_name").invoke().content); p = p.method("get_parent").invoke(); }
                  plog("label path " + path.join(" < "));
                  var out = []; tree(t, 0, out); plog("label tree\n" + out.join("\n"));
                } catch (e) { plog("tree: " + e); }
              } });
            });
          } catch (e) { plog("failed: " + e); }
        }
        // ---- Layout probe (10-19): the full-limit glow stays where the limit bar was before the main panel moved up.
        // Dormant unless <game>\ffec-probe-layout.txt exists. Every 2 s in battle: the active objects under the player
        // status canvas (the PlayerStatusPresenter's parent), logged in full once and then as what appeared / went away,
        // with each one's anchored position; plus the PlayerStatusPresenter's fields once. 40 log entries at most.
        var layoutProbe = false; try { File.readAllText(GD + "/ffec-probe-layout.txt"); layoutProbe = true; } catch (e) {}
        var probeSeen = null, probeLogs = 0, probeFields = false;
        function probeLayout() {
          if (!layoutProbe || !lastPS || probeLogs >= 1) return;
          I.perform(function () {
            try {
              var ps = lastPS; if (ps.isNull()) return;
              if (!probeFields) {
                probeFields = true;
                var f = []; ps.class.fields.forEach(function (x) { if (!x.isStatic) f.push(x.name + ":" + x.type.name); });
                ilog("[layout probe] PlayerStatusPresenter fields: " + f.join(", "));
              }
              var root = ps.method("get_transform").invoke(), top = root.method("get_parent").invoke(); if (top.isNull()) top = root;
              var now = {}, count = 0;
              (function walk(t, path, depth) {
                if (count++ > 1500) return;
                if (!t.method("get_gameObject").invoke().method("get_activeInHierarchy").invoke()) return;
                var pos = ""; try { if (t.class.name === "RectTransform") { var a = v2(t, "get_anchoredPosition"); pos = " (" + a[0].toFixed(0) + "," + a[1].toFixed(0) + ")"; } } catch (e) {}
                now[path] = pos;
                if (depth < 9) for (var i = 0, n = t.method("get_childCount").invoke(); i < n; i++) { var c = t.method("GetChild", 1).invoke(i); walk(c, path + "/" + nm(c), depth + 1); }
              })(top, nm(top), 0);
              if (!probeSeen) {
                probeLogs++; ilog("[layout probe] " + Object.keys(now).length + " active objects; CharacterInfoRoot " + (lastCI ? v2(lastCI, "get_anchoredPosition").map(function (v) { return v.toFixed(0); }).join(",") : "?"));
                Object.keys(now).forEach(function (k) { ilog("[layout probe]   " + k + now[k]); });
              } else {
                var on = Object.keys(now).filter(function (k) { return !(k in probeSeen); }), off = Object.keys(probeSeen).filter(function (k) { return !(k in now); });
                if (on.length || off.length) {
                  probeLogs++; ilog("[layout probe] change: +" + on.length + " -" + off.length);
                  on.slice(0, 60).forEach(function (k) { ilog("[layout probe]   + " + k + now[k]); });
                  off.slice(0, 60).forEach(function (k) { ilog("[layout probe]   - " + k); });
                }
              }
              probeSeen = now;
            } catch (e) { if (probeLogs++ < 40) ilog("[layout probe] " + e); }
          }, "main");
        }
        // 10-19: the limit charged trail, every 250 ms: positions (anchored, local, world) of LimitBreakChargedAnimation and
        // everything under it, and their components (once). Logged when anything changes; 80 lines at most.
        var chargedProbe = { last: "", logs: 0, comps: {} };
        function probeCharged() {
          if (!layoutProbe || !lastCI || chargedProbe.logs >= 80) return;
          I.perform(function () {
            try {
              var root = lastCI.method("get_parent").invoke(), holder = null;
              for (var i = 0, n = root.method("get_childCount").invoke(); i < n; i++) { var c = root.method("GetChild", 1).invoke(i); if (nm(c) === "LimitBreakChargedAnimation") holder = c; }
              if (!holder) return;
              var parts = [];
              (function walk(t, path, depth) {
                var go = t.method("get_gameObject").invoke(), act = go.method("get_activeInHierarchy").invoke();
                var lp = t.method("get_localPosition").invoke(), wp = t.method("get_position").invoke();
                var a = ""; try { if (t.class.name === "RectTransform") { var v = v2(t, "get_anchoredPosition"); a = " a(" + v[0].toFixed(1) + "," + v[1].toFixed(1) + ")"; } } catch (e) {}
                parts.push(path + (act ? "" : " [off]") + a + " l(" + lp.field("x").value.toFixed(1) + "," + lp.field("y").value.toFixed(1) + ") w(" + wp.field("x").value.toFixed(2) + "," + wp.field("y").value.toFixed(2) + ")");
                if (!chargedProbe.comps[path]) {
                  chargedProbe.comps[path] = true;
                  try {
                    var arr = go.method("GetComponents", 1).invoke(I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component").type.object), names = [];
                    for (var j = 0; j < arr.length; j++) names.push(arr.get(j).class.namespace + "." + arr.get(j).class.name);
                    ilog("[charged probe] components " + path + ": " + names.join(", "));
                  } catch (e) { ilog("[charged probe] components " + path + ": " + e); }
                }
                if (depth < 3) for (var k = 0, m = t.method("get_childCount").invoke(); k < m; k++) { var ch = t.method("GetChild", 1).invoke(k); walk(ch, path + "/" + nm(ch), depth + 1); }
              })(holder, "LBCA", 0);
              var line = parts.join(" | ");
              if (line !== chargedProbe.last) { chargedProbe.last = line; chargedProbe.logs++; ilog("[charged probe] " + line); }
            } catch (e) { if (chargedProbe.logs++ < 80) ilog("[charged probe] " + e); }
          }, "main");
        }
        if (layoutProbe) { ilog("[layout probe] on"); setInterval(probeLayout, 2000); setInterval(probeCharged, 250); }
        // ---- Timer probe (10-20): for a countdown on each buff/debuff icon in its last 9 seconds. Dormant unless
        // <game>\ffec-probe-timers.txt exists. Logs [timer probe] lines: every class whose name looks like a status icon
        // or its data (fields and methods), the icon info objects of the first icon rows laid out (every field's value),
        // each icon's object tree with its components and texts, and then every 2 s the numbers of one icon's info and
        // icon component - to see which field counts the time down. 300 lines at most.
        var timerProbe = false; try { File.readAllText(GD + "/ffec-probe-timers.txt"); timerProbe = true; } catch (e) {}
        var timerLogs = 0, timerRows = 0, timerSeen = {}, timerWatch = null, timerSamples = 0;
        function tlog(s) { if (timerLogs++ < 300) ilog("[timer probe] " + s); }
        function cdesc(c) {
          var f = [], m = [];
          for (var k = c; k && k.name !== "Object" && k.name !== "MonoBehaviour"; k = k.parent) {
            k.fields.forEach(function (x) { f.push((x.isStatic ? "static " : "") + x.name + ":" + x.type.name); });
            k.methods.forEach(function (x) { m.push(x.name + "(" + x.parameterCount + ")"); });
          }
          return c.type.name + " : " + (c.parent ? c.parent.type.name : "-") + " | fields " + f.join(", ") + " | methods " + m.slice(0, 80).join(", ");
        }
        function fvals(o) {                          // instance field values: numbers, bools, strings; objects by class
          var out = [];
          for (var k = o.class || o.type.class; k && k.name !== "Object" && k.name !== "MonoBehaviour" && k.name !== "ValueType"; k = k.parent) {
            k.fields.forEach(function (x) {
              if (x.isStatic) return;
              try {
                var v = o.field(x.name).value;
                if (v === null || v === undefined) out.push(x.name + "=null");
                else if (typeof v === "number" || typeof v === "boolean") out.push(x.name + "=" + v);
                else if (v.content !== undefined) out.push(x.name + "=\"" + v.content + "\"");
                else if (v.class) out.push(x.name + "=<" + v.class.name + ">");
                else out.push(x.name + "=" + String(v));
              } catch (e) { out.push(x.name + "=?"); }
            });
          }
          return out.join(", ");
        }
        function tree(t, depth, out, path) {
          var go = t.method("get_gameObject").invoke(), comps = [];
          try {
            var arr = go.method("GetComponents", 1).invoke(I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component").type.object);
            for (var j = 0; j < arr.length; j++) {
              var c = arr.get(j), txt = "";
              try { if (/Text/.test(c.class.name)) txt = " \"" + c.method("get_text").invoke().content + "\""; } catch (e) {}
              comps.push(c.class.name + txt);
            }
          } catch (e) { comps.push("?" + e); }
          out.push(path + (go.method("get_activeSelf").invoke() ? "" : " [off]") + " : " + comps.join(", "));
          if (depth < 5) for (var i = 0, n = t.method("get_childCount").invoke(); i < n; i++) { var ch = t.method("GetChild", 1).invoke(i); tree(ch, depth + 1, out, path + "/" + nm(ch)); }
        }
        function probeTimers(p, list, n) {
          if (timerRows === 0) {                     // once: the classes
            var img = I.domain.assembly("Assembly-CSharp").image, hits = 0;
            img.classes.forEach(function (c) {
              if (hits < 40 && /StatusEffectIcon|StatusIcon|BuffDebuff|StatusEffect(Info|Data|View|Presenter|Model)|StatusChangeIcon|EnemyStatus|TargetStatus|BuffIcon|DebuffIcon/.test(c.name)) {
                hits++; tlog("class " + cdesc(c));
              }
            });
          }
          if (!n || timerRows >= 4) return;
          var key = p.handle.toString(); if (timerSeen[key]) return; timerSeen[key] = true; timerRows++;
          tlog("row " + timerRows + " (" + nm(p.method("get_transform").invoke().method("get_parent").invoke()) + "): " + n + " icons; presenter " + fvals(p));
          for (var i = 0; i < n && i < 4; i++) {
            var info = list.method("get_Item", 1).invoke(i);
            tlog("  info " + i + " <" + (info.class || info.type.class).name + "> " + fvals(info));
            var icon = info.field("statusIcon").value;
            if (icon.isNull()) continue;
            tlog("  icon " + i + " <" + icon.class.name + "> " + fvals(icon));
            if (i === 0 && timerRows === 1) {
              tlog("  icon class " + cdesc(icon.class));
              var out = []; tree(icon.method("get_transform").invoke(), 0, out, nm(icon.method("get_transform").invoke()));
              out.forEach(function (l) { tlog("    " + l); });
              timerWatch = { info: info, icon: icon };
            }
          }
          if (timerWatch && !timerWatch.timer) {     // then the numbers of the first icon, every 2 s
            timerWatch.timer = setInterval(function () {
              if (timerSamples++ >= 25) { clearInterval(timerWatch.timer); return; }
              I.perform(function () {
                try { tlog("watch t+" + (timerSamples * 2) + "s info " + fvals(timerWatch.info) + " | icon " + fvals(timerWatch.icon)); }
                catch (e) { tlog("watch: " + e); clearInterval(timerWatch.timer); }
              }, "main");
            }, 2000);
          }
        }
        if (timerProbe) ilog("[timer probe] on");
        // ---- Chocobo probe (10-20): for stat tiers on the Chocobo Medals shop's "???" stats. Dormant unless
        // <game>\ffec-probe-chocobo.txt exists. [chocobo probe] lines: classes that look like the chocobo shop / detail
        // panels or the branding rank icons (fields, methods), and every "???" text on screen with its path, the
        // components on its ancestors and those components' fields (what the panel knows about the chocobo shown).
        var chocoProbe = false; try { File.readAllText(GD + "/ffec-probe-chocobo.txt"); chocoProbe = true; } catch (e) {}
        if (chocoProbe) {
          var cLogs = 0, cScanned = false, cSeen = "", TMPC = null, UOC = null;
          var clog = function (s) { if (cLogs++ < 400) ilog("[chocobo probe] " + s); };
          // FindObjectsOfType during start-up crashes the game (see relayoutAll): begin 60 s after the mod loads
          setTimeout(function () { setInterval(function () {
            I.perform(function () {
              try {
                if (!cScanned) {
                  cScanned = true;
                  var img = I.domain.assembly("Assembly-CSharp").image, n = 0;
                  img.classes.forEach(function (c) {
                    if (n < 60 && /Chocobo.*(Shop|Detail|Status|Parameter|Info|Lineup|Cell|Presenter|View)|ShopChocobo|WeaponAttachment.*(Rank|Icon)|AttachmentRank|RankIcon|CommonAtlasData/.test(c.type.name)) {
                      n++; clog("class " + cdesc(c));
                    }
                  });
                  // 10-20: which m_config column is the Chocobooster daily limit (99): a field named like it, with its
                  // position among the class's instance fields (MasterData classes declare them in column order)
                  img.classes.forEach(function (c) {
                    try {
                      var f = c.fields.filter(function (x) { return !x.isStatic; });
                      f.forEach(function (x, i) {
                        if (/Shorten/i.test(x.name) && /(Limit|Max|Count)/i.test(x.name)) clog("field " + c.type.name + " #" + i + " of " + f.length + ": " + x.name + ":" + x.type.name);
                      });
                    } catch (e) {}
                  });
                }
                if (!TMPC) {
                  I.domain.assemblies.some(function (a) { try { TMPC = a.image.tryClass("TMPro.TMP_Text"); } catch (e) {} return !!TMPC; });
                  UOC = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object");
                }
                var arr = UOC.method("FindObjectsOfType", 1).invoke(TMPC.type.object), hits = [];
                for (var i = 0; i < arr.length; i++) {
                  var t = arr.get(i); var txt = ""; try { txt = t.method("get_text").invoke().content || ""; } catch (e) {}
                  if (txt.indexOf("???") >= 0) hits.push(t);
                }
                var sig = hits.map(function (t) { return t.handle.toString(); }).join(",");
                if (sig === cSeen || !hits.length) { cSeen = sig; return; }
                cSeen = sig;
                clog(hits.length + " '???' texts on screen");
                hits.slice(0, 2).forEach(function (t, hi) {
                  var path = [], comps = [], x = t.method("get_transform").invoke();
                  for (var d = 0; d < 9 && !x.isNull(); d++, x = x.method("get_parent").invoke()) {
                    path.push(nm(x));
                    try {
                      var cs = x.method("get_gameObject").invoke().method("GetComponents", 1).invoke(I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Component").type.object);
                      for (var j = 0; j < cs.length; j++) {
                        var c = cs.get(j); if (!/^Command\./.test(c.class.type.name)) continue;
                        comps.push(d + ":" + c.class.type.name);
                        if (hi === 0) clog("  ancestor " + d + " (" + nm(x) + ") " + c.class.type.name + " " + fvals(c).slice(0, 1500));
                      }
                    } catch (e) {}
                  }
                  clog("  '???' " + hi + " path " + path.join(" < ") + " | " + comps.join(", "));
                });
              } catch (e) { clog("" + e); }
            }, "main");
          }, 2000); }, 60000);
          ilog("[chocobo probe] on (starts in 60 s)");
        }
        // Live layout: the rows on screen right now, found by Unity (only live objects), laid out again with the new values.
        var UO = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object"), relayouts = 0, rowsSeen = false;
        function battleOver() {
          rowsSeen = false; mainJob = null; lastPS = null; lastCI = null;
          if (globalThis.__ffecLcpReset) globalThis.__ffecLcpReset();
          Object.keys(labelJobs).forEach(dropJob); barJobs = {}; groupJobs = {};
          Object.keys(partyLabels).forEach(function (k) { (partyLabels[k].hs || []).forEach(function (h) { try { h.free(); } catch (e) {} }); }); partyLabels = {};
          moved = {}; compacted = {}; NMC = {};
          if (globalThis.__ffecIconRowsClear) globalThis.__ffecIconRowsClear();
          ilog("battle over: its objects let go");
        }
        try {
          var podm = P.tryMethod("OnDestroy");
          if (podm) Interceptor.attach(podm.virtualAddress, { onEnter: function () { if (rowsSeen || mainJob) try { battleOver(); } catch (e) { ilog("battle over: " + e); } } });
          else ilog("no CharacterStatusEffectIconPresenter.OnDestroy: battle objects are kept");
        } catch (e) { ilog("battle end hook: " + e); }
        function relayoutAll() {
          I.perform(function () {
            try {
              var arr = UO.method("FindObjectsOfType", 1).invoke(P.type.object), n = arr.length;
              for (var i = 0; i < n; i++) { try { fix(arr.get(i)); } catch (e) { if (fails++ < 8) ilog("relayout failed: " + e); } }
              if (relayouts++ < 40) ilog("layout changed: " + layoutSig + " -> " + n + " icon rows re-laid");
            } catch (e) { ilog("relayout: " + e); }
          }, "main");
        }
        // 10-17: a re-lay asks Unity for objects, which crashes the game while it is still starting (access violation
        // at 0x350, then the game closed). So: the values read at start-up are just taken, and a re-lay happens only
        // once the game has laid out an icon row itself (rowsSeen) - i.e. a battle screen exists.
        function tick() {
          applyPatches();
          var sig = JSON.stringify(L);
          if (layoutSig === null) { layoutSig = sig; return; }
          if (sig !== layoutSig) { layoutSig = sig; if (patched && rowsSeen) relayoutAll(); }
        }
        tick();
        setInterval(tick, 1000);
        setInterval(function () { if (patched && rowsSeen) I.perform(function () { try { pf("relabel", relabel); } catch (e) { if (fails++ < 8) ilog("relabel: " + e); } try { if (mainJob) liftMini(mainJob); } catch (e) { if (fails++ < 8) ilog("main pop-up: " + e); } }, "main"); }, 300);
        ilog("ready (on=" + patched + ")");
      } catch (e) { ilog("NOT installed: " + e); }
    });
  }
  install();
})();

// ---- ffec-fast-downloads (11-01; probe ffec-probe-fastdl.js tested on the owner's PC: max DL=32): more parallel asset downloads. The game builds its downloader with a fixed
// AssetManager+AssetBundleAssetProvider(version, maxDownloadThread, maxLoadThread, enableAssetDatabase): 8 downloads on
// the path a PC takes at login (Player.log "Octo/OctoManager: Setup 3001 with: ... max DL=8"; AssetManager.c:7407),
// 16 on the other (AssetManager.c:1258). Small files at 8 at a time ran ~47 files/s from the CDN (11-01, owner's PC).
// This raises maxDownloadThread to WANT when it is lower; maxLoadThread (loading from disk) is left alone.
// Off with "fastdl": false in ffec-features.json. Logs each change to ffec-gadget.log.
(function () {
  var WANT = 32, WINDOW = 90, T_START = Date.now();
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function glog(s) { console.log("[fastdl] " + s); try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [fastdl] " + s + "\n"); f.close(); } catch (e) {} }
  function enabled() {
    try { var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); return j.fastdl !== false; } catch (e) { return true; }
  }
  Il2Cpp.perform(function () {
    try {
      var img = Il2Cpp.domain.assembly("Assembly-CSharp").image;
      var outer = img.class("Command.AssetManager");
      var k = (outer.nestedClasses || []).find(function (c) { return c.name === "AssetBundleAssetProvider"; });
      if (!k) throw new Error("AssetManager+AssetBundleAssetProvider not found");
      var ctor = k.methods.find(function (m) { return m.name === ".ctor" && m.parameterCount === 4; });
      if (!ctor || ctor.virtualAddress.isNull()) throw new Error(".ctor(int, int, int, bool) not found");
      // x64 and arm64: args[0] this, [1] version, [2] maxDownloadThread, [3] maxLoadThread, [4] enableAssetDatabase
      Interceptor.attach(ctor.virtualAddress, {
        onEnter: function (args) {
          var dl = args[2].toInt32();
          if (dl < WANT && enabled() && Date.now() - T_START < WINDOW * 1000) { args[2] = ptr(WANT); glog("downloader built: max downloads " + dl + " -> " + WANT + " (max loads " + args[3].toInt32() + ")"); }
          else glog("downloader built: max downloads " + dl + " (left as is" + (Date.now() - T_START >= WINDOW * 1000 ? ", after start-up" : "") + ")");
        }
      });
      glog("ready (want " + WANT + ", on=" + enabled() + ")");
    } catch (e) { glog("NOT installed: " + e); }
  });
})();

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

// >>> port:atb_spacing.js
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
            ffecFrame(swr.virtualAddress, { onEnter: function () { if (enabled()) { try { flush(); } catch (e) { if (fails++ < 8) alog("flush: " + e); } } else dirty = {}; } });
            drawHooked = true; alog("bars laid out once per frame, before drawing");
          } else alog("Canvas.SendWillRenderCanvases not found - bars laid out on every update as before");
        } catch (e) { alog("before drawing: not installed: " + e); }
        alog("ready (on=" + enabled() + ")");
      } catch (e) { alog("NOT installed: " + e); }
    });
  }
  setTimeout(install, 25000);
})();
// <<< port:atb_spacing.js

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

// ---- ffec-battle-turbo (phone, 11-04): Reunion's "Battle turbo" (its ffec-battle-turbo.js, 1.6.140) - battle speed
// x1-x3 on top of the game's own speed setting, from the Mods tab's slider ("turbo" in ffec-features.json; 1 = off,
// 0.25 steps). Command.Battle.BattleSystem.ApplyBattleSpeedIndex: each time the game applies its speed setting,
// SettingData.Instance.timeScaleSetting.timeScales above index 0 (x1, kept) are multiplied, so the game's own speed
// button still works and turbo stacks on it. Only in a fight the phone simulates itself (lb_skip's real-solo test,
// globalThis.ffecRealSolo): co-op and server-run fights stay as the game sets them. PC-only bit dropped: Reunion's
// "only while the hosts file points at our server" (the phone only ever plays on our servers). Ranking times don't
// change (the game counts battle time on the same battle clock). Read again at each speed change: a new value applies
// from the next fight (or the next press of the game's speed button). Logged as [battle-turbo].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function tlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [battle-turbo] " + s + "\n"); f.close(); } catch (e) {} }
  var MAX = 3;
  function mult() {
    var t = 1;
    try { t = Number(JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).turbo); } catch (e) { t = 1; }
    if (!(t >= 1)) return 1;
    return Math.min(MAX, Math.round(t * 4) / 4);
  }
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var sd = img.class("Command.Battle.SettingData");
        var orig = null, last = 1;
        Interceptor.attach(img.class("Command.Battle.BattleSystem").method("ApplyBattleSpeedIndex").virtualAddress, { onEnter: function () {
          try {
            var arr = sd.method("get_Instance").invoke().field("timeScaleSetting").value.field("timeScales").value;
            if (!orig) {
              orig = [];
              for (var i = 0; i < arr.length; i++) orig.push(arr.get(i));
              tlog("game's battle speeds [" + orig.join(", ") + "]");
            }
            var solo = typeof globalThis.ffecRealSolo === "function" && globalThis.ffecRealSolo();
            var m = solo ? mult() : 1;
            for (var j = 1; j < orig.length; j++) arr.set(j, orig[j] * m);
            if (m !== last) { last = m; tlog("x" + m + (m === 1 && !solo ? " (not a solo fight)" : "") + " -> [" + orig.map(function (v, k) { return (k ? v * m : v).toFixed(2); }).join(", ") + "]"); }
          } catch (e) { tlog("! " + e); }
        } });
        tlog("ready (turbo x" + mult() + ")");
      } catch (e) { tlog("NOT installed: " + e); }
    }, "main");
  }
  setTimeout(install, 30000);
})();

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
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [draw-outfit] " + s + "\n"); f.close(); } catch (e) {} }
  // per character id: pairs [costume id, its weapon id], swords [every weapon id of the character] (from the master data)
  var DATA = {"1":{"pairs":[[1001,1001],[1003,1008],[1004,1020],[1005,1021],[1006,1022],[1007,1025],[1008,1028],[1009,1029],[1010,1031],[1011,1033],[1012,1036],[1013,1038],[1014,1039],[1016,1043],[1017,1007],[1018,1044],[1019,1048],[1020,1049],[1021,1050],[1022,1051],[1023,1055],[1024,1001]],"swords":[1001,1002,1003,1004,1006,1007,1008,1009,1012,1013,1015,1020,1021,1022,1024,1025,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1038,1039,1040,1042,1043,1044,1045,1046,1047,1048,1049,1050,1051,1052,1053,1054,1055]},"20":{"pairs":[[20001,20001],[20002,20001],[20004,20009],[20005,20011],[20006,20003],[20007,20012],[20008,20014],[20009,20018],[20010,20019],[20011,20020],[20012,20023],[20013,20031],[20014,20032],[20015,20034],[20016,20038],[20018,20042],[20019,20002]],"swords":[20001,20002,20003,20004,20005,20006,20007,20008,20009,20010,20011,20012,20013,20014,20015,20016,20018,20019,20020,20023,20024,20025,20026,20027,20028,20029,20031,20032,20034,20035,20036,20037,20038,20039,20041,20042]},"49":{"pairs":[[49001,49001],[49002,49002],[49003,49010],[49004,49011],[49005,49005],[49006,49015],[49007,49017],[49008,49016],[49009,49018],[49010,49024],[49011,49028],[49012,49030],[49013,49032],[49014,49033],[49015,49035],[49017,49037],[49018,49039],[49019,49040],[49020,49041],[49021,49043],[49022,49001]],"swords":[49001,49002,49003,49004,49005,49006,49007,49008,49009,49010,49011,49012,49013,49015,49016,49017,49018,49019,49020,49022,49023,49024,49026,49027,49028,49029,49030,49031,49032,49033,49034,49035,49037,49039,49040,49041,49042,49043]},"60":{"pairs":[[60001,60001],[60002,60007],[60003,60005],[60004,60010],[60005,60012],[60007,60014],[60008,60001],[60009,60001],[60010,60001]],"swords":[60001,60002,60003,60004,60005,60006,60007,60008,60009,60010,60012,60014]},"56":{"pairs":[[56001,56001],[56002,56003],[56003,56010],[56004,56013],[56005,56019],[56006,56022],[56008,56026],[56009,56030],[56010,56001],[56012,56001]],"swords":[56001,56002,56003,56004,56005,56006,56007,56008,56009,56010,56011,56012,56013,56014,56015,56016,56017,56019,56020,56021,56022,56023,56025,56026,56027,56028,56029,56030,56032]},"50":{"pairs":[[50001,50001],[50002,50008],[50003,50011],[50004,50012],[50005,50013],[50006,50016],[50007,50020],[50008,50030],[50009,50031],[50010,50032],[50011,50034]],"swords":[50001,50002,50003,50004,50005,50006,50007,50008,50010,50011,50012,50013,50014,50015,50016,50018,50019,50020,50021,50022,50023,50024,50026,50027,50029,50030,50031,50032,50033,50034]},"51":{"pairs":[[51001,51001],[51002,51001],[51003,51009],[51004,51012],[51005,51015],[51006,51023],[51007,51026],[51008,51030],[51009,51032]],"swords":[51001,51002,51003,51004,51005,51006,51007,51008,51009,51010,51012,51013,51015,51016,51017,51018,51020,51021,51022,51023,51024,51025,51026,51027,51029,51030,51031,51032]}};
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
        // the "wear the costume?" check: blr x8 ; cmp w0,#1 ; b.ne  (first one in Setup)
        var chk = null, a = Setup.virtualAddress, prev = null;
        for (var i = 0; i < 400 && !chk; i++) {
          var ins = Instruction.parse(a);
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
          // 11-26 (owner: the dark pause before the intro): Cloud's bones are listed once by name (the first in findDeep's
          // order wins, as before) instead of a whole-tree search per bone - that search was ~3 s of the pause
          var cmap = {};
          (function walk(t) { var n = t.method("get_childCount").invoke(); for (var i = 0; i < n; i++) { var c = t.method("GetChild").invoke(i), cn = nameOf(c); if (!(cn in cmap)) cmap[cn] = c; walk(c); } })(origT);
          bones.forEach(function (b) {
            var nm = nameOf(b), cb = cmap.hasOwnProperty(nm) ? cmap[nm] : null; if (!cb) return;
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
          ffecFrame(swr.virtualAddress, { onEnter: function () {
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
          ffecFrame(swrH.virtualAddress, { onEnter: function () {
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
          ffecFrame(swr2.virtualAddress, { onEnter: function () {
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
        Interceptor.attach(chk, function () {
          var p = pend; pend = null;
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
        var probeLogs = 0;
        Interceptor.attach(Setup.virtualAddress, {
          onEnter: function (a) {
            this.go = false;
            if (!conf().mode || own) return;
            if (!prefab || prefab.isNull() || !wprefab || wprefab.isNull()) { wlog("outfit/sword not loaded in time - this intro left as is"); return; }
            this.me = new I.Object(a[0]);
            this.orig = this.me.field("_characterObject").value;
            pend = this;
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
// ---- ffec-stampsheet (phone, 11-04): the stamp sheet after a draw goes straight to its final stamp. Built on
// Reunion's "fast stamp sheet" (its PC core, "stampfast": game speed 3x from GachaStampSheetModalPresenter.PlayAnimations
// until the sheet takes taps again, SetTapDead(false), or closes, OnDestroy). Here the speed is SHEET_X, high enough
// that the stamps land almost at once, so the sheet opens on its last stamp (tester: "skip to the final stamp").
// 11-04 (tester: "the right speed ... but not automatic"): the stamps play normally; a tap anywhere on the screen while
// they play (the sheet itself ignores taps then) starts the 30x run to the last stamp. Taps are read once a frame
// (Canvas.SendWillRenderCanvases) from Unity's input - Input.GetMouseButtonDown(0), which a touch also counts as.
// Logged: how long the sheet's animation took, and the class's methods once (for a cleaner jump if speed isn't enough).
// ON unless "stampsheetskip": false in ffec-features.json. Logged as [stamp-sheet].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  var SHEET_X = 100;   // 11-04 (tester: "even faster"): Unity's top speed
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [stamp-sheet] " + s + "\n"); f.close(); } catch (e) {} }
  var on = true, readAt = 0;
  function isOn() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).stampsheetskip !== false; } catch (e) { on = true; }
    return on;
  }
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var time = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Time");
        var setTS = function (v) { time.method("set_timeScale").invoke(v); };
        var ssm = img.class("Command.OutGame.Gacha.GachaStampSheetModalPresenter");
        var fast = false, armed = false, was = 1, at = 0, shown = true;
        var inp = null;
        try { inp = I.domain.assembly("UnityEngine.InputLegacyModule").image.class("UnityEngine.Input").method("GetMouseButtonDown", 1); } catch (e) { wlog("! no Input.GetMouseButtonDown: " + e); }
        var tapped = function () { try { return inp ? !!inp.invoke(0) : false; } catch (e) { wlog("! tap read: " + e); inp = null; return false; } };
        var go = function () {
          armed = false;
          try { was = time.method("get_timeScale").invoke(); if (!(was > 0) || was > 4) was = 1; } catch (e) { was = 1; }
          fast = true; at = Date.now(); setTS(SHEET_X);
          wlog("stamp sheet - tapped, " + SHEET_X + "x to its final stamp");
        };
        var back = function (why) {
          if (armed) { armed = false; wlog("stamp sheet played out untapped (" + why + ")"); }
          if (!fast) return;
          fast = false; setTS(was);
          wlog("sheet animation done (" + why + ") after " + (Date.now() - at) + " ms - speed back to " + was + "x");
        };
        Interceptor.attach(ssm.method("PlayAnimations").virtualAddress, { onEnter: function () {
          if (!shown) { shown = true; wlog("sheet methods: " + ssm.methods.map(function (m) { return m.name + "(" + m.parameterCount + ")"; }).join(", ")); }
          if (!isOn() || fast) return;
          armed = true; at = Date.now();
        } });
        ffecFrame(I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas").method("SendWillRenderCanvases", 0).virtualAddress, { onEnter: function () {
          if (armed && tapped()) go();
        } });
        Interceptor.attach(ssm.method("SetTapDead", 1).virtualAddress, { onEnter: function (a) {
          if ((a[1].toUInt32() & 255) === 0) back("taps on");
        } });
        Interceptor.attach(ssm.method("OnDestroy").virtualAddress, { onEnter: function () { back("sheet closed"); } });
        wlog("ready (on=" + isOn() + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 30000);
})();

// ---- ffec-notices (phone, 11-04): the notices window opens by itself only when there's a notice not read yet
// (tester: it opened on every launch with nothing new). Found by probe: each login sets
// OutGameSaveParameter.ShowAnnouncementInHomeTop, and Home (HomeTopScreenPresenter.ShowAnnouncementAsync) opens
// Command.OutGame.Announcement.AnnouncementModal and clears it - nothing checks for new notices. The window itself knows:
// IsReadAllAnnouncement (the game's own read list). So when Home opens it by itself, the window is kept invisible (its
// and its dimmed background's CanvasGroup at 0) while it loads its list; at its first SaveReadAnnouncement (before that
// marks the first notice read) the game is asked IsReadAllAnnouncement: all read - the window is closed unseen (Cancel,
// as the back button); something unread - it's shown. Opening it with the notices button is untouched. If no answer
// comes within 6 s, it's shown. ON unless "noticesnew": false in ffec-features.json. Logged as [notices].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [notices] " + s + "\n"); f.close(); } catch (e) {} }
  function isOn() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).noticesnew !== false; } catch (e) { return true; } }
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var AM = img.class("Command.OutGame.Announcement.AnnouncementModal");
        var CG = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.CanvasGroup");
        var UOBJ = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object");
        var OPI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        var alive = function (o) { return o && !o.isNull() && !!OPI(o.handle, NULL); };
        var autoAt = 0, cur = null;   // cur: the window Home opened by itself, while it's hidden
        var alpha = function (comp, a) {
          if (!alive(comp)) return;
          var go = comp.method("get_gameObject").invoke(), g = go.method("GetComponent", 1).inflate(CG).invoke();
          if (g.isNull()) g = go.method("AddComponent", 1).invoke(CG.type.object);
          g.method("set_alpha").invoke(a);
        };
        var hide = function (m, a) { alpha(m, a); try { var bg = m.method("get_ModalBackground").invoke(); if (alive(bg)) alpha(bg, a); } catch (e) {} };
        // 11-26 (as iOS ed84e57; owner: Home still darkened on Android): the dark flash is the modal manager's SHARED dimmer
        // (pfb_out_game_modal_manager/pfb_out_game_modal_background, a CanvasGroup), not the window's own background. Its
        // alpha is held at 0 every frame (Canvas.SendWillRenderCanvases) while the window is hidden, and for 1 s after it is
        // closed unseen (the manager's fade-out).
        var CGA = new NativeFunction(CG.method("set_alpha").virtualAddress, "void", ["pointer", "float", "pointer"]);
        var dimCG = null, dimUntil = 0;
        var tname = function (t) { try { return t.method("get_name").invoke().content || ""; } catch (e) { return ""; } };
        var dimmer = function (m) {
          var t = m.method("get_transform").invoke();
          for (var i = 0; i < 8 && t && !t.isNull(); i++) {
            t = t.method("get_parent").invoke(); if (!t || t.isNull()) break;
            if (tname(t) !== "pfb_out_game_modal_manager") continue;
            for (var j = 0, n = t.method("get_childCount").invoke(); j < n; j++) {
              var c = t.method("GetChild", 1).invoke(j);
              if (tname(c) === "pfb_out_game_modal_background") { var g = c.method("get_gameObject").invoke().method("GetComponent", 1).inflate(CG).invoke(); return g.isNull() ? null : g; }
            }
          }
          return null;
        };
        var CANVAS = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas");
        ffecFrame(CANVAS.method("SendWillRenderCanvases").virtualAddress, { onEnter: function () {
          if (!dimCG) return;
          if (cur || Date.now() < dimUntil) { try { if (alive(dimCG)) CGA(dimCG.handle, 0, NULL); else dimCG = null; } catch (e) { dimCG = null; } }
          else dimCG = null;
        } });
        var show = function (why) {
          var m = cur; cur = null;
          if (dimCG) { try { if (alive(dimCG)) CGA(dimCG.handle, 1, NULL); } catch (e) {} dimCG = null; dimUntil = 0; }
          if (!m) return;
          try { if (alive(m)) hide(m, 1); } catch (e) { wlog("! show: " + e); }
          wlog("notices window shown (" + why + ")");
        };
        // 11-26 (as iOS eacb203): the Notices button goes through ShowAnnouncementAsync too, so a window the player opened was
        // hidden, checked and shown again. Only the first call after a login is Home's own opening: armed at load and by each
        // SystemOperator.LoginUserAsync (a return to the title logs in again), used up by that first call.
        var armed = true;
        try {
          var SO = img.classes.filter(function (k) { return k.name === "SystemOperator" && k.tryMethod("LoginUserAsync"); })[0];
          if (SO) Interceptor.attach(SO.method("LoginUserAsync").virtualAddress, { onEnter: function () { armed = true; } });
          else wlog("! no SystemOperator.LoginUserAsync: only the first opening after the mods load is hidden");
        } catch (e) { wlog("! login hook: " + e); }
        Interceptor.attach(img.classes.filter(function (k) { return k.name === "HomeTopScreenPresenter"; })[0].method("ShowAnnouncementAsync").virtualAddress, { onEnter: function () {
          if (!armed) return; armed = false;
          if (isOn()) autoAt = Date.now();
        } });
        Interceptor.attach(AM.method("Setup", 3).virtualAddress, { onEnter: function (a) {
          if (!autoAt || Date.now() - autoAt > 5000) { autoAt = 0; return; }
          autoAt = 0; this.m = new I.Object(a[0]);
        }, onLeave: function () {
          if (!this.m) return;
          cur = this.m;
          try { hide(cur, 0); } catch (e) { wlog("! hide: " + e); cur = null; return; }
          try { dimCG = dimmer(cur); if (dimCG) CGA(dimCG.handle, 0, NULL); wlog(dimCG ? "shared modal dimmer held clear" : "! shared modal dimmer not found"); } catch (e) { wlog("! dimmer: " + e); }
          wlog("Home opened the notices window by itself - kept hidden while it checks for unread notices");
          var mine = cur;
          setTimeout(function () { I.perform(function () { if (cur && mine.handle.equals(cur.handle)) show("no answer in 6 s"); }, "main"); }, 6000);
        } });
        // the background is put on as it opens: kept hidden too
        Interceptor.attach(AM.method("ModalDidOpenAsync").virtualAddress, { onEnter: function (a) {
          if (cur && a[0].equals(cur.handle)) try { hide(cur, 0); } catch (e) {}
        } });
        Interceptor.attach(AM.method("SaveReadAnnouncement").virtualAddress, { onEnter: function (a) {
          if (!cur || !a[0].equals(cur.handle)) return;
          var m = cur, all;
          try { all = !!m.method("IsReadAllAnnouncement").invoke(); } catch (e) { wlog("! read check: " + e); show("check failed"); return; }
          if (!all) { show("there's an unread notice"); return; }
          cur = null; dimUntil = Date.now() + 1000;
          wlog("no new notices - window closed unseen");
          setTimeout(function () { I.perform(function () {
            try { if (alive(m)) m.method("Cancel").invoke(); } catch (e) { wlog("! close: " + e); try { hide(m, 1); } catch (e2) {} }
          }, "main"); }, 50);
        } });
        wlog("ready (on=" + isOn() + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 20000);
})();

// ---- ffec-party-share (phone, 11-18): the party screen's Copy / Paste buttons use Reunion's team codes.
// Reunion's server shares teams through the party-name request: renaming a slot to "!share" answers with a
// "Team Code" popup ("Your team code is ready. The QR is in Notices. Code: 840524", a personal notice holds a QR),
// renaming a slot to "!copy 840524" answers "Team copied. Returning to Home." and the game goes Home, where that slot
// now holds the team. Both answers arrive as an ErrorResponse (the rename itself isn't applied), so the player's own
// party name never changes. This mod drives that same request from the game's own buttons:
//  - Copy: after the game's own copy, "!share" is sent for that party (PartySelectScreenPresenterBase
//    .UpdatePartyInfoAsync, the call the rename window makes). The code is read from the server's answer
//    (the answer's error number, ErrorResponse.code_) and put on the clipboard (GUIUtility.systemCopyBuffer); the
//    server's "Team Code" popup gets a line saying so (its text, LocalizeText id 129002, looked up while "!share" waits).
//  - Paste: the button is always usable where the party can be edited (SetPartyMenuButtonEnable canPaste =
//    canEditParty). Tapping it opens the game's rename window for the slot (OpenPartyNameChangeModalAsync),
//    laid out as "Paste/Import Team": an empty code box, Import (sends "!copy <code>" instead of a new name),
//    Cancel, and Paste (the game's own paste of this device's in-game copy, no trip Home). The game's own paste (of an in-game copy) is replaced: Copy
//    puts that party's code on the clipboard, so Paste brings the same team in through the code.
// Generic note: every party screen (story, solo, multi, dungeon, guild, guest) is a PartySelectScreenPresenterBase<T>
// with T a class, so all of them share one compiled copy of each method: hooking it once covers them all.
// ON unless "partyshare": false in ffec-features.json (Mods tab: Menus > Party Copy / Paste). Logged as [party-share].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt", LAST = GD + "/ffec-party-share.json";
  function isOn() { try { return JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).partyshare !== false; } catch (e) { return true; } }
  function wlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [party-share] " + s + "\n"); f.close(); } catch (e) {} }
  var CODE_IN_ANSWER = /Code:\s*([0-9A-Za-z]{4,16})/;
  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image;
        var PS = img.class("Command.OutGame.Party.PartySelectScreenPresenter").parent;   // ...Base<PartySelectScreenSetupParameter>
        var VIEW = img.class("Command.OutGame.Party.PartySelectScreenView");
        var NAMEM = img.class("Command.OutGame.Party.PartyEditChangePartyNameModalPresenter");
        var dom = I.domain.assembly("Command.Domain").image;   // PartyInfo, ErrorResponse live here, not in Assembly-CSharp
        var PINFO = dom.class("Command.Work.PartyInfo");
        var ERR = dom.class("Command.Entity.ErrorResponse");
        var GUIU = I.domain.assembly("UnityEngine.IMGUIModule").image.class("UnityEngine.GUIUtility");
        var TMP = I.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TextMeshProUGUI");
        var none = function () { return I.corlib.class("System.Threading.CancellationToken").method("get_None").invoke(); };
        var str = function (o) { try { return o && !o.isNull() ? o.content : null; } catch (e) { return null; } };
        var later = function (ms, fn, what) { setTimeout(function () { I.perform(function () { try { fn(); } catch (e) { wlog("! " + what + ": " + (e.stack || e)); } }, "main"); }, ms); };

        var screen = null;       // the party screen presenter last seen (copy / paste / banner go through it)
        var copyAt = 0;          // the game's copy window was opened (its "copied" banner comes after)
        var shareAt = 0;         // "!share" sent, waiting for the code
        var pasteAt = 0;         // our paste opened the rename window
        var pasteModal = null;   // that window, while open
        var lastCode = null;
        try { lastCode = JSON.parse(File.readAllText(LAST)).code || null; } catch (e) {}

        function setClipboard(s) { try { GUIU.method("set_systemCopyBuffer").invoke(I.string(s)); return true; } catch (e) { wlog("! write clipboard: " + e); return false; } }
        // The server's "Team Code" popup text gets a line about the clipboard. Every text in the game goes through
        // LocalizeText.Get / GetOrDefault, so they're hooked only from "!share" until that popup's text (the answer's
        // language id, 129002 on 11-18) has been looked up, 15 s at most.
        var LT = img.class("Command.UI.LocalizeText"), CLIP_LINE = "The code has been copied to your clipboard.";
        var textHooks = [], textLang = 129002, textTimer = null, textLogs = 0;
        function disarmText() { textHooks.forEach(function (h) { try { h.detach(); } catch (e) {} }); textHooks = []; if (textTimer) { clearTimeout(textTimer); textTimer = null; } }
        function armText() {
          disarmText(); textLogs = 0;
          ["Get", "GetOrDefault"].forEach(function (n) {
            textHooks.push(Interceptor.attach(LT.method(n, 1).virtualAddress, {
              onEnter: function (a) { this.id = a[1].toInt32(); },
              onLeave: function (r) {
                if (textLogs++ < 30) wlog("text lookup " + n + "(" + this.id + ")");
                if (this.id !== textLang || r.isNull()) return;
                try {
                  var t = new I.String(r).content || "";
                  if (t.indexOf(CLIP_LINE) < 0) r.replace(I.string(t + "\n" + CLIP_LINE).handle);
                  wlog("Team Code popup text: " + JSON.stringify(t) + " + clipboard line");
                } catch (e) { wlog("! popup text: " + e); }
                setTimeout(disarmText, 1000);
              } }));
          });
          textTimer = setTimeout(disarmText, 15000);
        }
        function nameOf(p) {
          if (!p || p.isNull()) return null;
          try { var o = new I.Object(p); return str(o.field("userPartyName").value) || str(o.field("partyName").value); } catch (e) { return null; }
        }
        function setName(o, s) { var v = I.string(s); o.field("userPartyName").value = v; o.field("partyName").value = v; }

        // 1. Paste usable on every party slot of a screen that has party buttons at all (an empty slot comes in with
        //    canEditParty off, 11-18 test, so that flag alone left Paste off there)
        var flagLogs = 0;
        Interceptor.attach(VIEW.method("SetPartyMenuButtonEnable").virtualAddress, { onEnter: function (a) {
          // a0 view, a1 canChangeDisplay, a2 canCopy, a3 canPaste, a4 canEditParty, a5 canRecommendFormation
          var f = [1, 2, 3, 4, 5].map(function (i) { return a[i].toInt32() & 1; });
          if (flagLogs++ < 30) wlog("buttons: display " + f[0] + ", copy " + f[1] + ", paste " + f[2] + ", edit " + f[3] + ", recommend " + f[4]);
          if (isOn() && !f[2] && (f[0] || f[1] || f[3] || f[4])) a[3] = ptr(1);
        } });

        // 2. Copy: remember the screen, wait for the game's "copied" banner, then ask the server for a code
        Interceptor.attach(PS.method("OpenPartyCopyModalAsync").virtualAddress, { onEnter: function (a) {
          screen = new I.Object(a[0]); copyAt = Date.now();
        } });
        var shareGo = function () {
          var src = screen.field("_copyPartyInfo").value;
          if (!src || src.isNull()) { wlog("copy: no copied party on the screen, nothing shared"); return; }
          // the rename window's own call is (target = the party as it is, updated = the party with the new name)
          // (11-18 log: target "Solo 12", updated "840524")
          var dup = function () { var c = PINFO.alloc(); c.method(".ctor").overload("Command.Work.IPartyInfo").invoke(src); return c; };
          var target = dup(), renamed = dup();
          var was = nameOf(src.handle);
          setName(renamed, "!share");
          shareAt = Date.now(); armText();
          wlog("copy: sending !share for \"" + was + "\"");
          screen.method("UpdatePartyInfoAsync").invoke(none(), -1, target, renamed);
        };
        Interceptor.attach(PS.method("PlayInformationAsync").virtualAddress, { onEnter: function (a) {
          if (!copyAt || Date.now() - copyAt > 30000 || !isOn()) return;
          if (screen && !a[0].equals(screen.handle)) return;
          copyAt = 0;
          wlog("copy: the game copied the party (banner \"" + str(new I.String(a[2])) + "\")");
          later(400, shareGo, "share");
        } });

        // 3. The server's answer: an ErrorResponse whose message holds the code
        // the "!copy" answer came with an empty message_ (11-18): the popup text is in the other fields, so all are read
        var onAnswer = function (o) {
          var msg = str(o.field("message_").value) || "", args = [];
          try {
            var rf = o.field("clientLanguageArgList_").value, n = Number(rf.method("get_Count").invoke());
            for (var i = 0; i < n; i++) args.push(str(rf.method("get_Item").invoke(i)) || "");
          } catch (e) { args.push("(args: " + e + ")"); }
          wlog("server answer: code " + o.field("code_").value + ", control " + o.field("controlType_").value +
               ", language " + o.field("clientLanguageId_").value + ", title language " + o.field("clientTitleLanguageId_").value +
               ", message " + JSON.stringify(msg).slice(0, 300) + ", args " + JSON.stringify(args).slice(0, 400));
          if (!shareAt || Date.now() - shareAt > 30000) return;
          // 11-18 log: the "!share" answer is code_ = the team code (236406), control Stay, language 129002; the popup
          // shows it as the error number. A "Code: ..." text is still accepted should the server ever send one.
          var m = CODE_IN_ANSWER.exec([msg].concat(args).join("\n"));
          var num = Number(o.field("code_").value);
          if (!m && num >= 1000) m = [null, String(num)];
          if (!m) return;
          shareAt = 0; lastCode = m[1];
          var lang = Number(o.field("clientLanguageId_").value); if (lang > 0) textLang = lang;
          try { var f = new File(LAST, "w"); f.write(JSON.stringify({ code: lastCode, at: new Date().toISOString() })); f.close(); } catch (e) {}
          later(0, function () {
            var ok = setClipboard(lastCode);
            wlog("team code " + lastCode + (ok ? " copied to the clipboard" : " (clipboard failed)"));
          }, "code");
        };
        ERR.methods.filter(function (mt) { return /MergeFrom$/.test(mt.name) && !(mt.parameterCount === 1 && mt.parameters[0].type.name === ERR.type.name); }).forEach(function (mt) {
          Interceptor.attach(mt.virtualAddress, {
            onEnter: function (a) { this.r = a[0]; },
            onLeave: function () {
              try { onAnswer(new I.Object(this.r)); }
              catch (e) { wlog("! answer: " + e); }
            } });
          wlog("watching " + mt.name);
        });

        // 4. Paste: the rename window, for a team code
        var origPaste = PS.method("OpenPartyPasteModalAsync").virtualAddress;
        var pasteFn = new NativeFunction(origPaste, ["pointer", "int64"], ["pointer", "pointer", "pointer"]);
        Interceptor.replace(origPaste, new NativeCallback(function (self, ct, mi) {
          if (!isOn() || vanilla) return pasteFn(self, ct, mi);
          screen = new I.Object(self);
          pasteAt = Date.now();
          wlog("paste: code window");
          later(0, function () { screen.method("OpenPartyNameChangeModalAsync").invoke(none(), -1); }, "open code window");
          return [NULL, 0];   // a finished UniTask
        }, ["pointer", "int64"], ["pointer", "pointer", "pointer"]));

        // The code window (11-18 layout, from the owner's screenshot): title "Paste/Import Team"; the message moved up
        // clear of the box; the box empty (a code copied elsewhere is pasted into it by hand); "6 digits" under it; the
        // game's own Confirm moved under the box, centred, as "Import" (it sends "!copy <code>", see UpdatePartyInfoAsync
        // below); in its old place a copy of Cancel labelled "Paste": the game's own paste of this device's in-game copy
        // (greyed when there's none). Placed by world position: both row buttons sit at (0, 0) in their own holders.
        var UOBJ = I.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Object");
        var TAP = img.class("Command.UI.SingleTapButton"), TINT = img.class("Command.UI.TintButton");
        var localBtn = null, localModal = null, vanilla = false;
        var setText = function (t, s) { t.method("set_text").invoke(I.string(s)); };
        function layoutWindow(m) {
          localBtn = null; localModal = null;
          var fld = m.field("_inputField").value;
          var tmps = m.method("get_gameObject").invoke().method("GetComponentsInChildren", 1).inflate(TMP).invoke(true);
          var msgT = null, countT = null;
          for (var i = 0; i < tmps.length; i++) {
            var t = tmps.get(i), s = (str(t.method("get_text").invoke()) || "").trim();
            if (s === "Change Party Name") setText(t, "Paste/Import Team");
            else if (s === "Please enter a party name.") { msgT = t; setText(t, "Enter a team code to import that team into this slot, or Paste the team you copied on this device."); }
            else if (s === "*Max. 20 characters") { countT = t; setText(t, "6 digits"); }
            else if (s === "Confirm") setText(t, "Import");
          }
          // the message: up by about two lines, so it clears the box
          if (msgT) {
            var rt = msgT.method("get_rectTransform").invoke(), ap = rt.method("get_anchoredPosition").invoke();
            ap.field("y").value = ap.field("y").value + msgT.method("get_fontSize").invoke() * 2.2;
            rt.method("set_anchoredPosition").invoke(ap);
          } else wlog("! message text not found");
          var cancel = m.field("_cancelButton").value, ok = m.field("_changeButton").value;
          // Placed by the CENTRE of each rect (world position + rect.center * scale): these buttons' pivots are not
          // their middles (11-18: Import put "at the box's x" ended with its right edge there), and the bottom row has no
          // layout group (the copy of Cancel stayed exactly on Cancel when left alone).
          var copied = !!screen && !screen.field("_copyPartyInfo").value.isNull();
          var ctr = cancel.method("get_transform").invoke();
          var clone = UOBJ.method("Instantiate").overload("UnityEngine.Object", "UnityEngine.Transform").invoke(cancel.method("get_gameObject").invoke(), ctr.method("get_parent").invoke());
          var btn = clone.method("GetComponent", 1).inflate(TINT).invoke();
          // the copy's own localisation puts "Cancel" back as it starts: labelled again a little later
          var label = function () { try { setText(btn.field("_text").value, "Paste"); } catch (e) { wlog("! paste label: " + e); } };
          label(); later(100, label, "label"); later(400, label, "label");
          if (!copied) try { btn.method("SetEnabled").invoke(false, true); } catch (e) { wlog("! grey paste: " + e); }
          localBtn = btn.handle; localModal = m;
          var okCentre = centre(ok);                     // read before Import moves
          setCentre(btn, okCentre.x, okCentre.y);        // Paste: where the game's Confirm was
          var boxC = centre(fld), under = countT ? centre(countT) : boxC;
          var okSize = size(ok), underH = countT ? size(countT).h : 0;
          var impY = under.y - underH / 2 - okSize.h * 0.75;
          setCentre(ok, boxC.x, impY);                   // Import: on the box's centre line, under "6 digits"
          later(300, function () {
            var c = centre(ok), p2 = centre(btn), k = centre(cancel);
            wlog("code window laid out: box " + boxC.x.toFixed(1) + "," + boxC.y.toFixed(1) + ", import " + c.x.toFixed(1) + "," + c.y.toFixed(1) +
                 ", cancel " + k.x.toFixed(1) + "," + k.y.toFixed(1) + ", paste " + p2.x.toFixed(1) + "," + p2.y.toFixed(1) + ", in-game copy " + copied);
          }, "layout log");
        }
        // rect centre / size in world units (no rotation in these windows)
        function rtOf(c) { return c.method("get_transform").invoke(); }
        function size(c) {
          var t = rtOf(c), r = t.method("get_rect").invoke(), sc = t.method("get_lossyScale").invoke();
          return { w: r.field("m_Width").value * sc.field("x").value, h: r.field("m_Height").value * sc.field("y").value };
        }
        function centre(c) {
          var t = rtOf(c), r = t.method("get_rect").invoke(), sc = t.method("get_lossyScale").invoke(), p = t.method("get_position").invoke();
          return { x: p.field("x").value + (r.field("m_XMin").value + r.field("m_Width").value / 2) * sc.field("x").value,
                   y: p.field("y").value + (r.field("m_YMin").value + r.field("m_Height").value / 2) * sc.field("y").value };
        }
        function setCentre(c, x, y) {
          var t = rtOf(c), now = centre(c), p = t.method("get_position").invoke();
          p.field("x").value = p.field("x").value + (x - now.x);
          p.field("y").value = p.field("y").value + (y - now.y);
          t.method("set_position").invoke(p);
        }
        Interceptor.attach(NAMEM.method("Setup").virtualAddress, {
          onEnter: function (a) { this.m = a[0]; },
          onLeave: function () {
            if (!pasteAt || Date.now() - pasteAt > 5000) return;
            pasteAt = 0;
            var m = new I.Object(this.m);
            pasteModal = m.handle;
            try {
              var fld = m.field("_inputField").value;
              fld.method("SetPlaceHolder").invoke(I.string("Team code"));
              fld.method("SetText").invoke(I.string(""));
              m.field("_inputText").value = I.string("");
            } catch (e) { wlog("! box: " + e); }
            try { layoutWindow(m); } catch (e) { wlog("! code window layout: " + (e.stack || e)); }
          } });
        Interceptor.attach(TAP.method("OnPointerClick").virtualAddress, { onEnter: function (a) {
          if (!localBtn || !a[0].equals(localBtn)) return;
          if (!screen || screen.field("_copyPartyInfo").value.isNull()) { wlog("paste: nothing copied on this device"); return; }
          var m = localModal; localBtn = null; localModal = null; pasteModal = null;
          wlog("paste: Paste tapped, the game's own paste");
          later(0, function () {
            try { m.method("Cancel").invoke(); } catch (e) { wlog("! close code window: " + e); }
            later(350, function () { vanilla = true; try { screen.method("OpenPartyPasteModalAsync").invoke(none()); } finally { vanilla = false; } }, "vanilla paste");
          }, "local paste");
        } });
        Interceptor.attach(NAMEM.method("OnDestroyInternal").virtualAddress, { onEnter: function (a) {
          if (pasteModal && a[0].equals(pasteModal)) later(1000, function () { pasteModal = null; }, "close");
        } });

        // the rename window's Change: a code becomes "!copy <code>". Every rename is logged (argument order check).
        Interceptor.attach(PS.method("UpdatePartyInfoAsync").virtualAddress, { onEnter: function (a) {
          // a0 screen, a1 ct, a2 partyIndex, a3 targetPartyInfo, a4 updatedPartyInfo
          var n3 = nameOf(a[3]), n4 = nameOf(a[4]);
          wlog("rename request: slot " + a[2].toInt32() + ", target \"" + n3 + "\", updated \"" + n4 + "\"");
          if (!pasteModal) return;
          var typed = null; try { typed = str(new I.Object(pasteModal).field("_inputText").value); } catch (e) {}
          pasteModal = null;
          var m = typed && /^\s*(?:!copy\s+)?([0-9A-Za-z]{4,16})\s*$/.exec(typed);
          if (!m) { wlog("paste: \"" + typed + "\" is not a team code, sent as typed"); return; }
          // the argument carrying the new name is the one holding what was typed
          [a[3], a[4]].forEach(function (p) {
            if (nameOf(p) !== typed) return;
            setName(new I.Object(p), "!copy " + m[1]);
            wlog("paste: sending !copy " + m[1]);
          });
        } });

        wlog("ready (on=" + isOn() + ", last code " + lastCode + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 20000);
})();
// >>> port:home_music.js
// ---- ffec-home-music (phone, 11-18; built from the PC source by tools/android-home-music.py): a music box on the Home screen. The menus outside battle play the cue
// "bgm_ff7_087" (Command.Constant.CriCueNameDefaultOutGameBgm; Highwind and the Guild screen have their own), so the
// pick plays on Home and on every screen that shares that song.
//  - Audio (the approach of Ed's Reawakened ffec-home-music, written anew here): every play request of the BGM player
//    Command.CriBGMAudioSource (Play, PlayAsync, PrepareAsync, PlayOrRestartAsync, RestartAsync, PrepareInternalAsync)
//    for bgm_ff7_087 - as cue sheet or cue name (a track's sheet and cue share its name) - gets the picked track.
//    Silence: the player's CriAtomSource volume held at 0 while the home song plays. A pick made while it plays
//    switches at once (Play with a cross-fade).
//  - The box: the game's own dropdown (Command.OutGame.DropdownPresenter), copied from the Story screen's chapter list
//    (its prefab loaded from Addressables; see "the box" below), put in Home's ScreenCanvas, bottom-right, opened UPWARD
//    (DropdownOption.DisplayType.Up = 1). Entries: Game default, Silence, then 11 sets (a greyed heading each) with
//    their 286 tracks (dc_079, a 4-second sound, left out 11-24); the small label shows the code, the big one the title. Track list: Ed's tools/home_music.py (the game's asset list,
//    revision 368). Tested 11-18 on a OnePlus 8 Pro: list, scrolling, picks switch the music at once.
//  - Controls (11-28): a row above the box - prev, play/pause (CriAtomSource.Pause), next, shuffle (on: next and loop
//    all pick a random track, prev goes back through the ones played), loop (one = the track repeats; all = the next
//    track after "homemusicplaysecs", default 180 - BGM cues loop forever and the sound bank gives no length),
//    and the game's own BGM volume -/+ (OptionSaveController Sound + AudioManager.SetUserVolumeSettings, as the
//    Options screen does). Icons: white 64px PNGs drawn by scratch gen.py (embedded below as base64), loaded into
//    Texture2D (ImageConversion.LoadImage) on RawImages and tinted - play/pause and loop one/all swap, shuffle lights up.
//    The closed box's label: code, then the title in its own column, rect stretched (11-28).
// ON unless "homemusic": false in ffec-features.json; the pick is "homemusictrack" ("" game's own, "mute", a cue).
// Logged as [home-music].
(function () {
  // loaded once: from Reunion's mod list, or by the patched Mods menu file if the list was written without it
  if (globalThis.__ffecHomeMusic) return;
  globalThis.__ffecHomeMusic = true;
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  var nlog = 0;
  function wlog(s) { var k = String(s).replace(/\d+(\.\d+)?/g, "#"), r = wlog.seen || (wlog.seen = {}); r[k] = (r[k] || 0) + 1; if (r[k] > 3) return; if (r[k] === 3) s += "  (repeats not logged after this)"; if (nlog++ > 400) return; if (typeof globalThis.ffecLog === "function") { try { globalThis.ffecLog("[home-music] " + s); return; } catch (e) {} } try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [home-music] " + s + "\n"); f.close(); } catch (e) {} }
  var HOME = "bgm_ff7_087";
  var SETS = [["ff7","Final Fantasy VII",["001","002","003","004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","024","025","026","027","028","029","032","034","035","036","037","039","040","041","042","043","044","045","046","047","048","049","050","051","053","054","057","058","060","061","062","063","064","065","066","067","068","069","070","072","073","074","075","076","078","082","083","086","087"]],["cc","Crisis Core",["004","005","006","007","008","009","010","011","012","013","014","015","016","017","018","019","020","021","022","023","025","026","027","028","029","030","032","033","034","035","036","037","038","040","041","042","043","044","045","046","047","050","052","053"]],["bc","Before Crisis",["001","002","003","004","005","006","007","008","009"]],["dc","Dirge of Cerberus",["001","008","010","012","014","016","018","019","020","021","022","023","024","025","026","027","033","034","036","037","038","040","041","042","043","052","053","060","062","064","066","067","068","070","071","072","073","075"]],["fs","The First Soldier",["002","003","004","005","006","007","008","009","010","011","012","013","014","016","017","019","020","021","022","023","024","026","027","028","029","030","031","032"]],["fs2","The First Soldier (2)",["001","002","003","004","005","006","007","008","009","010","011","012","013","014"]],["ev","Ever Crisis events",["001","002","003","004","006","007","009","010","012","014","015","017","018","020","021","023","024","025","026","027","028","029","030","031","032","034","035","036","037","038","039","040","041","044","045","046","047","048","050","051","052","053","054","055","056","057","058","059","063","064","065","066","067","071","072","074","078","079","080","081","082","083","084","086"]],["r01","Remake (r01)",["006","050","051","052","056","059","084","096","108","122","146","147"]],["r01i","Remake Intermission (r01i)",["03"]],["r01p","Remake (r01p)",["074"]],["r02","Rebirth (r02)",["021","074","151"]]];
  // track titles (Nyx's list ff7ec-bgm-ids.xlsx, Ed's audio-matched titles, battle-data matches, bgm-work audio matches); a track missing here shows "SET NNN"
  var TITLES = {"bc_001":"Theme of Turks (BC-FFVII-Version)","bc_002":"Mission","bc_003":"Survive","bc_004":"Secret Action","bc_005":"Theme of Elfe","bc_006":"Black Beat","bc_007":"Desperate Crisis","bc_008":"Last Labyrinth","bc_009":"Rebirth","cc_004":"First Mission (from FFVII 'Opening - Bombing Mission')","cc_005":"Mako City","cc_006":"Vigilant Night","cc_007":"Encounter","cc_008":"CRISIS CORE Theme - Dreams and Honor","cc_009":"Last Order-Crisis Mix (from LAST ORDER FFVII)","cc_010":"The Terrible Truth","cc_011":"Roaming in the Afternoon Sun","cc_012":"Conflict","cc_013":"The Iron Beast","cc_014":"CRISIS CORE Theme - Under the Apple Tree","cc_015":"The Summoned (from FFVII 'Fight on!')","cc_016":"Burden to Bear","cc_017":"Timely Ambush (from FFVII 'Let the Battles Begin!')","cc_018":"Dark Suits (from FFVII 'Turks' Theme')","cc_019":"Pipes and Steel (from LAST ORDER FFVII)","cc_020":"Combat","cc_021":"CRISIS CORE Theme - The Scars That Remain","cc_022":"A Flower Blooming in the Slums (from FFVII 'Aerith's Theme')","cc_023":"Eyes the Color of the Sky","cc_025":"Anguish","cc_026":"March Through Harsh Terrain (from LAST ORDER FFVII)","cc_027":"A Moment of Camaraderie","cc_028":"Black Wing Unfurled","cc_029":"CRISIS CORE Theme - True Motives","cc_030":"No Honor Remains","cc_032":"Where Light Does Not Reach","cc_033":"New Developments","cc_034":"Mako Monopoly (from FFVII 'Shinra Company')","cc_035":"CRISIS CORE Theme - New Assignment","cc_036":"The Shrouded Village (from FFVII 'Heart of Anxiety')","cc_037":"Parting of Ways","cc_038":"The Ominous Mansion","cc_040":"Prelude to Destruction","cc_041":"Vengeance on the World (from FFVII 'One-Winged Angel')","cc_042":"Night of Seclusion","cc_043":"Duty and Friendship","cc_044":"CRISIS CORE Theme - Blazing Through the Battlefield","cc_045":"Escape into the Wasteland","cc_046":"Resolution","cc_047":"Wandering under the Moonlight","cc_050":"The Planet Has Become My Guardian","cc_052":"The Price of Freedom","cc_053":"Living Legacy","dc_001":"Flicker","dc_008":"Azul the Cerulean","dc_010":"Abhorrence Whirls","dc_012":"Undulation","dc_014":"Ten Year Reunion","dc_016":"Fight Tune \"Killing One Another\"","dc_018":"Memories with Lucrecia","dc_019":"Sneaky Cait Sith","dc_020":"Darkness","dc_021":"Lifestream","dc_022":"Rosso the Crimson","dc_023":"Mysterious Ninja","dc_024":"Ninja Girl of Wutai","dc_025":"Sudden Parting","dc_026":"Discovery in Sadness","dc_027":"A Proposal","dc_033":"Fight Tune \"Crimson Impact\"","dc_034":"Under a Full Moon","dc_036":"Transformation into Chaos","dc_037":"Splinter of Sadness","dc_038":"Deep Darkness of Shinra","dc_040":"Forgotten Tears","dc_041":"Fight Tune \"Messenger of the Dark\"","dc_042":"Awakening","dc_043":"Fight Tune \"The Immaculate\"","dc_052":"First Encounters","dc_053":"Dark Feelings","dc_060":"Bad Feeling","dc_062":"Immaculate Frenzy","dc_064":"Meeting in the Rain","dc_066":"Lucrecia's Research","dc_067":"Flying High","dc_068":"Pure Stream","dc_070":"Central Complex","dc_071":"Uncontrollable Darkness","dc_072":"True Beast","dc_073":"Crumbling Mind","dc_075":"Redeem the World","ff7_001":"The Prelude","ff7_002":"Opening - Bombing Mission","ff7_003":"Mako Reactor","ff7_004":"Anxiety","ff7_005":"Tifa's Theme","ff7_006":"Barret's Theme","ff7_007":"Hurry!","ff7_008":"Lurking in the Darkness","ff7_009":"Shinra, Inc","ff7_010":"Let the Battles Begin!","ff7_011":"Fanfare","ff7_012":"Flowers Blooming in the Church","ff7_013":"Turks' Theme","ff7_014":"Under the Rotting Pizza","ff7_015":"The Oppressed","ff7_016":"Honeybee Inn","ff7_017":"Who...Are You?","ff7_018":"Don of the Slums","ff7_019":"Infiltrating Shinra","ff7_020":"Fight On!","ff7_021":"Red XIII's Theme","ff7_022":"The Chase","ff7_023":"Dear to the Heart","ff7_024":"Main Theme of Final Fantasy VII","ff7_025":"On Our Way","ff7_026":"Good Night, Until Tomorrow","ff7_027":"On That Day, Five Years Ago","ff7_028":"Farm Boy","ff7_029":"Waltz de Chocobo","ff7_032":"In Search of the Man in Black","ff7_034":"Rufus' Welcoming Ceremony","ff7_035":"It's Hard to Stand on Both Feet!","ff7_036":"Trail of Blood","ff7_037":"J-E-N-O-V-A","ff7_039":"Costa del Sol","ff7_040":"Mark of a Traitor","ff7_041":"Mining Town","ff7_042":"Gold Saucer","ff7_043":"Cait Sith's Theme","ff7_044":"Desert Wasteland","ff7_045":"Cosmo Canyon","ff7_046":"Lifestream","ff7_047":"The Great Warrior","ff7_048":"Descendant of Shinobi","ff7_049":"Those Chosen by the Planet","ff7_050":"The Nightmare Begins","ff7_051":"Cid's Theme","ff7_053":"Wutai","ff7_054":"Stolen Materia","ff7_057":"Jackpot!","ff7_058":"Tango of Tears","ff7_060":"Words Drowned by Fireworks","ff7_061":"Forested Temple","ff7_062":"Listen to the Cries of the Planet","ff7_063":"Aerith's Theme","ff7_064":"Buried in Snow","ff7_065":"The North Cave","ff7_066":"Reunion","ff7_067":"Who... Am I?","ff7_068":"Shinra's Full-Scale Assault","ff7_069":"Attack of the Weapon","ff7_070":"The Highwind Takes to the Skies","ff7_072":"Provincial Town","ff7_073":"From the Edge of Despair","ff7_074":"Other Side of the Mountain","ff7_075":"Hurry Up!","ff7_076":"Launching a Dream into Space","ff7_078":"Open Your Heart","ff7_082":"Birth of a God","ff7_083":"One-Winged Angel","ff7_087":"FF7 Ever Crisis Title Theme","fs_002":"Battle Theme","fs_003":"Boss Battle Theme 1","fs_004":"Team Glenn","fs2_005":"The First Soldier Episode II Battle Theme","fs2_006":"The First Soldier Episode II Boss Battle Theme","fs2_007":"Blademaster Masamune","fs2_009":"Demon Masamune","fs2_011":"Spirit Demon Masamune","fs2_014":"Revenant Mother Alissa - JENOVA","fs_014":"Boss Battle Theme 2","fs_029":"Boss Battle Theme 3","ev_002":"A Resonant Waltz Battle","ev_009":"A Holiday Battle","ev_059":"The All Knowing Slime and the Thespian Soldier","ev_067":"Lightning Battle","ev_072":"2B & Pod 042 Battle","ev_086":"Ultimate Weapon Majeure Battle","ev_041":"Kefka EX Battle","r01_052":"Odin Battle","ff7_086":"Those Chosen by the Planet - Bell Only","fs_007":"The Rhadore Archipelago","fs_013":"The Professor","fs_011":"Observable Conclusions","fs_010":"Just Run!","fs_009":"The Orchard","fs_008":"A Total Lie","fs_006":"Rosen's Theme","fs_005":"Alone","fs_016":"Flow of Mana","fs_012":"Padapili Sea Cave","fs_019":"Rhadore - Main Island","fs_017":"Logues Ruins","fs_020":"Rhadoran Pursuit","fs_023":"One-Winged","fs_022":"Sunsin Cave","fs_026":"Cawpine Caverns","fs_021":"Battle Theme 2","fs_024":"Cries of the Planet","fs_027":"Grastia Path","fs_030":"Hanaja Hill","fs_032":"Buno D'rhad","fs_031":"Becoming a Hero","ev_001":"Pumpkin Fest","ev_014":"Happy New Year","ev_015":"Chocobo Theme Celebration","ev_029":"Knights of Judgment - Project Zero Remnant","ev_044":"Beach Festival","ev_045":"The Cetra's Story - Birth of the Destroyer","fs2_001":"The Forbidden Land","fs2_003":"Return","fs2_004":"The Looming Trials","fs2_008":"To Robio","fs2_010":"Memories of the Land","fs2_012":"The Abandoned Palace Gardens","fs2_013":"Scarlet Pavilion of Igara","fs_028":"Flames of Shinra Opposition","r02_074":"Sealed Memory","r01_006":"Mako Reactor 1 - Battle Edit","r01_050":"Tightrope","r01_051":"Maze of Scrap Metal","r01_056":"The Airbuster","r01_059":"The Turks: Reno","r01_084":"Hell House","r01_096":"Abzu","r01_108":"Eligor","r01_122":"Infinity's End","r01_146":"Rufus Shinra","r01_147":"The Arsenal","r01i_03":"Descendant of Shinobi - Battle Edit","ev_003":"A Place to Call Home","ev_004":"Fanfare (FFIX)","ev_006":"Beyond the Twilight","ev_007":"Black Waltz","ev_036":"Battle (FFVI)","ev_037":"Kefka","ev_038":"Terra's Theme","ev_039":"Searching for Friends","ev_046":"The Decisive Battle","ev_065":"The Promise","ev_066":"The Sunleth Waterscape","ev_081":"Separate Paths","ev_082":"Prelude to Final Fantasy XIII","ev_083":"Lightning's Theme","ev_084":"Sustained by Hate","ev_074":"For the Reunion","ev_079":"Divinity II","ev_080":"Advent - One-Winged Angel","ev_010":"Midnight Rendezvous","ev_023":"High Five","ev_024":"An Unforgettable Night","ev_057":"Let the Battles Begin! -Remake-","ev_021":"Materia Guardian","ev_058":"Battle Square - Musclehead Colosseum"};
  // the dropdown's entries: { label, cue ("" game's own, "mute", a cue; null = a set heading) }
  // 11-19: "Random" = a different track each time the home song starts (and again on picking Random)
  var ENTRIES = [{ label: "Game default", cue: "" }, { label: "Silence", cue: "mute" }, { label: "Random", cue: "random" }, { label: "Hide Music Menu", cue: "hide" }];
  SETS.forEach(function (s) {
    ENTRIES.push({ label: "— " + s[1] + " —", cue: null });
    // the list shows a track's title (its code when it has none); the closed box shows the code and the title apart, below.
    // (11-24: a code left-aligned beside the centred title in the list row didn't work - the row's text ignores line breaks.)
    s[2].forEach(function (n) {
      var k = s[0] + "_" + n, code = s[0].toUpperCase() + " " + n, t = TITLES[k], home = k === "ff7_087" ? " (home)" : "";
      ENTRIES.push({ label: (t || code) + home, name: (t ? code + " " + t : code) + home, cue: "bgm_" + k });
    });
  });

  // ---- switch + pick (ffec-features.json, read at most once a second; saved without touching the other keys)
  var on = true, pick = "", readAt = 0;
  function read() {
    var t = Date.now(); if (t - readAt < 1000) return; readAt = t;
    try {
      var j = JSON.parse(File.readAllText(FF).replace(/^﻿/, ""));
      on = j.homemusic !== false;
      var v = typeof j.homemusictrack === "string" ? j.homemusictrack : "";
      pick = v === "mute" || v === "random" || /^bgm_[a-z0-9_]+$/.test(v) ? v : "";
      loopAll = j.homemusicloop === "all";
      shuffleOn = j.homemusicshuffle === true;
      if (typeof j.homemusicplaysecs === "number" && j.homemusicplaysecs >= 30 && j.homemusicplaysecs <= 1800) playSecs = j.homemusicplaysecs;
    } catch (e) {}
  }
  // 11-28 track controls: "homemusicloop" "one" (default: the track repeats, as the game does) or "all" (the next track
  // when this one has played through: the cue's own length when the sound bank gives one, else "homemusicplaysecs",
  // default 180 - the game's BGM cues loop forever, so most have no length)
  var loopAll = false, playSecs = 180, shuffleOn = false;   // "homemusicshuffle": true = shuffle on
  // the controls' icons (white on transparent, 64x64 PNG)
  var ICONS = {"play":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA60lEQVR42u3aQQ3CQBAF0EqohEpAAhIqAQlIqAMkIAEJSEACEiqhLIdJeuDYLtvMm2QMvGTav7PbLcvSZe4OAAAAAAAAAAAAAAAAADbqR+khM8C35tJTZoCod+lzZoCoe+k+M0CMxTUzQNSz9CkzQNSthbH4J0CMxZgZYD0WQ2aAqCk7QPXs0CJAVJVI3TJAlezQOkDUa6+xOArAbtnhaAAxFpfMAJtG6iMDrLNDnxkgssMIwAj4CPoNCkKisMOQ47CFiJWYpai1uIsRV2MuR12PeyDhiYxHUp7JAQAAAAAAAAAAAAAAAMCv/gBkXx3l1mmYbgAAAABJRU5ErkJggg==","pause":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAiElEQVR42u3aMQoAIQwEwDz1/t/4hJyFhY1yHEgKJ7BdWMLUicyMmxMAAAAAAAAAAAAAAAAAAOB/np6W62ljp6rvOMDu2Pnoqr7jAF+nqg8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4EHCi4wnKQAAAAAAAAAAAAAAAAC4KS8lj5on7VQ8ZAAAAABJRU5ErkJggg==","next":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA80lEQVR42u3aUQ3CMBDG8UqYBCQgAQlIQUIdIGUSkIAEJCChuz1csodlDEq69L7/Jfe+/LJ1X69NpZSk3AkAAAAAAAAAAAAAAAAAAACA/T1aDwc8cC7rlVsDzPW2vjUG2KrmAF4P65MygL8NWRnA62l9VgZYLkqDMsBcL+uLMoDX/Y9vQ5cAvkhelQG8agNU9wC1ASoEQE2ACgXwS4AKB/BtgAoLsDdAhQf4FKAkALYClBTAWoACgE+ARZDfIEGIKMxmiO0wAxFGYgxFGYtzMMLRGIejHI8fCiB9QUL+igy3xAAAAAAAAAAAAAAAAAAAAHruCQ3BwgMrK7cVAAAAAElFTkSuQmCC","prev":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA/klEQVR42u3aXRHCMAzA8UqYhElAAhImZRLqAClIQAISkICEkD3sjocx1tLbSPLPXZ57/fWWpR9JRFLkTAAAAAAAAAAAAAAAAAAAAACUZZblyAdMpNO87g2wFntOftR81o5rGaDXvP06rlWA/LbqoQBOmveW41oB6FaKrnuAs+ZDtoUrgGnVL1IWbgCGD0XOPcDc0NSGaYCxctXNAyw1NGEAcoNVNwnwraFxC7C1oXEJUNLQuAKoaWjcAAyNixwAfAIUQX6DNEK0wmyG2A5zIMKRGIeiHItzMcLVWECA8JejXI/LHz2QCP9EhldiAAAAAAAAAAAAAAAAAAAAVvMFUtjCA6WS+swAAAAASUVORK5CYII=","shuffle":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABRUlEQVR42u2ayxHDIAxEXUJKcAkpKSVQgjtxKZSQUiiB4IOvICQlsbyrGZ3iGZNnVujDUmtdkH0hAAIgAAIgAAIgAAIgAAII4XvzBzKAw97Nn8gADivNX8gATjNLIjoAsyTuAMAkidEDa/NN4atiMZJ3jWxaEqMFlaqzMgnB8i6TJHo/bsaF5AkAufqaWBLfBHBYEiwiVX9zAeCxLUdS8Nz67hKYDYK7Qgq5E8z+HgQ1niekkBTAfn4Mao6yIpCC9LmQiZDky2Zl0AyTCvf+YDIcm2GKod4W12z9kOVwcs4XQjZEJBlerjduiY0SndmaIWRPMDlsfQKgBIICgA6C0McgfCIEnQpDF0Pw5fDtGiLQLTH4pih8Wxx+MAI/GoMfjnI8zgsSvCLDS1K8JncxDzcX4FVZAiAAAiAAAiAAAiAAAriofwAQsnvvwajjnwAAAABJRU5ErkJggg==","repeat":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABOUlEQVR42u3aYQ2EMAwF4ElAAhKQgJRJmZNJOAlIQMJJOAk9loyEEI5cuKN7W1+T/l++ZKMtdSLiLKcjAAEIQAACEIAABCAAAeAzWgdIMS/ZWQZI8VxysAyQ4rWktwywRrAOkOLxy7tw9TB91tfMs5jzmVQA+nwH0SKdadQACIIdngBGAYpegcnSIxju+B7X9BlEAihSCCEArKXwth4xcwXWZmhfj7yuINQGsG2H/3KOmgDiHeeoCcARgAAEIAABKgGIVgG6XKxIywCfStAhl6nSOoA7aEL8wZywaYBvJkTNA3R5GCEWAfrNYycnw4o7cyoFMIL+F1AB8OAjcQJYvgJqIzGUR3CfakNRlM8gzIZIsA7gCpXCcDtC2s0Q5JKUZjsMvSUWrQNwVZYABCAAAQhAAAIQgADg+QYDeVfhz2nkigAAAABJRU5ErkJggg==","repeat1":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAABbklEQVR42u3a0Q2EIAwGYEZwBEZwBEdxFDZhBEdwBEe4ERyBkwSTC1FPUEulf5O+XsgXaQuHcs4pyakAAAAAAAAAAAAAAAAAAPZppQP4mJZsJAP4+CzZSgbwMS/ZSwZYw0gH8DFcqQu5i9FBnzKPYgprIgHQYQ9yC7+mjgLAON7RA0AoQNEtMGYWNhvyVUXQ3NCPdWhfa9g3tcGrAGani2j3kkEoF6ALc/zRZ5w6Cv/OI6y3gD1ZyFIOQ/E8MucgUADohEqechy+oxYVA5gzAOwDxbjIFhgOvgrqbkRaBHW0R8UBnGlrAAAAAOoAsFIBmjCsuJoB9kbQNpr1qwVQG4eQfmO6+/cbU+JhiBXAmRuip6/JiwM00aWGKAC98QlvLebJHEsBdEz/FyAB6JlfiQNA8hYguxLjUgTjJLsU5dIG2bwQMdIBVOYoXN0zudTDUJXvBFOOw1U/lLTSAfBUFgAAAAAAAAAAAAAAAMzzC81uu8p3VDU/AAAAAElFTkSuQmCC","voldown":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA2UlEQVR42u3aQQ3CQBAF0EpAAhKQgAQkIAEJdYAEJCABCZWABCQM23CAAIdCYJPuvJ/MtYeXTpud2S4iuszVAQAAAAAAAAAAAAAAAACAunXICrAsNcQt6QDWpS5xTyqAXbwmBcCi1DHep3mA1UO/pwPYPPV7KoB9TEtzAGO/n2J6mgIY+/0cn6UZgG18l9kADPGfzAYgAAAAUBOg/8Gz+zkDVHvDAAAA4CPoNwgAgMOQ47CBiJGYoaixuMWI1ZjlqPW4CxKuyLgkBQAAAAAAAAAAAAAAAADN1xXchQhZGi1u8wAAAABJRU5ErkJggg==","volup":"iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAA50lEQVR42u3aXQ3CMBQG0ElAAhKQgAQkIAEJdYAEJCABCZOABCRctvAAgT2sZCysPV9y35Y2Odnd0p8mIpqaqwEAAAAAAAAAAAAAAAAAAPPWqVaAdVdtPFIdwLarWzxTFcAhPlMFwKqrcwyneIDNS79XB7B76/eqAI4xLsUB9P1+ifEpCqDv92vkJXeONDBG+geAfXyX3Hkmf5PGPtjGb7IYgAAAAMCcAGmCsdOSAWZ7wwAAAOAj6DcIAIDFkOWwDRFbYjZFbYs7GHE05nDU8bgLEq7IuCQFAAAAAAAAAAAAAAAAAMXXHeyqThUYp9jBAAAAAElFTkSuQmCC"};
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function unb64(t) {
    var out = [], buf = 0, n = 0;
    for (var i = 0; i < t.length; i++) { var c = B64.indexOf(t.charAt(i)); if (c < 0) continue; buf = (buf << 6) | c; n += 6; if (n >= 8) { n -= 8; out.push((buf >> n) & 255); } }
    return out;
  }
  function saveKey(k, v) {
    var j = null;
    for (var i = 0; i < 3 && j === null; i++) { try { j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    if (j === null) { wlog("NOT saved " + k + " (features file unreadable)"); return false; }
    j[k] = v;
    try { var f = new File(FF, "w"); f.write(JSON.stringify(j, null, 2)); f.close(); readAt = 0; read(); return true; } catch (e) { wlog("! save " + k + ": " + e); return false; }
  }
  // Random: the rolled track (a different one from the last roll)
  var randCue = "";
  function roll() {
    var all = ENTRIES.filter(function (e) { return e.cue && e.cue.indexOf("bgm_") === 0 && e.cue !== randCue; });
    randCue = all[Math.floor(Math.random() * all.length)].cue;
    return randCue;
  }
  // write homemusic on/off: hides/shows the box only; the chosen song keeps playing either way
  function setOn(v) {
    var j = null;
    for (var i = 0; i < 3 && j === null; i++) { try { j = JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")); } catch (e) {} }
    if (j === null) { wlog("NOT saved (features file unreadable)"); return; }
    j.homemusic = v;
    try { var f = new File(FF, "w"); f.write(JSON.stringify(j, null, 2)); f.close(); on = v; readAt = Date.now(); wlog("box " + (v ? "shown" : "hidden") + " (homemusic=" + v + ")"); } catch (e) { wlog("! setOn: " + e); }
  }
  // the chosen song follows the pick, shown box or not: "Hide Music Menu" hides the box but keeps the song playing
  function choice() { read(); return pick; }
  function save(v) {
    var j = null;
    for (var i = 0; i < 3 && j === null; i++) { try { j = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    if (j === null) { wlog("NOT saved (features file unreadable)"); return; }
    j.homemusictrack = v;
    try { var f = new File(FF, "w"); f.write(JSON.stringify(j, null, 2)); f.close(); pick = v; readAt = Date.now(); wlog("pick -> " + (v || "game default")); } catch (e) { wlog("! save: " + e); }
  }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image, core = I.domain.assembly("UnityEngine.CoreModule").image;
        var CRI = img.class("Command.CriBGMAudioSource"), DP = img.class("Command.OutGame.DropdownPresenter"), DOM = img.class("Command.OutGame.DropdownOptionModel");
        var HOMEP = img.class("Command.OutGame.Home.HomeTopScreenPresenter");
        var UOBJ = core.class("UnityEngine.Object");
        var OPI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        // alive: Unity says it exists AND it is still the object we kept. A destroyed object's memory is reused (11-18: the
        // box, gone with Home's scene after Story > Event, came back as an AssetBundle and still passed op_Implicit), so
        // each kept object is stamped with its class when first checked and a different class means gone.
        var alive = function (o) {
          try {
            if (!o || o.handle.isNull()) return false;
            var k = o.handle.readPointer();
            if (!o.__k) o.__k = k; else if (!k.equals(o.__k)) return false;
            return !!OPI(o.handle, NULL);
          } catch (e) { return false; }
        };
        var STR = I.corlib.class("System.String").handle, CRIH = CRI.handle;
        var later = function (ms, fn, what) { setTimeout(function () { I.perform(function () { try { fn(); } catch (e) { wlog("! " + what + ": " + (e.stack || e)); } }, "main"); }, ms); };
        var pinned = {};
        var mstr = function (s) { if (!pinned[s]) { var v = I.string(s); try { v.object.ref(true); } catch (e) {} pinned[s] = v; } return pinned[s]; };
        var classOf = function (p) { try { if (p.isNull() || p.compare(ptr(0x10000)) < 0) return null; return p.readPointer(); } catch (e) { return null; } };

        // ================= audio =================
        var subAt = 0, src = null, homeNow = false, playing = "", heldVol = null, live = null, ours = false, seen = 0;
        var NAMES = { Play: 1, PlayAsync: 1, PrepareAsync: 1, PlayOrRestartAsync: 1, RestartAsync: 1, PrepareInternalAsync: 1 };
        var hooked = 0;
        CRI.methods.forEach(function (m) {
          if (!NAMES[m.name]) return;
          var n = m.parameters.length + 2;                     // this + a struct return's hidden pointer (the async ones)
          try {
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
              try {
                var cues = [], pickNow = choice(), want = pickNow === "random" ? randCue : pickNow;
                for (var i = 0; i < n; i++) {
                  var k = classOf(a[i]); if (!k) continue;
                  if (k.equals(CRIH)) { if (!src || !src.handle.equals(a[i])) src = new I.Object(a[i]); continue; }
                  if (!k.equals(STR)) continue;
                  var s = new I.String(a[i]).content || ""; if (s.indexOf("bgm_") !== 0) continue;
                  cues.push(s);
                  // Random: a new roll only when the rolled track isn't already playing - the game asks for the home song again on
                  // screens that share it (11-19 tester: Events staging switched tracks; a fixed pick just carries on there)
                  if (s === HOME && pickNow === "random" && (!randCue || playing !== randCue)) { want = roll(); wlog("random -> " + want); }
                  if (s === HOME && want && want !== "mute") { a[i] = mstr(want).handle; subAt = Date.now(); }
                }
                if (!cues.length) return;
                var last = cues[cues.length - 1];
                if (ours) { homeNow = true; playing = last; return; }
                // the game's Play overloads call each other: the inner call already carries the swapped-in track, which is
                // still the home song (11-18: taken as "not home", so a new pick only played on the next screen change)
                homeNow = last === HOME || (!!want && want !== "mute" && last === want && Date.now() - subAt < 3000);
                playing = homeNow && want && want !== "mute" ? want : last;
                if (seen++ < 40) wlog(m.name + " " + cues.join(" / ") + (homeNow && want ? " -> " + want : ""));
              } catch (e) { wlog("! " + m.name + ": " + e); }
            } });
            hooked++;
          } catch (e) { wlog("! hook " + m.name + ": " + e); }
        });
        var PLAY7 = CRI.methods.filter(function (m) { return m.name === "Play" && m.parameters.length === 7 && m.parameters[1].name === "cueSheetName"; })[0];
        // ================= track controls (11-28) =================
        var paused = false, pauseAt = 0, pausedMs = 0, startedAt = Date.now(), lastPlaying = "", trackLen = -1;
        var atomOf = function () { try { var a = src && src.field("_criAtomSource").value; return a && !a.isNull() ? a : null; } catch (e) { return null; } };
        var setPause = function (v, why) {
          if (v === paused) return;
          var a = atomOf(); if (!a) return;
          a.method("Pause", 1).invoke(!!v);
          paused = !!v;
          if (v) pauseAt = Date.now(); else pausedMs += Date.now() - pauseAt;
          wlog((v ? "paused" : "resumed") + (why ? " (" + why + ")" : ""));
        };
        // a cue's length (ms) from its sound bank, -1 when it has none (looping BGM) or it can't be read
        var ACB = null, GETACB = null, CUEINFO = null;
        try {
          I.domain.assemblies.forEach(function (a) { if (!ACB) try { ACB = a.image.tryClass("CriWare.CriAtomExAcb") || a.image.tryClass("CriAtomExAcb"); } catch (e) {} });
          if (ACB) {
            GETACB = ACB.method("GetAcb", 1);
            var gci = ACB.methods.filter(function (m) { return m.name === "GetCueInfo" && m.parameterCount === 2 && m.parameters[0].type.name === "System.String"; })[0];
            if (gci) CUEINFO = new NativeFunction(gci.virtualAddress, "uint8", ["pointer", "pointer", "pointer", "pointer"]);
          }
        } catch (e) { wlog("! cue lengths: " + e); }
        var cueInfoBuf = Memory.alloc(0x100);
        var lenOf = function (cue) {
          if (!GETACB || !CUEINFO || !/^bgm_/.test(cue || "")) return -1;
          try {
            var acb = GETACB.invoke(mstr(cue)); if (!acb || acb.isNull()) return -1;
            if (!CUEINFO(acb.handle, mstr(cue).handle, cueInfoBuf, NULL)) return -1;
            var n = cueInfoBuf.add(0x18).readS64().toNumber();   // CriAtomEx.CueInfo.length (ms)
            if (seen < 80) wlog("length " + cue + ": " + n + " ms");
            return n > 1000 ? n : -1;
          } catch (e) { wlog("! length " + cue + ": " + e); return -1; }
        };
        var TRACKS = function () { return ENTRIES.map(function (e, i) { return i; }).filter(function (i) { return /^bgm_/.test(ENTRIES[i].cue || ""); }); };
        // the box's list follows a pick made by a button
        var selectIn = function (cue) {
          if (!box || !alive(box)) return;
          for (var i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].cue === cue && models[i]) { try { box.method("ChangeSelected").invoke(models[i]); } catch (e) {} break; }
        };
        var pickCue = function (cue, why) {
          setPause(false, "new pick");
          save(cue); live = null; startedAt = Date.now(); pausedMs = 0;
          selectIn(cue); showSet(cue);
          later(0, function () { showSet(cue); }, "labels");
          wlog(why + " -> " + cue);
        };
        // shuffle on: next is a random track (not the one playing), prev goes back through the ones played
        var hist = [];
        var step = function (dir) {
          var t = TRACKS(), cur = choice(); if (cur === "random") cur = randCue;
          if (shuffleOn && dir < 0 && hist.length) { pickCue(hist.pop(), "previous (shuffle)"); return; }
          if (shuffleOn && dir > 0) {
            var c = cur; for (var k = 0; k < 20 && c === cur; k++) c = ENTRIES[t[Math.floor(Math.random() * t.length)]].cue;
            if (/^bgm_/.test(cur || "")) { hist.push(cur); if (hist.length > 100) hist.shift(); }
            pickCue(c, "next (shuffle)"); return;
          }
          var at = -1; for (var i = 0; i < t.length; i++) if (ENTRIES[t[i]].cue === cur) at = i;
          var n = at < 0 ? (dir > 0 ? 0 : t.length - 1) : (at + dir + t.length) % t.length;
          pickCue(ENTRIES[t[n]].cue, dir > 0 ? "next" : "previous");
        };
        // Loop all: the next track in the list, or a new roll when the pick is Random
        var advance = function () {
          if (choice() === "random") { setPause(false); randCue = ""; live = null; wlog("loop all: new random roll"); return; }
          step(1);
        };
        var shuffle = function () { saveKey("homemusicshuffle", !shuffleOn); wlog("shuffle -> " + (shuffleOn ? "on" : "off")); };
        // the game's own BGM volume (Options > Sound, 0-100): saved the way the Options screen saves it, then applied as
        // its ApplyAudioManager does - AudioManager.SetUserVolumeSettings(bgmMute, bgm / 100, seVoiceMute, seVoice / 100)
        var instOf = function (k) { for (var c = k; c; c = c.parent) { var m = c.tryMethod("get_Instance", 0); if (m) return m.invoke(); } return null; };
        var OSC = img.tryClass("Command.OutGame.Option.OptionSaveController"), AM = img.tryClass("Command.AudioManager");
        var soundNow = function () { try { var o = instOf(OSC); return o ? o.method("get_Sound").invoke() : null; } catch (e) { return null; } };
        var bgmVol = function () { var s = soundNow(); if (!s) return null; try { return { vol: Number(s.method("get_BGMVolume").invoke()), mute: !!s.method("get_BGMMute").invoke() }; } catch (e) { return null; } };
        // 11-28 (phones: vol -/+ reported dead on Android, no log): each step on its own, logged when it fails; the
        // SetBgmVolume argument follows the method's own parameter type (Int64 on PC; an Int32 build would reject int64)
        var volArg = function (m, v) { var t = ""; try { t = m.parameters[0].type.name; } catch (e) {} return /Int64|UInt64/.test(t) ? int64(v) : v; };
        var volCopyLogged = false;
        var setVol = function (d) {
          var o = null, s = null;
          try { o = instOf(OSC); s = o && o.method("get_Sound").invoke(); } catch (e) { wlog("! volume: settings: " + e); }
          if (!s) { wlog("! volume: no option settings (OptionSaveController " + (OSC ? (o ? "has no Sound" : "has no instance") : "class not found") + ")"); return; }
          var was = Number(s.method("get_BGMVolume").invoke());
          var v = Math.max(0, Math.min(100, Math.round((was + d) / 10) * 10)), c = null, saved = false;
          try {
            // 11-28 (Android: OptionSettingSound.Clone is stripped - "couldn't find non-static method Clone"): a copy from
            // Clone where the build has it, else a fresh default one with the current values copied in (CopyFrom), else the
            // current settings object itself
            var cl = s.tryMethod("Clone", 0);
            if (cl) c = cl.invoke();
            else {
              var dflt = s.class.tryMethod("CreateDefaultOptionSettingSound", 0), cf = null;
              if (dflt) { c = dflt.invoke(); cf = c.tryMethod("CopyFrom", 1); }
              if (c && cf) cf.invoke(s);
              else { c = s; }
              if (!volCopyLogged) { volCopyLogged = true; wlog("volume: no Clone in this build - " + (c === s ? "changing the current settings" : "default settings + CopyFrom")); }
            }
            var sb = c.method("SetBgmVolume"); sb.invoke(volArg(sb, v));
            if (v > 0) c.method("SetBgmMute").invoke(false);
          } catch (e) { wlog("! volume: set " + was + " -> " + v + ": " + e); return; }
          try { o.method("Save", 2).invoke(c, true); saved = true; } catch (e) { wlog("! volume: save: " + e); }
          var am = null, applied = false;
          try {
            am = instOf(AM);
            if (am) { am.method("SetUserVolumeSettings").invoke(!!c.method("get_BGMMute").invoke(), v / 100, !!c.method("get_SEVoiceMute").invoke(), Number(c.method("get_SEVoiceVolume").invoke()) / 100); applied = true; }
          } catch (e) { wlog("! volume: apply (AudioManager): " + e); }
          var now = null; try { var s2 = soundNow(); now = s2 ? Number(s2.method("get_BGMVolume").invoke()) : null; } catch (e) {}
          wlog("BGM volume " + was + " -> " + v + (saved ? "" : " (not saved)") + (applied ? "" : am ? " (not applied)" : " (saved; applied on the next restart: no AudioManager)") + (now === v ? "" : " (reads back " + now + ")"));
        };
        var tick = function () {
          if (!src) return;
          var pickNow = choice(), atom = null;
          // Random picked while the home song plays (or picked again): a new roll now
          if (pickNow === "random" && (live !== "random" || !randCue) && homeNow) { roll(); wlog("random -> " + randCue); try { showSet("random"); } catch (e) {} }
          var want = pickNow === "random" ? randCue : pickNow;
          try { atom = src.field("_criAtomSource").value; } catch (e) {}
          // 11-28 controls: a pause holds only on Home's song (another screen's music is never left paused), and the
          // play-through timer (Loop all) counts from the moment a track starts, less the time it was paused
          if (paused && (!homeNow || want === "mute")) setPause(false, "left the home song");
          if (playing !== lastPlaying) { lastPlaying = playing; startedAt = Date.now(); pausedMs = 0; trackLen = homeNow ? lenOf(playing) : -1; }
          if (loopAll && homeNow && want && want !== "mute" && !paused && live === pickNow) {
            var dur = trackLen > 0 ? trackLen : playSecs * 1000;
            if (Date.now() - startedAt - pausedMs >= dur) { wlog("loop all: " + playing + " done after " + Math.round(dur / 1000) + "s"); startedAt = Date.now(); advance(); return; }
          }
          if (atom && !atom.isNull()) {
            if (homeNow && want === "mute") {
              var v = Number(atom.method("get_volume").invoke());
              if (heldVol === null) { heldVol = v > 0 ? v : 1; wlog("silence (volume " + v + " -> 0)"); }
              if (v !== 0) atom.method("set_volume").invoke(0);
            } else if (heldVol !== null) { atom.method("set_volume").invoke(heldVol); wlog("volume back to " + heldVol); heldVol = null; }
          }
          if (!homeNow || want === "mute") { live = pickNow; return; }
          var target = want || HOME;
          if (live === pickNow || playing === target) { live = pickNow; return; }
          live = pickNow;
          if (!PLAY7) { wlog("no Play(layer, cueSheetName, cueName, ...): the new pick plays next time"); return; }
          var layer = 0; try { layer = src.method("get_CurrentBgmLayer").invoke(); } catch (e) {}
          wlog("pick changed while the home song plays: " + playing + " -> " + target);
          ours = true;
          try { PLAY7.bind(src).invoke(layer, mstr(target), mstr(target), 2, 0.5, 0.5, NULL); } finally { ours = false; }   // 2 = cross-fade
        };
        setInterval(function () { if (src) I.perform(function () { try { tick(); } catch (e) { wlog("! tick: " + e); } }, "main"); }, 250);

        // ================= the box =================
        // Home has no dropdown of its own. The screens' prefabs are built into the app and loaded from Addressables by
        // "Screen/{1}/pfb_out_game_screen_{0}" (windows "Modal/OutGame/pfb_out_game_modal_{0}"), so at Home the Story
        // screen's prefab is loaded (WaitForCompletion) and its chapter dropdown copied into a hidden holder that
        // survives screen changes (DontDestroyOnLoad). Backup: the first dropdown the game sets up is copied the same way.
        // The copy's list cells are removed (built for that screen, not owned by the copy's scroller: they showed
        // Story's "Chapter 8-13" over our list - 11-18). The box is made from the copy on every Home opening.
        var GOK = core.class("UnityEngine.GameObject"), TRK = core.class("UnityEngine.Transform");
        var CVK = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.Canvas");
        var CGK = I.domain.assembly("UnityEngine.UIModule").image.class("UnityEngine.CanvasGroup");
        var TMPK = I.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TextMeshProUGUI");
        var UIK = I.domain.assembly("UnityEngine.UI").image, RTK = core.class("UnityEngine.RectTransform");
        var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
        var DI = UOBJ.methods.filter(function (m) { return m.name === "DestroyImmediate" && m.parameterCount === 1; })[0];
        var kidsOf = function (go, k) { return go.method("GetComponentsInChildren").overload("System.Type", "System.Boolean").invoke(k.type.object, true); };
        var nameOf = function (o) { return o.method("get_name").invoke().content || ""; };
        var tpl = null, holder = null, parking = false, box = null, models = [], setLabel = null, selLabel = null;
        var park = function (src) {
          if (tpl && alive(tpl)) return;
          if (!holder || !alive(holder)) {
            holder = GOK.alloc(); holder.method(".ctor", 1).invoke(I.string("ffec-music-box-template"));
            UOBJ.method("DontDestroyOnLoad").invoke(holder); holder.method("SetActive").invoke(false); alive(holder);
          }
          parking = true;
          try {
            var go = INST.invoke(src.method("get_gameObject").invoke(), holder.method("get_transform").invoke());
            var trs = kidsOf(go, TRK), dead = [];
            for (var i = 0; i < trs.length; i++) { var t = trs.get(i); if (/^pfb_out_game_dropdown_option_cell/.test(nameOf(t))) dead.push(t.method("get_gameObject").invoke()); }
            dead.forEach(function (g) { DI.invoke(g); });
            tpl = go.method("GetComponent", 1).inflate(DP).invoke(); alive(tpl);
            wlog("template kept: a copy of " + nameOf(src.method("get_gameObject").invoke()) + " (" + dead.length + " list cells removed)");
          } finally { parking = false; }
        };
        Interceptor.attach(DP.method("Setup", 1).virtualAddress, { onEnter: function (a) {
          if (parking || (tpl && alive(tpl)) || (box && a[0].equals(box.handle))) return;
          var src = new I.Object(a[0]);
          later(0, function () { if (alive(src)) park(src); }, "template");
        } });
        var v2set = function (rt, getter, setter, x, y) { var v = rt.method(getter).invoke(); v.field("x").value = x; v.field("y").value = y; rt.method(setter).invoke(v); };
        var setOf = function (cue) { var m = /^bgm_([a-z0-9]+)_/.exec(cue || ""); if (!m) return ""; var s = SETS.filter(function (x) { return x[0] === m[1]; })[0]; return s ? s[1] : ""; };
        // the closed box (11-24, tester's layout): the small label shows the track's code ("FF7 001", or Game default / Silence /
        // Random), the big one (Story's chapter name) its title, or its set when it has none; the open list keeps the titles
        var codeOf = function (cue) { var m = /^bgm_([a-z0-9]+)_(\w+)$/.exec(cue || ""); if (m) return m[1].toUpperCase() + " " + m[2]; var e = ENTRIES.filter(function (x) { return x.cue === cue; })[0]; return e ? e.label : ""; };
        var titleOf = function (cue) { return TITLES[(cue || "").replace(/^bgm_/, "")] || setOf(cue); };
        var showSet = function (cue) {
          var t = cue === "random" ? randCue : cue;
          var title = titleOf(t), code = codeOf(t);   // a track: code + title ("FF7 012" + name); Game default / Silence: label only
          // 11-28 (Nyx's layout): the code on the left, the title in its own column (TMP <pos>), no "Music:" prefix
          var txt = title ? code + "<pos=30%>" + title : code;
          // 11-28 (Nyx: long titles ran off the box): the title is its own label in a clipped strip right after the code;
          // too long for it, it scrolls sideways (see "the title strip" below). The old one-label layout if the strip fails.
          var strip = false; try { strip = mqBuild(); } catch (e) { mq.failed = true; wlog("! title strip: " + (e.stack || e)); }
          if (setLabel && alive(setLabel)) try { setLabel.method("set_text").invoke(I.string(strip ? code : txt)); } catch (e) {}
          if (strip) try { mqSet(title || ""); } catch (e) { wlog("! title strip text: " + e); }
          hideSel();
        };
        // 11-28: the box's own small label is switched off, not just blanked - the box rewrites it on every select (Nyx:
        // "Hide Music Menu", then re-shown, left that text drawn over the code)
        var hideSel = function () {
          if (!selLabel || !alive(selLabel)) return;
          try { selLabel.method("set_text").invoke(I.string("")); if (selLabel.method("get_enabled").invoke()) selLabel.method("set_enabled").invoke(false); } catch (e) {}
        };
        // the small label: the box's own text that shows the picked entry (found by its text after the first select)
        var findSel = function (want) {
          if (selLabel && alive(selLabel)) return;
          try { var ts = kidsOf(box.method("get_gameObject").invoke(), TMPK); for (var t = 0; t < ts.length; t++) { var x = ts.get(t);
            if (setLabel && x.handle.equals(setLabel.handle)) continue;
            if ((x.method("get_text").invoke().content || "") === want) { selLabel = x; wlog("code label: " + nameOf(x.method("get_gameObject").invoke())); return; } }
          } catch (e) { wlog("! code label: " + e); }
          // fallback: the box's own TMP named "Label" (11-28: by text alone it was missed once and stayed drawn over the code)
          try { var ts2 = kidsOf(box.method("get_gameObject").invoke(), TMPK); for (var t2 = 0; t2 < ts2.length; t2++) { var y = ts2.get(t2);
            if (setLabel && y.handle.equals(setLabel.handle)) continue;
            if (nameOf(y.method("get_gameObject").invoke()) === "Label") { selLabel = y; wlog("code label (by name): Label"); return; } }
          } catch (e) {}
          wlog("! code label: no text \"" + want + "\" in the box");
        };
        // long titles: the big label shrinks to fit on one line
        var fitBig = function () {
          if (!setLabel || !alive(setLabel)) return;
          try { var f = setLabel.method("get_fontSize").invoke(); setLabel.method("set_fontSizeMax").invoke(f); setLabel.method("set_fontSizeMin").invoke(f * 0.45); setLabel.method("set_enableAutoSizing").invoke(true); } catch (e) { wlog("! fit: " + e); }
          try { setLabel.method("set_enableWordWrapping").invoke(false); } catch (e) {}
          // left-align the label: the prefab (Story chapter name) is right-aligned, which pushed the "Music:" line to the
          // right edge once the code label was cleared. 513 = TMP TextAlignmentOptions.MidlineLeft (middle row, left).
          try { setLabel.method("set_alignment").invoke(513); } catch (e) { wlog("! align: " + e); }
          // 11-28: left alignment alone did nothing for Nyx - the label's own rect hugs its text and is pinned to the
          // right. So the rect is stretched across the box (left edge to just before the arrow) and any fitter that
          // resizes it to the text is switched off; the text then starts at the box's left edge.
          try {
            var lgo = setLabel.method("get_gameObject").invoke();
            var cs = lgo.method("GetComponents", 1).overload("System.Type").invoke(UIK.class("UnityEngine.UI.ContentSizeFitter").type.object);
            for (var c = 0; c < cs.length; c++) cs.get(c).method("set_enabled").invoke(false);
            var lrt = setLabel.method("get_transform").invoke(), bw = Number(box.method("get_transform").invoke().method("get_sizeDelta").invoke().field("x").value) || 600;
            var amin = lrt.method("get_anchorMin").invoke(), amax = lrt.method("get_anchorMax").invoke();
            v2set(lrt, "get_anchorMin", "set_anchorMin", 0, amin.field("y").value);
            v2set(lrt, "get_anchorMax", "set_anchorMax", 1, amax.field("y").value);
            v2set(lrt, "get_pivot", "set_pivot", 0, lrt.method("get_pivot").invoke().field("y").value);
            var omin = lrt.method("get_offsetMin").invoke(), omax = lrt.method("get_offsetMax").invoke();
            v2set(lrt, "get_offsetMin", "set_offsetMin", bw * 0.04, omin.field("y").value);
            v2set(lrt, "get_offsetMax", "set_offsetMax", -bw * 0.12, omax.field("y").value);
            wlog("label stretched across the box (box width " + bw.toFixed(0) + ", " + cs.length + " fitter(s) off)");
          } catch (e) { wlog("! label stretch: " + e); }
        };
        // ---- the title strip (11-28, Nyx): the closed box's code stays in the big label, the title gets its own label in a
        // strip that starts just past the widest code ("FF7 000"); the strip clips (RectMask2D). A title wider than the strip
        // scrolls left in a loop (title, gap, title again: seamless), holding 1.5 s at the start of each round.
        var mq = { t: null, trt: null, crt: null, loop: 0, started: 0, failed: false };
        var MQ_SPEED = 45, MQ_HOLD = 1500, MQ_GAP = "\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0";
        var mqPos = null;
        var mqBuild = function () {
          if (mq.t && alive(mq.t)) return true;
          if (mq.failed || !setLabel || !alive(setLabel)) return false;
          var lgo = setLabel.method("get_gameObject").invoke(), layer = lgo.method("get_layer").invoke(), lrt = setLabel.method("get_transform").invoke();
          var fs = Number(setLabel.method("get_fontSize").invoke());
          try { var fmax = Number(setLabel.method("get_fontSizeMax").invoke()); if (fmax > fs) fs = fmax; setLabel.method("set_enableAutoSizing").invoke(false); setLabel.method("set_fontSize").invoke(fs); } catch (e) {}
          var pref = function (t, s) { return Number(t.method("GetPreferredValues", 1).invoke(I.string(s)).field("x").value); };
          var cw = 0; SETS.forEach(function (s) { try { cw = Math.max(cw, pref(setLabel, s[0].toUpperCase() + " 000")); } catch (e) {} });
          if (!(cw > 0)) cw = fs * 4;
          var clip = mkGo("ffec-title-clip", lrt, layer), crt = clip.method("get_transform").invoke();
          clip.method("AddComponent").overload("System.Type").invoke(UIK.class("UnityEngine.UI.RectMask2D").type.object);
          place(crt, 0, 0, 1, 1, 0); v2set(crt, "get_offsetMin", "set_offsetMin", cw + fs * 0.8, 0);
          var tg = mkGo("ffec-title", crt, layer), trt = tg.method("get_transform").invoke();
          v2set(trt, "get_anchorMin", "set_anchorMin", 0, 0); v2set(trt, "get_anchorMax", "set_anchorMax", 0, 1); v2set(trt, "get_pivot", "set_pivot", 0, 0.5);
          v2set(trt, "get_offsetMin", "set_offsetMin", 0, 0); v2set(trt, "get_offsetMax", "set_offsetMax", 10, 0);
          var t = tg.method("AddComponent").overload("System.Type").invoke(TMPK.type.object);
          try { t.method("set_font").invoke(setLabel.method("get_font").invoke()); } catch (e) {}
          try { t.method("set_fontSharedMaterial").invoke(setLabel.method("get_fontSharedMaterial").invoke()); } catch (e) {}
          t.method("set_fontSize").invoke(fs); t.method("set_alignment").invoke(513); t.method("set_raycastTarget").invoke(false);   // 513 = MidlineLeft
          try { t.method("set_enableWordWrapping").invoke(false); } catch (e) {}
          try { t.method("set_color").invoke(setLabel.method("get_color").invoke()); } catch (e) {}
          if (!mqPos) mqPos = new NativeFunction(RTK.method("set_anchoredPosition", 1).virtualAddress, "void", ["pointer", ["float", "float"], "pointer"]);
          mq.t = t; mq.trt = trt; mq.crt = crt; mq.pref = function (s) { return pref(t, s); };
          wlog("title strip: starts " + (cw + fs * 0.8).toFixed(0) + " px in (codes up to " + cw.toFixed(0) + " px, font " + fs.toFixed(1) + ")");
          return true;
        };
        var mqSet = function (title) {
          var t = mq.t, w = title ? mq.pref(title) : 0, room = Number(mq.crt.method("get_rect").invoke().field("m_Width").value);
          var shown = title, tw = w; mq.loop = 0;
          if (w > room - 2) { shown = title + MQ_GAP + title; tw = mq.pref(shown); mq.loop = tw - w; }
          t.method("set_text").invoke(I.string(shown));
          v2set(mq.trt, "get_sizeDelta", "set_sizeDelta", tw + 4, mq.trt.method("get_sizeDelta").invoke().field("y").value);
          mqPos(mq.trt.handle, [0, 0], NULL); mq.started = Date.now();
          if (mq.loop) wlog("title scrolls: " + w.toFixed(0) + " px in a " + room.toFixed(0) + " px strip");
        };
        setInterval(function () {
          if (!mq.loop || !mq.t) return;
          I.perform(function () {
            try {
              if (!alive(mq.t)) { mq.t = null; mq.loop = 0; return; }
              var cyc = MQ_HOLD + mq.loop / MQ_SPEED * 1000, p = (Date.now() - mq.started) % cyc;
              mqPos(mq.trt.handle, [p < MQ_HOLD ? 0 : -(p - MQ_HOLD) / 1000 * MQ_SPEED, 0], NULL);
            } catch (e) {}
          }, "main");
        }, 40);
        var fill = function () {
          var LIST = I.corlib.class("System.Collections.Generic.List`1").inflate(DOM);
          var list = LIST.alloc(); list.method(".ctor", 0).invoke();
          var cur = choice(), sel = 0; models = [];
          ENTRIES.forEach(function (e, i) {
            var m = DOM.alloc(); m.method(".ctor", 0).invoke();
            m.method("set_Label").invoke(I.string(e.label)); m.method("set_Index").invoke(i);
            if (e.cue === null) m.field("<IsDisabled>k__BackingField").value = true;
            if (e.cue === cur) sel = i;
            list.method("Add").invoke(m); models.push(m);
          });
          models[sel].method("set_IsSelected").invoke(true);
          box.method("Setup").invoke(list);
          try { box.method("ChangeSelected").invoke(models[sel]); } catch (e) { wlog("! select: " + e); }
          findSel(ENTRIES[sel].label); showSet(ENTRIES[sel].cue);
        };
        // the template from the Story screen's prefab, loaded from Addressables at Home (11-18: no Story visit needed)
        var loadTemplate = function () {
          // the Story screen's prefab from Addressables ("Screen/{1}/pfb_out_game_screen_{0}" with ScreenSetting("story_select",
          // "Story")), loaded synchronously (WaitForCompletion): no Story visit needed
          if (!tpl || !alive(tpl)) ADDR_KEYS.forEach(function (key) {
            if (tpl && alive(tpl)) return;
            try {
              var h = addrLoad.invoke(I.string(key));
              var go = h.method("WaitForCompletion").invoke();
              if (!go || go.isNull()) { wlog("Addressables: " + key + " - nothing"); return; }
              var ds = kidsOf(go, DP); wlog("Addressables: " + key + " - " + nameOf(go) + ", " + ds.length + " dropdown(s)");
              if (ds.length) park(ds.get(0));
            } catch (e) { wlog("Addressables: " + key + " - " + String(e).slice(0, 200)); }
          });
        };
        var showBox = function (show) {
          if (!box || !alive(box)) return;
          if (!show) try { box.method("CloseOptionImmediate").invoke(); } catch (e) {}
          box.method("get_gameObject").invoke().method("SetActive").invoke(!!show && on);
        };
        var addBox = function (home) {
          if (box && alive(box)) return;
          box = null; setLabel = null; selLabel = null;
          if (!on) return;
          if (!tpl || !alive(tpl)) loadTemplate();
          if (!tpl || !alive(tpl)) { wlog("no dropdown to copy (Addressables load failed): the box comes after a screen with one (e.g. Story)"); return; }
          // Home's visible UI is drawn by its ScreenCanvas; a child of the screen object itself isn't drawn (11-18)
          var ht = home.method("get_transform").invoke(), parent = ht;
          for (var c = 0, n = ht.method("get_childCount").invoke(); c < n; c++) { var k = ht.method("GetChild", 1).invoke(c); if (nameOf(k) === "ScreenCanvas") parent = k; }
          var go = INST.invoke(tpl.method("get_gameObject").invoke(), parent);
          go.method("set_name").invoke(I.string("ffec-music-box"));
          go.method("SetActive").invoke(true);
          box = go.method("GetComponent", 1).inflate(DP).invoke(); alive(box);
          box.handle.add(DP.field("_displayType").offset).writeS32(1);   // DropdownOption.DisplayType.Up
          var rt = go.method("get_transform").invoke();
          v2set(rt, "get_anchorMin", "set_anchorMin", 1, 0); v2set(rt, "get_anchorMax", "set_anchorMax", 1, 0); v2set(rt, "get_pivot", "set_pivot", 1, 0);
          // the bottom-right corner (11-19, tester's pick; the new-account guide-mission bar is raised above it instead, below)
          v2set(rt, "get_anchoredPosition", "set_anchoredPosition", -26, 8);   // 11-28: was 23.5 (tester: lower)
          try { var ls = rt.method("get_localScale").invoke(); ls.field("x").value = 1; ls.field("y").value = 1; ls.field("z").value = 1; rt.method("set_localScale").invoke(ls); } catch (e) {}
          rt.method("SetAsLastSibling").invoke();
          // as tested 11-18: the copied fade groups fully visible, the list's own canvas drawn over Home
          try { var cgs = kidsOf(go, CGK); for (var g = 0; g < cgs.length; g++) cgs.get(g).method("set_alpha").invoke(1); } catch (e) { wlog("! fade groups: " + e); }
          try { var cvs = kidsOf(go, CVK); for (var v = 0; v < cvs.length; v++) { cvs.get(v).method("set_overrideSorting").invoke(true); cvs.get(v).method("set_sortingOrder").invoke(50 + v); } } catch (e) { wlog("! canvases: " + e); }
          // the second label (Story's chapter name) shows the set of the track playing
          try { var ts = kidsOf(go, TMPK); for (var t = 0; t < ts.length; t++) if (nameOf(ts.get(t).method("get_gameObject").invoke()) === "ChapterNameLabel") { setLabel = ts.get(t); break; } } catch (e) {}
          fitBig();
          fill();
          try { addControls(go); } catch (e) { wlog("! controls: " + (e.stack || e)); }
          wlog("box on Home (bottom right, opens upward; " + ENTRIES.length + " entries)");
        };
        // ---- the controls row (11-28; above the box, Nyx's pick): prev  play/pause  next  shuffle  loop  vol-  BGM nn  vol+
        // Plain uGUI built here (Image + Button + a TextMeshPro label, the box's own font), a child of the box so it
        // shows, hides and goes with it. The box's list opens upward over it (its canvases sort above).
        var ctl = null, ctlKeep = [], ctlLast = "";
        var UAK = core.class("UnityEngine.Events.UnityAction");
        var mkGo = function (name, parent, layer) {
          var g = GOK.alloc(); g.method(".ctor", 1).invoke(I.string(name));
          g.method("AddComponent").overload("System.Type").invoke(RTK.type.object);
          g.method("set_layer").invoke(layer);
          g.method("get_transform").invoke().method("SetParent").overload("UnityEngine.Transform", "System.Boolean").invoke(parent, false);
          return g;
        };
        var place = function (rt, x0, y0, x1, y1, inset) {
          v2set(rt, "get_anchorMin", "set_anchorMin", x0, y0); v2set(rt, "get_anchorMax", "set_anchorMax", x1, y1);
          v2set(rt, "get_offsetMin", "set_offsetMin", inset, inset); v2set(rt, "get_offsetMax", "set_offsetMax", -inset, -inset);
        };
        var colorOf = function (g, r, gg, b, a) { var c = g.method("get_color").invoke(); c.field("r").value = r; c.field("g").value = gg; c.field("b").value = b; c.field("a").value = a; g.method("set_color").invoke(c); };
        // icon textures, made once (hideFlags 32 = DontUnloadUnusedAsset: kept across Home's scene loads)
        var TEX = {}, T2D = core.class("UnityEngine.Texture2D"), LOADIMG = null;
        var texOf = function (n) {
          if (TEX[n] && alive(TEX[n])) return TEX[n];
          if (!ICONS[n]) return null;
          try {
            if (!LOADIMG) LOADIMG = I.domain.assembly("UnityEngine.ImageConversionModule").image.class("UnityEngine.ImageConversion").method("LoadImage", 2);
            var tex = T2D.alloc(); tex.method(".ctor", 2).invoke(2, 2);
            var arr = I.array(I.corlib.class("System.Byte"), unb64(ICONS[n]));
            if (!LOADIMG.invoke(tex, arr)) { wlog("! icon " + n + ": LoadImage failed"); return null; }
            try { tex.method("set_hideFlags").invoke(32); } catch (e) {}
            try { tex.method("set_wrapMode").invoke(1); } catch (e) {}   // 1 = Clamp
            try { tex.ref(true); } catch (e) {}
            TEX[n] = tex; alive(tex);
            return tex;
          } catch (e) { wlog("! icon " + n + ": " + e); return null; }
        };
        var addControls = function (boxGo) {
          var IMG = UIK.class("UnityEngine.UI.Image"), BTN = UIK.class("UnityEngine.UI.Button"), RAW = UIK.class("UnityEngine.UI.RawImage");
          var layer = boxGo.method("get_layer").invoke(), brt = boxGo.method("get_transform").invoke();
          var bh = Number(brt.method("get_sizeDelta").invoke().field("y").value) || 80, h = Math.max(28, bh * 0.5);   // 11-28: was 0.8 - too big, ran into Notices
          var font = null; try { font = setLabel && setLabel.method("get_font").invoke(); } catch (e) {}
          var row = mkGo("ffec-music-controls", brt, layer), rrt = row.method("get_transform").invoke();
          v2set(rrt, "get_anchorMin", "set_anchorMin", 0, 1); v2set(rrt, "get_anchorMax", "set_anchorMax", 1, 1); v2set(rrt, "get_pivot", "set_pivot", 0.5, 0);
          v2set(rrt, "get_sizeDelta", "set_sizeDelta", 0, h); v2set(rrt, "get_anchoredPosition", "set_anchoredPosition", 0, 4);
          // 11-28 (tester): one plain background for the whole row (no edge); the buttons are clear
          var rim = row.method("AddComponent").overload("System.Type").invoke(IMG.type.object); colorOf(rim, 0.04, 0.07, 0.12, 0.88);
          // [key, width share, action] - "vol" is a readout, not a button
          var KEYS = [["prev", 1, function () { step(-1); }], ["play", 1, function () { setPause(!paused, "button"); }], ["next", 1, function () { step(1); }],
                      ["shuf", 1, shuffle], ["loop", 1.3, function () { saveKey("homemusicloop", loopAll ? "one" : "all"); startedAt = Date.now(); pausedMs = 0; wlog("loop -> " + (loopAll ? "all" : "one")); }],
                      ["vdn", 0.8, function () { setVol(-10); }], ["vol", 1.6, null], ["vup", 0.8, function () { setVol(10); }]];
          var total = KEYS.reduce(function (s, k) { return s + k[1]; }, 0), x = 0, texts = {}, raws = {};
          ctlKeep = [];
          KEYS.forEach(function (k) {
            var b = mkGo("ffec-music-" + k[0], rrt, layer), brt2 = b.method("get_transform").invoke();
            place(brt2, x / total, 0, (x + k[1]) / total, 1, 0); x += k[1];
            if (k[2]) {
              var im = b.method("AddComponent").overload("System.Type").invoke(IMG.type.object); colorOf(im, 1, 1, 1, 0);   // clear, still clickable
              var bt = b.method("AddComponent").overload("System.Type").invoke(BTN.type.object); bt.method("set_targetGraphic").invoke(im);
              var fn = k[2], key = k[0];
              var d = I.delegate(UAK, function () { try { fn(); refresh(true); } catch (e) { wlog("! button " + key + ": " + e); } });
              ctlKeep.push(d);
              bt.method("get_onClick").invoke().method("AddListener").invoke(d);
            }
            var tg = mkGo("label", brt2, layer); place(tg.method("get_transform").invoke(), 0, 0, 1, 1, 0);
            var t = tg.method("AddComponent").overload("System.Type").invoke(TMPK.type.object);
            if (font && !font.isNull()) t.method("set_font").invoke(font);
            t.method("set_fontSize").invoke(h * 0.55); t.method("set_alignment").invoke(514);   // 514 = TMP Center
            t.method("set_raycastTarget").invoke(false);
            try { t.method("set_enableWordWrapping").invoke(false); } catch (e) {}
            texts[k[0]] = t;
            // the icon: a square RawImage in the middle of the button (the text above stays as the fallback)
            if (k[2]) try {
              var ig = mkGo("icon", brt2, layer), irt = ig.method("get_transform").invoke();
              v2set(irt, "get_anchorMin", "set_anchorMin", 0.5, 0.5); v2set(irt, "get_anchorMax", "set_anchorMax", 0.5, 0.5);
              v2set(irt, "get_sizeDelta", "set_sizeDelta", h * 1.05, h * 1.05);   // 11-28: was 0.62, too small (the PNGs carry their own margin)
              v2set(irt, "get_anchoredPosition", "set_anchoredPosition", 0, 0);
              var ri = ig.method("AddComponent").overload("System.Type").invoke(RAW.type.object);
              ri.method("set_raycastTarget").invoke(false);
              raws[k[0]] = ri;
            } catch (e) { wlog("! icon slot " + k[0] + ": " + e); }
          });
          ctl = { row: row, t: texts, r: raws, tex: {} }; alive(row); ctlLast = "";
          refresh(true);
          wlog("controls row above the box (" + KEYS.length + " parts, height " + h.toFixed(0) + ")");
        };
        // the buttons' labels follow the state (pause, loop mode, volume); ASCII-safe glyphs - the game font is CJK
        var refresh = function (force) {
          if (!ctl || !alive(ctl.row)) return;
          hideSel();
          var v = bgmVol();
          var s = { prev: "|<", play: paused ? ">" : "||", next: ">|", shuf: "RND", loop: loopAll ? "ALL" : "1",
                    vdn: "-", vol: v ? (v.mute ? "BGM off" : "BGM " + v.vol) : "BGM ?", vup: "+" };
          // [icon, tint]: white; shuffle lit (blue) when on, dim when off; loop always lit, its icon one / all
          var ON = [0.45, 0.8, 1, 1], W = [1, 1, 1, 0.95], DIM = [1, 1, 1, 0.4];
          var ic = { prev: ["prev", W], play: [paused ? "play" : "pause", W], next: ["next", W], shuf: ["shuffle", shuffleOn ? ON : DIM],
                     loop: [loopAll ? "repeat" : "repeat1", ON], vdn: ["voldown", W], vup: ["volup", W] };
          var sig = JSON.stringify([s, ic]); if (!force && sig === ctlLast) return; ctlLast = sig;
          Object.keys(s).forEach(function (k) {
            var r = ctl.r[k], txt = s[k];
            if (r && ic[k]) try {
              var tex = texOf(ic[k][0]);
              if (tex) {
                if (ctl.tex[k] !== ic[k][0]) { r.method("set_texture").invoke(tex); ctl.tex[k] = ic[k][0]; }
                var c = ic[k][1]; colorOf(r, c[0], c[1], c[2], c[3]); txt = "";
              }
            } catch (e) { wlog("! icon " + k + ": " + e); }
            try { ctl.t[k].method("set_text").invoke(I.string(txt)); } catch (e) {}
          });
        };
        setInterval(function () { if (ctl) I.perform(function () { try { refresh(false); } catch (e) {} }, "main"); }, 500);
        // Shown only while Home is on its own Top page. Story, the battle menus, Growth etc. are pages of the same Home
        // screen (HomeContentState: Top = 1), not other screens, so Home's open / close calls don't follow them; and a
        // return from a deeper screen (Growth > Characters) may skip OnOpenComplete (11-18). So: checked 4 times a second
        // - Home alive, on screen and on Top -> the box shown (made if missing); otherwise hidden, its list closed.
        var homeP = null, lastTry = 0, visErrs = 0;
        var keepHome = function (a) { homeP = new I.Object(a[0]); alive(homeP); };
        Interceptor.attach(HOMEP.method("ScreenWillOpen").virtualAddress, { onEnter: keepHome });
        Interceptor.attach(HOMEP.method("OnOpenComplete").virtualAddress, { onEnter: keepHome });
        // 11-19 (tester: the box in the corner covered the new-account guide-mission bar's claim button; the box should
        // stay in the corner): the bar (GuideMissionPopupManager) is raised by "homemusicbarlift" (default 85) when it's
        // set up, while the box is on. Once per bar: its GameObject's name is marked.
        try {
          var GMM = img.tryClass("Command.OutGame.GuideMission.GuideMissionPopupManager");
          if (GMM) Interceptor.attach(GMM.method("Setup", 0).virtualAddress, { onEnter: function (a) { this.me = a[0]; }, onLeave: function () {
            try {
              read(); if (!on) return;
              var o = new I.Object(this.me), go = o.method("get_gameObject").invoke(), nm = go.method("get_name").invoke().content || "";
              if (/ \[ffec\]$/.test(nm)) return;
              var lift = 85; try { var jl = JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).homemusicbarlift; if (typeof jl === "number" && jl >= 0 && jl < 400) lift = jl; } catch (e) {}
              var rt = o.method("get_transform").invoke(), ap = rt.method("get_anchoredPosition").invoke(), y0 = ap.field("y").value;
              ap.field("y").value = y0 + lift; rt.method("set_anchoredPosition").invoke(ap);
              go.method("set_name").invoke(I.string(nm + " [ffec]"));
              wlog("guide-mission bar raised " + lift + " above the box (y " + y0.toFixed(1) + " -> " + (y0 + lift).toFixed(1) + ")");
            } catch (e) { wlog("! guide-mission bar: " + e); }
          } });
          else wlog("no GuideMissionPopupManager - guide-mission bar left as is");
        } catch (e) { wlog("! guide-mission bar hook: " + e); }
        var lastSeen = "";
        var onTop = function () {
          var st = null, act = null, why = "";
          if (!on) why = "off"; else if (!homeP) why = "no Home seen"; else if (!alive(homeP)) why = "Home gone";
          else try {
            // the bridge returns the enum boxed (an object): its number is the enum's value__ field
            var sv = homeP.method("get_CurrentContentState").invoke();
            st = typeof sv === "object" && sv !== null ? Number(sv.field("value__").value) : Number(sv);
            act = !!homeP.method("get_gameObject").invoke().method("get_activeInHierarchy").invoke();
            why = "Home page " + st + (st === 1 ? " (Top)" : "") + (act ? "" : ", not on screen");
          } catch (e) { why = "! " + e; }
          if (why !== lastSeen) { lastSeen = why; wlog("visibility: " + why); }
          return st !== null && Number(st) === 1 && !!act;
        };
        setInterval(function () { I.perform(function () {
          try {
            var top = onTop();
            if (top && (!box || !alive(box))) { if (Date.now() - lastTry > 5000) { lastTry = Date.now(); addBox(homeP); } return; }
            if (box && alive(box) && !!box.method("get_gameObject").invoke().method("get_activeSelf").invoke() !== top) showBox(top);
          } catch (e) { if (visErrs++ < 5) wlog("! visibility: " + e); }
        }, "main"); }, 250);
        // a pick in our box
        Interceptor.attach(DP.method("<SetupEvent>b__44_3").virtualAddress, { onEnter: function (a) {
          if (!box || !a[0].equals(box.handle)) return;
          try {
            var i = new I.Object(a[1]).method("get_Index").invoke(), e = ENTRIES[i];
            if (!e || e.cue === null) return;
            if (e.cue === "hide") { setOn(false); try { showBox(false); } catch (hx) {} wlog("box hidden via menu, song keeps playing (re-show in Reunion Mods > Menu Behaviour > Music Box on Home)");
              later(0, function () { var c = choice(); selectIn(c); showSet(c); }, "unselect hide"); return; }   // the box keeps the song, not "Hide"
            setPause(false, "new pick"); save(e.cue); live = null; startedAt = Date.now(); pausedMs = 0; showSet(e.cue);
            later(0, function () { showSet(e.cue); }, "labels");   // after the box writes the picked title into its label
            wlog("picked " + (e.name || e.label));
          } catch (err) { wlog("! pick: " + err); }
        } });
        // Addressables: the screens' prefabs are built into the app (not in the download catalog, not in Resources)
        var ADDR_KEYS = ["Screen/Story/pfb_out_game_screen_story_select"], addrLoad = null;
        try {
          var ADDR = I.domain.assembly("Unity.Addressables").image.class("UnityEngine.AddressableAssets.Addressables");
          var la = ADDR.methods.filter(function (m) { return m.name === "LoadAssetAsync" && m.isGeneric && m.parameterCount === 1 && m.parameters[0].type.name === "System.Object"; })[0];
          addrLoad = la.inflate(core.class("UnityEngine.GameObject"));
        } catch (e) { wlog("! Addressables: " + e); }
        wlog("ready (on=" + on + ", " + hooked + " BGM player methods, " + (ENTRIES.length - 4 - SETS.length) + " tracks)");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  read();
  setTimeout(install, 22000);
})();
// <<< port:home_music.js
// >>> port:home_wisp.js
// ---- ffec-home-wisp (phone, built from the PC source by tools/android-home-wisp.py; owner 2026-11-28, untested first cut): a wisp that floats around the Home screen; tap it for a
// reward. The SERVER decides everything (ec_wisp.py, /ec/wisp on the game host): when one is up, whether it is rare,
// what it gives (sent to the gift box). This mod only draws it and reports the tap.
//  - Asked while Home is on its Top page (HomeTopScreenPresenter, CurrentContentState 1, as home-music does): GET
//    https://<game host>/ec/wisp with x-steam-id (this PC's Steam login, from steam_api64) through the game's own
//    UnityWebRequest; again after the "in" seconds the server answers (30 s .. 10 min).
//  - Up: a GameObject "ffec-wisp" in Home's ScreenCanvas: a soft halo (Image + Button) with a materia orb drawn by this
//    mod as its child (v2 11-28; a Home sprite only if drawing fails); it drifts on a figure-of-eight, the halo breathes. Rare = gold and
//    bigger, small = a random materia colour per spawn (v4 11-28: green/blue/red/purple/cyan; gold is only ever rare).
//    v5: very rarely a PAIR (2 small, 2 gold or one of each), each tapped and claimed on its own.
//  - Tap: UnityEngine.UI.Button.OnPointerClick with our Button as `this` -> GET /ec/wisp?claim=<id>; the wisp goes at
//    once, and the server's line ("1,200 Blue Crystal - sent to your gift box") shows for 5 s in a copy of a Home text.
// ON unless "homewisp": false in ffec-features.json. Only while the hosts file points at our server. Logged as [home-wisp].
(function () {
  if (globalThis.__ffecHomeWisp) return;
  globalThis.__ffecHomeWisp = true;
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/ffec-gadget.log";
  var HOST = "game-q74z3cyn.app.gl.ffviiec.com";
  var SPRITES = [/present/i, /gift/i, /moogle|mog/i, /chocobo/i, /crystal/i, /star/i, /badge/i];
  var nlog = 0;
  function wlog(s) { if (nlog++ > 300) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [home-wisp] " + s + "\n"); f.close(); } catch (e) {} }
  var on = true, readAt = 0;
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).homewisp !== false; } catch (e) { on = true; }
    return on;
  }
  var HOSTS = (function () { try { var k = Process.getModuleByName("kernel32.dll").path; return k.substring(0, k.lastIndexOf("\\")) + "\\drivers\\etc\\hosts"; } catch (e) { return "C:\\Windows\\System32\\drivers\\etc\\hosts"; } })();
  var oursVal = false, oursAt = 0;
  function ours() {
    var t = Date.now(); if (t - oursAt < 5000) return oursVal; oursAt = t;
    oursVal = true; try {} // phone: only ever plays on our servers
    catch (e) { oursVal = false; }
    return oursVal;
  }
  // this PC's Steam login (steam_api64.dll: SteamAPI_SteamUser_vNNN() -> SteamAPI_ISteamUser_GetSteamID)
  var steamId = null;
  function steam() {
    if (steamId) return steamId;
    try {
      var m = Process.getModuleByName("steam_api64.dll"), ex = m.enumerateExports();
      var su = ex.filter(function (e) { return /^SteamAPI_SteamUser_v\d+$/.test(e.name); })[0];
      var gid = ex.filter(function (e) { return e.name === "SteamAPI_ISteamUser_GetSteamID"; })[0];
      if (!su || !gid) { wlog("no SteamUser export"); return null; }
      var user = new NativeFunction(su.address, "pointer", [])();
      if (user.isNull()) return null;
      var id = new NativeFunction(gid.address, "uint64", ["pointer"])(user).toString();
      if (/^\d{15,20}$/.test(id) && id !== "0") { steamId = id; wlog("steam id …" + id.slice(-4)); }
    } catch (e) { wlog("! steam id: " + e); }
    return steamId;
  }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { wlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      try {
        var img = I.domain.assembly("Assembly-CSharp").image, core = I.domain.assembly("UnityEngine.CoreModule").image;
        var ui = I.domain.assembly("UnityEngine.UI").image;
        var HOMEP = img.class("Command.OutGame.Home.HomeTopScreenPresenter");
        var UOBJ = core.class("UnityEngine.Object"), GOK = core.class("UnityEngine.GameObject"), RTK = core.class("UnityEngine.RectTransform");
        var IMGK = ui.class("UnityEngine.UI.Image"), BTNK = ui.class("UnityEngine.UI.Button"), RAWK = ui.class("UnityEngine.UI.RawImage");
        var TMPK = I.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TextMeshProUGUI");
        var UWR = I.domain.assembly("UnityEngine.UnityWebRequestModule").image.class("UnityEngine.Networking.UnityWebRequest");
        var OPI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
        var DESTROY = UOBJ.methods.filter(function (m) { return m.name === "Destroy" && m.parameterCount === 1; })[0];
        var alive = function (o) {
          try {
            if (!o || o.handle.isNull()) return false;
            var k = o.handle.readPointer();
            if (!o.__k) o.__k = k; else if (!k.equals(o.__k)) return false;
            return !!OPI(o.handle, NULL);
          } catch (e) { return false; }
        };
        var nameOf = function (o) { return o.method("get_name").invoke().content || ""; };
        var kidsOf = function (go, k) { return go.method("GetComponentsInChildren").overload("System.Type", "System.Boolean").invoke(k.type.object, true); };
        var getC = function (go, k) { return go.method("GetComponent").overload("System.Type").invoke(k.type.object); };
        var addC = function (go, k) { return go.method("AddComponent").overload("System.Type").invoke(k.type.object); };
        var v2 = function (rt, getter, setter, x, y) { var v = rt.method(getter).invoke(); v.field("x").value = x; v.field("y").value = y; rt.method(setter).invoke(v); };
        var later = function (ms, fn, what) { setTimeout(function () { I.perform(function () { try { fn(); } catch (e) { wlog("! " + what + ": " + (e.stack || e)); } }, "main"); }, ms); };

        // ---- requests: the game's UnityWebRequest (its TLS already trusts our server), polled until done
        var GET = UWR.method("Get", 1);
        var ask = function (path, done) {
          // phone: no Steam id; the server goes by the account this address is playing
          var r = GET.invoke(I.string("https://" + HOST + path)), gc = null;
          try { gc = r.ref(true); } catch (e) {}
          r.method("SetRequestHeader").invoke(I.string("x-ffec-phone"), I.string("1"));
          r.method("SendWebRequest").invoke();
          var t0 = Date.now();
          var poll = function () {
            I.perform(function () {
              var out = null, fin = true;
              try {
                if (!r.method("get_isDone").invoke()) { if (Date.now() - t0 < 15000) { fin = false; setTimeout(poll, 200); return; } wlog(path + ": timed out"); }
                else {
                  var code = Number(r.method("get_responseCode").invoke()), body = "";
                  try { body = r.method("get_downloadHandler").invoke().method("get_text").invoke().content || ""; } catch (e) {}
                  try { out = JSON.parse(body); } catch (e) { wlog(path + ": HTTP " + code + " " + body.slice(0, 120)); }
                }
              } catch (e) { wlog("! " + path + ": " + e); }
              if (!fin) return;
              try { r.method("Dispose").invoke(); } catch (e) {}
              try { if (gc) gc.free(); } catch (e) {}
              try { done(out); } catch (e) { wlog("! " + path + " answer: " + e); }
            }, "main");
          };
          setTimeout(poll, 200);
        };

        // ---- Home on its Top page (as home-music)
        var homeP = null;
        var keepHome = function (a) { homeP = new I.Object(a[0]); alive(homeP); };
        Interceptor.attach(HOMEP.method("ScreenWillOpen").virtualAddress, { onEnter: keepHome });
        Interceptor.attach(HOMEP.method("OnOpenComplete").virtualAddress, { onEnter: keepHome });
        var onTop = function () {
          if (!homeP || !alive(homeP)) return false;
          try {
            var sv = homeP.method("get_CurrentContentState").invoke();
            var st = typeof sv === "object" && sv !== null ? Number(sv.field("value__").value) : Number(sv);
            return st === 1 && !!homeP.method("get_gameObject").invoke().method("get_activeInHierarchy").invoke();
          } catch (e) { return false; }
        };
        var canvasOf = function () {
          var ht = homeP.method("get_transform").invoke();
          for (var c = 0, n = ht.method("get_childCount").invoke(); c < n; c++) { var k = ht.method("GetChild", 1).invoke(c); if (nameOf(k) === "ScreenCanvas") return k; }
          return ht;
        };

        // ---- the wisp
        var spawn = null;            // {id, orbs: [kind..], left: [n..]} from the server
        var t0 = Date.now(), nextAsk = 0, asking = false, spriteLogged = false;
        var pickSprite = function (parent) {
          var imgs = kidsOf(parent.method("get_gameObject").invoke(), IMGK), names = [], best = null, rank = 99;
          for (var i = 0; i < imgs.length; i++) {
            var s = imgs.get(i).method("get_sprite").invoke();
            if (!s || s.isNull()) continue;
            var n = nameOf(s); if (names.length < 40) names.push(n);
            for (var p = 0; p < SPRITES.length && p < rank; p++) if (SPRITES[p].test(n)) { best = s; rank = p; }
          }
          if (!spriteLogged) { spriteLogged = true; wlog("Home sprites: " + names.join(", ")); }
          return best;
        };
        // ---- 11-28 v2 (owner: the borrowed Gifts icon read as a stray button): a materia orb drawn here - a glossy
        // sphere (green small / gold rare, inner glow, slow swirl, specular spot) on a soft halo that breathes. The
        // textures are made once (Texture2D RGBA32 + LoadRawTextureData) and kept, shown on RawImages (as home-music
        // does: Sprite.Create's Rect/Vector2 arguments failed in the bridge, "provided array length does not match
        // number of fields"); the borrowed sprite on an Image is only the fallback if that fails.
        var TEXK = core.class("UnityEngine.Texture2D"), SPRK = core.class("UnityEngine.Sprite");
        var sprites = {}, procFailed = false;
        // v4 11-28 (owner: catch the eye): small wisps take one of these per spawn (hashed from the spawn id, so it keeps
        // its colour while it is up); gold is kept for rare. Bigger orb, stronger halo.
        var PAL = [[0.18, 0.92, 0.42], [0.2, 0.55, 1], [1, 0.25, 0.25], [0.7, 0.35, 1], [0.2, 0.9, 0.95]];
        var GOLD = [1.0, 0.72, 0.16];
        var colIdx = function (id) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return h % PAL.length; };
        var haloTint = function (c) { return [0.35 + 0.65 * c[0], 0.35 + 0.65 * c[1], 0.35 + 0.65 * c[2]]; };
        var orbPixels = function (N, kind) {
          var b = new Uint8Array(N * N * 4), c = (N - 1) / 2, R = N / 2 - 1.5;
          var base = kind === "rare" ? GOLD : kind.charAt(0) === "c" ? PAL[+kind.slice(1)] : [1, 1, 1];
          var L = [-0.45, 0.55, 0.70], Ln = Math.sqrt(L[0] * L[0] + L[1] * L[1] + L[2] * L[2]);
          for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
            var dx = (x - c) / R, dy = (y - c) / R, r = Math.sqrt(dx * dx + dy * dy), o = (y * N + x) * 4;
            if (kind === "halo") {                                  // soft radial glow, white (tinted by the Image)
              var h = Math.max(0, 1 - r); h = h * h * (3 - 2 * h);
              b[o] = b[o + 1] = b[o + 2] = 255; b[o + 3] = Math.round(255 * h * 0.85); continue;
            }
            var edge = Math.max(0, Math.min(1, (1 - r) * R / 1.2));  // ~1px antialiased rim
            if (edge <= 0) continue;
            var rr = Math.min(r, 1), z = Math.sqrt(1 - rr * rr);
            var diff = Math.max(0, (dx * L[0] + dy * L[1] + z * L[2]) / Ln);
            var hx = dx + 0.38, hy = dy - 0.42, spec = Math.max(0, 1 - Math.sqrt(hx * hx + hy * hy) / 0.28); spec = spec * spec;
            var core = Math.pow(Math.max(0, 1 - r / 0.75), 2);      // the glow inside the orb
            var swirl = 0.09 * Math.sin(Math.atan2(dy, dx) * 3 + r * 7);
            var k = 0.30 + 0.62 * diff + swirl, rim = 0.55 + 0.45 * Math.min(1, z * 2.2);
            for (var ch = 0; ch < 3; ch++) {
              var v = base[ch] * k * rim + core * (0.35 + 0.65 * base[ch]) * 0.9 + spec * 0.95;
              b[o + ch] = Math.round(255 * Math.max(0, Math.min(1, v)));
            }
            b[o + 3] = Math.round(255 * edge);
          }
          return b;
        };
        var makeTex = function (kind) {
          if (sprites[kind] && alive(sprites[kind])) return sprites[kind];
          var N = kind === "halo" ? 128 : 160;
          var tex = TEXK.alloc(); tex.method(".ctor", 4).overload("System.Int32", "System.Int32", "UnityEngine.TextureFormat", "System.Boolean").invoke(N, N, 4, false);
          var px = orbPixels(N, kind), mem = Memory.alloc(px.length); mem.writeByteArray(px.buffer);
          var lr = TEXK.methods.filter(function (m) { return m.name === "LoadRawTextureData" && m.parameterCount === 2 && m.parameters[0].type.name === "System.IntPtr"; })[0];
          lr.bind(tex).invoke(mem, px.length);
          try { tex.method("set_wrapMode").invoke(1); } catch (e) {}
          try { tex.method("set_filterMode").invoke(1); } catch (e) {}   // bilinear
          tex.method("Apply", 2).invoke(false, false);
          try { tex.method("set_hideFlags").invoke(32); } catch (e) {}   // DontUnloadUnusedAsset
          sprites[kind] = tex; alive(tex);
          return tex;
        };
        // v5 11-28 (owner): a spawn can be TWO orbs (server "orbs"/"left"); each is its own GameObject + Button and is
        // claimed on its own (?claim=<id>.<n>). Sizes (owner, v4 was "too big"): v3's 84/112 +15% = small 97, rare 129, x0.85 as a pair.
        var ws = [];                 // the orbs up: {go, btn, rt, orbRt, halo, rare, col, n, ph}
        var kill1 = function (w) { if (w.go && alive(w.go)) try { DESTROY.invoke(w.go); } catch (e) {} };
        var kill = function () { ws.forEach(kill1); ws = []; };
        var setCol = function (im, r, g, b, a) { var col = im.method("get_color").invoke(); col.field("r").value = r; col.field("g").value = g; col.field("b").value = b; col.field("a").value = a; im.method("set_color").invoke(col); };
        var centre = function (rt, w, h) {
          v2(rt, "get_anchorMin", "set_anchorMin", 0.5, 0.5); v2(rt, "get_anchorMax", "set_anchorMax", 0.5, 0.5); v2(rt, "get_pivot", "set_pivot", 0.5, 0.5);
          v2(rt, "get_sizeDelta", "set_sizeDelta", w, h); v2(rt, "get_anchoredPosition", "set_anchoredPosition", 0, 0);
        };
        var make1 = function (n, kind, two) {
          var parent = canvasOf(), rare = kind === "rare", layer = 0, S = (rare ? 129 : 97) * (two ? 0.85 : 1);
          var ci = (colIdx(spawn.id) + n * 2) % PAL.length, hc = haloTint(rare ? GOLD : PAL[ci]);   // a pair of smalls never match
          try { layer = parent.method("get_gameObject").invoke().method("get_layer").invoke(); } catch (e) {}
          // root: the halo (its Image is also what the tap hits) + the Button
          var go = GOK.alloc(); go.method(".ctor", 1).invoke(I.string("ffec-wisp"));
          var texH = null, texO = null;
          if (!procFailed) try { texH = makeTex("halo"); texO = makeTex(rare ? "rare" : "c" + ci); }
          catch (e) { procFailed = true; wlog("! drawing the orb failed, borrowing a Home sprite: " + (e.stack || e)); }
          var GK = procFailed ? IMGK : RAWK;
          var halo = addC(go, GK), btn = addC(go, BTNK);
          try { btn.method("set_transition").invoke(0); } catch (e) {}   // no colour tint on press
          var rt = getC(go, RTK); rt.method("SetParent", 2).invoke(parent, false);
          try { go.method("set_layer").invoke(layer); } catch (e) {}
          centre(rt, S * 2.1, S * 2.1);
          // child: the orb
          var og = GOK.alloc(); og.method(".ctor", 1).invoke(I.string("ffec-wisp-orb"));
          var orb = addC(og, GK), orbRt = getC(og, RTK); orbRt.method("SetParent", 2).invoke(rt, false);
          try { og.method("set_layer").invoke(layer); orb.method("set_raycastTarget").invoke(false); } catch (e) {}
          centre(orbRt, S, S);
          var how = "drawn";
          if (!procFailed) { halo.method("set_texture").invoke(texH); orb.method("set_texture").invoke(texO); }
          else {
            var sp = pickSprite(parent); how = "borrowed " + (sp ? nameOf(sp) : "none");
            if (sp) orb.method("set_sprite").invoke(sp);
            try { orb.method("set_preserveAspect").invoke(true); } catch (e) {}
            setCol(orb, rare ? 1 : 0.4, rare ? 0.8 : 1, rare ? 0.3 : 0.55, 0.95);
          }
          if (procFailed) setCol(halo, 1, 1, 1, 0);                    // no halo texture: invisible (a bare Image is a solid square), still tappable
          else setCol(halo, hc[0], hc[1], hc[2], rare ? 0.8 : 0.7);
          rt.method("SetAsLastSibling").invoke();
          alive(go);
          ws.push({ go: go, btn: btn, rt: rt, orbRt: orbRt, halo: halo, rare: rare, col: hc, n: n, ph: ws.length });
          wlog((rare ? "RARE" : "small") + " wisp up (" + spawn.id + "." + n + (two ? ", pair" : "") + "), orb " + how);
        };
        var make = function () {
          kill();
          var two = spawn.left.length > 1;
          spawn.left.forEach(function (n) { make1(n, spawn.orbs[n], two); });
          t0 = Date.now();
        };
        var drift1 = function (w) {
          if (!w.go || !alive(w.go)) return;
          var t = (Date.now() - t0) / 1000 - w.ph * 2.6, rare = w.rare;   // a second orb trails the first along the path
          v2(w.rt, "get_anchoredPosition", "set_anchoredPosition", -120 + Math.sin(t * 0.35) * 260, 60 + Math.sin(t * 0.7) * 90 + Math.sin(t * 2.1) * 8);
          var s = 1 + Math.sin(t * (rare ? 3.2 : 2.2)) * (rare ? 0.07 : 0.04), ls = w.orbRt.method("get_localScale").invoke();
          var hs = 0.9 + 0.2 * (0.5 + 0.5 * Math.sin(t * (rare ? 2.6 : 1.6))), hl = w.rt.method("get_localScale").invoke();
          hl.field("x").value = hs; hl.field("y").value = hs; hl.field("z").value = 1;
          // the root's scale would also scale the orb: counter it so only the halo breathes
          w.rt.method("set_localScale").invoke(hl);
          ls.field("x").value = s / hs; ls.field("y").value = s / hs; ls.field("z").value = 1; w.orbRt.method("set_localScale").invoke(ls);
          if (!procFailed) setCol(w.halo, w.col[0], w.col[1], w.col[2], (rare ? 0.6 : 0.5) + 0.35 * (0.5 + 0.5 * Math.sin(t * (rare ? 2.6 : 1.6))));
        };
        var drift = function () { ws.forEach(drift1); };
        // the server's line, in a copy of one of Home's own texts, for 5 s
        var say = function (text) {
          try {
            if (!homeP || !alive(homeP)) return;
            var parent = canvasOf(), ts = kidsOf(parent.method("get_gameObject").invoke(), TMPK);
            if (!ts.length) { wlog("no text to copy: " + text); return; }
            var go = INST.invoke(ts.get(0).method("get_gameObject").invoke(), parent);
            go.method("set_name").invoke(I.string("ffec-wisp-text"));
            var tm = getC(go, TMPK), rt = getC(go, RTK);
            tm.method("set_text").invoke(I.string(text));
            try { tm.method("set_alignment").invoke(514); tm.method("set_enableWordWrapping").invoke(false); tm.method("set_fontSize").invoke(34); } catch (e) {}
            v2(rt, "get_anchorMin", "set_anchorMin", 0.5, 0.5); v2(rt, "get_anchorMax", "set_anchorMax", 0.5, 0.5); v2(rt, "get_pivot", "set_pivot", 0.5, 0.5);
            v2(rt, "get_sizeDelta", "set_sizeDelta", 1100, 80); v2(rt, "get_anchoredPosition", "set_anchoredPosition", 0, -40);
            rt.method("SetAsLastSibling").invoke(); go.method("SetActive").invoke(true);
            later(5000, function () { if (OPI(go.handle, NULL)) DESTROY.invoke(go); }, "text gone");
          } catch (e) { wlog("! say: " + e); }
        };
        // the tap: only that orb goes; the other of a pair keeps drifting
        Interceptor.attach(BTNK.method("OnPointerClick").virtualAddress, { onEnter: function (a) {
          if (!spawn) return;
          var w = null; for (var i = 0; i < ws.length; i++) if (a[0].equals(ws[i].btn.handle)) w = ws[i];
          if (!w) return;
          var id = spawn.id + "." + w.n;
          ws = ws.filter(function (x) { return x !== w; });
          spawn.left = spawn.left.filter(function (n) { return n !== w.n; });
          if (!spawn.left.length) spawn = null;
          later(0, function () {
            kill1(w); wlog("tapped " + id);
            ask("/ec/wisp?claim=" + id, function (r) {
              if (r && r.ok) { wlog("claimed: " + r.text); say(r.text); }
              else { wlog("claim refused: " + JSON.stringify(r)); }
              if (!spawn) nextAsk = Date.now() + 5000;
            });
          }, "tap");
        } });

        // 25 times a second while a wisp is up (drift), 4 times a second otherwise (visibility, asking)
        var errs = 0, lastTick = 0;
        setInterval(function () { I.perform(function () {
          try {
            var now = Date.now();
            if (!ws.length && now - lastTick < 250) return;
            lastTick = now;
            var top = enabled() && ours() && onTop();
            if (!top) { if (ws.length) kill(); return; }
            if (spawn && !ws.length) { make(); return; }
            if (ws.length) { drift(); return; }
            if (asking || now < nextAsk) return;
            asking = true;
            ask("/ec/wisp", function (r) {
              asking = false;
              if (r && r.up && r.id) { var k1 = r.kind === "rare" ? "rare" : "small", orbs = Array.isArray(r.orbs) && r.orbs.length ? r.orbs.map(function (k) { return k === "rare" ? "rare" : "small"; }) : [k1];
                spawn = { id: String(r.id), orbs: orbs, left: Array.isArray(r.left) && r.left.length ? r.left.map(Number).filter(function (n) { return n >= 0 && n < orbs.length; }) : [0] };
                if (!spawn.left.length) spawn = null; nextAsk = Date.now() + 60000; }
              else nextAsk = Date.now() + Math.min(600, Math.max(30, Number(r && r["in"]) || 120)) * 1000;
            });
          } catch (e) { if (errs++ < 10) wlog("! tick: " + (e.stack || e)); }
        }, "main"); }, 40);
        wlog("ready (on=" + enabled() + ")");
      } catch (e) { wlog("NOT installed: " + (e.stack || e)); }
    });
  }
  setTimeout(install, 22000);
})();
// <<< port:home_wisp.js
// ---- ffec-max-damage (11-03): the Max Damage Challenge (and other solo fights the game sends to a battle server)
// fought on the phone itself, as Reunion's PC core does. Our servers have no battle server for them: the game asks for
// a solo room (/api/pvt/room/solo/create), the server refuses, and the game shows "Under maintenance".
// Ported by method name from Reunion's "Max Battle Damage" hooks (Windows RVAs there):
//  1. SoloPartySelectScreenParameter.Create(IDamageChallengeBattleInfo): UsesBattleServer -> false
//  2. SoloPartySelectScreenPresenter.ConnectBattleServerAsync: not run; a finished UniTask is handed back
//  3. BattleSceneBehaviour.OnBeginExecute: NextSetupParameter's isMulti / usesBattleServer -> false
//  4. BattleSystem.Setup: withLogic true, isMulti false, usesBattleServer false (the fight's logic runs here)
//  5. the fight's total damage (TotalDamageScoreModel) goes to the server in the end request's battle id:
//     id + (score << 20), which Ed's server and ours both decode.
// ON unless "maxdamage": false in ffec-features.json. Everything found is logged as [max-damage].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function dlog(s) { try { var k = String(s).replace(/\d+(\.\d+)?/g, "#"), r = dlog.seen || (dlog.seen = {}); r[k] = (r[k] || 0) + 1; if (r[k] > 3) return; if (r[k] === 3) s += "  (repeats not logged after this)"; var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [max-damage] " + s + "\n"); f.close(); } catch (e) {} }
  var on = true, readAt = 0;
  function enabled() {
    var t = Date.now(); if (t - readAt < 1000) return on; readAt = t;
    try { on = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).maxdamage !== false; } catch (e) { on = true; }
    return on;
  }
  var I = globalThis.Il2Cpp;
  if (!I) { dlog("NOT installed: no Il2Cpp bridge"); return; }
  var SHIFT = 20, DC_TYPE = 15;
  setTimeout(function () { I.perform(function () {
    var img = I.domain.assembly("Assembly-CSharp").image;
    function cls(n) { var c = img.tryClass(n); if (!c) dlog("no class " + n); return c; }
    function sig(m) { return m.name + "(" + m.parameters.map(function (p) { return p.type.name + " " + p.name; }).join(", ") + ") -> " + m.returnType.name; }
    // 11-03 (phone): fields of a base class too (NextSetupParameter's isMulti / usesBattleServer are inherited)
    function fieldIn(c, re, label) {
      if (!c) { dlog("no class for " + label); return -1; }
      var all = [];
      for (var k = c; k; k = k.parent) all = all.concat(k.fields.filter(function (x) { return !x.isStatic; }));
      var f = all.filter(function (x) { return re.test(x.name); })[0];
      if (!f) { dlog("no " + label + " field in " + c.name + ": " + all.map(function (x) { return x.name + "@0x" + x.offset.toString(16); }).join(", ")); return -1; }
      dlog(c.name + "." + f.name + " at 0x" + f.offset.toString(16) + (f.class.handle.equals(c.handle) ? "" : " (in " + f.class.name + ")"));
      return f.offset;
    }
    // a class by short name in any loaded assembly (the API messages are not in Assembly-CSharp)
    function anyClass(n) {
      var found = null;
      I.domain.assemblies.some(function (a) { try { found = a.image.classes.filter(function (c) { return c.name === n; })[0] || null; } catch (e) {} return !!found; });
      if (!found) dlog("no class " + n + " in any assembly");
      return found;
    }
    var dcLocal = false, dcFight = false, srvSolo = false, total = 0, model = null;

    // 1. the party screen's parameter
    try {
      var SP = cls("Command.OutGame.SoloPartySelectScreenParameter") || img.classes.filter(function (c) { return c.name === "SoloPartySelectScreenParameter"; })[0];
      var ubs = fieldIn(SP, /UsesBattleServer/, "UsesBattleServer");
      SP.methods.filter(function (m) { return m.name === "Create"; }).forEach(function (m) {
        var dc = m.parameters.some(function (p) { return /DamageChallenge/.test(p.type.name); });
        dlog("party parameter " + sig(m) + (dc ? "  <- hooked" : ""));
        if (!dc || ubs < 0) return;
        Interceptor.attach(m.virtualAddress, { onLeave: function (r) {
          if (r.isNull() || !enabled()) return;
          r.add(ubs).writeU8(0); dlog("Max Damage party screen: UsesBattleServer -> false");
        } });
      });
    } catch (e) { dlog("! party parameter: " + (e.stack || e)); }

    // 2. the battle server connection
    try {
      var PP = img.classes.filter(function (c) { return c.name === "SoloPartySelectScreenPresenter"; })[0];
      var cm = PP.methods.filter(function (m) { return m.name === "ConnectBattleServerAsync"; });
      cm.forEach(function (m) { dlog("presenter " + sig(m)); });
      var m = cm[0];
      if (cm.length !== 1) throw new Error(cm.length + " ConnectBattleServerAsync methods");
      if (m.parameters.length + 2 > 8) throw new Error("more arguments than registers");
      var bt = -1, tg = -1;
      m.parameters.forEach(function (p, i) { if (/battleType/i.test(p.name)) bt = i; if (/target/i.test(p.name)) tg = i; });
      if (bt < 0) throw new Error("no battleType parameter");
      var ARGS = ["pointer", "pointer", "pointer", "pointer", "pointer", "pointer", "pointer", "pointer"];
      // UniTask (source, token): 16 bytes, returned in x0/x1 on arm64. A null source is a finished task.
      var RET = ["pointer", "pointer"];
      var addr = m.virtualAddress, orig = new NativeFunction(addr, RET, ARGS);
      Interceptor.replace(addr, new NativeCallback(function (a0, a1, a2, a3, a4, a5, a6, a7) {
        var a = [a0, a1, a2, a3, a4, a5, a6, a7];
        if (enabled()) {
          var type = a[1 + bt].toInt32();
          dcLocal = true; srvSolo = type !== DC_TYPE;
          dlog("battle server skipped (type " + type + (tg >= 0 ? ", target " + a[1 + tg].toString() : "") + "): fought on the phone");
          return [NULL, NULL];
        }
        return orig(a0, a1, a2, a3, a4, a5, a6, a7);
      }, RET, ARGS));
      dlog("ConnectBattleServerAsync replaced (battleType is argument " + bt + ")");
    } catch (e) { dlog("! battle server skip: " + (e.stack || e)); }

    // 3. + 4. the fight's own setup
    var nsp = null, oMulti = -1, oUbs = -1, oId = -1;
    try {
      var BSB = cls("Command.Battle.BattleSceneBehaviour");
      nsp = BSB.field("NextSetupParameter");
      var NC = nsp.type.class;
      oMulti = fieldIn(NC, /^<?isMulti/i, "isMulti");
      oUbs = fieldIn(NC, /^<?usesBattleServer/i, "usesBattleServer");
      oId = fieldIn(NC, /^<?damageChallengeBattleId/i, "damageChallengeBattleId");
      // Reunion's PC offsets (+0x40 isMulti, +0x42 usesBattleServer; the same object's damageChallengeBattleId is at 0x110
      // on both): used when the names aren't found
      if (oId === 0x110) { if (oMulti < 0) { oMulti = 0x40; dlog("isMulti: Reunion's 0x40"); } if (oUbs < 0) { oUbs = 0x42; dlog("usesBattleServer: Reunion's 0x42"); } }
    } catch (e) { dlog("! NextSetupParameter: " + (e.stack || e)); }
    function param() { try { var o = nsp.value; return o && !o.isNull() ? o.handle : null; } catch (e) { return null; } }
    function dcId(p) { if (!p || oId < 0) return 0; var v = p.add(oId).readS64().toNumber(); return v >= 1 && v <= 1e5 ? v : 0; }
    try {
      if (oMulti < 0 || oUbs < 0) throw new Error("NextSetupParameter fields not found");
      Interceptor.attach(cls("Command.Battle.BattleSceneBehaviour").method("OnBeginExecute").virtualAddress, { onEnter: function () {
        try {
          var p = param(); if (!p || !enabled()) return;
          var was = "isMulti=" + p.add(oMulti).readU8() + " usesBattleServer=" + p.add(oUbs).readU8(), id = dcId(p);
          if (!id) {
            if (srvSolo) { p.add(oMulti).writeU8(0); p.add(oUbs).writeU8(0); srvSolo = false; dlog("scene for a battle-server solo fight (" + was + ") -> both off"); }
            return;
          }
          p.add(oMulti).writeU8(0); p.add(oUbs).writeU8(0);
          dcLocal = true; dcFight = true; total = 0;
          dlog("scene for Max Damage battle " + id + " (" + was + ") -> both off");
        } catch (e) { dlog("! scene: " + e); }
      } });
    } catch (e) { dlog("! scene hook: " + (e.stack || e)); }
    try {
      var setup = cls("Command.Battle.BattleSystem").methods.filter(function (m) { return m.name === "Setup" && m.parameterCount === 13; })[0];
      if (!setup) throw new Error("no BattleSystem.Setup with 13 parameters");
      dlog("battle " + sig(setup));
      var ix = {};
      setup.parameters.forEach(function (p, i) { if (/^withLogic$/i.test(p.name)) ix.logic = i + 1; if (/^isMulti$/i.test(p.name)) ix.multi = i + 1; if (/^usesBattleServer$/i.test(p.name)) ix.ubs = i + 1; });
      // Reunion's: arguments 1, 2, 3 (withLogic, isMulti, usesBattleServer)
      if (ix.logic === undefined || ix.multi === undefined || ix.ubs === undefined) ix = { logic: 1, multi: 2, ubs: 3 };
      dlog("Setup arguments: withLogic " + ix.logic + ", isMulti " + ix.multi + ", usesBattleServer " + ix.ubs);
      Interceptor.attach(setup.virtualAddress, { onEnter: function (a) {
        if (!enabled()) return;
        if (!dcLocal) {
          var id = dcId(param()); if (!id) return;
          dcFight = true; total = 0; dlog("Setup for Max Damage battle " + id + " without a fresh start (Retry)");
        }
        dcLocal = false;
        a[ix.logic] = ptr(1); a[ix.multi] = ptr(0); a[ix.ubs] = ptr(0);
        dlog("BattleSystem.Setup -> withLogic=1 isMulti=0 usesBattleServer=0");
      } });
    } catch (e) { dlog("! battle setup: " + (e.stack || e)); }

    // 5. the score
    try {
      var TM = img.classes.filter(function (c) { return c.name === "TotalDamageScoreModel"; })[0];
      var getT = TM.methods.filter(function (m) { return m.name === "get_CurrentTotalDamage"; })[0];
      // 11-30: the per-launch dump of TotalDamageScoreModel's methods (15 lines every launch) is gone
      var readT = getT ? new NativeFunction(getT.virtualAddress, /64/.test(getT.returnType.name) ? "int64" : "int", ["pointer", "pointer"]) : null;
      function read(self) { try { var v = Number(readT(self, getT.handle)); if (v > total) total = v; } catch (e) {} }
      TM.methods.filter(function (m) { return /^(AddTotalDamage|ApplyTotalDamageRate)$/.test(m.name); }).forEach(function (m) {
        var first = true;
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) { this.s = a[0]; }, onLeave: function () {
          if (!dcFight || !readT) return;
          read(this.s);
          if (first) { first = false; dlog(m.name + " in a Max Damage fight: total " + total); }
        } });
      });
    } catch (e) { dlog("! score model: " + (e.stack || e)); }
    try {
      var RQ = anyClass("PostPvtDamageChallengeBattleEndRequest");
      var oReq = fieldIn(RQ, /^damageChallengeBattleId_$/, "damageChallengeBattleId_");
      if (oReq < 0) throw new Error("no id field");
      ["CalculateSize", "WriteTo"].forEach(function (mn) {
        var m = RQ.methods.filter(function (x) { return x.name === mn; })[0];
        if (!m) { dlog("no " + mn); return; }
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          if (!dcFight) return;
          var f = a[0].add(oReq), id = f.readS64();
          dcFight = false;
          if (id.compare(int64(0)) <= 0 || id.compare(int64(1 << SHIFT)) >= 0) { dlog("end request id " + id + " out of range: score not attached"); return; }
          if (total <= 0) { dlog("end request for battle " + id + ": no total damage seen, sent as is"); return; }
          var sent = id.add(int64(total).shl(SHIFT));
          f.writeS64(sent);
          dlog("damage challenge end: battle " + id + " score " + total + " -> id " + sent + " (" + mn + ")");
        } });
      });
    } catch (e) { dlog("! end request: " + (e.stack || e)); }
    // 6. the battle server's certificate (11-03): the game trusts only its own built-in certificate for battle-server
    //    connections (YetAnotherHttpHandler.RootCertificates), so a private battle server with a Let's Encrypt certificate
    //    (ECReawakened's / Ed's battle server, reawoke.duckdns.org) was refused ("unknown CA"). Let's Encrypt's root
    //    (ISRG Root X1) is added to that list; the game's own certificate stays trusted. Always on (not the switch).
    try {
      var X1 = "-----BEGIN CERTIFICATE-----\nMIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAw\nTzELMAkGA1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2Vh\ncmNoIEdyb3VwMRUwEwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMTUwNjA0MTEwNDM4\nWhcNMzUwNjA0MTEwNDM4WjBPMQswCQYDVQQGEwJVUzEpMCcGA1UEChMgSW50ZXJu\nZXQgU2VjdXJpdHkgUmVzZWFyY2ggR3JvdXAxFTATBgNVBAMTDElTUkcgUm9vdCBY\nMTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAK3oJHP0FDfzm54rVygc\nh77ct984kIxuPOZXoHj3dcKi/vVqbvYATyjb3miGbESTtrFj/RQSa78f0uoxmyF+\n0TM8ukj13Xnfs7j/EvEhmkvBioZxaUpmZmyPfjxwv60pIgbz5MDmgK7iS4+3mX6U\nA5/TR5d8mUgjU+g4rk8Kb4Mu0UlXjIB0ttov0DiNewNwIRt18jA8+o+u3dpjq+sW\nT8KOEUt+zwvo/7V3LvSye0rgTBIlDHCNAymg4VMk7BPZ7hm/ELNKjD+Jo2FR3qyH\nB5T0Y3HsLuJvW5iB4YlcNHlsdu87kGJ55tukmi8mxdAQ4Q7e2RCOFvu396j3x+UC\nB5iPNgiV5+I3lg02dZ77DnKxHZu8A/lJBdiB3QW0KtZB6awBdpUKD9jf1b0SHzUv\nKBds0pjBqAlkd25HN7rOrFleaJ1/ctaJxQZBKT5ZPt0m9STJEadao0xAH0ahmbWn\nOlFuhjuefXKnEgV4We0+UXgVCwOPjdAvBbI+e0ocS3MFEvzG6uBQE3xDk3SzynTn\njh8BCNAw1FtxNrQHusEwMFxIt4I7mKZ9YIqioymCzLq9gwQbooMDQaHWBfEbwrbw\nqHyGO0aoSCqI3Haadr8faqU9GY/rOPNk3sgrDQoo//fb4hVC1CLQJ13hef4Y53CI\nrU7m2Ys6xt0nUW7/vGT1M0NPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIBBjAPBgNV\nHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR5tFnme7bl5AFzgAiIyBpY9umbbjANBgkq\nhkiG9w0BAQsFAAOCAgEAVR9YqbyyqFDQDLHYGmkgJykIrGF1XIpu+ILlaS/V9lZL\nubhzEFnTIZd+50xx+7LSYK05qAvqFyFWhfFQDlnrzuBZ6brJFe+GnY+EgPbk6ZGQ\n3BebYhtF8GaV0nxvwuo77x/Py9auJ/GpsMiu/X1+mvoiBOv/2X/qkSsisRcOj/KK\nNFtY2PwByVS5uCbMiogziUwthDyC3+6WVwW6LLv3xLfHTjuCvjHIInNzktHCgKQ5\nORAzI4JMPJ+GslWYHb4phowim57iaztXOoJwTdwJx4nLCgdNbOhdjsnvzqvHu7Ur\nTkXWStAmzOVyyghqpZXjFaH3pO3JLF+l+/+sKAIuvtd7u+Nxe5AW0wdeRlN8NwdC\njNPElpzVmbUq4JUagEiuTDkHzsxHpFKVK7q4+63SM1N95R1NbdWhscdCb+ZAJzVc\noyi3B43njTOQ5yOf+1CceWxG1bQVs5ZufpsMljq4Ui0/1lvh+wjChP4kqKOJ2qxq\n4RgqsahDYVvTH9w7jXbyLeiNdd8XM2w9U/t7y0Ff/9yi0GE44Za4rF2LN9d11TPA\nmRGunUHBcnWEvgJBQl9nJEiU0Zsnvgc/ubhPgXRR4Xq37Z0j4r7g1SgEEzwxA57d\nemyPxgcYxn/eR44/KJ4EBs+lVDR3veyJm+kXQ99b21/+jh5Xos1AnX5iItreGCc=\n-----END CERTIFICATE-----";
      // every get_RootCertificates / get_TrustedRootCertificates (string) in the handler's assembly
      var getters = [];
      I.domain.assemblies.forEach(function (as) {
        if (!/YetAnotherHttpHandler|Grpc|MagicOnion/i.test(as.name)) return;
        as.image.classes.forEach(function (c) { c.methods.forEach(function (m) {
          if (/^get_(Trusted)?RootCertificates$/.test(m.name) && m.returnType.name === "System.String" && !m.virtualAddress.isNull()) getters.push(m);
        }); });
      });
      if (!getters.length) throw new Error("no RootCertificates getter in " + I.domain.assemblies.map(function (x) { return x.name; }).filter(function (n) { return /Http|Grpc|Magic/i.test(n); }).join(", "));
      var made = {}, keep = [], said = false;
      getters.forEach(function (getR) { dlog("certificates getter " + getR.class.namespace + "." + getR.class.name + "." + getR.name);
      Interceptor.attach(getR.virtualAddress, { onLeave: function (r) {
        try {
          if (r.isNull()) return;
          var orig = new I.String(r).content;
          if (!orig || orig.indexOf(X1.substr(30, 60)) >= 0) return;
          var k = orig.length + ":" + orig.substr(-40), h = made[k];
          if (!h) { var str = I.string(orig + "\n" + X1 + "\n"); keep.push(str.ref(true)); h = made[k] = str.handle; }
          r.replace(h);
          if (!said) { said = true; dlog("battle server certificates: Let's Encrypt root added to the game's own (" + orig.length + " chars)"); }
        } catch (e) { dlog("! root certificates: " + e); }
      } }); });
    } catch (e) { dlog("! battle server certificate: " + (e.stack || e)); }
    var X1 = "-----BEGIN CERTIFICATE-----\nMIIFazCCA1OgAwIBAgIRAIIQz7DSQONZRGPgu2OCiwAwDQYJKoZIhvcNAQELBQAw\nTzELMAkGA1UEBhMCVVMxKTAnBgNVBAoTIEludGVybmV0IFNlY3VyaXR5IFJlc2Vh\ncmNoIEdyb3VwMRUwEwYDVQQDEwxJU1JHIFJvb3QgWDEwHhcNMTUwNjA0MTEwNDM4\nWhcNMzUwNjA0MTEwNDM4WjBPMQswCQYDVQQGEwJVUzEpMCcGA1UEChMgSW50ZXJu\nZXQgU2VjdXJpdHkgUmVzZWFyY2ggR3JvdXAxFTATBgNVBAMTDElTUkcgUm9vdCBY\nMTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAK3oJHP0FDfzm54rVygc\nh77ct984kIxuPOZXoHj3dcKi/vVqbvYATyjb3miGbESTtrFj/RQSa78f0uoxmyF+\n0TM8ukj13Xnfs7j/EvEhmkvBioZxaUpmZmyPfjxwv60pIgbz5MDmgK7iS4+3mX6U\nA5/TR5d8mUgjU+g4rk8Kb4Mu0UlXjIB0ttov0DiNewNwIRt18jA8+o+u3dpjq+sW\nT8KOEUt+zwvo/7V3LvSye0rgTBIlDHCNAymg4VMk7BPZ7hm/ELNKjD+Jo2FR3qyH\nB5T0Y3HsLuJvW5iB4YlcNHlsdu87kGJ55tukmi8mxdAQ4Q7e2RCOFvu396j3x+UC\nB5iPNgiV5+I3lg02dZ77DnKxHZu8A/lJBdiB3QW0KtZB6awBdpUKD9jf1b0SHzUv\nKBds0pjBqAlkd25HN7rOrFleaJ1/ctaJxQZBKT5ZPt0m9STJEadao0xAH0ahmbWn\nOlFuhjuefXKnEgV4We0+UXgVCwOPjdAvBbI+e0ocS3MFEvzG6uBQE3xDk3SzynTn\njh8BCNAw1FtxNrQHusEwMFxIt4I7mKZ9YIqioymCzLq9gwQbooMDQaHWBfEbwrbw\nqHyGO0aoSCqI3Haadr8faqU9GY/rOPNk3sgrDQoo//fb4hVC1CLQJ13hef4Y53CI\nrU7m2Ys6xt0nUW7/vGT1M0NPAgMBAAGjQjBAMA4GA1UdDwEB/wQEAwIBBjAPBgNV\nHRMBAf8EBTADAQH/MB0GA1UdDgQWBBR5tFnme7bl5AFzgAiIyBpY9umbbjANBgkq\nhkiG9w0BAQsFAAOCAgEAVR9YqbyyqFDQDLHYGmkgJykIrGF1XIpu+ILlaS/V9lZL\nubhzEFnTIZd+50xx+7LSYK05qAvqFyFWhfFQDlnrzuBZ6brJFe+GnY+EgPbk6ZGQ\n3BebYhtF8GaV0nxvwuo77x/Py9auJ/GpsMiu/X1+mvoiBOv/2X/qkSsisRcOj/KK\nNFtY2PwByVS5uCbMiogziUwthDyC3+6WVwW6LLv3xLfHTjuCvjHIInNzktHCgKQ5\nORAzI4JMPJ+GslWYHb4phowim57iaztXOoJwTdwJx4nLCgdNbOhdjsnvzqvHu7Ur\nTkXWStAmzOVyyghqpZXjFaH3pO3JLF+l+/+sKAIuvtd7u+Nxe5AW0wdeRlN8NwdC\njNPElpzVmbUq4JUagEiuTDkHzsxHpFKVK7q4+63SM1N95R1NbdWhscdCb+ZAJzVc\noyi3B43njTOQ5yOf+1CceWxG1bQVs5ZufpsMljq4Ui0/1lvh+wjChP4kqKOJ2qxq\n4RgqsahDYVvTH9w7jXbyLeiNdd8XM2w9U/t7y0Ff/9yi0GE44Za4rF2LN9d11TPA\nmRGunUHBcnWEvgJBQl9nJEiU0Zsnvgc/ubhPgXRR4Xq37Z0j4r7g1SgEEzwxA57d\nemyPxgcYxn/eR44/KJ4EBs+lVDR3veyJm+kXQ99b21/+jh5Xos1AnX5iItreGCc=\n-----END CERTIFICATE-----";
    // 11-04: Reunion's private CA too (FF7EC private server CA), for a test against Reunion's battle server
    X1 = X1 + "\n" + "-----BEGIN CERTIFICATE-----\nMIIDbzCCAlegAwIBAgIUSxcvA7IZ1qEF2bk9tzT3vX2xBukwDQYJKoZIhvcNAQEL\nBQAwPzEgMB4GA1UEAwwXRkY3RUMgcHJpdmF0ZSBzZXJ2ZXIgQ0ExGzAZBgNVBAoM\nEkZGN0VDIHByZXNlcnZhdGlvbjAgFw0yNjA5MjMxNjE3NDRaGA8yMTI2MDgzMTE2\nMTc0NFowPzEgMB4GA1UEAwwXRkY3RUMgcHJpdmF0ZSBzZXJ2ZXIgQ0ExGzAZBgNV\nBAoMEkZGN0VDIHByZXNlcnZhdGlvbjCCASIwDQYJKoZIhvcNAQEBBQADggEPADCC\nAQoCggEBALFHUnHwi6NQuVCAxh2EkQ/ivekHeaFo5jjvK8kLB+S3rsv+lwzovTFA\ncP65owtPtKO6d9kbf/PwEH/pNKskfKjHp79MIpTFLIhagITaqlV1DSn6uuXERaPF\n9sbxzMj8C01OOHEvWQfAuGHEx6TMs7SjRpN2gk6THSYtss/0CRGsZGz6oTKFy7nv\n3XQy1XSPakRQmz3Fgs64i3WtHVto6GCpSQQbJIIrxQCkDzXN6spuRUtmvKnkWwv3\nE9BIs+4udf+PeYH0P30npzL9K9w7bI7BnUhlG8k9OOGad0MWMXphHMGwDOhDnLkM\nLaEBtF6ylEEVCk5DUPGDTajKb7an5K8CAwEAAaNhMF8wEgYDVR0TAQH/BAgwBgEB\n/wIBADAOBgNVHQ8BAf8EBAMCAQYwGgYDVR0eBBMwEaAPMA2CC2ZmdmlpZWMuY29t\nMB0GA1UdDgQWBBRQT+sZR8DwMbexp++eAGdt+TJggzANBgkqhkiG9w0BAQsFAAOC\nAQEAaAqPgdTBVbMKCOhz2BT47/QFJ6MA973ZIgXeTPnZZKyzfnuWArBzWKnCdcVi\ncxmf+JP2YWAtz3cB1YpF0Gu5IbYi6ligQ2Nx6UHLgvXz05cgg7qY7CYzyKMbLbcr\ntkTX2h7/fB4opt/WhS3YvU5q+noYIHwYRv+ouYs9AuSG/kjaF+0iied1oM/tGGkW\nb6KHV6w7567tLRhgwlQgC+PBmSUJsNGRVe19z9ITDboiPymKjOnImBOTCRPoZ6ra\nf2S/Pj53QzHL+4j2BT79G1zEngu72GxjU0iQEXTv8gtcaxYZr0F9jHvbakI39wCL\nxtBCDNBULuzkTP5aIF7xRooVLA==\n-----END CERTIFICATE-----";
    // 6a. (11-04) the Reunion skip at the C# side of the TLS library (see 6b)
    try {
      var nSk = 0;
      I.domain.assemblies.forEach(function (as) {
        if (!/YetAnotherHttpHandler/i.test(as.name)) return;
        as.image.classes.forEach(function (c) { c.methods.forEach(function (m) {
          if (m.name !== "yaha_client_config_skip_certificate_verification" || m.virtualAddress.isNull()) return;
          nSk++;
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            if (/(^|[.])example[.]com$/.test(globalThis.__ffecBattleHost || "")) {
              a[1] = ptr(1); globalThis.__ffecSkipDone = true;
              dlog("certificate check off (game side) for Reunion battle server " + globalThis.__ffecBattleHost);
            }
          } });
          dlog("certificate skip watched at the game side: " + c.name + "." + m.name);
        }); });
      });
      if (!nSk) dlog("! no game-side certificate skip method found");
    } catch (e) { dlog("! game-side certificate skip: " + (e.stack || e)); }
    // 6b. the TLS library itself (libCysharp.Net.Http.YetAnotherHttpHandler.Native.so, Rust): 11-04 (tester) the getter
    //     above never ran and the library's add_root_certificates wasn't seen either. Hooked the moment the library loads
    //     (module observer), every certificate call logged; and right before a client is built (yaha_build_client(ctx))
    //     ISRG Root X1 is added to that client with add_root_certificates(ctx, &{ptr, len}) - unless the game's own call
    //     already got it appended. The argument (disassembly, 11-04): StringBuffer* = {u8* ptr @0, i32 length @8}.
    (function () {
      var LIB = "libCysharp.Net.Http.YetAnotherHttpHandler.Native.so", X1n = "\n" + X1 + "\n", keepN = [], done = false;
      var withX1 = {};   // ctx -> true once X1 is in
      function sbuf(text) { var b = Memory.allocUtf8String(text), st = Memory.alloc(16); st.writePointer(b); st.add(8).writeU64(text.length); keepN.push(b, st); return st; }
      function looksPem(p, n) { try { return n > 20 && n < 1e6 && p.readUtf8String(Math.min(n, 27)).indexOf("-----BEGIN") === 0; } catch (e) { return false; } }
      function install(m) {
        if (done) return; done = true;
        // 11-04 (tester: crash): no export lookups here - findExportByName re-opens the library while Android's linker is
        // still loading it (abort in ElfReader::Load). The exports' offsets in this game's copy of the library (4.0.10
        // arm64, read with lief), checked by the first instruction words of add_root_certificates.
        var OFF = { yaha_client_config_add_root_certificates: 0x18ae14, yaha_client_config_skip_certificate_verification: 0x18b380,
          yaha_client_config_set_server_certificate_verification_handler: 0x18b388, yaha_client_config_add_override_server_name: 0x18b09c,
          yaha_client_config_http2_only: 0x18b428, yaha_build_client: 0x18b774 };
        try {
          var w0 = m.base.add(0x18ae14).readU32(), w1 = m.base.add(0x18ae18).readU32();
          if (w0 !== 0xd102c3ff || w1 !== 0xa9057bfd) { dlog("TLS library is a different build (" + w0.toString(16) + " " + w1.toString(16) + "): not hooked"); return; }
        } catch (e) { dlog("TLS library not readable yet: " + e); return; }
        var E = function (n) { return OFF[n] ? m.base.add(OFF[n]) : null; }, said = {}, skipped = {};
        function once(k, s) { said[k] = (said[k] || 0) + 1; if (said[k] <= 3) dlog(s); }
        var addRoot = E("yaha_client_config_add_root_certificates");
        var addRootF = addRoot ? new NativeFunction(addRoot, "size_t", ["pointer", "pointer"]) : null;
        if (addRoot) Interceptor.attach(addRoot, { onEnter: function (a) {
          try {
            var p1 = a[1], kind = null, pp = null, len = 0;
            if (looksPem(p1.readPointer(), p1.add(8).readS32())) { kind = "struct"; pp = p1.readPointer(); len = p1.add(8).readS32(); }
            else if (looksPem(p1, a[2].toInt32())) { kind = "ptr+len"; pp = p1; len = a[2].toInt32(); }
            if (!kind) { once("ar?", "add_root_certificates(ctx " + a[0] + "): argument not recognised (x1 " + p1 + ", x2 " + a[2] + ")"); return; }
            var orig = pp.readUtf8String(len);
            if (orig.indexOf(X1.substr(30, 60)) >= 0) { withX1[a[0]] = true; return; }
            var text = orig + X1n, st = sbuf(text);
            if (kind === "struct") a[1] = st; else { a[1] = st.readPointer(); a[2] = ptr(text.length); }
            withX1[a[0]] = true;
            once("ar", "add_root_certificates(ctx " + a[0] + ", " + kind + ", " + len + " bytes): Let's Encrypt root appended");
          } catch (e) { once("are", "! add_root_certificates: " + e); }
        } });
        ["yaha_client_config_skip_certificate_verification", "yaha_client_config_set_server_certificate_verification_handler",
         "yaha_client_config_add_override_server_name", "yaha_client_config_http2_only"].forEach(function (n) {
          var f = E(n); if (f) Interceptor.attach(f, { onEnter: function (a) {
            once(n, n.replace("yaha_client_config_", "") + "(ctx " + a[0] + ", " + a[1] + ", " + a[2] + ")");
            // 11-04 (user's choice, same as Reunion's PC co-op mod): Reunion's battle servers (*.example.invalid) use a private
            // "FF7EC Reunion Coop CA" nobody outside Reunion has, so the check is off for those hosts only.
            if (n === "yaha_client_config_skip_certificate_verification" && /(^|[.])example[.]com$/.test(globalThis.__ffecBattleHost || "")) {
              a[1] = ptr(1); skipped[a[0]] = true; dlog("certificate check off (library side) for Reunion battle server " + globalThis.__ffecBattleHost);
            }
          } });
        });
        var build = E("yaha_build_client"), skipF = E("yaha_client_config_skip_certificate_verification");
        var skipNF = skipF ? new NativeFunction(skipF, "void", ["pointer", "bool"]) : null;
        if (build) Interceptor.attach(build, { onEnter: function (a) {
          // 11-04: the library loaded at the lobby and the skip hook was in a moment late (UnknownIssuer, crash): the skip is
          // also made here, at build time, for Reunion's battle servers
          if (!skipped[a[0]] && skipNF && /(^|[.])example[.]com$/.test(globalThis.__ffecBattleHost || "")) {
            try { skipNF(a[0], 1); skipped[a[0]] = true; dlog("certificate check off at build time for " + globalThis.__ffecBattleHost); } catch (e) { dlog("! skip at build: " + e); }
          }
          once("build", "build_client(ctx " + a[0] + ")" + (withX1[a[0]] ? " - Let's Encrypt root already in" : ""));
          if (!withX1[a[0]] && addRootF) {
            try { var n = addRootF(a[0], sbuf(X1 + "\n")); withX1[a[0]] = true; once("add", "build_client: Let's Encrypt root added to ctx " + a[0] + " (returned " + n + ")"); }
            catch (e) { once("adde", "! adding the root: " + e); }
          }
        } });
        dlog("TLS library hooked at load: " + LIB + " @" + m.base);
      }
      var now = Process.findModuleByName(LIB);
      if (now) { dlog("TLS library was already loaded: early calls may be missed"); install(now); }
      else {
        try { Process.attachModuleObserver({ onAdded: function (m) { if (m.name === LIB) install(m); } }); dlog("waiting for the TLS library to load"); }
        catch (e) { dlog("no module observer (" + e + "): polling"); (function poll() { var m = Process.findModuleByName(LIB); if (m) install(m); else setTimeout(poll, 200); })(); }
        // 11-04: loaded at start-up (from the game's own lib folder), so the hooks are in long before the first lobby
        if (false) setTimeout(function () {
          if (Process.findModuleByName(LIB)) return;
          try { var p = I.module.path, dir = p.substring(0, p.lastIndexOf("/")); Module.load(dir + "/" + LIB); dlog("TLS library loaded early from " + dir); }
          catch (e) { dlog("TLS library early load: " + e); }
        }, 3000);
      }
    })();
    // 7. (11-04) the battle-server probe (242 methods logged) is gone: its hooks sat under async code that throws, and
    //    the game aborted ("setjmp checksum mismatch") during a co-op fight.
    // 8. the fight's characters on a battle-server fight (11-04): the probe showed the game, once on the loading screen,
    //    reads its fighters from the room (BattleServerProxy.GetBattleCharacterInfoTupleList), which only a server that
    //    builds them from its own database fills (Square's did; ours have no stat engine). Reunion's PC co-op mod builds
    //    them on the client; same here: the party sent with UpdateParty, through the game's own
    //    BattleWork.CreateBattleCharacterInfo, stored where the game reads it (BattleServerProxy._partySettingInfo).
    try {
      var PX = img.classes.filter(function (c) { return c.name === "BattleServerProxy"; })[0];
      var HC = img.classes.filter(function (c) { return c.name === "BattleHubClient"; })[0];
      var WM = cls("Command.Work.WorkManager");
      var PESI = cls("Command.Battle.PartyEquipSettingInfo"), PESP = cls("Command.Battle.PartyEquipSettingParameter");
      if (!PX || !HC || !WM || !PESI || !PESP) throw new Error("classes missing");
      var myParty = null, filling = false;
      var UPDATE_DEBUG_INFO_ID = -1267541849;   // FNV1A32("UpdateDebugInfo"): the channel Reunion's hub (and Ed's) takes a player's fighter on
      var ADD_DEBUG_COMMAND_ID = 1457042912;    // FNV1A32("AddDebugCommand"): the host's fight commands (Reunion's hub relays them)
      var OVERWRITE_ROOM_CHARACTER_ID = 230109460;  // FNV1A32("OverwriteRoomCharacter"): this player's room card
      // 11-04: the Android game has no BattleHubClient.AddDebugCommand / OverwriteRoomCharacter (the PC one does), so
      // every hub call of ours goes through the hub client's own generic writer, by method id.
      function anyFull(full) { var r = null; I.domain.assemblies.some(function (a) { try { r = a.image.tryClass(full); } catch (e) {} return !!r; }); return r; }
      var hubWriters = {}, hubGeneric = null, NIL = null;
      function hubSend(hub, id, reqClass, value, label) {
        if (!hubGeneric) {
          var k = hub.class;
          while (k && !hubGeneric) { hubGeneric = k.tryMethod("WriteMessageWithResponseAsync", 2); k = k.parent; }
          NIL = anyFull("MessagePack.Nil");
          if (!hubGeneric || !NIL) throw new Error("no hub writer (" + !!hubGeneric + ", " + !!NIL + ")");
          dlog("hub writer: " + hubGeneric.class.name + "." + hubGeneric.name);
        }
        var key = reqClass.handle.toString();
        var w = hubWriters[key] || (hubWriters[key] = hubGeneric.inflate(reqClass, NIL));
        w.bind(hub).invoke(id, value);
      }
      globalThis.__ffecHubSend = hubSend;
      // 11-04: battle user ids are 64-bit; through the bridge they came back as JS numbers rounded to ~16 digits
      // (8635122456543729339 -> 8635122456543730000), so the phone's own fighter was filed under a wrong id. Read and
      // write them as raw Int64.
      var uidGetM = PX.method("get_BattleUserId"), uidGetF = new NativeFunction(uidGetM.virtualAddress, "int64", ["pointer", "pointer"]);
      function proxyUid(proxy) { return uidGetF(proxy.handle, uidGetM.handle); }
      function i64(o, name) { for (var k = o.class; k; k = k.parent) { var f = k.tryField(name); if (f) return o.handle.add(f.offset).readS64(); } throw new Error("no " + name + " on " + o.class.name); }
      function setI64(o, name, v) { for (var k = o.class; k; k = k.parent) { var f = k.tryField(name); if (f) { o.handle.add(f.offset).writeS64(v); return; } } throw new Error("no " + name + " on " + o.class.name); }
      globalThis.__ffecUid = { proxyUid: proxyUid, i64: i64 };
      function myFighter(uid, pid) {
        var cs = cards(pid);
        if (!cs.length) throw new Error("party " + pid + " has no characters");
        var bw = WM.method("get_Battle").invoke(), bcis = [];
        cs.forEach(function (c) { bcis.push(bw.method("CreateBattleCharacterInfo").invoke(c)); });
        var info = PESI.new();
        setI64(info, "battleUserId", uid);
        info.field("battleCharacterInfoList").value = I.array(bcis[0].class, bcis);
        return { info: info, cards: cs };
      }
      // 11-04 co-op (Reunion's hub): like Reunion's PC co-op mod, tell the room this phone's character (room card) and
      // send its fight-ready fighter (UpdateDebugInfo) so the other players get it.
      HC.methods.filter(function (m) { return m.name === "UpdateParty" && m.parameterCount === 1; }).forEach(function (m) {
        Interceptor.attach(m.virtualAddress, {
          onEnter: function (a) { this.hub = a[0]; myParty = a[1].toString(); dlog("room party: " + myParty); },
          onLeave: function () {
            var hubP = this.hub, pid = myParty;
            var run = function () {
              var hub = new I.Object(hubP), cs = null;
              try {
                cs = cards(pid);
                if (!cs.length) { dlog("! room card: party " + pid + " has no characters"); return; }
                hubSend(hub, OVERWRITE_ROOM_CHARACTER_ID, cs[0].class, cs[0], "room card");
                dlog("room card sent: party " + pid);
              } catch (e) { dlog("! room card failed: " + e); }
              try {
                var uid = proxyUid(PX.method("get_Instance").invoke());
                var f = myFighter(uid, pid);
                hubSend(hub, UPDATE_DEBUG_INFO_ID, PESI, f.info, "fighter");
                dlog("fighter sent: battle user " + uid + ", party " + pid + ", " + f.cards.length + " character(s)");
              } catch (e) { dlog("! fighter failed: " + e); }
            };
            try { I.mainThread.schedule(run); } catch (e) { run(); }
          }
        });
      });
      function cards(pid) {
        var store = WM.method("get_Party").invoke().method("GetPartyInfo").invoke(int64(pid));
        var toInfo = store.class.methods.filter(function (m) { return /ToInfo$/.test(m.name) && m.parameterCount === 0; })[0];
        if (!toInfo) throw new Error(store.class.name + " has no ToInfo");
        var arr = store.method(toInfo.name).invoke().field("partyCharacterInfos").value, out = [];
        for (var i = 0; i < arr.length; i++) { var c = arr.get(i); if (c && !c.handle.isNull()) out.push(c); }
        return out;
      }
      // the room's fighters: keep what the server sent for the others; this phone's own entry is ours (the server's
      // copy of it, if any, has no characters it can fight with)
      var lastFillNote = "";
      function fill(proxy, why) {
        if (filling || myParty === null) return;
        filling = true; var step = "party setting";
        try {
          var ps = proxy.field("_partySettingInfo").value, cur = ps.method("get_Value").invoke();
          step = "battle user id"; var uid = proxyUid(proxy), others = [], mineOk = false;
          if (cur && !cur.handle.isNull()) {
            var l = cur.field("partyEquipSettingInfoList").value;
            if (l && !l.handle.isNull()) for (var j = 0; j < l.length; j++) {
              var e = l.get(j); if (!e || e.handle.isNull()) continue;
              if (i64(e, "battleUserId").equals(uid)) {
                var cl = e.field("battleCharacterInfoList").value;
                if (cl && !cl.handle.isNull() && cl.length > 0) mineOk = true;
                continue;
              }
              others.push(e);
            }
          }
          if (mineOk) return;
          step = "fighter"; var f = myFighter(uid, myParty);
          step = "PartyEquipSettingParameter"; var par = PESP.new();
          par.field("partyEquipSettingInfoList").value = I.array(PESI, others.concat([f.info]));
          step = "set_Value"; ps.method("set_Value").invoke(par);
          var note = uid + "/" + others.length;
          if (note !== lastFillNote) {
            lastFillNote = note;
            dlog("fighters filled (" + why + "): mine (battle user " + uid + ", party " + myParty + ", characters " +
                 f.cards.map(function (c) { try { return String(c.field("characterId").value); } catch (e) { return "?"; } }).join(",") +
                 ") + " + others.length + " other player(s) from the server");
          }
        } catch (e) { dlog("! fighters (" + why + ") failed at [" + step + "]: " + (e.stack || e)); }
        finally { filling = false; }
      }
      var nF = 0;
      PX.methods.filter(function (m) { return m.name === "ReceivedPropertiesChange"; }).forEach(function (m) {
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) { this.p = a[0]; }, onLeave: function () { fill(new I.Object(this.p), "properties"); } }); nF++;
      });
      PX.methods.filter(function (m) { return /^GetBattleCharacterInfo/.test(m.name) && !m.isStatic; }).forEach(function (m) {
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) { fill(new I.Object(a[0]), "read " + m.name); } }); nF++;
      });
      dlog("fighters: " + nF + " proxy hooks (filled from the local party when the room has none)");
    } catch (e) { dlog("! fighters: " + (e.stack || e)); }
    // 9. battle-server: where the game connects (JoinRoomAsync host, for the Reunion certificate rule in 6b) and the
    //    error it reports when a battle-server call fails.
    try {
      var PX9 = img.classes.filter(function (c) { return c.name === "BattleServerProxy"; })[0];
      PX9.methods.filter(function (m) { return m.name === "JoinRoomAsync"; }).forEach(function (m) {
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          try { globalThis.__ffecBattleHost = new I.String(a[2]).content; dlog("battle server: joining " + globalThis.__ffecBattleHost + ":" + a[3].toInt32()); } catch (e) {}
        } });
      });
      var BX9 = img.classes.filter(function (c) { return c.name === "BattleServerApiExtensions"; })[0];
      BX9.methods.filter(function (m) { return m.name === "OnException"; }).forEach(function (m) {
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          for (var i = 0; i < 2; i++) {
            try { var o = new I.Object(a[i]), ok = false; for (var c = o.class; c; c = c.parent) if (c.name === "Exception") { ok = true; break; }
              if (ok) { var t = o.method("ToString").invoke(); dlog("battle server error: " + (t && !t.isNull() ? t.content : o.class.name).substr(0, 1200)); break; } } catch (e) {}
          }
        } });
      });
    } catch (e) { dlog("! battle server watch: " + e); }
    // 10. co-op host (11-04), ported from Reunion's PC co-op mod (ffec-co-op.js, "BOSS" mode). Whoever opened the room
    //     (first in RoomMembers) is the host: the fight runs on the host's own engine (usesBattleServer off) and every
    //     command it runs goes to the battle server (IBattleHub.AddDebugCommand), which relays it to the guests; the
    //     guests' own actions come back through OnAddCommands into the host's engine. At the end the host sends the
    //     fight's numbers (UpdateDebugInfo, JSON) for the server's Battle Results. Guests are left as the game plays them,
    //     plus: a guest request nobody answers is released after 1 s (Reunion 10-13).
    //     Switch "coophost" in ffec-features.json (default on). Log tag [max-damage] co-op.
    try {
      var hostOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coophost !== false; } catch (e) { return true; } };
      var hostSolo = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coophostsolo === true; } catch (e) { return false; } };
      var anyFull2 = function (full) { var r = null; I.domain.assemblies.some(function (a) { try { r = a.image.tryClass(full); } catch (e) {} return !!r; }); return r; };
      var byName = function (n) { return img.classes.filter(function (c) { return c.name === n; })[0] || null; };
      var hookAll = function (k, pick, h, label) {
        var ms = k ? k.methods.filter(pick) : [];
        if (!ms.length) { dlog("co-op: ! nothing matched for " + label); return 0; }
        ms.forEach(function (m) { Interceptor.attach(m.virtualAddress, h); });
        return ms.length;
      };
      var BSc = cls("Command.Battle.BattleSystem"), CMc = cls("Command.Battle.CommandManager");
      var RXc = byName("BattleHubReceiver"), PXc = byName("BattleServerProxy"), HCc = byName("BattleHubClient");
      var REQ = cls("Command.Battle.AddCommandRequest"), CEc = cls("Command.Battle.CommandEntity");
      var CET = anyFull2("Command.Battle.CommandEntityType");
      if (!BSc || !CMc || !RXc || !PXc || !HCc || !REQ || !CEc || !CET) throw new Error("classes missing");
      var oType = fieldIn(REQ, /commandEntityType/i, "commandEntityType"), oParam = fieldIn(REQ, /serializedParameter/i, "serializedParameter");
      if (oType < 0 || oParam < 0) throw new Error("AddCommandRequest fields not found");
      var cetByName = {}, nCet = 0;
      CET.fields.forEach(function (f) {
        if (!f.isStatic || f.name === "value__") return;
        try { var v = f.value, n = typeof v === "number" ? v : Number(v.field("value__").value); if (!isNaN(n)) { cetByName[f.name] = n; nCet++; } } catch (e) {}
      });
      dlog("co-op: " + nCet + " command types known (BattleEnd=" + cetByName.BattleEnd + ")");
      var BATTLE_END = cetByName.BattleEnd !== undefined ? cetByName.BattleEnd : 6;

      var coProxy = null, roomStatus = "", hub = null, bsObj = NULL;
      var retryOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coopretry !== false; } catch (e) { return true; } };
      var iAmHost = false, hostFight = false, endAt = null, keepArr = [];
      var nSent = 0, nEcho = 0, nFail = 0, nGuest = 0, nInvLog = 0;
      var s = function (o, f) { try { return String(o.field(f).value); } catch (e) { return "?"; } };
      var U = globalThis.__ffecUid, membersErr = "";
      var proxyNow = function () { try { var p = PXc.method("get_Instance").invoke(); return p && !p.handle.isNull() ? p : null; } catch (e) { return null; } };
      var members = function () {
        var p = proxyNow(); if (!p) return null;
        try { var ms = p.field("_roomMembers").value.method("get_Value").invoke(); return ms && !ms.handle.isNull() ? ms : null; }
        catch (e) { if (String(e) !== membersErr) { membersErr = String(e); dlog("co-op: ! room members: " + e); } return null; }
      };
      var uidOf = function (o) { return String(U.i64(o, "battleUserId")); };
      var myId = function () { try { return String(U.proxyUid(proxyNow())); } catch (e) { return ""; } };
      // a 64-bit id from a getter, exactly (the bridge rounds them)
      var callI64 = function (o, name) {
        for (var k = o.class; k; k = k.parent) {
          var m = k.methods.filter(function (x) { return x.parameterCount === 0 && !x.isStatic && (x.name === name || x.name.split(".").pop() === name); })[0];
          if (m) return String(new NativeFunction(m.virtualAddress, "int64", ["pointer", "pointer"])(o.handle, m.handle));
        }
        throw new Error("no " + name + " on " + o.class.name);
      };
      var amHost = function () {
        var ms = members();
        if (!ms || ms.length === 0) { dlog("co-op: no room members seen yet, acting as host"); return true; }
        var ids = []; for (var i = 0; i < ms.length; i++) ids.push(uidOf(ms.get(i)));
        dlog("co-op: room members " + ids.join(", ") + "; me " + myId());
        return ids[0] === myId();
      };
      var alone = function () { var ms = members(); return !ms || ms.length <= 1; };
      var roomName = function (id) {
        var ms = members(); if (!ms) return "";
        for (var i = 0; i < ms.length; i++) {
          var m = ms.get(i);
          if (uidOf(m) === id) { var n = m.field("userName").value; return n && !n.handle.isNull() ? n.content || "" : ""; }
        }
        return "";
      };

      try {
        var RXc = cls("Command.Battle.BattleHubReceiver"), rxN = {};
        RXc.methods.forEach(function (m) {
          if (m.virtualAddress.isNull() || /^(\.ctor|get_|set_)/.test(m.name)) return;
          Interceptor.attach(m.virtualAddress, { onEnter: function () {
            rxN[m.name] = (rxN[m.name] || 0) + 1;
            if (rxN[m.name] <= 5 || /Leave|Remove|Kick|Exit|Disconnect|Member|Close|Join/i.test(m.name)) dlog("co-op: hub -> me: " + m.name + " (#" + rxN[m.name] + ", status " + roomStatus + ")");
          } });
        });
        dlog("co-op: watching " + RXc.methods.length + " hub receiver methods: " + RXc.methods.map(function (m) { return m.name; }).filter(function (n) { return !/^(\.ctor|get_|set_)/.test(n); }).join(", ").slice(0, 1500));
      } catch (e) { dlog("co-op: ! hub receiver probe: " + e); }
      hookAll(HCc, function (m) { return m.name === "ConnectSession" && m.parameterCount === 2; }, { onEnter: function (a) { hub = new I.Object(a[0]); } }, "ConnectSession");
      var statusErr = "";
      hookAll(PXc, function (m) { return m.name === "ReceivedPropertiesChange"; }, { onLeave: function () {
        try {
          coProxy = proxyNow(); if (!coProxy) return;
          var v = String(coProxy.field("_roomStatus").value.method("get_Value").invoke());
          if (v !== roomStatus) {
            dlog("co-op: room status " + (roomStatus || "?") + " -> " + v);
            // 11-04: the results screen's next-room countdown greys out retry when the fight has no battle server; the host's
            // fight is over at End, so its battle-server flag and link go back to what a server-run fight has
            if (v === "End" && iAmHost && !bsObj.isNull() && retryOn()) {
              try {
                var BSk4 = cls("Command.Battle.BattleSystem"), uF = null, pF = null;
                for (var k4 = BSk4; k4; k4 = k4.parent) { uF = uF || k4.tryField("<UsesBattleServer>k__BackingField"); pF = pF || k4.tryField("<BattleServerProxy>k__BackingField"); }
                if (uF) bsObj.add(uF.offset).writeU8(1);
                if (pF && bsObj.add(pF.offset).readPointer().isNull()) { var px4 = proxyNow(); if (px4 && !px4.handle.isNull()) bsObj.add(pF.offset).writePointer(px4.handle); }
                dlog("co-op: HOST: fight over - battle-server flag and link back on for the results screen (retry)");
              } catch (e) { dlog("co-op: ! results retry: " + e); }
            }
            roomStatus = v;
          }
          try {
            var ms9 = coProxy.field("_roomMembers").value.method("get_Value").invoke(), ids9 = [];
            for (var i9 = 0; ms9 && !ms9.handle.isNull() && i9 < ms9.length; i9++) ids9.push(uidOf(ms9.get(i9)));
            var key9 = ids9.join(",");
            if (key9 !== globalThis.__ffecMembers) { dlog("co-op: room members now [" + key9 + "] (status " + v + ")"); globalThis.__ffecMembers = key9; }
          } catch (e9) {}
        } catch (e) { if (String(e) !== statusErr) { statusErr = String(e); dlog("co-op: ! room status: " + e); } }
      } }, "ReceivedPropertiesChange");

      // the scene: in a co-op room, find the role; the host's scene keeps isMulti but stops waiting for the battle server
      Interceptor.attach(cls("Command.Battle.BattleSceneBehaviour").method("OnBeginExecute").virtualAddress, { onEnter: function () {
        try {
          var p = param(); if (!p || oMulti < 0 || oUbs < 0) return;
          var multi = p.add(oMulti).readU8(), ubs = p.add(oUbs).readU8();
          if (multi !== 1) return;
          iAmHost = amHost();
          dlog("co-op: fight starts, role " + (iAmHost ? "HOST (the fight runs on this phone)" : "GUEST (the host runs the fight)") + ", isMulti=" + multi + " usesBattleServer=" + ubs);
          try {   // who brings which characters (for the name bars)
            var l = proxyNow().field("_partySettingInfo").value.method("get_Value").invoke().field("partyEquipSettingInfoList").value, out = [];
            for (var i = 0; i < l.length; i++) {
              var e = l.get(i), cl = e.field("battleCharacterInfoList").value, ids = [];
              for (var j = 0; cl && !cl.handle.isNull() && j < cl.length; j++) { try { ids.push(String(getter(cl.get(j), "get_CharacterId"))); } catch (x) { ids.push(s(cl.get(j), "characterId")); } }
              out.push(uidOf(e) + " (" + roomName(uidOf(e)) + "): " + ids.join(","));
            }
            dlog("co-op: fighters in the room: " + out.join(" | "));
            charOwner = {}; ownerDone = {}; ownerSeq = [];
            var cidSeen = {};
            for (var i2 = 0; i2 < l.length; i2++) {
              var e2 = l.get(i2), u2 = U.i64(e2, "battleUserId"), cl2 = e2.field("battleCharacterInfoList").value;
              for (var j2 = 0; cl2 && !cl2.handle.isNull() && j2 < cl2.length; j2++) {
                var b = cl2.get(j2), cid = "?";
                try { cid = String(getter(b, "get_CharacterId")); } catch (x) { try { cid = String(s(b, "characterId")); } catch (x2) {} }
                cidSeen[cid] = (cidSeen[cid] || 0) + 1; charOwner[cid] = String(u2); ownerSeq.push({ uid: String(u2), cid: cid, used: false });
                if (!bciDumped) {
                  bciDumped = true;
                  var fl = [];
                  for (var kk = b.class; kk; kk = kk.parent) kk.fields.forEach(function (f) { if (!f.isStatic) fl.push(f.name + ":" + f.type.name.replace(/^System\./, "")); });
                  dlog("co-op: fighter character fields (" + b.class.name + "): " + fl.join(", ").slice(0, 1200));
                }
                if (!iAmHost) continue;
                for (var k3 = b.class; k3; k3 = k3.parent) k3.fields.forEach(function (f) {
                  if (f.isStatic || f.type.name !== "System.Int64" || !/user/i.test(f.name)) return;
                  var p3 = b.handle.add(f.offset), old = p3.readS64();
                  if (old.equals(u2)) return;
                  p3.writeS64(u2);
                  dlog("co-op: HOST: character " + cid + " " + f.name + " " + old.toString() + " -> " + u2.toString());
                });
              }
            }
            Object.keys(cidSeen).forEach(function (c) { if (cidSeen[c] > 1) delete charOwner[c]; });   // same character on both sides: no way to tell

          } catch (x) { dlog("co-op: ! fighters list: " + x); }
          if (iAmHost && ubs === 1 && hostOn()) {
            p.add(oUbs).writeU8(0);
            hostFight = true; nSent = nEcho = nFail = nGuest = nInvLog = 0; endAt = null;
            dlog("co-op: HOST: scene usesBattleServer -> 0 (stays multi)");
          }
        } catch (e) { dlog("co-op: ! scene: " + e); }
      } });
      hookAll(BSc, function (m) { return m.name === "Setup" && m.parameterCount === 13; }, { onEnter: function (a) {
        bsObj = a[0];
        if (!hostFight) return;
        var was = "withLogic=" + (a[1].toInt32() & 1) + " isMulti=" + (a[2].toInt32() & 1) + " usesBattleServer=" + (a[3].toInt32() & 1);
        // 11-04: Reunion runs the host's engine as a one-player fight (isMulti 0); then every character belongs to the
        // host (the host could take the guest's character, the guest could not act). Here it stays multi by default, so
        // characters keep their owners; "coophostsolo": true in ffec-features.json goes back to Reunion's way.
        var solo = hostSolo();
        a[1] = ptr(1); a[3] = ptr(0); if (solo) a[2] = ptr(0);
        dlog("co-op: HOST: BattleSystem.Setup " + was + " -> withLogic=1 isMulti=" + (solo ? 0 : (a[2].toInt32() & 1)) + " usesBattleServer=0 (fight runs here)");
      } }, "BattleSystem.Setup");
      hookAll(BSc, function (m) { return m.name === "SetupLogic"; }, { onEnter: function (a) {
        if (!hostFight) return;
        a[2] = ptr(0); if (hostSolo()) a[1] = ptr(0);
        dlog("co-op: HOST: SetupLogic -> isMulti=" + (a[1].toInt32() & 1) + " usesBattleServer=0");
      } }, "BattleSystem.SetupLogic");

      // the battle server's commands: on the host, its own echo (alone in the room) is dropped; guests' input goes in
      var gLog = 0;   // 11-18: counted per fight (it was per app run, so later fights logged nothing)
      Interceptor.attach(cls("Command.Battle.BattleSceneBehaviour").method("OnBeginExecute").virtualAddress, { onEnter: function () { gLog = 0; } });
      hookAll(RXc, function (m) { return /OnAddCommands$/.test(m.name); }, { onEnter: function (a) {
        if (!iAmHost && roomStatus === "Battle" && gLog < 150) {   // guest: what the host's fight sends back
          try {
            var ga = new I.Array(a[1]), gt = [];
            for (var gi = 0; gi < ga.length; gi++) gt.push(s(ga.get(gi), "commandEntityType"));
            gLog++; dlog("co-op: GUEST got [" + ga.length + "] " + gt.join(","));
          } catch (x) {}
        }
        if (!(hostFight && iAmHost)) return;
        try {
          var arr = new I.Array(a[1]);
          if (alone()) { nEcho += arr.length; var e0 = I.array(REQ, 0); keepArr.push(e0); if (keepArr.length > 64) keepArr.shift(); a[1] = e0.handle; return; }
          nGuest += arr.length;
          var t = []; for (var i = 0; i < arr.length; i++) t.push(s(arr.get(i), "commandEntityType"));
          dlog("co-op: guest input -> host engine [" + arr.length + "] " + t.join(","));
          for (var pi = 0; pi < arr.length; pi++) {
            var tn = String(t[pi]); if (!/SelectTarget|PreNormalSkill/.test(tn) || (probeN[tn] = (probeN[tn] || 0) + 1) > 4) continue;
            try {
              var rq = arr.get(pi), bp = rq.handle.add(0x18).readPointer(), hex = "?";
              if (!bp.isNull()) { var bl = bp.add(0x18).readS32(), by = new Uint8Array(bp.add(0x20).readByteArray(Math.min(bl, 96))); hex = bl + " bytes: " + Array.prototype.map.call(by, function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join(" "); }
              dlog("co-op: probe guest " + tn + " " + hex);
            } catch (x) { dlog("co-op: probe guest bytes: " + x); }
          }
        } catch (e) { dlog("co-op: ! OnAddCommands: " + e); }
      } }, "OnAddCommands");

      var probeN = {}, charOwner = {}, ownerSeq = [], bciDumped = false;
      var entityType = function (e) {
        var n = e.class.name.replace(/CommandEntity$/, "");
        if (cetByName[n] !== undefined) return cetByName[n];
        var r = e.method("get_CommandEntityType").invoke(), x = typeof r === "number" ? r : Number(r.field("value__").value);
        if (isNaN(x)) throw new Error("type of " + e.class.name + " unreadable");
        return x;
      };
      var nNoRel = 0;
      var sendToHub = function (e, type, quiet) {
        try {
          if (!hub) { dlog("co-op: ! no hub client"); return; }
          // 11-18: SpecialGaugeSync (75) reaches a guest right before a limit combo's SpecialSkill with the host's already
          // spent gauges; the guest then dropped that LB's animation (damage still shown). Not relayed (same on iOS).
          if (type === 75) { if (nNoRel++ < 20) dlog("co-op: HOST: not relayed: " + e.class.name + " (type 75)"); return; }
          var prm = e.method("CreateSerializedParameter").invoke();
          if (!prm || prm.handle.isNull()) { dlog("co-op: ! " + e.class.name + ": no parameter"); return; }
          var req = REQ.new();
          req.handle.add(oType).writeS32(type);
          req.handle.add(oParam).writePointer(prm.handle);
          globalThis.__ffecHubSend(hub, ADD_DEBUG_COMMAND_ID, REQ, req);
          nSent++;
          if (!quiet) dlog("co-op: HOST -> server: " + e.class.name + " (type " + type + ")");
        } catch (x) { nFail++; dlog("co-op: ! send " + e.class.name + ": " + x); }
      };

      // the fight's numbers (Battle Results): whole party + each player's characters, as BattleInput JSON
      var resultsWriter = null, toBI = null;
      var getter = function (o, name) {
        for (var k = o.class; k; k = k.parent) {
          var m = k.methods.filter(function (x) { return x.parameterCount === 0 && (x.name === name || /[.]/.test(x.name) && x.name.split(".").pop() === name); })[0];
          if (m) return m.bind(o).invoke();
        }
        throw new Error("no " + name + " on " + o.class.name);
      };
      // 11-04: game calls that may throw go through il2cpp_runtime_invoke, which hands back the managed exception;
      // called directly, a throw inside the game aborted the whole game ("abort was called", "setjmp checksum mismatch").
      var rInvF = null;
      var rInvoke = function (m, objPtr, argPtrs) {
        if (!rInvF) rInvF = new NativeFunction(I.module.findExportByName("il2cpp_runtime_invoke"), "pointer", ["pointer", "pointer", "pointer", "pointer"]);
        var exc = Memory.alloc(8); exc.writePointer(NULL);
        var argv = NULL;
        if (argPtrs.length) { argv = Memory.alloc(8 * argPtrs.length); argPtrs.forEach(function (p, i) { argv.add(8 * i).writePointer(p); }); }
        var r = rInvF(m.handle, objPtr, argv, exc), e = exc.readPointer();
        if (!e.isNull()) throw new Error("game threw " + excText(e));
        return r;
      };
      var excText = function (e) {
        try { var o = new I.Object(e), t = rInvoke(findM(o.class, "ToString", 0), e, []); return o.class.name + ": " + (t.isNull() ? "?" : new I.String(t).content).substr(0, 1500); }
        catch (x) { return "exception (unreadable: " + x + ")"; }
      };
      // an argument for runtime_invoke: value types by pointer to their data (a boxed result is object + 0x10)
      var argOf = function (paramType, boxedOrObj) { return paramType.class.isValueType ? boxedOrObj.add(0x10) : boxedOrObj; };
      var findM = function (k, name, n) { for (; k; k = k.parent) { var m = k.methods.filter(function (x) { return x.name === name && x.parameterCount === n; })[0]; if (m) return m; } return null; };

      // the fight's numbers (Battle Results): whole party + each player's characters, as BattleInput JSON
      var toBI = null;
      var sendResults = function (result) {
        var at = "start";
        try {
          if (!hub || bsObj.isNull()) { dlog("co-op: ! numbers: no hub client / battle"); return; }
          at = "score model"; var sm = new I.Object(bsObj).field("<BattleScoreModel>k__BackingField").value;
          if (!sm || sm.isNull()) { dlog("co-op: ! numbers: no score model"); return; }
          // 11-04: the game's ToBattleInput can never run - its protobuf descriptors fail to start up (the game ships a
          // stripped Google.Protobuf: "Property File not found in FileDescriptorSet"), on PC and phone alike. So the
          // BattleInput JSON is built here from the score's own fields, matched by name to BattleInput's JSON names.
          var BI_NAMES = ["totalDamage", "totalHpHeal", "totalStatusConditionHealCount", "weakElementHitCount", "notesBreakCount",
            "maxBlowDamage", "limitBreakCount", "limitComboCount", "totalAtbCost", "totalBattleMsec", "totalTakenDamage", "deathCount",
            "tacticsSwitchingCount", "tacticsLevelMaxCount", "buffSuccessCount", "buffOffsetCount", "debuffSuccessCount",
            "debuffOffsetCount", "statusConditionSuccessCount", "phaseBreakCount", "criticalHitCount", "totalTakenEnemyDamage"];
          var CR_NAMES = ["characterId", "specialSkillCount", "maxBlowDamage", "totalDamage", "overaccelCount"];
          var norm = function (n) { return n.replace(/^<|>k__BackingField$/g, "").replace(/^_+/, "").toLowerCase(); };
          var fieldsOf = function (h) {
            var o = new I.Object(h), out = {};
            for (var k = o.class; k; k = k.parent) k.fields.forEach(function (f) { if (!f.isStatic) { var key = norm(f.name); if (!(key in out)) out[key] = f; } });
            return out;
          };
          var numAt = function (h, f) {
            var p = h.add(f.offset), t = f.type.name;
            if (t === "System.Int32" || /^Command\..*Type$/.test(t) && f.type.class.isEnum) return p.readS32();
            if (t === "System.Int64") return Number(p.readS64());
            if (t === "System.UInt32") return p.readU32();
            if (t === "System.Single") return Math.round(p.readFloat());
            if (t === "System.Double") return Math.round(p.readDouble());
            if (t === "System.Int16") return p.readS16();
            if (t === "System.Boolean") return p.readU8() ? 1 : 0;
            return null;
          };
          // a List<T> or T[] field's object items
          var itemsOf = function (ptrV) {
            if (ptrV.isNull()) return [];
            var o = new I.Object(ptrV), out = [], n, arr;
            if (o.class.name.indexOf("List`1") === 0) {
              arr = o.field("_items").value; n = Number(o.field("_size").value);
              for (var i = 0; i < n; i++) { var e = arr.get(i); if (e && !e.handle.isNull()) out.push(e.handle); }
            } else if (o.class.isArray || /\[\]$/.test(o.class.name)) {
              arr = new I.Array(ptrV);
              for (var j = 0; j < arr.length; j++) { var e2 = arr.get(j); if (e2 && e2.handle && !e2.handle.isNull()) out.push(e2.handle); }
            }
            return out;
          };
          var described = {};
          var describe = function (h, label) {
            var o = new I.Object(h), key = o.class.name;
            if (described[key]) return; described[key] = true;
            var fs = fieldsOf(h), parts = Object.keys(fs).map(function (k) { var f = fs[k], v = null; try { v = numAt(h, f); } catch (e) {} return f.name + ":" + f.type.name.replace(/^System\./, "") + (v === null ? "" : "=" + v); });
            dlog("co-op: numbers " + label + " " + key + " fields: " + parts.join(", ").slice(0, 1500));
          };
          var ALIAS = { maxblowdamage: ["maxdamageonskill"], weakelementhitcount: ["weakskillhitcount"], notesbreakcount: ["breaknotescount"],
                        totalatbcost: ["consumeatbcost"], specialskillcount: ["limitbreakcount"] };
          var objJson = function (h, names) {
            var fs = fieldsOf(h), out = {};
            names.forEach(function (nmJ) {
              var key = nmJ.toLowerCase(), f = fs[key];
              if (!f && ALIAS[key]) for (var i = 0; i < ALIAS[key].length && !f; i++) f = fs[ALIAS[key][i]];
              if (f) { var v = numAt(h, f); if (v !== null && v !== 0) out[nmJ] = v; }
            });
            if (!out.totalBattleMsec && fs.elapsedbattletime) { var sec = h.add(fs.elapsedbattletime.offset).readFloat(); if (sec > 0) out.totalBattleMsec = Math.round(sec * 1000); }
            return out;
          };
          var json = function (scoreObj) {
            var h = scoreObj.handle || scoreObj;
            if (h.isNull()) return "null";
            describe(h, "score");
            var out = objJson(h, BI_NAMES), fs = fieldsOf(h);
            // character results: the first list/array field whose items carry a character id
            Object.keys(fs).some(function (k) {
              var f = fs[k]; if (f.type.name.indexOf("CharacterResultInfo") < 0) return false;
              var items = []; try { items = itemsOf(h.add(f.offset).readPointer()); } catch (e) { return false; }
              if (!items.length || !("characterid" in fieldsOf(items[0]))) return false;
              describe(items[0], "character");
              out.characterResults = items.map(function (it) { return objJson(it, CR_NAMES); });
              return true;
            });
            return JSON.stringify(out);
          };
          var total0 = findM(sm.class, "CreateTotalBattleScore", 0);
          at = "party total"; var total = rInvoke(total0, sm.handle, []);
          at = "party input"; var party = json(total);
          at = "characters";
          var want = {}, ms = members();
          if (ms) for (var i = 0; i < ms.length; i++) want[uidOf(ms.get(i))] = true;
          var byUser = {}, list = sm.field("_characterManager").value.method("GetCharacters", 1).invoke(false);
          var n = Number(list.method("get_Count").invoke());
          for (var j = 0; j < n; j++) {
            var c = list.method("get_Item").invoke(j), bu = callI64(c, "get_BattleUserId");
            try { var ow = charOwner[String(getter(c, "get_CharacterId"))]; if (ow) bu = ow; } catch (x) {}
            if (!want[bu]) continue;
            (byUser[bu] = byUser[bu] || []).push(Number(getter(c, "get_UniqueId")));
          }
          at = "per player";
          var one = sm.class.methods.filter(function (m) { return m.name === "CreateTotalBattleScore" && m.parameterCount === 1 && m.parameters[0].type.name === "System.Int32[]"; })[0];
          if (!one) { dlog("co-op: ! numbers: CreateTotalBattleScore(int[]) not found"); return; }
          var parts = [];
          Object.keys(byUser).forEach(function (bu) {
            at = "player " + bu;
            var arr = I.array(I.corlib.class("System.Int32"), byUser[bu]);
            parts.push(JSON.stringify(bu) + ":" + json(rInvoke(one, sm.handle, [arr.handle])));
          });
          var payload = '{"coopResult":' + JSON.stringify(result) + ',"party":' + party + ',"players":{' + parts.join(",") + "}}";
          at = "send"; globalThis.__ffecHubSend(hub, UPDATE_DEBUG_INFO_ID, I.corlib.class("System.String"), I.string(payload));
          dlog("co-op: numbers -> server: " + result + ", " + parts.length + " player(s), " + payload.length + " chars: " + payload.slice(0, 4000));
        } catch (x) { dlog("co-op: ! numbers failed at [" + at + "]: " + x); }
      };

      hookAll(CMc, function (m) { return m.name === "Add" && m.parameterCount === 2; }, { onEnter: function (a) {
        if (!(hostFight && iAmHost)) return;
        try {
          var e = new I.Object(a[1]);
          if (e.class.name !== "BattleEndCommandEntity") return;
          var rt = "Win"; try { rt = s(e.method("CreateSerializedParameter").invoke(), "battleResultType"); } catch (x) {}
          sendResults(rt);                       // the numbers first: the room closes soon after BattleEnd
          endAt = e.handle;
          setTimeout(function () {
            if (endAt && endAt.equals(e.handle)) { endAt = null; dlog("co-op: ! BattleEnd: no Invoke within 2 s - sending it as is");
              I.perform(function () { sendToHub(e, BATTLE_END); }, "main"); }
          }, 2000);
          setTimeout(function () { dlog("co-op: host fight over: sent " + nSent + ", own echoes dropped " + nEcho + ", " + nFail + " failed, guest inputs " + nGuest); hostFight = false; }, 3000);
        } catch (x) { dlog("co-op: ! BattleEnd: " + x); }
      } }, "CommandManager.Add");
      // every command goes out when the host's engine runs it (set up with its result and execute number)
      hookAll(CEc, function (m) { return m.name === "Invoke" && m.parameterCount === 0; }, { onEnter: function (a) {
        if (!(hostFight && iAmHost)) return;
        try {
          var e = new I.Object(a[0]);
          if (e.class.name === "BattleEndCommandEntity") {
            if (!endAt) return;
            endAt = null; sendToHub(e, BATTLE_END, true);
            dlog("co-op: HOST -> server: BattleEnd at invoke, exec#=" + s(e, "<ExecuteNumber>k__BackingField"));
            return;
          }
          var ty = entityType(e);
          if (/SelectTarget/.test(e.class.name) && (probeN["run " + e.class.name] = (probeN["run " + e.class.name] || 0) + 1) <= 4) {
            try {
              var pf2 = [];
              for (var kk = e.class; kk; kk = kk.parent) kk.fields.forEach(function (f) { if (f.isStatic) return; var v = "?"; try { var p2 = e.handle.add(f.offset), tn2 = f.type.name; v = tn2 === "System.Int64" ? p2.readS64().toString() : tn2 === "System.Int32" || f.type.class.isEnum ? String(p2.readS32()) : tn2 === "System.Boolean" ? String(p2.readU8()) : f.type.class.isValueType ? "(" + tn2 + ")" : (p2.readPointer().isNull() ? "null" : "<" + tn2 + ">"); } catch (x) {} pf2.push(f.name + "=" + v); });
              dlog("co-op: probe HOST runs " + e.class.name + ": " + pf2.join(", ").slice(0, 900));
            } catch (x) { dlog("co-op: probe run: " + x); }
          }
          if (nInvLog < 60) {
            var who = "?", ri = "?";
            try { who = callI64(e, "get_BattleUserId"); } catch (x) {}
            try { ri = String(getter(e, "get_RequestIndex")); } catch (x) {}
            dlog("co-op: HOST runs " + e.class.name + " (user " + who + (who === myId() ? " = host" : who === "?" ? "" : " = GUEST") + ", request " + ri + ") -> server");
          }
          sendToHub(e, ty, true);
          nInvLog++;
        } catch (x) { dlog("co-op: ! relay: " + x); }
      } }, "CommandEntity.Invoke");

      // 11-04 probe: who makes the fight's users (the host's fight makes only its own; the guest's then has none)
      setTimeout(function () { I.perform(function () {
        try {
          var UMk = cls("Command.Battle.UserModel"), img = UMk.image, hits = [], n = 0;
          img.classes.forEach(function (k) {
            try {
              k.fields.forEach(function (f) { if (/UserModel/.test(f.type.name) && hits.length < 40) hits.push("field " + k.name + "." + f.name + ":" + f.type.name.replace(/Command\.Battle\./g, "")); });
              k.methods.forEach(function (m) {
                var t = m.returnType.name + "|" + m.parameters.map(function (p) { return p.type.name; }).join(",");
                if ((/UserModel/.test(t) || /User/.test(m.name) && /Create|Add|Setup|Register/.test(m.name)) && hits.length < 120) hits.push("method " + k.name + "." + m.name + "(" + m.parameters.map(function (p) { return p.type.name.replace(/Command\.Battle\.|System\./g, "") + " " + p.name; }).join(", ") + ") -> " + m.returnType.name.replace(/Command\.Battle\.|System\./g, ""));
              });
            } catch (x) {}
          });
          dlog("co-op: probe users (" + hits.length + "):\n  " + hits.join("\n  "));
          var um = UMk.methods.map(function (m) { return m.name + "/" + m.parameterCount; }).join(", ");
          dlog("co-op: probe UserModel methods: " + um + "; fields: " + UMk.fields.map(function (f) { return f.name + ":" + f.type.name; }).join(", "));
          var su = UMk.methods.filter(function (m) { return m.name === "Setup"; })[0]; if (su) dlog("co-op: probe UserModel " + sig(su));
        } catch (e) { dlog("co-op: probe users: " + e); }
      }); }, 4000);
      // 11-04: the host's fight made a user only for itself (SetupUserModels, with usesBattleServer off, takes the solo
      // path), so the guest's characters were the host's and the guest's target switches had no user. While it runs,
      // the fight's usesBattleServer reads 1, so every room member gets a user; off again right after.
      var BSk = cls("Command.Battle.BattleSystem"), ubsF = null;
      for (var bk = BSk; bk && !ubsF; bk = bk.parent) ubsF = bk.fields.filter(function (f) { return !f.isStatic && /usesbattleserver/i.test(f.name) && f.type.name === "System.Boolean"; })[0] || null;
      dlog("co-op: BattleSystem usesBattleServer field: " + (ubsF ? ubsF.name + " @0x" + ubsF.offset.toString(16) : "not found") + "; switch coopusers: " + usersOn());
      function usersOn() { try { return JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).coopusers !== false; } catch (e) { return true; } }
      // 11-04: the multi path crashed the game (uncaught game exception) - so it runs through runtime_invoke, which
      // hands the exception back: it is logged, the flag goes back to off, and the solo path runs as before.
      var usersAdded = false;
      var logUsers = function (bsP, how) {
        try {
          var list = new I.Object(bsP).method("get_UserModels").invoke(), n = Number(list.method("get_Count").invoke()), ids = [];
          for (var i = 0; i < n; i++) { try { ids.push(callI64(list.method("get_Item").invoke(i), "get_Id")); } catch (x) { ids.push("?"); } }
          dlog("co-op: HOST: fight users (" + how + "): " + ids.join(", "));
        } catch (x) { dlog("co-op: ! fight users: " + x); }
      };
      BSk.methods.filter(function (m) { return m.name === "SetupUserModels" && m.parameterCount === 3; }).forEach(function (m) {
        var orig = new NativeFunction(m.virtualAddress, "void", ["pointer", "pointer", "pointer", "pointer", "pointer"]);
        Interceptor.replace(m.virtualAddress, new NativeCallback(function (self, tac, cm, chm, mi) {
          usersAdded = false;
          if (!(hostFight && iAmHost) || !ubsF || !usersOn()) { orig(self, tac, cm, chm, mi); return; }
          var p = self.add(ubsF.offset), was = p.readU8();
          try {
            var nulls = [], set = [];
            for (var bk2 = BSk; bk2; bk2 = bk2.parent) bk2.fields.forEach(function (f) {
              if (f.isStatic || f.type.class.isValueType) return;
              var v = self.add(f.offset).readPointer();
              (v.isNull() ? nulls : set).push(f.name + ":" + f.type.name.replace(/^Command\.Battle\.|^System\./, ""));
            });
            dlog("co-op: probe BattleSystem at SetupUserModels - empty: " + nulls.join(", ").slice(0, 1500));
            dlog("co-op: probe BattleSystem at SetupUserModels - set: " + set.join(", ").slice(0, 1500));
          } catch (e) { dlog("co-op: probe BattleSystem fields: " + e); }
          var pxF = null; for (var bk3 = BSk; bk3 && !pxF; bk3 = bk3.parent) pxF = bk3.tryField("<BattleServerProxy>k__BackingField");
          var pxP = pxF ? self.add(pxF.offset) : null, pxWas = pxP ? pxP.readPointer() : NULL;
          if (pxP && pxWas.isNull()) { try { var pxNow = proxyNow(); if (pxNow && !pxNow.handle.isNull()) pxP.writePointer(pxNow.handle); } catch (e) { dlog("co-op: ! proxy for users: " + e); } }
          p.writeU8(1);
          try { rInvoke(m, self, [tac, cm, chm]); p.writeU8(was); if (pxP) pxP.writePointer(pxWas); logUsers(self, "multi path" + (pxP && pxWas.isNull() ? ", proxy lent" : "")); return; }
          catch (e) { p.writeU8(was); if (pxP) pxP.writePointer(pxWas); dlog("co-op: ! multi users failed, solo path instead: " + String(e).slice(0, 2500)); }
          orig(self, tac, cm, chm, mi);
          // then a user for each other room member, through the game's own GetOrCreateUserModel
          try {
            var goc = findM(BSk, "GetOrCreateUserModel", 5), ms2 = members(), me2 = myId();
            for (var i = 0; ms2 && goc && i < ms2.length; i++) {
              var id2 = uidOf(ms2.get(i)); if (id2 === me2) continue;
              var idBuf = Memory.alloc(8); idBuf.writeS64(int64(id2));
              try { rInvoke(goc, self, [idBuf, I.string(roomName(id2) || "Player").handle, tac, cm, chm]); usersAdded = true; dlog("co-op: HOST: fight user added for " + id2 + " (" + roomName(id2) + ")"); }
              catch (e2) { dlog("co-op: ! fight user for " + id2 + ": " + String(e2).slice(0, 1500)); }
            }
            if (!goc) dlog("co-op: ! GetOrCreateUserModel not found");
          } catch (e3) { dlog("co-op: ! fight users add: " + e3); }
          logUsers(self, "solo path + members");
        }, "void", ["pointer", "pointer", "pointer", "pointer", "pointer"]));
      });
      // 11-04 probe: the game's exceptions during a hosted fight (the fight's end crashed with an uncaught one): type,
      // message and the game methods on the stack, from __cxa_throw (an Il2CppExceptionWrapper holds the exception)
      (function () {
        // 11-04: hooking __cxa_throw itself crashed the game (the unwinder walks through the hook) - so the stack comes
        // from __cxa_allocate_exception (returns normally, just before the throw) and the message from Exception's ctors
        var thr = null;
        try { thr = I.module.findExportByName("__cxa_allocate_exception"); } catch (e) {}
        dlog("co-op: exception probe: __cxa_allocate_exception " + (thr ? "found" : "not found"));
        var table = null, nEx = 0, base = I.module.base, size = I.module.size;
        var fullTable = function () {
          var t = [];
          I.domain.assemblies.forEach(function (as) {
            try { as.image.classes.forEach(function (k) { try { k.methods.forEach(function (m) { var va = m.virtualAddress; if (!va.isNull()) t.push([va, (k.namespace ? k.namespace + "." : "") + k.name + "." + m.name]); }); } catch (e) {} }); } catch (e) {}
          });
          t.sort(function (x, y) { return x[0].compare(y[0]); });
          return t;
        };
        var lookup = function (t, addr) {
          var lo = 0, hi = t.length - 1, best = -1;
          while (lo <= hi) { var mid = (lo + hi) >> 1; if (t[mid][0].compare(addr) <= 0) { best = mid; lo = mid + 1; } else hi = mid - 1; }
          return best < 0 ? null : t[best][1] + "+0x" + addr.sub(t[best][0]).toString(16);
        };
        // 11-04: the boss-kill NullReferenceException's two game frames, logged against the battle-image table as
        // FilterFormatter..ctor+0x95974 and +0x265c80: rebuild that table, take those addresses, name them in full
        setTimeout(function () { I.perform(function () {
          try {
            var old = [], seenImg = {};
            [cls("Command.Battle.UserModel").image, cls("Command.Battle.BattleSystem").image].forEach(function (img) {
              if (seenImg[img.handle]) return; seenImg[img.handle] = 1;
              img.classes.forEach(function (k) { try { k.methods.forEach(function (m) { var va = m.virtualAddress; if (!va.isNull()) old.push([va, k.name + "." + m.name]); }); } catch (e) {} });
            });
            old.sort(function (x, y) { return x[0].compare(y[0]); });
            var full = fullTable(); table = full;
            globalThis.__ffecNameTable = function (p) { return lookup(full, p) || "il2cpp+0x" + p.sub(base).toString(16); };
            var out = [];
            old.forEach(function (e, i) {
              if (e[1] !== "FilterFormatter..ctor") return;
              var nextAt = i + 1 < old.length ? old[i + 1][0] : null;
              [0x95974, 0x265c80].forEach(function (off) {
                var a = e[0].add(off);
                if (nextAt && a.compare(nextAt) >= 0) return;     // not this entry: the old lookup would have named the next one
                out.push("+0x" + off.toString(16) + " = il2cpp+0x" + a.sub(base).toString(16) + " = " + lookup(full, a));
              });
            });
            try {
              var owners = [];
              I.domain.assemblies.forEach(function (as) {
                try { as.image.classes.forEach(function (k) {
                  if (k.name !== "<>c__DisplayClass81_0") return;
                  var b1 = k.methods.filter(function (mm) { return mm.name === "<Setup>b__1"; })[0];
                  if (!b1) return;
                  var dc = k.declaringClass;
                  owners.push((dc ? (dc.namespace ? dc.namespace + "." : "") + dc.name : "?") + " (b__1 il2cpp+0x" + b1.virtualAddress.sub(base).toString(16) + "; fields " + k.fields.map(function (f) { return f.name + ":" + f.type.name.replace(/^Command\.Battle\./, ""); }).join(", ") + ")");
                }); } catch (e) {}
              });
              dlog("co-op: death reaction <>c__DisplayClass81_0.<Setup>b__1 belongs to: " + (owners.join(" | ") || "none found"));
            } catch (e) { dlog("co-op: death reaction owner: " + e); }
            try {
              var UMk2 = cls("Command.Battle.UserModel");
              dlog("co-op: probe UserModel methods: " + UMk2.methods.map(function (mm) { return mm.name + "(" + mm.parameters.map(function (pp) { return pp.type.name.replace(/^Command\.Battle\.|^System\./, ""); }).join(",") + ")"; }).join(", ").slice(0, 3500));
              dlog("co-op: probe UserModel fields: " + UMk2.fields.map(function (f) { return f.name + ":" + f.type.name.replace(/^Command\.Battle\.|^System\./, ""); }).join(", ").slice(0, 2500));
              var pick = function (k, re) { return k.methods.filter(function (mm) { return re.test(mm.name); }).map(function (mm) { return mm.name + "(" + mm.parameters.map(function (pp) { return pp.type.name.replace(/^Command\.Battle\.|^System\./, "") + " " + pp.name; }).join(", ") + ")"; }).join(", "); };
              dlog("co-op: probe BattleSystem user/character methods: " + pick(BSk, /User|Control|Character|Player/).slice(0, 3000));
              dlog("co-op: probe CharacterManager methods: " + pick(cls("Command.Battle.CharacterManager"), /Setup|Create|Add|User|Player/).slice(0, 3000));
            } catch (e) { dlog("co-op: probe user methods: " + e); }
            try {
              var hits = [];
              I.domain.assemblies.forEach(function (as) {
                try { as.image.classes.forEach(function (k) {
                  if (!/^Command/.test(k.namespace || "")) return;
                  k.methods.forEach(function (mm) { if (/Retry|PlayAgain|Again|Rematch/i.test(mm.name) && !/^<.*>b__|d__/.test(mm.name) && hits.length < 160) hits.push(k.namespace.replace(/^Command\.?/, "") + "." + k.name + "." + mm.name + "(" + mm.parameters.map(function (pp) { return pp.type.name.replace(/^Command\.[A-Za-z]+\.|^System\./, "") + " " + pp.name; }).join(", ") + ")"); });
                }); } catch (e) {}
              });
              dlog("co-op: probe retry methods (" + hits.length + "): " + hits.join(" | ").slice(0, 6000));
            } catch (e) { dlog("co-op: probe retry: " + e); }
            dlog("co-op: boss-kill frames (" + full.length + " methods): " + (out.join(" | ") || "no FilterFormatter..ctor match"));
          } catch (e) { dlog("co-op: boss-kill frames: " + e); }
        }); }, 6000);
        var nFault = 0;
        if (false) Process.setExceptionHandler(function (d) {
          try {
            if (!(hostFight && iAmHost) || nFault >= 6 || d.type !== "access-violation") return false;
            if (!(d.context.pc.compare(base) >= 0 && d.context.pc.compare(base.add(size)) < 0)) return false;
            nFault++;
            if (!table || table.length < 100000) table = fullTable();
            var c = d.context, inIl = function (p) { return p.compare(base) >= 0 && p.compare(base.add(size)) < 0; };
            var nm = function (p) { return inIl(p) ? (lookup(table, p) || "il2cpp+0x" + p.sub(base).toString(16)) : String(p); };
            var fr = [];
            try { Thread.backtrace(c, Backtracer.FUZZY).slice(0, 40).forEach(function (p) { if (inIl(p) && fr.length < 16) fr.push(nm(p)); }); } catch (e) { fr.push("(backtrace: " + e + ")"); }
            dlog("co-op: memory fault #" + nFault + " reading " + (d.memory ? d.memory.address : "?") + " at " + nm(c.pc) + " (il2cpp+0x" + (inIl(c.pc) ? c.pc.sub(base).toString(16) : "?") + "), caller " + nm(c.lr) +
                 "\n    at " + fr.join("\n    at "));
          } catch (e) { try { dlog("co-op: memory fault log: " + e); } catch (x) {} }
          return false;
        });
        var nameAt = function (addr) {
          if (!table) {
            table = [];
            var imgs = [cls("Command.Battle.UserModel").image]; try { imgs.push(cls("Command.Battle.BattleSystem").image); } catch (e) {}
            var seenImg = {};
            imgs.forEach(function (img) {
              if (seenImg[img.handle]) return; seenImg[img.handle] = 1;
              img.classes.forEach(function (k) { try { k.methods.forEach(function (m) { var va = m.virtualAddress; if (!va.isNull()) table.push([va, k.name + "." + m.name]); }); } catch (e) {} });
            });
            table.sort(function (x, y) { return x[0].compare(y[0]); });
          }
          var lo = 0, hi = table.length - 1, best = -1;
          while (lo <= hi) { var mid = (lo + hi) >> 1; if (table[mid][0].compare(addr) <= 0) { best = mid; lo = mid + 1; } else hi = mid - 1; }
          return best < 0 ? null : table[best][1] + "+0x" + addr.sub(table[best][0]).toString(16);
        };
        var nMsg = 0, lastEx = "";
        try {
          var EXk = I.corlib.class("System.Exception");
          EXk.methods.filter(function (m) { return m.name === ".ctor" && m.parameterCount >= 1 && m.parameters[0].type.name === "System.String"; }).forEach(function (m) {
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
              if (!(hostFight && iAmHost)) return;
              var t = "?", kn = "?"; try { kn = new I.Object(a[0]).class.name; t = kn + ": " + (a[1].isNull() ? "" : new I.String(a[1]).content); } catch (e) {}
              lastEx = kn;
              if (/OperationCanceled/.test(kn) || nMsg >= 40) return;   // 11-04: routine (UniTask cancels), used up the log
              nMsg++;
              var fr = [];
              try {
                Thread.backtrace(this.context, Backtracer.FUZZY).slice(0, 48).forEach(function (p) {
                  if (p.compare(base) >= 0 && p.compare(base.add(size)) < 0 && fr.length < 18) { var n = nameAt(p); fr.push(n || ("il2cpp+0x" + p.sub(base).toString(16))); }
                });
              } catch (e) { fr.push("(backtrace: " + e + ")"); }
              var fa = [];
              try {
                if (false) Thread.backtrace(this.context, Backtracer.FUZZY).slice(0, 40).forEach(function (p) {
                  if (p.compare(base) >= 0 && p.compare(base.add(size)) < 0 && fa.length < 18) fa.push(lookup(table, p) || ("il2cpp+0x" + p.sub(base).toString(16)));
                });
              } catch (e) { fa.push("(accurate: " + e + ")"); }
              t += "\n    at " + fr.join("\n    at ") + "\n  accurate:\n    at " + fa.join("\n    at ");
              dlog("co-op: game exception made #" + nMsg + ": " + t.slice(0, 3000));
            } });
          });
        } catch (e) { dlog("co-op: exception probe ctor: " + e); }
        if (thr) Interceptor.attach(thr, { onEnter: function () {
          if (!(hostFight && iAmHost) || nEx >= 40) return;
          var kind = lastEx; lastEx = "";
          if (!kind || /OperationCanceled/.test(kind)) return;   // rethrows and routine cancels: the made-line has the stack
          nEx++;
          var frames = [];
          try {
            Thread.backtrace(this.context, Backtracer.FUZZY).slice(0, 40).forEach(function (p) {
              if (p.compare(base) >= 0 && p.compare(base.add(size)) < 0 && frames.length < 16) { var n = nameAt(p); frames.push(n || ("il2cpp+0x" + p.sub(base).toString(16))); }
            });
          } catch (e) { frames.push("(backtrace: " + e + ")"); }
          dlog("co-op: game throws #" + nEx + " (" + (kind || "made by the runtime") + ")" + "\n    at " + frames.join("\n    at "));
        } });
      })();
      // 11-04: each fighter's characters are made by CharacterManager.CreatePlayer(battleUserId, ...); on the host it was
      // given the host's id for the guest's character, so the guest's user had no character (its death reaction crashed
      // the fight at any enemy's death). The owner id is set from who brought the character (the room's fighter list).
      hookAll(cls("Command.Battle.CharacterManager"), function (m) { return m.name === "CreatePlayer" && m.parameterCount === 17; }, { onEnter: function (a) {
        if (!(hostFight && iAmHost) || !usersOn()) return;
        try {
          var info = new I.Object(a[5]), cid = String(info.field("characterId").value), uniq = a[10].toInt32(), slot = ownerSeq[uniq - 1], how = "slot " + uniq;
          if (!slot || slot.used || slot.cid !== cid) { slot = ownerSeq.filter(function (o) { return !o.used && o.cid === cid; })[0]; how = "first free " + cid; }
          if (slot) slot.used = true;
          var want = slot ? slot.uid : charOwner[cid];
          dlog("co-op: HOST: CreatePlayer character " + cid + " unique " + uniq + " -> " + (want || "?") + " (" + how + ")");
          var cur = a[1].toString(10);
          if (!want || int64(want).toString() === int64(cur).toString()) return;
          a[1] = ptr("0x" + int64(want).toString(16));
          dlog("co-op: HOST: character " + cid + " made for " + want + " (" + roomName(want) + ") instead of " + int64(cur).toString());
        } catch (e) { dlog("co-op: ! CreatePlayer owner: " + e); }
      } }, "CharacterManager.CreatePlayer");
      // 11-04 probe: the results screen's retry button (greyed on the phone host, not on the PC guest): each enable/disable
      // and the game methods that asked for it
      (function () {
        var RV = byName("BattleResultModalBaseView"), nPA = 0, shownAt = 0;
        if (!RV) { dlog("co-op: ! no BattleResultModalBaseView"); return; }
        RV.methods.filter(function (m) { return /^Set(Enabled|Active)PlayAgainButton$|^SetDeadAndCanTapPlayAgainButton$/.test(m.name); }).forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            if (m.name === "SetActivePlayAgainButton" && (a[1].toInt32() & 1)) shownAt = Date.now();
            if (m.name === "SetEnabledPlayAgainButton" && iAmHost && !(a[1].toInt32() & 1) && Date.now() - shownAt < 3000 && retryOn()) {
              var ms3 = members();
              if (ms3 && ms3.length > 1) { a[1] = ptr(1); dlog("co-op: HOST: retry button kept on (the countdown greyed it at once; " + ms3.length + " players still in the room)"); }
            }
            if (nPA >= 12) return; nPA++;
            var fr = [], base = I.module.base, size = I.module.size;
            try {
              var t = globalThis.__ffecNameTable;
              Thread.backtrace(this.context, Backtracer.FUZZY).slice(0, 24).forEach(function (p) {
                if (p.compare(base) >= 0 && p.compare(base.add(size)) < 0 && fr.length < 8) fr.push(t ? t(p) : "il2cpp+0x" + p.sub(base).toString(16));
              });
            } catch (e) {}
            dlog("co-op: results " + m.name + "(" + (a[1].toInt32() & 1) + ") role " + (iAmHost ? "host" : "guest") + "\n    from " + fr.join("\n    from "));
          } });
        });
      })();
      // 11-04 probe: retry (play again) - the vote to the server and the next fight starting
      try {
        hookAll(PXc, function (m) { return m.name === "VoteReadyPlayAgainAsync"; }, { onEnter: function (a) { dlog("co-op: retry vote sent (ready " + (a[2].toInt32() & 1) + "), role " + (iAmHost ? "host" : "guest")); } }, "VoteReadyPlayAgainAsync");
        hookAll(byName("BattleSceneBehaviour"), function (m) { return m.name === "PlayAgainAsync"; }, { onEnter: function () { dlog("co-op: retry: next fight starting (PlayAgainAsync), role " + (iAmHost ? "host" : "guest")); } }, "PlayAgainAsync");
      } catch (e) { dlog("co-op: ! retry probe: " + e); }
      // in-fight player name: the host's one-player fight gives its user the default name; use the room's
      hookAll(cls("Command.Battle.UserModel"), function (m) { return m.name === "Setup" && m.parameterCount === 4; }, { onEnter: function (a) {
        try {
          var id = a[1].toString(10), given = a[2].isNull() ? "" : new I.String(a[2]).content, real = roomName(id);
          if (real && real !== given) { a[2] = I.string(real).handle; dlog("co-op: in-fight name for " + id + ": \"" + given + "\" -> \"" + real + "\""); }
        } catch (x) { dlog("co-op: ! in-fight name: " + x); }
      } }, "UserModel.Setup");
      // name bars: probe (11-04, PC host showed the guest's bar with the host's name) - what the bar is given
      var PNP = byName("PlayerNamePresenter"), pnLogged = 0, ownerDone = {};
      var userFields = function (o, depth, out, path) {
        for (var k = o.class; k; k = k.parent) k.fields.forEach(function (f) {
          if (f.isStatic) return;
          if (f.type.name === "System.Int64" && /user/i.test(f.name)) out.push({ p: o.handle.add(f.offset), name: path + f.name });
          else if (depth > 0 && !f.type.class.isValueType && !/^System\.|String|Subject|Disposable|\[\]|`/.test(f.type.name)) {
            try { var q = o.handle.add(f.offset).readPointer(); if (!q.isNull()) userFields(new I.Object(q), depth - 1, out, path + f.name + "."); } catch (x) {}
          }
        });
        return out;
      };
      var ownerOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coopowner === true; } catch (e) { return false; } };
      var fixOwner = function (c) {
        var key = c.handle.toString(); if (ownerDone[key]) return;
        var cid = String(getter(c, "get_CharacterId")), want = charOwner[cid];
        if (!want) { ownerDone[key] = true; return; }
        var cur = callI64(c, "get_BattleUserId");
        if (cur === want) { ownerDone[key] = true; return; }
        var fs = userFields(c, 1, [], ""), changed = [];
        fs.forEach(function (x) { if (x.p.readS64().toString() === cur) { x.p.writeS64(int64(want)); changed.push(x.name); } });
        var now = callI64(c, "get_BattleUserId");
        ownerDone[key] = true;
        dlog("co-op: HOST: character " + cid + " owner " + cur + " -> " + now + (now === want ? "" : " (wanted " + want + ")") + " via [" + changed.join(", ") + "]" +
             (now === want ? "" : "; user fields seen: " + fs.map(function (x) { return x.name; }).join(", ").slice(0, 600)));
      };
      if (PNP) PNP.methods.filter(function (m) { return m.name === "Setup"; }).forEach(function (m) {
        dlog("co-op: name bar " + sig(m));
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          // 11-04: crashed the game 3.5 s later (uncaught game exception); off unless "coopowner": true
          if (iAmHost && hostFight && (roomStatus === "Battle" || roomStatus === "Ready") && (ownerOn() || usersAdded)) try { fixOwner(new I.Object(a[1])); } catch (x) { dlog("co-op: ! owner fix: " + x); }
          if (roomStatus !== "Battle" && roomStatus !== "Ready" || pnLogged >= 8) return;
          pnLogged++;
          var parts = [];
          for (var i = 1; i <= m.parameterCount; i++) {
            try { var o = new I.Object(a[i]), bu = ""; try { bu = " battleUser " + callI64(o, "get_BattleUserId"); } catch (x) {} try { bu += " character " + String(getter(o, "get_CharacterId")); } catch (x) {} try { bu += " unique " + String(getter(o, "get_UniqueId")); } catch (x) {} parts.push(o.class.name + bu); }
            catch (x) { parts.push(String(a[i])); }
          }
          dlog("co-op: name bar Setup(" + parts.join(", ") + ")");
        } });
      });

      // guest: a request the host's engine never answers keeps that character's buttons grey; release it after 1 s
      // 11-04: off unless "coopguestrelease": true - the phone crashed right after a fight it was releasing requests in
      var releaseOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^\uFEFF/, "")).coopguestrelease === true; } catch (e) { return false; } };
      var sentSeen = {}, freed = 0;
      setInterval(function () {
        if (iAmHost || roomStatus !== "Battle" || !releaseOn()) { sentSeen = {}; return; }
        I.perform(function () {
          try {
            var mgr = CMc.method("get_Instance").invoke(); if (!mgr || mgr.handle.isNull()) return;
            var col = mgr.method("get_SendingEntities").invoke(), n = Number(col.method("get_Count").invoke()), now = Date.now(), live = {};
            for (var i = 0; i < n; i++) {
              var e = col.method("get_Item", 1).invoke(i); if (!e || e.handle.isNull()) continue;
              var k = e.handle.toString(); live[k] = true;
              if (sentSeen[k] === undefined) { sentSeen[k] = now; continue; }
              if (now - sentSeen[k] < 1000) continue;
              var ri = e.method("get_RequestIndex").invoke();
              mgr.method("RemoveSendingCommandEntity").invoke(e.method("get_CommandEntityType").invoke(), e.method("get_BattleUserId").invoke(), ri);
              delete sentSeen[k]; freed++;
              dlog("co-op: guest request " + ri + " (" + e.class.name + ") unanswered for 1 s - released (#" + freed + ")");
            }
            Object.keys(sentSeen).forEach(function (k) { if (!live[k]) delete sentSeen[k]; });
          } catch (x) { dlog("co-op: ! stuck requests: " + x); }
        }, "main");
      }, 250);
      // 11-18: no speed button on the host (it sat on top of the co-op chat button). A server-run co-op fight has none;
      // the host's fight, with its battle server off, got one. HUD.SetupAsync's state machine (a struct: MoveNext gets
      // the unboxed data) has its canChangeBattleSpeed cleared before its first step. "coophostspeed": true keeps it.
      // Same on PC (ffec-coop-host-fix.js) and iOS.
      (function () {
        var SM = img.classes.filter(function (k) {
          return /^<SetupAsync>d__/.test(k.name) && k.declaringClass && k.declaringClass.name === "HUD" && k.fields.some(function (f) { return f.name === "canChangeBattleSpeed"; });
        })[0];
        if (!SM) { dlog("co-op: ! no HUD.SetupAsync state machine (speed button left as the game sets it)"); return; }
        var fo = function (n) { var f = SM.fields.filter(function (x) { return x.name === n; })[0]; return f ? f.offset - (SM.isValueType ? 0x10 : 0) : -1; };
        var stO = fo("<>1__state"), ccO = fo("canChangeBattleSpeed"), mn = SM.methods.filter(function (m) { return m.name === "MoveNext" && m.parameterCount === 0; })[0];
        if (stO < 0 || ccO < 0 || !mn) { dlog("co-op: ! HUD.SetupAsync state machine: fields/MoveNext not found"); return; }
        var keep = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coophostspeed === true; } catch (e) { return false; } };
        dlog("co-op: speed button: " + SM.name + " state @0x" + stO.toString(16) + ", canChangeBattleSpeed @0x" + ccO.toString(16));
        Interceptor.attach(mn.virtualAddress, { onEnter: function (a) {
          try {
            if (!(hostFight && iAmHost) || keep()) return;
            if (a[0].add(stO).readS32() !== -1 || a[0].add(ccO).readU8() === 0) return;
            a[0].add(ccO).writeU8(0);
            dlog("co-op: HOST: speed button hidden");
          } catch (e) { dlog("co-op: ! speed button: " + e); }
        } });
      })();
      // 11-18: the host's co-op fight runs at 1x. Trace: the host's ATB filled twice as fast as the guest's (2.0 s of game
      // time per real second). The host's fight is a local one, so BattleSystem.ApplyBattleSpeedIndex applied the
      // player's saved battle speed (x2) to the Event time layer; a server-run co-op fight has no speed and the guest runs
      // at 1x. In a hosted co-op fight the game's own BattleSystem.ResetEventTime puts it back to 1x right after. The
      // saved setting is not changed (solo fights keep it). "coophostspeed": true keeps the host's speed. Same on iOS (B14).
      (function () {
        var BS = cls("Command.Battle.BattleSystem");
        var ap = BS.methods.filter(function (m) { return m.name === "ApplyBattleSpeedIndex" && m.parameterCount === 0; })[0];
        var rs = BS.methods.filter(function (m) { return m.name === "ResetEventTime" && m.parameterCount === 0; })[0];
        if (!ap || !rs) { dlog("co-op: ! host 1x speed not installed (ApplyBattleSpeedIndex " + !!ap + ", ResetEventTime " + !!rs + ")"); return; }
        var reset = new NativeFunction(rs.virtualAddress, "void", ["pointer", "pointer"]), nLog = 0;
        var keep = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coophostspeed === true; } catch (e) { return false; } };
        Interceptor.attach(ap.virtualAddress, {
          onEnter: function (a) { this.bs = a[0]; },
          onLeave: function () {
            try {
              if (!(hostFight && iAmHost) || keep()) return;
              reset(this.bs, rs.handle);
              if (nLog++ < 6) dlog("co-op: HOST: battle speed kept at 1x for the co-op fight");
            } catch (e) { dlog("co-op: ! host 1x speed: " + e); }
          }
        });
        dlog("co-op: host 1x speed installed");
      })();
      // 11-18: guests can change stance. TacticsCommandEntity.CheckCancel drops a stance change unless its character is
      // the *current* control character, and "current" means this game's own player: on the host a guest's character
      // never is, so every guest stance change was dropped (on every host). While the host checks a guest's stance
      // command, that question is answered for the guest (its game only sends it for the character it controls); the
      // other checks stay the game's. "coopstance": false turns this off. Same on PC (ffec-coop-host-fix.js 9) and iOS.
      (function () {
        var TCk = cls("Command.Battle.TacticsCommandEntity"), cc = TCk.methods.filter(function (m) { return m.name === "CheckCancel" && m.parameterCount === 0; })[0];
        var buF = null; for (var k0 = TCk; k0 && !buF; k0 = k0.parent) buF = k0.fields.filter(function (f) { return f.name === "<BattleUserId>k__BackingField"; })[0] || null;
        var ctl = img.classes.filter(function (k) { return k.name === "Character" || k.name === "PlainCharacter"; }).map(function (k) {
          return k.methods.filter(function (x) { return x.name === "get_IsCurrentControlCharacter" && x.parameterCount === 0; })[0];
        }).filter(function (m) { return !!m; });
        var can = null; try { can = cls("Command.Battle.TacticsModel").methods.filter(function (m) { return m.name === "CanChangeTactics" && m.parameterCount === 0; })[0]; } catch (e) {}
        if (!cc || !buF || !ctl.length) { dlog("co-op: ! guest stance fix not installed (CheckCancel " + !!cc + ", user field " + !!buF + ", control checks " + ctl.length + ")"); return; }
        var on = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coopstance !== false; } catch (e) { return true; } };
        var cur = null, nLog = 0;
        Interceptor.attach(cc.virtualAddress, {
          onEnter: function (a) {
            cur = null;
            if (!(hostFight && iAmHost) || !on()) return;
            var bu = a[0].add(buF.offset).readS64().toString();
            if (bu === myId() || bu === "0" || bu === "-1") return;
            cur = { bu: bu, ctl: null, can: null };
          },
          onLeave: function (r) {
            var c = cur; cur = null;
            if (!c || nLog >= 30) return;
            nLog++;
            dlog("co-op: HOST: guest stance change from " + c.bu + " (" + roomName(c.bu) + "): " + ((r.toInt32() & 1) ? "still refused" : "allowed") +
              " (control check " + (c.ctl === null ? "not asked" : c.ctl ? "answered yes for the guest" : "yes") + ", stance gauge ready " + (c.can === null ? "?" : c.can) + ")");
          }
        });
        ctl.forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onLeave: function (r) {
            if (!cur) return;
            if (r.toInt32() & 1) { if (cur.ctl === null) cur.ctl = false; return; }
            r.replace(ptr(1)); cur.ctl = true;
          } });
        });
        if (can) Interceptor.attach(can.virtualAddress, { onLeave: function (r) { if (cur) cur.can = !!(r.toInt32() & 1); } });
        dlog("co-op: guest stance fix installed (" + ctl.length + " control checks)");
      })();
      // 11-18: a guest that loads late still skips the intro. The intro-skip vote closes on the first player's skip and
      // the game then deletes it; a guest whose intro starts after that (it loaded slower than the host) waits for a vote
      // that no longer exists: it played the whole intro and its own skip did nothing. The finished vote is remembered;
      // when this game's intro starts (or its skip is tapped) after it, the vote is made and finished again locally, so
      // the intro skips. "coopskiplate": false turns this off. Same on PC (ffec-coop-host-fix.js 8) and iOS.
      (function () {
        var VMk = cls("Command.Battle.VoteModel"), CSk = cls("Command.Battle.CutsceneSkipperPresenter");
        var fm = function (k, n, c) { return k.methods.filter(function (m) { return m.name === n && m.parameterCount === c; })[0]; };
        var vS = fm(VMk, "OnVoteStart", 3), vF = fm(VMk, "OnVoteFinish", 3), beg = fm(CSk, "Begin", 0);
        var tap = CSk.methods.filter(function (m) { return /^<Awake>b__\d+_1$/.test(m.name) && m.parameterCount === 1; })[0];
        if (!vS || !vF || !beg) { dlog("co-op: ! late-guest skip not installed (OnVoteStart " + !!vS + ", OnVoteFinish " + !!vF + ", Begin " + !!beg + ")"); return; }
        var SKIP = 4;   // VoteType.WaveEnterCutsceneSkip
        var on = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).coopskiplate !== false; } catch (e) { return true; } };
        var fStart = new NativeFunction(vS.virtualAddress, "void", ["pointer", "int", "int64", "int", "pointer"]);
        var fFinish = new NativeFunction(vF.virtualAddress, "void", ["pointer", "int", "int64", "int64", "pointer"]);
        var done = null, replaying = false, open = false;   // open: this game's intro skip button is up (Begin, not yet End)
        var endM = fm(CSk, "End", 0);
        // the vote alone didn't end the intro (11-18 test): the intro cutscene is also stopped, as the skip does
        var CMk = null; try { CMk = cls("Command.Cutscene.CutsceneManager"); } catch (e) {}
        var cmStop = CMk ? fm(CMk, "Stop", 0) : null, cmInst = null;
        if (CMk) CMk.methods.filter(function (m) { return m.name === "PlayAsync" || m.name === "PlayHoldAsync"; }).forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) { cmInst = a[0]; } });
        });
        var fStop = cmStop ? new NativeFunction(cmStop.virtualAddress, "void", ["pointer", "pointer"]) : null;
        Interceptor.attach(cls("Command.Battle.BattleSceneBehaviour").method("OnBeginExecute").virtualAddress, { onEnter: function () { done = null; open = false; } });
        if (endM) Interceptor.attach(endM.virtualAddress, { onEnter: function () { open = false; } });
        Interceptor.attach(vF.virtualAddress, { onEnter: function (a) {
          if (replaying || a[1].toInt32() !== SKIP) return;
          done = { vm: a[0], key: int64(a[2].toString()), result: int64(a[3].toString()), at: Date.now(), used: false, tapped: false };
          // the vote closed while this game's intro was already up (the host's skip came in during it): if the game hasn't
          // ended the intro itself 700 ms later, skip it here (before, this case needed a tap)
          if (open && endM) { var d0 = done; setTimeout(function () { if (open && done === d0) replay("vote closed during this game's intro"); }, 700); }
        } });
        var replay = function (why) {
          if (!done || done.used || Date.now() - done.at > 60000 || alone() || !on()) return;
          done.used = true;
          var d = done;
          I.perform(function () {
            replaying = true;
            try { fStart(d.vm, SKIP, d.key, 0, vS.handle); fFinish(d.vm, SKIP, d.key, d.result, vF.handle); if (fStop && cmInst) fStop(cmInst, cmStop.handle); dlog(("co-op: intro skipped here too (" + why + ": the skip vote had closed " + (Date.now() - d.at) + " ms earlier, before this game's intro began)") + (fStop && cmInst ? ", intro cutscene stopped" : ", ! no cutscene to stop")); }
            catch (e) { dlog("co-op: ! late-guest skip: " + e); }
            replaying = false;
          }, "main");
        };
        Interceptor.attach(beg.virtualAddress, { onEnter: function () {
          open = true;
          if (!done || done.used) return;
          setTimeout(function () { replay("intro began late"); }, 700);
        } });
        if (tap) Interceptor.attach(tap.virtualAddress, { onLeave: function () { if (done && done.used && !done.tapped) { done.tapped = true; done.used = false; } replay("skip tapped late"); } });
        dlog("co-op: late-guest skip installed (tap handler " + (tap ? tap.name : "not found") + ")");
      })();
      // 11-18: co-op timing trace (a guest's attack animation came ~2 s after its target had died, iPad host). In a co-op
      // fight, host or guest, every command this game runs is logged with its number, type, owner (character unique id)
      // and player, and every player input as it is queued (requestIndex >= 0). The same numbers on two devices line up
      // the host's and the guest's timelines. Logged as "co-op: [trace]"; at most 1500 lines a fight.
      // Off unless "cooptrace": true. Same trace on iOS (ffec-coopfight-logic.js B12).
      (function () {
        var CEk = cls("Command.Battle.CommandEntity"), CMk = cls("Command.Battle.CommandManager");
        var off = function (n) { for (var k = CEk; k; k = k.parent) { var f = k.fields.filter(function (x) { return x.name === n; })[0]; if (f) return f.offset; } return -1; };
        var oO = off("<OwnerId>k__BackingField"), oU = off("<BattleUserId>k__BackingField"), oR = off("<RequestIndex>k__BackingField"), oX = off("<ExecuteNumber>k__BackingField");
        if (oO < 0 || oU < 0 || oR < 0 || oX < 0) { dlog("co-op: ! trace not installed (CommandEntity fields)"); return; }
        var trOn = function () { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).cooptrace === true; } catch (e) { return false; } };
        var names = {}, n = 0, on = false, t0 = 0;
        var nameOf = function (p) { var k = p.readPointer().toString(); if (!names[k]) { try { names[k] = new I.Object(p).class.name.replace(/CommandEntity$/, ""); } catch (e) { names[k] = "?"; } } return names[k]; };
        var line = function (what, p) {
          if (!on || n >= 1500) return;
          n++;
          dlog("co-op: [trace] +" + (Date.now() - t0) + " " + what + " #" + p.add(oX).readS32() + " " + nameOf(p) + " owner " + p.add(oO).readS32() +
            " user " + p.add(oU).readS64().toString().slice(-4) + " req " + p.add(oR).readS32() + (n === 1500 ? " (no more this fight)" : ""));
        };
        Interceptor.attach(cls("Command.Battle.BattleSceneBehaviour").method("OnBeginExecute").virtualAddress, { onEnter: function () {
          on = !alone() && trOn(); n = 0; t0 = Date.now();
          if (on) dlog("co-op: [trace] fight start; times are ms from here, user = last 4 digits");
        } });
        CEk.methods.filter(function (m) { return m.name === "Invoke" && m.parameterCount === 0; }).forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            try { line("run", a[0]); if (on && nameOf(a[0]) === "BattleEnd") setTimeout(function () { on = false; }, 3000); } catch (e) {}
          } });
        });
        CMk.methods.filter(function (m) { return (m.name === "Add" && m.parameterCount === 2) || m.name === "AddSendingCommandEntityLocal" || m.name === "AddReserveEntitiesLocal"; }).forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            try { if (on && !a[1].isNull() && a[1].add(oR).readS32() >= 0) line("input " + m.name, a[1]); } catch (e) {}
          } });
        });
        dlog("co-op: trace installed");
      })();
      dlog("co-op: host mode ready (switch coophost: " + hostOn() + ")");
    } catch (e) { dlog("co-op: ! host mode not installed: " + (e.stack || e)); }
    dlog("hooks installed");
  }); }, 25000);
})();


// ---- Dungeon Ranking (ScoreDungeon) fix: make dungeon-ranking fights playable on-device, with carry-over and real scores.
// Reunion's private servers have no battle server, so dungeon-ranking fights 400 on room/solo/create -> "Under maintenance".
// Two parts, both under the "scoredungeon" switch (default on):
//   1. ENTRY ([score-dungeon]) - force the SetupBattleAsync branch so the fight loads on-device (PC's scoreboss).
//   2. END   ([dungeon-end])   - run ScoreDungeon's BattleEndAsync as Crisis's, so the party's HP/ATB/Limit/gauge carry
//      over between fights and the fight's own battle_input (real scores) is sent; tag the request dungeonType=3 so it
//      files under Dungeon Ranking. This is PC's ffec-dungeon-keep-party / scoreend.
// Not recoverable locally (battle-server only, same as PC): the dungeon-clear bonuses (Clear/Boss Takedown/Speed/Score
// Buff) and the final "super" boss's boosted value. Per-fight scores, carry-over and the Crisis-Level escalation do work.

// ---- part 1: ENTRY. In <SetupBattleAsync>d__1.MoveNext, for ScoreDungeon (DungeonType==3) the game sets
// SetupParameter.usesBattleServer (strb [,#0x42]) = 1 -> the battle-server room. We force the DungeonType register != 3 at
// the `cmp w?,#3` so b.ne is always taken -> the generic local path (same as Reunion's PC `cmp [rax+0x20],3; jne->jmp`).
(function scoreDungeonEntry() {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function dlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [score-dungeon] " + s + "\n"); f.close(); } catch (e) {} }
  function enabled() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).scoredungeon !== false; } catch (e) { return true; } }
  var I = globalThis.Il2Cpp;
  if (!I) { dlog("no Il2Cpp bridge"); return; }
  setTimeout(function () { I.perform(function () {
    try {
      var img = I.domain.assembly("Assembly-CSharp").image;
      var sm = null; img.classes.forEach(function (k) { if (k.name === "<SetupBattleAsync>d__1") sm = k; });
      var mn = sm && sm.methods.filter(function (x) { return x.name === "MoveNext"; })[0];
      if (!mn || mn.virtualAddress.isNull()) { dlog("! SetupBattleAsync MoveNext not found"); return; }
      var baseA = mn.virtualAddress;
      // scan: cmp w?,#3 then (within 6) strb w?,[x?,#0x42]
      var found = null, off = 0, cap = 0x2600;
      while (off < cap && !found) {
        var insn; try { insn = Instruction.parse(baseA.add(off)); } catch (e) { break; }
        if (insn.mnemonic === "ret") break;
        if (insn.mnemonic === "cmp" && /\bw\d+, #(0x)?3\b/.test(insn.opStr || "")) {
          var reg = (insn.opStr.match(/^(w\d+)/) || [])[1];
          var p = baseA.add(off + insn.size), ok = false;
          for (var i = 0; i < 6; i++) { var n2; try { n2 = Instruction.parse(p); } catch (e) { break; }
            if (n2.mnemonic === "strb" && /#(0x)?42\]/.test(n2.opStr || "")) { ok = true; break; } p = p.add(n2.size); }
          if (ok && reg) found = { off: off, reg: reg, xreg: "x" + reg.slice(1) };
        }
        off += insn.size;
      }
      if (!found) { dlog("! branch (cmp w?,#3 -> strb [,#0x42]) not found"); return; }
      dlog("branch @ MoveNext+0x" + found.off.toString(16) + " (DungeonType in " + found.reg + ")");
      var n = 0;
      Interceptor.attach(baseA.add(found.off), { onEnter: function () {
        if (!enabled()) return;
        try { if (this.context[found.xreg].toUInt32() === 3) { this.context[found.xreg] = ptr(0); if (n++ < 10) dlog("ScoreDungeon fight -> local (PC-style branch force)"); } }
        catch (e) { if (n++ < 3) dlog("! force: " + e); }
      } });
      dlog("ready (on): branch forced to the local path.");
    } catch (e) { dlog("! setup: " + (e.stack || e)); }
  }); }, 9000);
})();

// ---- part 2: END. Redirect DungeonTypeScoreDungeonBehaviour.BattleEndAsync -> DungeonTypeCrisisBehaviour.BattleEndAsync
// (both derive from DungeonTypeAnotherBehaviourBase, same signature, Crisis uses only base fields). ScoreDungeon's own end
// reads the party back from battle_info (only the battle server fills it -> party resets) and copies the reply's
// battle_input over the fight's numbers (-> 0 scores); Crisis's end keeps the party (carry-over) and sends the fight's own
// battle_input (real scores). Crisis tags the request dungeonType=Crisis(2); for a ScoreDungeon fight we force it to 3.
(function scoreDungeonEnd() {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function dlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [dungeon-end] " + s + "\n"); f.close(); } catch (e) {} }
  function enabled() { try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).scoredungeon !== false; } catch (e) { return true; } }
  var I = globalThis.Il2Cpp;
  if (!I) { dlog("no bridge"); return; }
  setTimeout(function () { I.perform(function () {
    try {
      if (!enabled()) { dlog("off"); return; }
      var img = I.domain.assembly("Assembly-CSharp").image;
      function resolve(full) {
        var c = null; try { c = img.tryClass(full); } catch (e) {}
        if (c && c.handle && !c.handle.isNull()) return c;
        var short = full.slice(full.lastIndexOf(".") + 1), hit = null;
        I.domain.assemblies.forEach(function (a) { try { a.image.classes.forEach(function (k) { if (!hit && k.name === short) hit = k; }); } catch (e) {} });
        return hit;
      }
      function method(k, nm) { for (var c = k; c; c = c.parent) { var x = c.methods.filter(function (y) { return y.name === nm; })[0]; if (x) return x; } return null; }

      var SD = resolve("Command.Dungeon.DungeonTypeScoreDungeonBehaviour");
      var CR = resolve("Command.Dungeon.DungeonTypeCrisisBehaviour");
      if (!SD || !CR) { dlog("! behaviour classes missing (SD=" + !!SD + " CR=" + !!CR + ")"); return; }
      var sdM = method(SD, "BattleEndAsync"), crM = method(CR, "BattleEndAsync");
      if (!sdM || !crM || sdM.virtualAddress.isNull() || crM.virtualAddress.isNull()) { dlog("! BattleEndAsync missing"); return; }

      // flag: at Crisis's BattleEndAsync entry, is `this` actually a ScoreDungeon behaviour (redirected)?
      var isSD = false, nFlag = 0;
      Interceptor.attach(crM.virtualAddress, { onEnter: function (a) {
        try { var nm = new I.Object(a[0]).class.name; isSD = (nm === "DungeonTypeScoreDungeonBehaviour"); if (nFlag++ < 4) dlog("BattleEndAsync this=" + nm + " -> ScoreDungeon=" + isSD); }
        catch (e) { isSD = false; }
      } });

      // force dungeonType=3 (ScoreDungeon) on the outgoing another/battle/end request for ScoreDungeon fights
      var PAE = resolve("Command.ApiNetwork.Api.PvtAnotherBattleEnd");
      var paeRA = PAE && method(PAE, "RequestAsync");
      if (paeRA && !paeRA.virtualAddress.isNull()) {
        var nFix = 0;
        Interceptor.attach(paeRA.virtualAddress, { onEnter: function (a) {
          try {
            if (!isSD) return;
            var req = a[0].add(0x80).readPointer();           // PostPvtAnotherBattleEndRequest
            if (req.isNull()) return;
            var was = req.add(0x58).readS32();                 // dungeonType_
            req.add(0x58).writeS32(3);                         // ScoreDungeon -> files under Dungeon Ranking
            if (nFix++ < 6) dlog("outgoing another/battle/end dungeonType was " + was + " -> 3 (ScoreDungeon)");
          } catch (e) { if (nFix++ < 3) dlog("! dungeonType fix: " + e); }
        } });
        dlog("PvtAnotherBattleEnd.RequestAsync hooked for dungeonType fix");
      } else dlog("! PvtAnotherBattleEnd.RequestAsync not found (dungeonType left as Crisis's)");

      // redirect SD.BattleEndAsync -> CR.BattleEndAsync (mirrors PC's jmp)
      dlog("SD.BattleEndAsync @ " + sdM.virtualAddress + "  CR.BattleEndAsync @ " + crM.virtualAddress);
      Interceptor.replace(sdM.virtualAddress, crM.virtualAddress);
      dlog("ready (on): ScoreDungeon BattleEndAsync -> Crisis (carry-over + real battle_input + dungeonType 3).");
    } catch (e) { dlog("! setup: " + (e.stack || e)); }
  }); }, 9500);
})();

// ---- ffec-story-scenes (phone, 11-10): Reunion's Story > Scenes switches (its ffec-core.js "text", "storyskip",
// "storychoice"), by class and method name instead of the PC's addresses.
//  text        Command.Novel.TextTyper: type speed, default speed and new-line wait divided by 3 (by 30 while battle
//              dialogue is being advanced by storyskip). Re-applied at each Play/PlayAsync/SetText.
//  storyskip   Command.Dungeon.DungeonSystem.Update in a story dungeon (main / event / character story, types 1/-2/-3)
//              with the game's own skip allowed: once the scene has started and its SKIP button can be pressed, presses
//              it the game's way (SetStorySkip(true) + DungeonLuaPlayer.Skip(); a movie is stopped). Battle dialogue
//              (BattleScreenTalkPrinterManager) is advanced line by line in solo fights.
//  storychoice SelectionTalkWindow: 0.5 s after a choice window opens in a story dungeon, one of its usable choices is
//              tapped at random. The PC taps with SingleTapButton.ForceTapSteamUICursor, which this build lacks:
//              globalThis.ffecTap (below) finds the button's own tap path.
// All read ffec-features.json live (cached 1 s), off unless true. Logged as [story].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function tlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [story] " + s + "\n"); f.close(); } catch (e) {} }
  var fj = {}, fAt = 0;
  function feat(k) {
    var t = Date.now();
    if (t - fAt > 1000) { fAt = t; try { fj = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    return fj[k];
  }
  function on(k) { return feat(k) === true; }
  var TEXT_X = 3;
  var btalkUntil = 0, ttLast = 0;
  function tdiv() { return btalkUntil > Date.now() ? 30 : on("text") ? TEXT_X : 1; }
  function isStory(t) { return t === 1 || t === -2 || t === -3; }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      var img = I.domain.assembly("Assembly-CSharp").image;
      // ---- a button's tap, the game's way (shared: story_extras.js uses it too). This build has no
      // SingleTapButton.ForceTapSteamUICursor; tried in order: a no-argument tap method on the button's class chain,
      // then OnPointerClick with a left-button PointerEventData.
      var TAPS = ["ForceTapSteamUICursor", "ForceTap", "Tap", "OnTap", "ExecuteTap", "InvokeTap", "Click", "OnClick"];
      var tapWay = {}, dumped = false;
      function pointerData() {   // a fresh one per tap (taps are rare): left button, the current EventSystem
        var ui = I.domain.assembly("UnityEngine.UI").image;
        var PE = ui.class("UnityEngine.EventSystems.PointerEventData"), ES = ui.class("UnityEngine.EventSystems.EventSystem");
        var o = PE.alloc(); o.method(".ctor", 1).invoke(ES.method("get_current").invoke());
        return o;
      }
      globalThis.ffecTap = function (b) {
        var k = b.class.name, w = tapWay[k];
        if (!w) {
          if (!dumped) {
            dumped = true;
            var names = []; for (var c = b.class; c && names.length < 200; c = c.parent) c.methods.forEach(function (m) { if (!m.isStatic && m.parameterCount <= 1) names.push(c.name + "." + m.name + "/" + m.parameterCount); });
            tlog("tap: " + k + " methods: " + names.join(", "));
          }
          for (var c2 = b.class; c2 && !w; c2 = c2.parent) for (var i = 0; i < TAPS.length && !w; i++) { var m = c2.tryMethod(TAPS[i], 0); if (m && !m.isStatic) w = { m: m, how: c2.name + "." + TAPS[i] }; }
          if (!w) for (var c3 = b.class; c3 && !w; c3 = c3.parent) { var p = c3.tryMethod("OnPointerClick", 1); if (p && !p.isStatic) w = { m: p, how: c3.name + ".OnPointerClick", ped: true }; }
          if (!w) throw new Error("no tap method on " + k);
          tapWay[k] = w; tlog("tap: " + k + " via " + w.how);
        }
        if (w.ped) w.m.bind(b).invoke(pointerData()); else w.m.bind(b).invoke();
      };

      // ---- text
      try {
        var tt = img.class("Command.Novel.TextTyper"), ttK = tt.handle, trec = {};
        var recOf = function (h) { var k = h.toString(); return trec[k] || (trec[k] = {}); };
        var FIELDS = [["SetTypeSpeed", "_typeSpeed"], ["SetDefaultTypeSpeed", "_defaultTypeSpeed"], ["SetNewLineWaitSec", "_newLineWaitSec"]];
        FIELDS.forEach(function (fs) {
          var off = tt.field(fs[1]).offset;
          Interceptor.attach(tt.method(fs[0], 1).virtualAddress, {
            onEnter: function (a) { this.o = a[0]; },
            onLeave: function () {
              try {
                var p = this.o;
                if (p.isNull() || !p.readPointer().equals(ttK)) return;
                var v = p.add(off).readFloat(), d = tdiv();
                recOf(p)[fs[1]] = [v, d];
                if (d !== 1) p.add(off).writeFloat(v / d);
              } catch (e) { tlog("! text " + fs[0] + ": " + e); }
            }
          });
        });
        var ensure = function (o) {
          var r = recOf(o.handle), d = tdiv();
          FIELDS.forEach(function (fs) {
            var fl = o.field(fs[1]), v = fl.value, e = r[fs[1]];
            if (!e || Math.abs(v - e[0] / e[1]) > 1e-6) e = r[fs[1]] = [v, 1];
            if (e[1] !== d) { fl.value = e[0] / d; e[1] = d; }
          });
        };
        [["Play", 1], ["PlayAsync", 1], ["SetText", 2]].forEach(function (mn) {
          Interceptor.attach(tt.method(mn[0], mn[1]).virtualAddress, { onEnter: function (a) {
            ttLast = Date.now();
            try { ensure(new I.Object(a[0])); } catch (e) { tlog("! text " + mn[0] + ": " + e); }
          } });
        });
        tlog("text: TextTyper hooks installed");
      } catch (e) { tlog("! text hooks: " + e); }

      // ---- storyskip
      var SS_DELAY_MS = 400, SS_RETRY_MS = 250, SS_STEP_MS = 1700;
      var dsys = null, O_TYPE = -1;
      var shared = function (c, up) {
        var p = c; for (var i = 0; i < up; i++) p = p.parent;
        if (!p || p.name.indexOf("SharedMonoBehaviour") !== 0) throw new Error(c.name + ": SharedMonoBehaviour not " + up + " up");
        return p.method("get_Instance", 0);
      };
      var one = function (g) { var o = g.invoke(); if (o instanceof NativePointer) o = new I.Object(o); return o && !o.isNull() ? o : null; };
      try {
        dsys = img.class("Command.Dungeon.DungeonSystem");
        var getPlayer = shared(img.class("Command.Lua.Dungeon.DungeonLuaPlayer"), 2);
        var getHud = shared(img.class("Command.Dungeon.HUD"), 1);
        var getMovie = shared(img.class("Command.MoviePlayer"), 1);
        O_TYPE = dsys.field("<DungeonType>k__BackingField").offset;
        var O_SKIP = dsys.field("_enableSkip").offset, O_VAL = -1;
        var ssSince = 0, ssLast = 0, ssDone = "", ssWhy = "", ssErrs = 0, ssKey = "", ssKeyAt = 0;
        var note = function (s) { if (s !== ssWhy) { ssWhy = s; tlog("storyskip: " + s); } };
        var attempt = function (s) {
          var hud = one(getHud);
          if (!hud) return note("waiting: no dungeon HUD");
          if (hud.field("_isOpenModal").value) return note("waiting: a menu is open");
          var pres = hud.field("_menuButtonPresenter").value;
          if (pres.isNull()) return note("waiting: no menu buttons");
          var view = pres.field("_view").value;
          if (view.isNull()) return note("waiting: no menu buttons view");
          if (!view.field("<IsDisplayStoryButtons>k__BackingField").value) return note("not offered: the story buttons are hidden");
          var mv = one(getMovie);
          if (mv && mv.method("get_IsExecuting", 0).invoke()) {
            new I.Object(s).method("SetStorySkip", 1).invoke(true);
            mv.method("Stop", 0).invoke();
            ssWhy = ""; tlog("storyskip: movie stopped");
            return;
          }
          var p = one(getPlayer);
          if (!p) return note("waiting: no scene player");
          var an = p.field("<CurrentAssetName>k__BackingField").value;
          var key = (an.isNull() ? "?" : an.content) + " #" + p.field("<CurrentExecuteIndex>k__BackingField").value;
          if (key === ssDone) return;
          if (p.field("_executingSkip").value) return;
          if (!p.method("get_IsExecuting", 0).invoke()) return note("waiting: " + key + " is not running");
          var now = Date.now();
          if (key !== ssKey) { ssKey = key; ssKeyAt = now; }
          var btn = view.method("get_StorySkipButton", 0).invoke();
          if (btn instanceof NativePointer) btn = btn.isNull() ? null : new I.Object(btn);
          if (!btn || btn.isNull() || !btn.method("get_isActiveAndEnabled", 0).invoke() || !btn.method("get_IsEnabled", 0).invoke()) return note("waiting: " + key + " - the SKIP button cannot be pressed yet");
          if (ttLast < ssKeyAt && now - ssKeyAt < SS_STEP_MS) return note("waiting: " + key + " has not started (no text yet)");
          new I.Object(s).method("SetStorySkip", 1).invoke(true);
          var ok = p.method("Skip", 0).invoke();
          if (!ok) return note(key + ": the game refused the skip");
          ssWhy = ""; ssDone = key;
          tlog("storyskip: " + key + " skipped (" + (now - ssKeyAt) + " ms into the step, text " + (ttLast >= ssKeyAt ? "seen" : "never") + ")");
        };
        Interceptor.attach(dsys.method("Update", 0).virtualAddress, { onEnter: function (a) {
          if (!on("storyskip")) { ssSince = 0; return; }
          try {
            var s = a[0], t = s.add(O_TYPE).readS32();
            if (!isStory(t)) { ssSince = 0; return; }
            var rp = s.add(O_SKIP).readPointer();
            if (rp.isNull()) { ssSince = 0; return; }
            if (O_VAL < 0) O_VAL = new I.Object(rp).class.field("value").offset;
            if (rp.add(O_VAL).readU8() === 0) { ssSince = 0; ssDone = ""; ssWhy = ""; return; }
            var now = Date.now();
            if (!ssSince) ssSince = now;
            if (now - ssSince < SS_DELAY_MS || now - ssLast < SS_RETRY_MS) return;
            ssLast = now;
            attempt(s);
          } catch (e) { if (ssErrs++ < 5) tlog("! storyskip: " + e); }
        } });
        tlog("storyskip: hooks installed");
      } catch (e) { tlog("! storyskip hooks: " + e); }

      // ---- storychoice
      try {
        var SEL_DELAY_MS = 500;
        var stw = img.class("Command.Dungeon.SelectionTalkWindow"), getDsys = shared(dsys, 1);
        var selM = stw.methods.filter(function (m) { return /^<SelectionObservable>b__/.test(m.name); })[0];
        if (!selM) throw new Error("no SelectionTalkWindow.<SelectionObservable> lambda");
        var selWin = "", selAt = 0;
        Interceptor.attach(selM.virtualAddress, { onEnter: function (a) { selWin = a[0].toString(); selAt = Date.now(); } });
        Interceptor.attach(stw.method("Update", 0).virtualAddress, { onEnter: function (a) {
          if (!selWin || a[0].toString() !== selWin || Date.now() - selAt < SEL_DELAY_MS) return;
          selWin = "";
          if (!on("storychoice")) return;
          try {
            var d = one(getDsys);
            if (!d || !isStory(d.handle.add(O_TYPE).readS32())) return;
            var arr = new I.Object(a[0]).field("_buttonInstances").value;
            if (!arr || arr.isNull()) return;
            var ok = [];
            for (var i = 0; i < arr.length; i++) {
              var b = arr.get(i);
              if (!b || b.isNull() || !b.method("get_IsActive", 0).invoke()) continue;
              if (b.class.name !== "SelectionTalkButton") { tlog("storychoice: choice window has a " + b.class.name + " - left to the player"); return; }
              var tb = b.method("get_ButtonTarget", 0).invoke();
              if (!tb || tb.isNull() || tb.method("get_IsLocked", 0).invoke() || !tb.method("get_IsEnabled", 0).invoke()) continue;
              ok.push(tb);
            }
            if (!ok.length) { tlog("storychoice: choice window with no usable choice - left to the player"); return; }
            var k = Math.floor(Math.random() * ok.length);
            globalThis.ffecTap(ok[k]);
            tlog("storychoice: choice " + (k + 1) + " of " + ok.length + " picked at random");
          } catch (e) { tlog("! storychoice: " + e); }
        } });
        tlog("storychoice: hooks installed (" + selM.name + ")");
      } catch (e) { tlog("! storychoice hooks: " + e); }

      // ---- storyskip: battle dialogue, solo fights only
      try {
        var BTALK_FIRST_MS = 60, BTALK_RETRY_MS = 120, BTALK_TRIES = 25, BTALK_ARM_TRIES = 6, BTALK_FAST_MS = 8000;
        var skc = img.class("Command.Battle.CutsceneSkipperPresenter"), skipper = false;
        Interceptor.attach(skc.method("Awake").virtualAddress, { onEnter: function () { skipper = true; } });
        Interceptor.attach(skc.method("OnDestroy").virtualAddress, { onEnter: function () { skipper = false; } });
        var btm = img.class("Command.Battle.BattleScreenTalkPrinterManager");
        btm.field("_waitInput");
        var awakeM = btm.methods.filter(function (m) { return /^<AwakeInternal>b__/.test(m.name) && m.parameterCount === 1; })[0];
        if (!awakeM) throw new Error("no <AwakeInternal> lambda");
        var bdc = null, talkM = null;
        btm.nestedClasses.forEach(function (c) { if (talkM) return; var m = c.methods.filter(function (x) { return x.name === "<TalkAsync>b__1"; })[0]; if (m) { bdc = c; talkM = m; } });
        if (!talkM) throw new Error("no <TalkAsync>b__1");
        var solo = function () { return typeof globalThis.ffecRealSolo !== "function" || globalThis.ffecRealSolo(); };
        var bOn = function () { return on("storyskip") && solo(); };
        var bmgr = null, bgen = 0, bline = 0;
        var waiting = function () { var rp = bmgr.field("_waitInput").value; return !rp.isNull() && rp.method("get_Value", 0).invoke(); };
        var step = function (gen, n, tapped) {
          setTimeout(function () {
            I.perform(function () {
              if (gen !== bgen || !bmgr) return;
              try {
                if (!skipper || !bOn()) return;
                if (!waiting()) {
                  if (!tapped && n < BTALK_ARM_TRIES) return step(gen, n + 1, false);
                  if (!tapped) tlog("storyskip: battle dialogue line " + bline + " never waited - nothing sent");
                  return;
                }
                if (n >= BTALK_TRIES) return tlog("storyskip: battle dialogue line " + bline + " still waiting after " + BTALK_TRIES + " tries - left to the player");
                btalkUntil = Date.now() + BTALK_FAST_MS;
                awakeM.bind(bmgr).invoke(NULL);
                if (!tapped && bline <= 3) tlog("storyskip: battle dialogue line " + bline + " waiting - tapped (check " + n + ")");
                step(gen, n + 1, true);
              } catch (e) { tlog("! battle dialogue tap: " + e); }
            }, "main");
          }, n === 0 ? BTALK_FIRST_MS : BTALK_RETRY_MS);
        };
        [["PlayTalkAsync", "mid-battle"], ["PlayTimingTalkAsync", "wave start/end"]].forEach(function (mw) {
          Interceptor.attach(btm.method(mw[0]).virtualAddress, { onEnter: function (a) {
            if (!bOn()) return;
            try { bmgr = new I.Object(a[0]); bline = 0; btalkUntil = Date.now() + BTALK_FAST_MS; tlog("storyskip: battle dialogue (" + mw[1] + ") - advancing by itself"); }
            catch (e) { tlog("! battle dialogue start: " + e); }
          } });
        });
        Interceptor.attach(talkM.virtualAddress, { onEnter: function (a) {
          if (!bOn() || !skipper) return;
          try {
            if (!bmgr) bmgr = new I.Object(a[0]).field("<>4__this").value;
            bline++; bgen++; btalkUntil = Date.now() + BTALK_FAST_MS;
            step(bgen, 0, false);
          } catch (e) { tlog("! battle dialogue line: " + e); }
        } });
        tlog("storyskip: battle dialogue hooks installed (" + awakeM.name + ", " + bdc.name + ")");
      } catch (e) { tlog("! storyskip battle dialogue hooks: " + e); }
      tlog("ready (text " + on("text") + ", storyskip " + on("storyskip") + ", storychoice " + on("storychoice") + ")");
    }, "main");
  }
  setTimeout(install, 30000);
})();

// ---- ffec-story-extras (phone, 11-10): Reunion's Story > Story Battles and Story Screen switches, by class and method
// name instead of the PC's addresses and byte checks (ffec-story-retry.js, ffec-story-dungeon-speed.js,
// ffec-story-chapter-names.js, ffec-story-heading.js).
//  storyretry    "retry" | "quit" | anything else = ask. A story dungeon's GameOverAsync (the DungeonType*Story*Behaviour
//                classes) arms it for 30 s; the next SimpleModalPresenter set up is the "Retry?" box, and its Retry
//                (_positiveButton) or Quit (_negativeButton) is tapped (globalThis.ffecTap, story_scenes.js) until it closes.
//  dungeonspeed  DungeonSystem.EnableChangeMoveSpeed answers true in a story dungeon while the player has the controls
//                (InputController.get_CharacterControlEnable, fresh within 1 s) and the game's map-change flag is clear,
//                so the game's Dungeon Movement Speed option applies; its Options window there gets the Dungeon tab.
//                PC-only bit dropped: the hosts-file check (the phone only plays on our servers).
//  chapternames  each chapter in the Story screen's chapter dropdown shows "N  ◆  <chapter name>". PC hooks OnDropdownOpen,
//                which 1.7.1 lacks: renamed after the screen opens, after a chapter change and when the dropdown opens.
//  storyheading  StorySelectScreenPresenter.get_HeaderTitle: the selected story title's name instead of "Story".
// Read live from ffec-features.json (cached 1 s), off unless set. Logged as [story].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec";
  var FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function tlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [story] " + s + "\n"); f.close(); } catch (e) {} }
  var fj = {}, fAt = 0;
  function feat(k) {
    var t = Date.now();
    if (t - fAt > 1000) { fAt = t; try { fj = JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {} }
    return fj[k];
  }
  function on(k) { return feat(k) === true; }
  function retryChoice() { var v = feat("storyretry"); return v === "retry" || v === "quit" ? v : ""; }
  function isStory(t) { return t === 1 || t === -2 || t === -3; }

  function install() {
    var I = globalThis.Il2Cpp;
    if (!I) { tlog("NOT installed: no Il2Cpp bridge"); return; }
    I.perform(function () {
      var img = I.domain.assembly("Assembly-CSharp").image;
      // classes whose namespace this build's names don't tell us: found once by their short name
      var WANT = { StorySelectScreenPresenter: 1, SimpleModalPresenter: 1, InputController: 1 }, byName = {}, storyBeh = [];
      img.classes.forEach(function (c) {
        if (WANT[c.name] && !byName[c.name]) byName[c.name] = c;
        if (/^DungeonType.*Story.*Behaviour$/.test(c.name) && c.tryMethod("GameOverAsync")) storyBeh.push(c);
      });
      tlog("classes: " + Object.keys(WANT).map(function (k) { return k + "=" + (byName[k] ? byName[k].type.name : "MISSING"); }).join(", ") +
           "; game over in " + storyBeh.map(function (c) { return c.name; }).join(", "));

      // ---- storyretry
      try {
        var SMP = byName.SimpleModalPresenter; if (!SMP) throw new Error("no SimpleModalPresenter");
        if (!storyBeh.length) throw new Error("no story dungeon GameOverAsync");
        var ARM_MS = 30000, FIRST_MS = 500, STEP_MS = 250, TRIES = 20, armedAt = 0, armedBy = "", fails = 0;
        var step = function (p, what, n) {
          setTimeout(function () {
            I.perform(function () {
              try {
                if (p.method("get_IsClosed").invoke()) { tlog("storyretry: defeated in a story battle - " + what + " pressed"); return; }
                if (n >= TRIES) { tlog("storyretry: box still open after " + TRIES + " tries - left to the player"); return; }
                var v = p.field("_simpleModalView").value;
                if (!v.isNull()) {
                  var b = v.field(what === "Retry" ? "_positiveButton" : "_negativeButton").value;
                  if (!b.isNull()) globalThis.ffecTap(b);
                }
                step(p, what, n + 1);
              } catch (e) { if (fails++ < 8) tlog("storyretry: press failed: " + e); }
            }, "main");
          }, n === 0 ? FIRST_MS : STEP_MS);
        };
        storyBeh.forEach(function (c) {
          Interceptor.attach(c.method("GameOverAsync").virtualAddress, { onEnter: function () {
            if (retryChoice()) { armedAt = Date.now(); armedBy = c.name; tlog("storyretry: " + c.name + " game over - armed"); }
          } });
        });
        var setups = SMP.methods.filter(function (m) { return /^Setup(WithSubDescription|WithUpdateColor)?$/.test(m.name) && !m.isStatic; });
        setups.forEach(function (m) {
          Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
            if (!armedAt || Date.now() - armedAt > ARM_MS) return;
            var c = retryChoice(); if (!c) return;
            armedAt = 0;
            try {
              var p = new I.Object(a[0]), d = "";
              try { d = new I.String(a[2]).content || ""; } catch (e) {}
              tlog("storyretry: " + armedBy + " battle lost (box: " + d.replace(/\s+/g, " ").substr(0, 60) + ") -> " + c);
              step(p, c === "retry" ? "Retry" : "Quit", 0);
            } catch (e) { if (fails++ < 8) tlog("storyretry: box hook failed: " + e); }
          } });
        });
        tlog("storyretry: hooks installed (" + setups.map(function (m) { return m.name + "/" + m.parameterCount; }).join(", ") + ")");
      } catch (e) { tlog("! storyretry hooks: " + e); }

      // ---- dungeonspeed
      var lastStoryAt = 0;
      try {
        var dsys = img.class("Command.Dungeon.DungeonSystem");
        var O_TYPE = dsys.field("<DungeonType>k__BackingField").offset, O_IGN = dsys.field("_ignoreChangeMoveSpeed").offset, O_RPV = -1;
        var IC = byName.InputController, ctl = false, ctlAt = 0, ctlOk = false;
        if (IC) {
          Interceptor.attach(IC.method("get_CharacterControlEnable").virtualAddress, { onLeave: function (r) { ctl = (r.toInt32() & 0xff) !== 0; ctlAt = Date.now(); } });
          ctlOk = true;
        } else tlog("dungeonspeed: no InputController - story dungeons stay x1");
        var NAMES = { "1": "story", "-2": "event story", "-3": "character story" }, lastType = null, lastAt = 0, lastWhy = "", whyLogs = 0;
        var why = function (w) { if (w === lastWhy) return; lastWhy = w; if (whyLogs++ < 200) tlog("dungeonspeed: " + w); };
        Interceptor.attach(dsys.method("EnableChangeMoveSpeed").virtualAddress, {
          onEnter: function (a) { this.s = a[0]; },
          onLeave: function (r) {
            var t; try { t = this.s.add(O_TYPE).readS32(); } catch (e) { return; }
            if (!isStory(t)) return;
            lastStoryAt = Date.now();
            if ((r.toInt32() & 0xff) !== 0 || !on("dungeonspeed")) return;
            try {
              var ig = this.s.add(O_IGN).readPointer();
              if (ig.isNull()) return;
              if (O_RPV < 0) O_RPV = new I.Object(ig).class.field("value").offset;
              if (ig.add(O_RPV).readU8() !== 0) return why("x1: the game's ignore flag is set (map change)");
              if (!ctlOk) return why("x1: no controls check");
              if (!ctl) return why("x1: controls off (scripted scene)");
              if (Date.now() - ctlAt > 1000) return why("x1: controls answer stale");
              why("applied");
              r.replace(ptr(1));
              var now = Date.now();
              if (t !== lastType || now - lastAt > 600000) { lastType = t; lastAt = now; tlog("dungeonspeed: " + NAMES[String(t)] + " dungeon: using the Dungeon Movement Speed setting"); }
            } catch (e) { tlog("dungeonspeed: check failed: " + e); }
          }
        });
        tlog("dungeonspeed: hooks installed");
      } catch (e) { tlog("! dungeonspeed hooks: " + e); }
      // the pause menu's Options in a story dungeon (OptionType StoryDungeon 20 / Drama 23) has no Dungeon tab (16): add it
      try {
        // (this build's il2cpp library isn't named libil2cpp.so: arrays through the bridge, which finds it itself)
        var OMP = img.class("Command.OutGame.Option.OptionModalPresenter");
        var so = OMP.methods.filter(function (m) { return m.name === "SetupOption" && m.parameterCount === 3; })[0];
        if (!so) throw new Error("no OptionModalPresenter.SetupOption/3");
        var OSET = so.parameters[0].type.class, O_TYPES = OSET.field("optionContentTypes").offset, ARR_DATA = 0x20, TAB_DUNGEON = 16;
        Interceptor.attach(so.virtualAddress, { onEnter: function (a) {
          var ot = a[2].toInt32();
          if ((ot !== 20 && ot !== 23) || Date.now() - lastStoryAt > 5000 || !on("dungeonspeed")) return;
          try {
            var set = a[1]; if (set.isNull()) return;
            var old = set.add(O_TYPES).readPointer(); if (old.isNull()) return;
            var oa = new I.Array(old), n = oa.length, types = [];
            for (var i = 0; i < n; i++) types.push(old.add(ARR_DATA + 4 * i).readS32());
            if (types.indexOf(TAB_DUNGEON) >= 0) return;
            var at = types.indexOf(2); if (at < 0) at = types.indexOf(1); at = at < 0 ? types.length : at + 1;
            types.splice(at, 0, TAB_DUNGEON);
            var arr = I.array(oa.elementType.class, types.length).handle; if (arr.isNull()) return;
            for (var j = 0; j < types.length; j++) arr.add(ARR_DATA + 4 * j).writeS32(types[j]);
            set.add(O_TYPES).writePointer(arr);
            tlog("dungeonspeed: options (type " + ot + "): tabs " + JSON.stringify(types) + " - Dungeon tab added");
          } catch (e) { tlog("dungeonspeed: options tab failed: " + e); }
        } });
        tlog("dungeonspeed: options tab hook installed (" + OSET.type.name + ")");
      } catch (e) { tlog("! dungeonspeed options tab: " + e); }

      // ---- chapternames / storyheading
      var SSP = byName.StorySelectScreenPresenter;
      var list = function (o) { var out = [], n = o.method("get_Count").invoke(); for (var i = 0; i < n; i++) out.push(o.method("get_Item", 1).invoke(i)); return out; };
      try {
        if (!SSP) throw new Error("no StorySelectScreenPresenter");
        // 1.7.1 has no OnDropdownOpen (PC's hook point): rename when the screen finishes opening, after a chapter
        // change, and whenever the chapter dropdown (DropdownPresenter) opens or refreshes, using the last screen seen.
        var SEP ="   <size=60%>◆</size>   ", cfails = 0, clogs = 0, lastSSP = null, busy = false;
        var DP = SSP.field("_dropdownPresenter").type.class;
        var rename = function (pp) {
          if (busy || !pp || pp.isNull() || !on("chapternames")) return;
          busy = true;
          try {
            var p = new I.Object(pp);
            var sel = p.field("_selectChapterInfo").value; if (sel.isNull()) return;
            var tid = Number(sel.method("get_StoryTitleId").invoke()), byOrder = {};
            list(p.field("_chapterInfos").value).forEach(function (c) {
              if (Number(c.method("get_StoryTitleId").invoke()) !== tid) return;
              var o = c.method("get_OrderNo").invoke(), nm = c.method("get_StoryChapterName").invoke();
              if (!nm.isNull() && nm.content) byOrder[o] = o + SEP + nm.content;
            });
            var n = 0;
            list(p.field("_dropdownModels").value).forEach(function (md) {
              var lab = md.method("get_Label").invoke(), s = lab.isNull() ? "" : lab.content, k = /(\d+)\s*$/.exec(s);
              if (!k || byOrder[Number(k[1])] === undefined) return;
              var ol = md.method("get_OptionLabel").invoke(), want = byOrder[Number(k[1])];
              if (!ol.isNull() && ol.content === want) return;
              md.method("set_OptionLabel", 1).invoke(I.string(want)); n++;
            });
            if (n) { var dp = p.field("_dropdownPresenter").value; if (!dp.isNull() && DP.tryMethod("RefreshOption", 0)) dp.method("RefreshOption").invoke(); }
            if (n && clogs++ < 5) tlog("chapternames: title " + tid + ": " + n + " labels renamed");
          } catch (e) { if (cfails++ < 8) tlog("chapternames: rename failed: " + e); } finally { busy = false; }
        };
        ["OnEnable", "OnOpenComplete"].forEach(function (mn) {
          Interceptor.attach(SSP.method(mn).virtualAddress, { onEnter: function (a) { lastSSP = a[0]; this.p = a[0]; },
                                                              onLeave: function () { rename(this.p); } });
        });
        Interceptor.attach(SSP.method("<ChangeChapterAsync>b__8_0").virtualAddress, { onEnter: function (a) { lastSSP = a[0]; this.p = a[0]; },
                                                                                      onLeave: function () { rename(this.p); } });
        Interceptor.attach(SSP.method("OnDisable").virtualAddress, { onEnter: function (a) { if (lastSSP && lastSSP.equals(a[0])) lastSSP = null; } });
        var dhooks = [];
        DP.methods.forEach(function (m) {
          // not the getters (get_IsOpen etc. may run every frame)
          if (!/^(OpenOption|RefreshOption|Setup)$/.test(m.name) || m.virtualAddress.isNull()) return;
          try { Interceptor.attach(m.virtualAddress, { onEnter: function () { rename(lastSSP); } }); dhooks.push(m.name + "/" + m.parameterCount); } catch (e) {}
        });
        tlog("chapternames: hooks installed (" + DP.type.name + ": " + dhooks.join(", ") + ")");
      } catch (e) { tlog("! chapternames hook: " + e); }
      try {
        if (!SSP) throw new Error("no StorySelectScreenPresenter");
        var hlogs = 0, hfails = 0;
        // the title's name getter: by name first, else any 0-arg getter ending in TitleName; never one without code (an
        // interface slot: invoking it is an access violation at 0x0)
        var nameGetter = function (k) {
          var ok = function (m) { return m && m.parameterCount === 0 && !m.virtualAddress.isNull(); };
          for (var c = k; c; c = c.parent) {
            var m = c.tryMethod("get_StoryTitleName", 0); if (ok(m)) return m;
            var ms = c.methods.filter(function (x) { return /TitleName$/.test(x.name) && ok(x); }); if (ms.length) return ms[0];
          }
          return null;
        };
        var getters = {}, others = {};
        var call = function (o) {
          var kn = o.class.type.name;
          if (!(kn in getters)) {
            getters[kn] = nameGetter(o.class);
            tlog("storyheading: " + kn + " name getter " + (getters[kn] ? getters[kn].name : "NONE (" + o.class.methods.filter(function (x) { return /Name/.test(x.name); }).map(function (x) { return x.name + "/" + x.parameterCount + (x.virtualAddress.isNull() ? "!" : ""); }).join(", ") + ")"));
          }
          if (!getters[kn]) throw new Error("no title name getter on " + kn);
          return getters[kn].bind(o).invoke();
        };
        var lastSSP = null, lastSSPAt = 0;
        // any of the Story screen's own methods running names its presenter (the heading is read early, before OpenScreenAsync)
        var seenLogs = 0, watched = 0;
        SSP.methods.forEach(function (m) {
          if (m.isStatic || m.virtualAddress.isNull() || m.name === "get_HeaderTitle" || m.isGeneric) return;
          try {
            Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
              try { if (!a[0].isNull() && new I.Object(a[0]).class.handle.equals(SSP.handle)) {
                if (!lastSSP || !lastSSP.equals(a[0])) { if (seenLogs++ < 4) tlog("storyheading: presenter seen in " + m.name); }
                lastSSP = a[0]; lastSSPAt = Date.now();
              } } catch (e) {}
            } });
            watched++;
          } catch (e) {}
        });
        Interceptor.attach(SSP.method("get_HeaderTitle").virtualAddress, {
          onEnter: function (a) { this.p = a[0]; },
          onLeave: function (ret) {
            if (this.p.isNull() || !on("storyheading")) return;
            var step = "presenter";
            try {
              // il2cpp folds identical getters: this one can run for other screens too. Only the Story screen's own.
              // On MuMu (ARM code under x86 translation) the getter's argument isn't the presenter, so a Story screen
              // that just started opening (OpenScreenAsync, below) stands in, once, within 15 s
              var po = new I.Object(this.p);
              if (!po.class.handle.equals(SSP.handle)) {
                var was = ""; try { was = new I.String(ret).content; } catch (e) {}
                if (!lastSSP) {
                  var cn = po.class.type.name;
                  if (!(cn in others) && Object.keys(others).length < 12) { others[cn] = 1; tlog("storyheading: getter ran for " + cn + " (\"" + was + "\"), no presenter seen yet: skipped"); }
                  return;
                }
                po = new I.Object(lastSSP);
                if (!po.class.handle.equals(SSP.handle)) { lastSSP = null; return; }
                if (hlogs < 8) tlog("storyheading: heading was \"" + was + "\", presenter from " + Math.round((Date.now() - lastSSPAt) / 1000) + " s ago");
              }
              step = "title field";
              var t = po.field("_selectStoryTitleInfo").value, nm = null;
              step = "title name";
              if (!t.isNull()) { var s = call(t); if (!s.isNull() && s.content) nm = s.content; }
              if (hlogs++ < 8) tlog("storyheading: selected title " + (t.isNull() ? "NOT SET yet" : "set") + (nm ? ", name \"" + nm + "\"" : ""));
              if (nm) ret.replace(I.string(nm).handle);
            } catch (e) { if (hfails++ < 8) tlog("storyheading: failed at " + step + ": " + e); }
          }
        });
        tlog("storyheading: hook installed");
      } catch (e) { tlog("! storyheading hook: " + e); }
      tlog("extras ready (storyretry " + (retryChoice() || "ask") + ", dungeonspeed " + on("dungeonspeed") + ", chapternames " + on("chapternames") + ", storyheading " + on("storyheading") + ")");
    }, "main");
  }
  setTimeout(install, 31000);
})();

// >>> port:gc_skip.js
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
// <<< port:gc_skip.js

// >>> port:reunion_pc.js
// ---- port:reunion_pc.js (port_ios.py from ff7ec-ios-build/diag/ffec-reunionpc-logic.js @a11700d, dropped: notices, the PC way, movie skip buttons)
// (port_ios.py) the iOS mods' hook wrapper is Frida's Interceptor itself here; their send() lines go to the log
if (!globalThis.HOOK) globalThis.HOOK = Interceptor;
if (!globalThis.__portSend) globalThis.__portSend = function (s) { try { var f = new File('/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt', 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} };
if (!globalThis.__portReady) (function () { var t0 = Date.now(); globalThis.__portReady = function () {
  if (Date.now() - t0 < 20000) return false;
  try { return !Il2Cpp.exports.getCorlib().isNull(); } catch (e) { return false; } }; })();
if (!globalThis.__portIl2Cpp) globalThis.__portIl2Cpp = function () { var o = Object.create(Il2Cpp);
  o.perform = function (block, flag) { return Il2Cpp.perform(block, flag || 'main'); }; return o; };
/* iOS ports of Reunion's PC mods (Jabro's reunion-mods/, game 4.0.0 on PC), through ffec-bridge.js (globalThis.Il2Cpp).
 * Each section keeps the PC mod's logic and switch name; only what iOS needs changed: names instead of PC addresses
 * (resolved through the bridge, so a game update doesn't break them), Documents/ffec paths, __portSend() logging, HOOK instead
 * of Interceptor, and no PC-only checks (hosts file, x64 byte checks). Switches: ffec-features.json or the live switch
 * (globalThis.ffecOnFlag), same keys as PC.
 * Not ported: short-stage-cards (owner-only on PC: the launcher strips cardheight).
 * Also not ported: skip-logos - on iOS the mods load ~12 s after launch (after the monitor freeze), usually after the logos.
 *   plain-asset-list - tried 11-25: with the asset list saved plain, an update's new asset never finished loading
 *   (black screen after the title, one crash at start); iOS has no launcher tidying that file as PC's does.
 *   homeloop   - no-wallpaper-flash   one home wallpaper: no fade through black every ~9 s
 *   fastsave   - no-save-freeze       the ~3 s freeze after some server replies (NEW-mark save written once, not per battle)
 *   drawlist   - victory-draws        a tap in the Victory Draw list opens the draw that was tapped (after scrolling)
 *   steadytabs - steady-tabs          event stage cards stay on the tab you picked (off by default)
 *   guildtabs  - fast-guild-records   Guild Records' Guild / Individual switch without the ~340 ms freeze
 *   bonustabs  - event-bonus-tabs     Party screen: no tab per open event; a card fight shows its own event's tab
 *   exchangemax - exchange-9999       the exchange quantity picker goes to 9,999 instead of 999
 *   eventseen  - skip-card-intros     Reunion's cards (9890..9999) open without their first-time intro (off: owner-only on PC)
 *   makoheader - mako-gem-header      Mako Gem Exchange's header shows the open tab's own gems
 *   synthpages - synthesis-pages      Synthesis cards keep their orb; page 2 no longer shows "--" cards
 *   tutorialskip - close-tutorials    picture tutorials close by themselves (off by default, as on PC)
 *   exshadow   - text-shadows         soft shadow under text on Exchange tiles, the shop window and the Menu
 *   menuclean  - text-shadows         Menu: the Season Pass button hidden
 *   lbkeep     - keep-ally-limit      an ally skill's Limit gauge gain isn't lost when the receiver is mid-action
 */
(function reunionPc() {
  if (!globalThis.Il2Cpp || !__portReady()) { setTimeout(reunionPc, 1000); return; }
  var I = __portIl2Cpp();
  function getenv(n) { try { var g = new NativeFunction(Module.findGlobalExportByName('getenv'), 'pointer', ['pointer']); var h = g(Memory.allocUtf8String(n)); return h.isNull() ? null : h.readUtf8String(); } catch (e) { return null; } }
  var FF = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/ffec-features.json';
  var LG = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt';
  function flog(s) { try { var f = new File(LG, 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} }
  function logger(tag) { var n = 0; return function (s) { if (n++ > 200) return; flog('[' + tag + '] ' + s); }; }   // 11-26: once, into the one log
  var T = function (s) { flog('  . ' + s); };   // 11-25 step trace (written at once, so a hang shows where it stopped)
  var ON = {}, readAt = 0, DEF = { homeloop: true, fastsave: true, drawlist: true, steadytabs: false, guildtabs: true, bonustabs: true, lbkeep: true, exchangemax: true, eventseen: false, makoheader: true, synthpages: true, tutorialskip: false, exshadow: true, menuclean: true, noticesnew: true, enemy: true, unlockskip: false, drawmovieskip: false };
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

    // ============ no-wallpaper-flash (ffec-no-wallpaper-flash.js, 10-05 / #1264 11-11): with ONE home wallpaper,
    // StartLoopPlay still switches to "the next" movie (the same one) every ~9 s through HomeBackgroundSwitcher.SwitchMovie,
    // which fades through black. Skip a switch to the movie already showing - only when the controller holds exactly one
    // wallpaper (HomeBackgroundController.Setup: _movieModels.Count == 1); with several, every switch goes through.
    (function () {
      var log = logger('no-wallpaper-flash');
      try {
        var single = null, slogs = 0;
        try {
          var C = ACS.class('Command.OutGame.HomeBackground.HomeBackgroundController');
          var setup = C.methods.find(function (m) { return m.name === 'Setup' && m.parameterCount === 4; }) || C.method('Setup');
          HOOK.attach(setup.virtualAddress, {
            onEnter: function (a) { this.self = a[0]; },
            onLeave: function () {
              try {
                var l = new I.Object(this.self).field('_movieModels').value;
                single = l.isNull() ? null : l.method('get_Count').invoke() === 1;
              } catch (e) { single = null; if (slogs++ < 3) log('wallpaper count not read: ' + e); return; }
              if (slogs++ < 6) log('home wallpapers: ' + (single === null ? 'none' : single ? 'one' : 'several'));
            }
          });
        } catch (e) { log('no wallpaper count (same-movie switches all go through): ' + e); }
        var K = ACS.class('Command.OutGame.Home.HomeBackgroundSwitcher'), last = null, logs = 0;
        K.method('SwitchMovie', 3).implementation = function (path, sprite, cb) {
          var p = path && !path.isNull() ? path.content : null;
          if (on('homeloop') && single === true && p && p === last) { if (logs++ < 3) log('same movie again (' + p + ') - kept playing, no switch'); return; }
          last = p;
          return this.method('SwitchMovie', 3).invoke(path, sprite, cb);
        };
        log('ready (on=' + on('homeloop') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ no-save-freeze (ffec-no-save-freeze.js, 10-03): MultiAreaBattleNewArrivalSaveUpdater.
    // UpdateIsNewParameter walks every co-op battle and, for each cleared one, calls NewArrivalSaveParameter.RemoveIsNew(
    // category, id, withSave: TRUE), which re-encrypts and writes the whole NEW-badge save file every time. PC patched that
    // call site's x64 byte; here the same is done by hook: inside the loop RemoveIsNew gets withSave = false, and after the
    // loop the file is written once, only if something changed (SaveIfDirty; RemoveIsNew sets _isDirty when it removes).
    (function () {
      var log = logger('no-save-freeze');
      try {
        var U = ACS.class('Command.Save.MultiAreaBattleNewArrivalSaveUpdater'), NP = ACS.class('Command.Save.NewArrivalSaveParameter');
        var loop = U.method('UpdateIsNewParameter', 1), getOrCreate = NP.method('GetOrCreate', 0);
        var remove = NP.methods.find(function (m) { return m.name === 'RemoveIsNew' && m.parameterCount === 3; });
        var inLoop = {}, saves = 0, runs = 0, held = 0;
        HOOK.attach(remove.virtualAddress, { onEnter: function (a) {     // x0 this, w1 category, x2 id, w3 withSave
          if (inLoop[this.threadId] && (a[3].toUInt32() & 0xff)) { a[3] = ptr(0); held++; }
        } });
        HOOK.attach(loop.virtualAddress, {
          onEnter: function () { this.go = on('fastsave'); if (this.go) { inLoop[this.threadId] = true; held = 0; } },
          onLeave: function () {
            if (!this.go) return;
            delete inLoop[this.threadId];
            try {
              var p = getOrCreate.invoke(); if (p.isNull()) return;
              var dirty = p.field('_isDirty').value;
              if (dirty) { p.method('SaveIfDirty', 0).invoke(); saves++; }
              if (runs++ < 5) log('loop done: ' + held + ' per-battle save(s) held back, ' + (dirty ? 'changed - saved once' : 'nothing changed - no save') + ' (' + saves + ' saves so far)');
            } catch (e) { log('save after loop failed: ' + e); }
          }
        });
        log('ready (on=' + on('fastsave') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ victory-draws (ffec-victory-draws.js, 10-19): the Victory Draw list (BoxGachaModalPresenter, one
    // InfiniteScroller) builds only the buttons on screen and reuses them while scrolling, but a tap is turned into a
    // draw number by the button's place in its ToggleButtonGroup - so after a scroll a tap opened the wrong draw. When the
    // list asks how many draws there are (its IInfiniteScroller.GetNumberOfCells, before it builds buttons), its scroller
    // gets a 1,000,000 px look-ahead both ways and looping off: one button per draw, in draw order, never reused.
    // (PC also required its own server via the hosts file; the change is harmless with any number of draws.)
    (function () {
      var log = logger('victory-draws');
      try {
        var BG = ACS.class('Command.OutGame.Event.BoxGachaModalPresenter');
        var fn = BG.methods.find(function (m) { return /GetNumberOfCells$/.test(m.name); });
        if (!fn) throw new Error('GetNumberOfCells not found');
        var said = 0;
        HOOK.attach(fn.virtualAddress, { onEnter: function (a) {
          if (!on('drawlist') || a[1].isNull()) return;
          try {
            var sc = new I.Object(a[1]), lb = sc.field('_lookAheadBefore'), la = sc.field('_lookAheadAfter'), lp = sc.tryField('_loop');
            if (said++ < 3) log('list opened: look-ahead was ' + lb.value + ' / ' + la.value + (lp ? ', loop ' + lp.value : ''));
            lb.value = 1000000; la.value = 1000000; if (lp) lp.value = false;
          } catch (e) { log('write failed: ' + e); }
        } });
        log('ready (on=' + on('drawlist') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ steady-tabs (ffec-steady-tabs.js, 10-27, after Ed's): stage cards on the event screens flip between
    // "Rewards" and "Battle Effects" every 5 s until a tab is tapped. The flip is a timer: StartModelUpdateTimerAsync waits
    // _cellDisplayAutoChangeSec (5.0) then flips, which re-arms it; a tap cancels it. On entry that wait becomes 1e7 s, so
    // the first wait never ends; leaving the screen cancels it as before. Off by default (as on PC).
    // iOS: the presenter classes are named (dump.cs: the four EventAreaScreenPresenterBase<> subclasses + the story one)
    // instead of scanning every class; the shared generic timer code is found through a subclass's parent. ARM64 returns
    // the UniTask in x0/x1, so `this` is a[0] (PC checked the first two arguments; kept, it costs nothing).
    (function () {
      var log = logger('steady-tabs');
      try {
        var off = {}, addrs = {}, WAIT = 1e7, stopped = 0;
        function note(c) { var f = c.tryField('_cellDisplayAutoChangeSec'); if (f) off[c.handle.toString()] = f.offset; }
        ['EventAreaScreenBossPresenter', 'EventAreaScreenIdlingPresenter', 'EventAreaScreenStoryPresenter', 'EventAreaTrialScreenPresenter'].forEach(function (n) {
          try {
            var c = ACS.tryClass('Command.OutGame.Event.' + n) || ACS.tryClass(n); if (!c) { log('no class ' + n); return; }
            var p = c.parent; note(c); note(p);
            var m = p.tryMethod('StartModelUpdateTimerAsync', 1);
            if (m && !m.virtualAddress.isNull()) addrs[m.virtualAddress.toString()] = p.name;
          } catch (e) { log(n + ': ' + e); }
        });
        var story = ACS.class('Command.OutGame.Event.EventAreaStoryToCategoryScreenPresenter'); note(story);
        var sm = story.method('StartModelUpdateTimerAsync', 1);
        if (!sm.virtualAddress.isNull()) addrs[sm.virtualAddress.toString()] = story.name;
        Object.keys(addrs).forEach(function (a) {
          HOOK.attach(ptr(a), { onEnter: function (args) {
            if (!on('steadytabs')) return;
            for (var i = 0; i < 2; i++) {
              try {
                var o = args[i]; if (o.isNull()) continue;
                var k = off[o.readPointer().toString()]; if (k === undefined) continue;
                o.add(k).writeFloat(WAIT);
                if (stopped++ < 5) log('card flipping stopped (' + addrs[a] + ')');
                return;
              } catch (e) {}
            }
          } });
        });
        log('ready (on=' + on('steadytabs') + '): ' + Object.keys(addrs).length + ' timer method(s), ' + Object.keys(off).length + ' presenter class(es)');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ fast-guild-records (ffec-fast-guild-records.js, 10-03): Guild Records' Guild / Individual switch
    // (GuildAchieveSingleContent.<SetEvent>b__5_0) froze ~340 ms: Unity calls LayoutRebuilder.MarkLayoutForRebuild for
    // every image and text in the page, each walking up the hierarchy. While the switch runs, MarkLayoutForRebuild does
    // nothing; right after, each page and every layout controller in them is marked once, so the layout still updates.
    // iOS: PC wrote a `ret` byte into MarkLayoutForRebuild; here a do-nothing replacement is put in for the length of the
    // switch only (and a safety timer takes it out if the switch never returns).
    (function () {
      var log = logger('fast-guild-records');
      try {
        var GA = ACS.class('Command.OutGame.Guild.GuildAchieveSingleContent'), sw = GA.method('<SetEvent>b__5_0', 1);
        var LR = I.domain.assembly('UnityEngine.UI').image.class('UnityEngine.UI.LayoutRebuilder');
        var MK = LR.method('MarkLayoutForRebuild', 1).virtualAddress, mark = new NativeFunction(MK, 'void', ['pointer', 'pointer']);
        var ctlType = I.domain.assembly('UnityEngine.UI').image.class('UnityEngine.UI.ILayoutController').type.object;
        var noop = new NativeCallback(function () {}, 'void', ['pointer', 'pointer']);
        var gated = false, gatedAt = 0, fails = 0, logs = 0;
        function gate(g) { if (g === gated) return; if (g) Interceptor.replace(MK, noop); else Interceptor.revert(MK); Interceptor.flush(); gated = g; gatedAt = Date.now(); }
        setInterval(function () { if (gated && Date.now() - gatedAt > 250) { try { gate(false); log('safety: layout calls restored after a switch that never returned'); } catch (e) {} } }, 100);
        HOOK.attach(sw.virtualAddress, {
          onEnter: function (a) {
            this.self = a[0]; this.go = false;
            if (!on('guildtabs') || a[0].isNull()) return;
            try { gate(true); this.go = true; this.t0 = Date.now(); } catch (e) { if (fails++ < 5) log('gate failed: ' + e); }
          },
          onLeave: function () {
            if (!this.go) return;
            try { gate(false); } catch (e) { log('restore failed: ' + e); }
            var n = 0;
            try {
              var sc = new I.Object(this.self);
              ['_guildAchieveGuildPage', '_guildAchieveIndividualPage'].forEach(function (f) {
                var pg = sc.field(f).value; if (pg.isNull()) return;
                mark(pg.method('get_transform').invoke().handle, NULL); n++;
                var arr = pg.method('GetComponentsInChildren', 2).overload('System.Type', 'System.Boolean').invoke(ctlType, false);
                for (var i = 0; i < arr.length; i++) { mark(arr.get(i).method('get_transform').invoke().handle, NULL); n++; }
              });
            } catch (e) { if (fails++ < 5) log('re-mark failed: ' + e); }
            if (logs++ < 5) log('switch ' + (Date.now() - this.t0) + ' ms, ' + n + ' layout parts re-marked');
          }
        });
        log('ready (on=' + on('guildtabs') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ event-bonus-tabs (ffec-event-bonus-tabs.js, 10-23 / 10-28): 1) the Home Party button's list of every
    // open event with bonus gear (EventWork.GetActiveEventsWithBonus) is emptied, so the Party screen stops showing ~37
    // tabs; only its two Home lambdas' calls (by return address), so the Weapon list keeps its bonus markers. 2) A fight on
    // one of Reunion's category cards (9902 Seasonal Quests, 9909 Crossovers...) reports the CARD as its event, which has
    // no bonus gear: in PartySelectScreenPresenterBase`1.ExistsBattleEventBonus the fight's area is looked up in AREA_EVENT
    // and _battleEventBaseId becomes the real event (the game then adds that one tab itself), back to the card right after
    // SetEventBaseIds. PC: always on; here switch "bonustabs" (on). iOS: lambda ranges = bridge address + size (0x208, dump).
    (function () {
      var log = logger('event-bonus-tabs');
      try {
        T('bonustabs: EventWork');
        var mth = I.domain.assembly('Command.Domain').image.class('Command.Work.EventWork').method('GetActiveEventsWithBonus', 1);
        var ranges = [];
        try {
          T('bonustabs: HomeContentParty.<>c'); var hc = ACS.class('Command.OutGame.Home.HomeContentParty').nested('<>c'); T('bonustabs: lambdas');
          ['<SetEvent>b__11_0', '<SetEvent>b__11_1'].forEach(function (n) { var va = hc.method(n, 1).virtualAddress; if (!va.isNull()) ranges.push([va, va.add(0x208)]); });
        } catch (e) { log('Home Party lambdas not found (' + e + ')'); }
        var homeOnly = ranges.length === 2, calls = 0;
        log(homeOnly ? 'bonus list emptied for the Home Party button only (Weapon list keeps its markers)' : 'Home Party lambdas not found: every caller emptied');
        T('bonustabs: attach GetActiveEventsWithBonus ' + mth.virtualAddress);
        HOOK.attach(mth.virtualAddress, { onLeave: function (ret) {
          if (!on('bonustabs')) return;
          if (homeOnly) {
            var ra = this.returnAddress.strip(), hit = false;
            for (var i = 0; i < ranges.length; i++) if (ra.compare(ranges[i][0]) >= 0 && ra.compare(ranges[i][1]) < 0) hit = true;
            if (!hit) return;
          }
          var n = -1; try { if (!ret.isNull()) n = ret.add(0x18).readS32(); } catch (e) {}
          ret.replace(ptr(0));
          if (calls++ < 10) log('event bonus list emptied (game had ' + (n < 0 ? 'none' : n) + ')');
        } });
        var AREA_EVENT = {"9902001":11004,"9902002":3053,"9902003":3052,"9902004":3050,"9902005":3048,"9902006":3042,"9902007":3041,"9902008":3040,"9902009":3039,"9902010":3038,"9902011":3035,"9902012":3029,"9902013":3028,"9902014":3027,"9902016":3025,"9902017":3020,"9902018":3018,"9902019":3016,"9902020":3015,"9902021":3012,"9902022":3011,"9902023":3004,"9904010":3009,"9904012":3006,"9904013":3004,"9904014":3003,"9909001":11003,"9909002":11002,"9909003":11001,"9909004":3047,"9909005":3037,"9909006":3036,"9909007":3031,"9909008":3030,"9909009":3017,"9909010":3013,"9909011":3003,"9910007":3026,"9910014":3008};
        var seen = 0, pending = null;
        function restore(p, id, why) { try { new I.Object(p).field('_battleEventBaseId').value = int64(id); if (seen < 40) log('event id back to card ' + id + ' (' + why + ')'); } catch (e) { log('restore failed: ' + e); } }
        function fld(o, names) { for (var i = 0; i < names.length; i++) { var f = o.class.tryField(names[i]); if (f) return o.field(names[i]).value; } return null; }
        function call(o, names) { for (var i = 0; i < names.length; i++) { var m = o.class.tryMethod(names[i]); if (m) return m.bind(o).invoke(); } throw new Error('no ' + names[0] + ' on ' + o.class.name); }
        T('bonustabs: ExistsBattleEventBonus');
        var ebb = ACS.class('Command.OutGame.Party.PartySelectScreenPresenter').parent.method('ExistsBattleEventBonus', 0);
        T('bonustabs: attach ' + ebb.virtualAddress);
        HOOK.attach(ebb.virtualAddress, {
          onEnter: function (a) {
            this.p = a[0]; this.after = 0;
            if (a[0].isNull() || !on('bonustabs')) return;
            try {
              var o = new I.Object(a[0]), id = Number(o.field('_battleEventBaseId').value);
              this.before = id;
              if (id < 9901 || id > 9999) return;
              var prm = fld(o, ['<ScreenSetupParameter>k__BackingField', '_ScreenSetupParameter_k__BackingField']);
              if (prm === null || prm.isNull()) { if (seen < 20) log('card ' + id + ': no screen parameter yet'); return; }
              var info = fld(prm, ['<EventSoloBattleInfo>k__BackingField', '_EventSoloBattleInfo_k__BackingField']);
              if (info === null || info.isNull()) { if (seen < 20) log('card ' + id + ': ' + prm.class.name + ' has no event fight'); return; }
              var area = Number(call(info, ['get_EventSoloAreaId', 'Command.Work.IEventSoloBattleInfo.get_EventSoloAreaId']));
              var ev = AREA_EVENT[String(area)];
              this.area = area;
              if (!ev) return;
              o.field('_battleEventBaseId').value = int64(ev);
              this.after = ev;
            } catch (e) { if (seen < 20) log('card lookup failed: ' + e); }
          },
          onLeave: function (r) {
            if (this.after) { if (r.toInt32() & 1) pending = { p: this.p, id: this.before }; else restore(this.p, this.before, 'no bonus'); }
            if (seen++ >= 20 || this.p.isNull() || this.before === undefined) return;
            log('party screen: event ' + this.before + (this.area ? ' (card area ' + this.area + ')' : '') + (this.after ? ' -> real event ' + this.after : '') + ' -> own-event bonus ' + (r.toInt32() & 1 ? 'yes' : 'no'));
          }
        });
        T('bonustabs: SetEventBaseIds');
        HOOK.attach(ACS.class('Command.OutGame.Party.PartySelect').method('SetEventBaseIds', 2).virtualAddress, {
          onLeave: function () { if (pending) { var q = pending; pending = null; restore(q.p, q.id, 'tab added'); } }
        });
        log('ready (on=' + on('bonustabs') + '): ' + Object.keys(AREA_EVENT).length + ' card areas mapped');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ keep-ally-limit (ffec-keep-ally-limit.js, 10-14): an ally skill's "Limit gauge +N% [All Allies]"
    // (SpecialGaugeChangeCommandEntity.OnStart) puts the gain in the receiver's RESERVE (SpecialSkillModel.
    // AddReserveChargeRate), which the receiver's own action can throw away (ignored action / hit on an already-dead wave):
    // Tifa mid-swing lost Cloud's +100% while idle Aerith kept it. Fix: that call goes straight into the gauge
    // (AddChargeRate, same arguments). PC rewrote the x64 call; here AddReserveChargeRate is replaced and, only while an
    // OnStart runs on this thread, hands the rate to AddChargeRate. (11-25: the float overload - there is also
    // AddReserveChargeRate(Permil), which .method(name, 1) picked first.) Switch "lbkeep" (PC: on with our server).
    (function () {
      var log = logger('keep-ally-limit');
      try {
        T('lbkeep: SpecialSkillModel');
        var SSM = ACS.class('Command.Battle.SpecialSkillModel');
        var RES = SSM.method('AddReserveChargeRate', 1).overload('System.Single').virtualAddress, CHG = SSM.method('AddChargeRate', 1).overload('System.Single').virtualAddress;
        var onStart = ACS.class('Command.Battle.SpecialGaugeChangeCommandEntity').method('OnStart', 0).virtualAddress;
        var reserve = new NativeFunction(RES, 'void', ['pointer', 'float', 'pointer']), charge = new NativeFunction(CHG, 'void', ['pointer', 'float', 'pointer']);
        T('lbkeep: attach OnStart ' + onStart);
        var inStart = {}, n = 0;
        HOOK.attach(onStart, { onEnter: function () { inStart[this.threadId] = (inStart[this.threadId] || 0) + 1; },
                               onLeave: function () { if (--inStart[this.threadId] <= 0) delete inStart[this.threadId]; } });
        var repl = new NativeCallback(function (self, rate, mi) {
          if (inStart[Process.getCurrentThreadId()] && on('lbkeep')) {
            charge(self, rate, NULL);
            if (n++ < 8) log('ally Limit gain ' + (rate * 100).toFixed(0) + '% straight into the gauge');
            return;
          }
          reserve(self, rate, mi);
        }, 'void', ['pointer', 'float', 'pointer']);
        globalThis.__ffecLbkeepKeep = repl;
        T('lbkeep: replace ' + RES);
        HOOK.replace(RES, repl);
        log('ready (on=' + on('lbkeep') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ exchange-9999 (ffec-exchange-9999.js, 10-03..10-06): the exchange quantity picker goes to 9,999
    // instead of 999. PC patched the 999s and digitsCount 3 inside the presenter; on iOS the presenter passes min(stock,
    // 999) to ShopCheckExchangeModalView.SetupNumericStepper(isActive, setEvent, maxCount, selected, min) (x3 = maxCount),
    // which calls NumericStepper.Setup with digitsCount 3 on the stack ([sp+4] at entry, disassembly of 0x1b15a14).
    // A maxCount of exactly 999 becomes 9999 and, during that call only, digitsCount 3 becomes 4. (Differs from PC only
    // for a limited listing with 999+ left, which shows 9999 - none known.) Switch "exchangemax" (PC: on with our server).
    (function () {
      var log = logger('exchange-9999');
      try {
        T('exchangemax: classes');
        var view = ACS.class('Command.OutGame.Shop.ShopCheckExchangeModalView').method('SetupNumericStepper', 5).virtualAddress;
        var step = ACS.class('Command.UI.NumericStepper').method('Setup', 9).virtualAddress;
        var inView = {}, n = 0;
        HOOK.attach(view, {
          onEnter: function (a) {
            this.on = false;
            if (!on('exchangemax') || a[3].toInt32() !== 999) return;
            a[3] = ptr(9999); this.on = true; inView[this.threadId] = true;
            if (n++ < 10) log('exchange picker max 999 -> 9999');
          },
          onLeave: function () { if (this.on) delete inView[this.threadId]; }
        });
        T('exchangemax: attach ' + view + ' / ' + step);
        HOOK.attach(step, { onEnter: function () {
          if (!inView[this.threadId]) return;
          var d = this.context.sp.add(8);   // Android: 8-byte stack slots (iOS: +4)
          if (d.readS32() === 3) d.writeS32(4); else if (n < 12) log('digitsCount was ' + d.readS32() + ', left alone');
        } });
        log('ready (on=' + on('exchangemax') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ skip-card-intros (ffec-skip-card-intros.js, 10-13): Reunion's cards 9890..9999 (Event Stories,
    // Escalation, ...) are marked as already opened, so their first open plays no intro movie / Event Info sheet. Once per
    // game start, on OutGameSaveParameter.GetOrCreate's first answer: AddFirstOpenedEventBaseId for each id, then
    // SaveIfDirty. Switch "eventseen" (off by default: on PC it is an owner-only card mod, ff7ec-connect.ps1 Add-CardKeys).
    (function () {
      var log = logger('skip-card-intros');
      try {
        var osp = ACS.class('Command.Save.OutGameSaveParameter'), done = false;
        T('eventseen: attach GetOrCreate');
        HOOK.attach(osp.method('GetOrCreate', 0).virtualAddress, { onLeave: function (r) {
          if (done || r.isNull()) return;
          done = true;
          if (!on('eventseen')) { log('off'); return; }
          try {
            var o = new I.Object(r), add = o.method('AddFirstOpenedEventBaseId', 1), n = 0;
            for (var id = 9890; id <= 9999; id++) if (add.invoke(int64(id))) n++;
            if (n) o.method('SaveIfDirty', 0).invoke();
            log(n + ' Reunion cards (9890..9999) newly marked as opened');
          } catch (e) { log('seed failed: ' + e); }
        } });
        log('ready (on=' + on('eventseen') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ mako-gem-header (ffec-mako-gem-header.js, 10-30): Mako Gem Exchange's header shows the open tab's own
    // gems. While ShopMultipleContent.RefreshCurrentShop runs on a tab in TABS (_shopId +0x78, same on iOS), its
    // display-item predicate <>c.<RefreshCurrentShop>b__13_0 answers: the Universal gem and the tab's own gems, nothing
    // else (Ultimate Weapons / Gem Swap: the Universal only). Switch "makoheader" (on).
    (function () {
      var log = logger('mako-gem-header');
      try {
        var UNIVERSAL = 1000013;
        var TABS = {"235001":[1001047,1001054],"235002":[1002036,1002044],"235003":[1003040,1003051],"235004":[1004036,1004044],
          "235005":[1005041,1005045],"235006":[1006032,1006043],"235007":[1007032,1007037],"235008":[1008025,1008029],"235009":[1009025],
          "235020":[1020028,1020041],"235049":[1049027,1049042],"235050":[1050027],"235051":[1051029],"235052":[1052032,1052036],
          "235056":[1056025],"235060":[1060008],"235101":[1000001],"235103":[1000003],"235104":[1000004],"235105":[1000005],
          "235106":[1000006],"235107":[1000007],"235108":[1000008],"235110":[1000009],"235113":[1000010],"235116":[1000011],"235121":[1000012],
          "235124":[],"235125":[]};
        T('makoheader: classes');
        var smc = ACS.class('Command.OutGame.Shop.ShopMultipleContent');
        var refresh = smc.method('RefreshCurrentShop', 3).virtualAddress, pred = smc.nested('<>c').method('<RefreshCurrentShop>b__13_0', 1).virtualAddress;
        var cur = [], fails = 0, n = 0;
        T('makoheader: attach ' + refresh + ' / ' + pred);
        HOOK.attach(refresh, { onEnter: function (a) { cur.push(a[0]); }, onLeave: function () { cur.pop(); } });
        HOOK.attach(pred, {
          onEnter: function (a) { this.x = a[1]; },
          onLeave: function (r) {
            if (!cur.length || !on('makoheader')) return;
            try {
              var tab = cur[cur.length - 1].add(0x78).readS64().toString(), own = TABS[tab];
              if (!own || this.x.isNull()) return;
              var id = Number(new I.Object(this.x).method('get_ItemId', 0).invoke().toString());
              var show = id === UNIVERSAL || own.indexOf(id) >= 0;
              r.replace(ptr(show ? 1 : 0));
              if (show && n++ < 10) log('tab ' + tab + ': header shows ' + id);
            } catch (e) { if (fails++ < 5) log('predicate: ' + e); }
          }
        });
        log('ready (on=' + on('makoheader') + ', ' + Object.keys(TABS).length + ' tabs)');
      } catch (e) { log('NOT installed: ' + e); }
    })();

    // ============ synthesis-pages (ffec-synthesis-pages.js v6, 10-30 / 11-04): two Synthesis card bugs. 1) After
    // SynthesisCellPresenter.UpdateData a running / finished card (type 2/3) replays its orb (PlaySynthesisAnimation(true)),
    // which UpdateData always cancels. 2) Page 2 (slots 6-10, our --craft-max 10) after Claim All + Synthesize All: a card
    // whose model says Empty while its slot store is running gets Synthesis / Acceptance before it draws (no "--" card).
    // Field reads/writes only before; one game call after. PC: no switch; here "synthpages" (on).
    (function () {
      var log = logger('synthesis-pages');
      try {
        var EMPTY = 1, SYNTHESIS = 2, ACCEPTANCE = 3, replays = 0, fixes = 0;
        function rpValue(rp) { return rp.handle.add(rp.field('value').offset); }
        T('synthpages: classes');
        var cell = ACS.class('Command.OutGame.Synthesis.SynthesisCellPresenter');
        HOOK.attach(cell.method('UpdateData', 3).virtualAddress, {
          onEnter: function (a) {
            this.c = a[0];
            if (!on('synthpages')) { this.c = NULL; return; }
            try {
              if (a[1].isNull()) return;
              var m = new I.Object(a[1]);
              var vt = m.field('<SynthesisViewType>k__BackingField').value;
              if (!vt || vt.isNull()) return;
              var at = rpValue(vt);
              if (at.readS32() !== EMPTY) return;
              var ip = m.field('<SynthesisInfo>k__BackingField').value;
              if (!ip || ip.isNull()) return;
              var infoPtr = ip.handle.add(ip.field('value').offset).readPointer();
              if (infoPtr.isNull()) return;
              var info = new I.Object(infoPtr);
              var fe = info.class.tryField('<IsEmpty>k__BackingField'), fc = info.class.tryField('<CraftType>k__BackingField');
              var fd = info.class.tryField('<CalcCompleteDateTime>k__BackingField'), fr = info.class.tryField('<MateriaRecipeInfo>k__BackingField');
              if (!fe || !fc || !fd) return;
              if (info.handle.add(fe.offset).readU8() !== 0) return;
              var craft = info.handle.add(fc.offset).readS32();
              if (craft !== 1 && craft !== 2) return;
              if (!fr || info.handle.add(fr.offset).readPointer().isNull()) return;
              var done = info.handle.add(fd.offset).readS64().toNumber() < Date.now();
              at.writeS32(done ? ACCEPTANCE : SYNTHESIS);
              var ic = m.field('<IsComplete>k__BackingField').value;
              if (ic && !ic.isNull()) rpValue(ic).writeU8(done ? 1 : 0);
              if (fixes++ < 30) log('slot ' + m.field('<CraftIndex>k__BackingField').value + ': stale Empty model -> ' + (done ? 'Acceptance' : 'Synthesis') + ' before drawing');
            } catch (e) { log('! before update: ' + e); }
          },
          onLeave: function () {
            try {
              if (this.c.isNull()) return;
              var c = new I.Object(this.c), m = c.field('_cellModel').value;
              if (!m || m.isNull()) return;
              var t = rpValue(m.field('<SynthesisViewType>k__BackingField').value).readS32();
              if (t !== SYNTHESIS && t !== ACCEPTANCE) return;
              c.method('PlaySynthesisAnimation', 1).invoke(true);
              if (replays++ < 20) log('slot ' + m.field('<CraftIndex>k__BackingField').value + ' type ' + t + ': animation replayed after update');
            } catch (e) { log('! after update: ' + e); }
          }
        });
        log('ready (on=' + on('synthpages') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ close-tutorials (ffec-close-tutorials.js, 10-04): the game's picture tutorials (ImageTutorialModalPresenter,
    // e.g. "Force Gauge: Eclipse") close by themselves; Help opened with a "?" button (_isHelp) is left alone. PC pressed
    // OK/Next through the Steam Enter-key path, which iOS doesn't have. Here: the window's own OK handler
    // <SetEvent>b__27_0 (disassembly: _enterSubject.OnNext(1), what OK does on any page) is called on the main thread
    // 400 ms after ModalWillOpen, then every 250 ms until IsClosed (30 tries). Switch "tutorialskip" (PC default: off).
    (function () {
      var log = logger('close-tutorials');
      try {
        var P = ACS.class('Command.OutGame.ImageTutorialModalPresenter');
        var okFn = new NativeFunction(P.method('<SetEvent>b__27_0', 1).virtualAddress, 'void', ['pointer', 'pointer', 'pointer']);
        var isClosed = P.method('get_IsClosed', 0), helpOff = P.field('_isHelp').offset, closed = 0, fails = 0;
        function step(h, n, presses) {
          setTimeout(function () {
            I.perform(function () {
              try {
                var o = new I.Object(h);
                if (isClosed.bind(o).invoke()) { if (closed++ < 5) log('tutorial closed by itself (' + presses + ' OK press' + (presses === 1 ? '' : 'es') + ')'); return; }
                if (n >= 30) { log('still open after 30 tries - left to the player'); return; }
                okFn(h, NULL, NULL);
                step(h, n + 1, presses + 1);
              } catch (e) { if (fails++ < 8) log('press failed: ' + e); }
            });
          }, n === 0 ? 400 : 250);
        }
        T('tutorialskip: attach ModalWillOpen');
        HOOK.attach(P.method('ModalWillOpen', 0).virtualAddress, {
          onEnter: function (a) { this.self = a[0]; },
          onLeave: function () {
            if (this.self.isNull() || !on('tutorialskip')) return;
            try {
              if (this.self.readPointer().equals(P.handle) === false) return;
              if (this.self.add(helpOff).readU8()) return;
              step(this.self, 0, 0);
            } catch (e) { if (fails++ < 8) log('open hook failed: ' + e); }
          }
        });
        log('ready (on=' + on('tutorialskip') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
    // ============ text-shadows (ffec-text-shadows.js, 10-03): a soft black drop shadow (TextMeshPro underlay on each
    // text's own fontMaterial) under text on busy art - Exchange tiles (ShopGroupClusterPanel.CreateAndSetShopGroupButtonAsync,
    // ARM64 badgeButton = a[2]), the shop window (ShopModalPresenter ModalDidOpen / ChangeContent / SetEvent /
    // SetupSingleContentOnce, lighter shadow; Square's outlined / glowing text tightened instead) and product cards
    // (ShopProductCellBase.ApplyModel) - and the Menu window (GlobalMenuModalPresenter.ModalWillOpen: every label, a UGUI
    // Shadow on the icons). Menu clean-up: the Season Pass button (GlobalMenuButtonType 18) and Refund (by label; not on
    // iOS) are hidden. Not ported: PC's TextMeshProTextStyle.ApplyTextStyle hook (fires for every styled text in the
    // game; it only re-tightens shop product titles). Unity methods are picked by parameter types (.overload): their names
    // are overloaded (GetComponent(Type) / (string), SetFloat(string,..) / (int,..)...). Switches "exshadow" (shadows) and
    // "menuclean" (Season Pass hidden), both on (PC: one switch, on, no menu entry).
    (function () {
      var log = logger('text-shadows');
      try {
        var SH = { _UnderlayOffsetX: 1.0, _UnderlayOffsetY: -1.0, _UnderlayDilate: 0.55, _UnderlaySoftness: 0.35 }, SHADOW_ALPHA = 1.0;
        var SH_LIGHT = { _UnderlayOffsetX: 0.6, _UnderlayOffsetY: -0.6, _UnderlayDilate: 0.3, _UnderlaySoftness: 0.4 }, LIGHT_ALPHA = 0.85;
        var CRISP = { _UnderlaySoftness: 0.12, _UnderlayDilate: 0.25, _GlowOuter: 0.35, _GlowPower: 0.5 }, CRISP_OFF = 0.5, CRISP_ALPHA = 0.55, CRISP_SHARP = 0.3;
        var HIDE_MENU = { 18: 'Season Pass' }, HIDE_LABELS = ['Season Pass', 'Refund'];
        T('exshadow: types');
        var tmpType = I.domain.assembly('Unity.TextMeshPro').image.class('TMPro.TextMeshProUGUI').type.object;
        var Color = CORE.class('UnityEngine.Color'), Vector2 = CORE.class('UnityEngine.Vector2');
        var imgType = null, shadowType = null, tintType = null;
        function uiTypes() { if (imgType) return; var ui = I.domain.assembly('UnityEngine.UI').image; imgType = ui.class('UnityEngine.UI.Image').type.object; shadowType = ui.class('UnityEngine.UI.Shadow').type.object; }
        var MC = {}, sCache = {}, cCache = {}, mine = {}, nMine = 0, fails = 0, logged = {}, shopLogs = 0, skipped = 0, crisped = 0;
        function once(k, s) { if (!logged[k]) { logged[k] = 1; log(s); } }
        // method by name + parameter types ("System.String,UnityEngine.Color") or argc, cached per class
        function look(o, name, sig) {
          var k = o.class.handle + '|' + name + '|' + sig, m = MC[k];
          if (m === undefined) {
            if (typeof sig === 'number') m = o.class.method(name, sig);
            else { var ts = sig.split(','); m = o.class.method(name, ts.length); m = m.overload.apply(m, ts); }
            MC[k] = m;
          }
          return m;
        }
        function inv(o, name, sig) { var m = look(o, name, sig).bind(o); return m.invoke.apply(m, Array.prototype.slice.call(arguments, 3)); }
        function str(x) { try { return x === null || x.isNull() ? '' : String(x.content || ''); } catch (e) { return ''; } }
        function kwOn(mt, k) { try { return !!inv(mt, 'IsKeywordEnabled', 'System.String', I.string(k)); } catch (e) { return false; } }
        function fget(mt, k) { try { return inv(mt, 'GetFloat', 'System.String', I.string(k)); } catch (e) { return null; } }
        function fset(mt, k, x) { inv(mt, 'SetFloat', 'System.String,System.Single', I.string(k), x); }
        function cset(mt, k, c) { inv(mt, 'SetColor', 'System.String,UnityEngine.Color', I.string(k), c); }
        function remember(txt, mat) { if (++nMine > 20000) { mine = {}; nMine = 0; } mine[txt.handle] = mat.handle.toString(); }
        function styled(sm, light) {
          var key = sm.handle + '|' + light, r = sCache[key];
          if (r !== undefined) return r;
          r = false;
          try {
            var kw = ['OUTLINE_ON'].concat(light ? ['UNDERLAY_ON', 'UNDERLAY_INNER', 'GLOW_ON'] : []);
            for (var i = 0; i < kw.length && !r; i++) if (kwOn(sm, kw[i])) r = true;
            if (!r) { var ow = fget(sm, '_OutlineWidth'); r = ow !== null && ow > 0.05; }
          } catch (e) { r = false; }
          return sCache[key] = r;
        }
        function crispPlan(sm) {
          var key = sm.handle.toString(), p = cCache[key];
          if (p !== undefined) return p;
          var u = kwOn(sm, 'UNDERLAY_ON') || kwOn(sm, 'UNDERLAY_INNER'), g = kwOn(sm, 'GLOW_ON');
          var v = { us: fget(sm, '_UnderlaySoftness'), ud: fget(sm, '_UnderlayDilate'), go: fget(sm, '_GlowOuter'), gp: fget(sm, '_GlowPower') };
          p = null;
          if (u || g) {
            p = { f: [], c: null };
            if (u) {
              if (v.us !== null) p.f.push(['_UnderlaySoftness', Math.min(v.us, CRISP._UnderlaySoftness)]);
              if (v.ud !== null) p.f.push(['_UnderlayDilate', Math.min(v.ud, CRISP._UnderlayDilate)]);
              var ox = fget(sm, '_UnderlayOffsetX'), oy = fget(sm, '_UnderlayOffsetY');
              if (ox !== null) p.f.push(['_UnderlayOffsetX', ox * CRISP_OFF]); if (oy !== null) p.f.push(['_UnderlayOffsetY', oy * CRISP_OFF]);
              try { var c = inv(sm, 'GetColor', 'System.String', I.string('_UnderlayColor')); c.field('a').value = Math.min(c.field('a').value, CRISP_ALPHA); p.c = c; }
              catch (e) { if (fails++ < 8) log('crispen color: ' + e); }
              var sp = fget(sm, '_Sharpness'); if (sp !== null) p.f.push(['_Sharpness', Math.max(sp, CRISP_SHARP)]);
            }
            if (g) { if (v.go !== null) p.f.push(['_GlowOuter', v.go * CRISP._GlowOuter]); if (v.gp !== null) p.f.push(['_GlowPower', v.gp * CRISP._GlowPower]); }
          }
          return cCache[key] = p;
        }
        function crispen(txt, sm) {
          if (mine[txt.handle] === sm.handle.toString()) return;
          var p = crispPlan(sm); if (!p) return;
          var mat = inv(txt, 'get_fontMaterial', 0);
          for (var i = 0; i < p.f.length; i++) fset(mat, p.f[i][0], p.f[i][1]);
          if (p.c) { try { cset(mat, '_UnderlayColor', p.c); } catch (e) { if (fails++ < 8) log('crispen color: ' + e); } }
          remember(txt, mat); crisped++;
        }
        var black = {};
        function blackA(A) { if (!black[A]) { var c = Color.method('get_black', 0).invoke(); c.field('a').value = A; black[A] = c; } return black[A]; }
        function shadeText(txt, light) {
          var sm = inv(txt, 'get_fontSharedMaterial', 0);
          if (sm === null || sm.isNull()) return;
          if (mine[txt.handle] === sm.handle.toString()) return;
          if (styled(sm, light)) { skipped++; if (light) { try { crispen(txt, sm); } catch (e) { if (fails++ < 8) log('crispen: ' + e); } } return; }
          var P = light ? SH_LIGHT : SH, A = light ? LIGHT_ALPHA : SHADOW_ALPHA;
          var mat = inv(txt, 'get_fontMaterial', 0);
          inv(mat, 'EnableKeyword', 'System.String', I.string('UNDERLAY_ON'));
          cset(mat, '_UnderlayColor', blackA(A));
          Object.keys(P).forEach(function (k) { fset(mat, k, P[k]); });
          remember(txt, mat);
        }
        function texts(comp) { return inv(comp, 'GetComponentsInChildren', 'System.Type,System.Boolean', tmpType, true); }
        function shadeUnder(comp, what, light) {
          var arr = texts(comp), n = 0;
          for (var i = 0; i < arr.length; i++) { try { shadeText(arr.get(i), light); n++; } catch (e) { if (fails++ < 8) log(what + ' text: ' + e); } }
          return n;
        }
        function label(comp) { try { return str(inv(inv(comp, 'GetComponentInChildren', 'System.Type,System.Boolean', tmpType, true), 'get_text', 0)); } catch (e) { return ''; } }
        function iconShadows(btn) {
          uiTypes();
          var imgs = inv(btn, 'GetComponentsInChildren', 'System.Type,System.Boolean', imgType, true), names = [];
          for (var i = 0; i < imgs.length; i++) {
            var go = inv(imgs.get(i), 'get_gameObject', 0), nm = str(inv(go, 'get_name', 0));
            names.push(nm);
            if (!/icon/i.test(nm)) continue;
            if (!inv(go, 'GetComponent', 'System.Type', shadowType).isNull()) continue;
            var sh = inv(go, 'AddComponent', 'System.Type', shadowType);
            inv(sh, 'set_effectColor', 1, blackA(1.0));
            var v = Vector2.method('get_one', 0).invoke(); v.field('x').value = 5; v.field('y').value = -5;
            inv(sh, 'set_effectDistance', 1, v);
          }
          return names;
        }
        function hide(comp) { inv(inv(comp, 'get_gameObject', 0), 'SetActive', 1, false); }
        T('exshadow: hooks');
        HOOK.attach(ACS.class('Command.UI.ShopGroupClusterPanel').method('CreateAndSetShopGroupButtonAsync', 3).virtualAddress, {
          onEnter: function (a) { this.btn = a[2]; },
          onLeave: function () {
            if (!on('exshadow') || this.btn.isNull()) return;
            try {
              var btn = new I.Object(this.btn);
              if (btn.class.name !== 'ShopTopButton') { if (fails++ < 5) log('arg is ' + btn.class.name + ', not ShopTopButton'); return; }
              var n = shadeUnder(btn, 'tile', false); once('tile', 'exchange tiles shadowed (' + n + ' texts on the first)');
            } catch (e) { if (fails++ < 8) log('tile failed: ' + e); }
          }
        });
        HOOK.attach(ACS.class('Command.OutGame.Shop.ShopProductCellBase').method('ApplyModel', 1).virtualAddress, {
          onEnter: function (a) { this.self = a[0]; },
          onLeave: function () {
            if (!on('exshadow') || this.self.isNull()) return;
            try { var n = shadeUnder(new I.Object(this.self), 'product cell', true); once('cell', 'product cells: ' + n + ' texts on the first, ' + crisped + ' tightened so far'); }
            catch (e) { if (fails++ < 8) log('product cell failed: ' + e); }
          }
        });
        var SMP = ACS.class('Command.OutGame.Shop.ShopModalPresenter');
        function shopHook(what) { return {
          onEnter: function (a) { this.self = a[0]; },
          onLeave: function () {
            if (!on('exshadow')) return;
            try { var n = shadeUnder(new I.Object(this.self), what, true); if (shopLogs++ < 12) log(what + ': ' + n + ' texts seen, ' + skipped + ' already-outlined skipped (' + crisped + ' tightened) so far'); }
            catch (e) { if (fails++ < 8) log(what + ' failed: ' + e); }
          } }; }
        HOOK.attach(SMP.method('ModalDidOpen', 0).virtualAddress, shopHook('shop window'));
        HOOK.attach(SMP.method('ChangeContent', 1).virtualAddress, shopHook('shop tab change'));
        HOOK.attach(SMP.method('SetEvent', 0).virtualAddress, shopHook('shop SetEvent'));
        HOOK.attach(SMP.method('SetupSingleContentOnce', 2).virtualAddress, shopHook('shop content setup'));
        HOOK.attach(ACS.class('Command.OutGame.GlobalMenuModalPresenter').method('ModalWillOpen', 0).virtualAddress, {
          onEnter: function (a) { this.self = a[0]; },
          onLeave: function () {
            var sh = on('exshadow'), clean = on('menuclean');
            if (!sh && !clean) return;
            try {
              var view = new I.Object(this.self).field('_view').value;
              var infos = view.field('_buttonInfos').value, hidden = [], seen = [];
              for (var i = 0; i < infos.length; i++) {
                var info = infos.get(i); if (!info || info.isNull()) continue;
                var btn = info.field('button').value; if (!btn || btn.isNull()) continue;
                if (!tintType) tintType = btn.class.type.object;
                var ty = Number(info.field('globalMenuButtonType').value), lb = label(btn);
                seen.push(ty + ':' + lb);
                if (clean && (HIDE_MENU[ty] || HIDE_LABELS.indexOf(lb.trim()) >= 0)) { hide(btn); hidden.push(lb || ty); continue; }
                if (sh) try { var names = iconShadows(btn); once('icons', 'first menu button images: ' + names.join(', ')); } catch (e) { if (fails++ < 8) log('icons: ' + e); }
              }
              if (clean && hidden.length < HIDE_LABELS.length && tintType) {
                var arr = texts(view);
                for (var j = 0; j < arr.length; j++) {
                  var t = arr.get(j), s = str(inv(t, 'get_text', 0)).trim();
                  if (HIDE_LABELS.indexOf(s) < 0 || hidden.indexOf(s) >= 0) continue;
                  var b = inv(t, 'GetComponentInParent', 'System.Type', tintType);
                  if (!b.isNull()) { hide(b); hidden.push(s + ' (by text)'); }
                }
              }
              var n = sh ? shadeUnder(view, 'menu', false) : 0;
              once('menu', 'menu: ' + n + ' texts shadowed, hidden ' + JSON.stringify(hidden) + ', buttons ' + seen.join(' | '));
            } catch (e) { if (fails++ < 8) log('menu failed: ' + e); }
          }
        });
        log('ready (shadows on=' + on('exshadow') + ', menu clean-up on=' + on('menuclean') + ')');
      } catch (e) { log('NOT installed: ' + e); }
    })();
  });
})();
// <<< port:reunion_pc.js





// >>> port:pc_skips.js
// ---- port:pc_skips.js (port_ios.py from ff7ec-ios-build/diag/ffec-reunionpc-logic.js @94ebf68, dropped: no-wallpaper-flash, no-save-freeze, victory-draws, steady-tabs, fast-guild-records, event-bonus-tabs, keep-ally-limit, exchange-9999, skip-card-intros, mako-gem-header, synthesis-pages, close-tutorials, text-shadows, notices, the PC way)
// (port_ios.py) the iOS mods' hook wrapper is Frida's Interceptor itself here; their send() lines go to the log
if (!globalThis.HOOK) globalThis.HOOK = Interceptor;
if (!globalThis.__portSend) globalThis.__portSend = function (s) { try { var f = new File('/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt', 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} };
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
  var LG = '/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt';
  function flog(s) { try { var f = new File(LG, 'a'); f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\n'); f.close(); } catch (e) {} }
  function logger(tag) { var n = 0; return function (s) { if (n++ > 200) return; flog('[' + tag + '] ' + s); }; }   // 11-26: once, into the one log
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
// <<< port:pc_skips.js






// >>> port:quiet_start.js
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
// <<< port:quiet_start.js

// >>> port:frame_rate.js
// ---- ffec-fps (11-26, owner, as iOS ff7ec-ios-build 085cf94): Frame Rate 30 / 60 / 120 (Mods > Menus > Display, pips;
// key "fps", default 30 = the game's own). The game targets 30 (SystemOperator.DefaultFrameRate) and sets it through
// Application.set_targetFrameRate; that call is hooked and given the picked rate instead. A pick in the menu applies at
// once (globalThis.ffecSetFps, called by the Mods tab). Unity time-slices loading per frame, so a higher rate also
// loads faster (iOS: battle -> Home ~11 s -> ~6 s at 120). 120 needs the phone to give the game a 120 Hz screen:
// 11-26 on-device (OnePlus 8 Pro, Android 13, set to 120 Hz): the phone held this game's window at 60 Hz (OnePlus caps
// games that are not on its own list; the shade, pulled down, went 120) - target 120 still ran at 60. Unity's
// Screen.SetResolution(.., 120) changed nothing, nor did adb's min_refresh_rate. What works: the window's own
// LayoutParams.preferredRefreshRate = 120, set on Android's UI thread (Unity's AndroidJNI + CreateJavaRunnable) - the
// display went 120 and the owner's overlay showed 120. Owner: only as a fallback - 2 s after a pick above 60 the screen's
// own rate is read (Display.getRefreshRate); only if it is below the pick is the window asked. 30/60 clear it.
// "measured N fps" in the log.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", LG = GD + "/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [fps] " + s + "\n"); f.close(); } catch (e) {} }
  function pick() { try { var v = Number(JSON.parse(File.readAllText(GD + "/ffec-features.json").replace(/^﻿/, "")).fps); return v === 60 || v === 120 ? v : 30; } catch (e) { return 30; } }
  var want = pick(), T0 = globalThis.ffecStartMs || Date.now();
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var App = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Application");
      var setM = App.method("set_targetFrameRate", 1), logs = 0;
      var at = setM.virtualAddress;
      Interceptor.attach(at, { onEnter: function (a) {
        var asked = a[0].toInt32();
        if (want !== 30 && asked > 0 && asked !== want) { a[0] = ptr(want); if (logs++ < 6) log("game asked " + asked + " fps -> " + want); }
      } });
      // the window's preferred refresh rate (see the header), on the UI thread; a Java Runnable from Unity's helper
      var winHz = (function () {
        try {
          var img = Il2Cpp.domain.assembly("UnityEngine.AndroidJNIModule").image, J = img.class("UnityEngine.AndroidJNI"), JV = img.class("UnityEngine.jvalue");
          var H = img.class("UnityEngine.AndroidJNIHelper"), RK = img.class("UnityEngine.AndroidJavaRunnable");
          var M = function (n) { return J.methods.filter(function (m) { return m.name === n; })[0]; }, S_ = function (t) { return Il2Cpp.string(t); };
          var args = function (list) { var a = Il2Cpp.array(JV, list.length); for (var i = 0; i < list.length; i++) a.handle.add(0x20 + i * 8).writePointer(list[i]); return a; };
          var exc = function (where) { var ex = M("ExceptionOccurred").invoke(); if (ex.isNull()) return false; M("ExceptionClear").invoke(); log("! window: java exception at " + where); return true; };
          var rate = 0, act = null;
          // 11-26 on-device (crashed when the request was made 2 s after the delegate): nothing in the game holds the
          // delegate, so its GC freed it before Android ran it. One delegate per request, pinned until it has run.
          var pins = [];
          var body = function () {                                     // runs on Android's UI thread
            try {
              var aC = M("FindClass").invoke(S_("android/app/Activity")), wC = M("FindClass").invoke(S_("android/view/Window")), lC = M("FindClass").invoke(S_("android/view/WindowManager$LayoutParams"));
              var win = M("CallObjectMethod").invoke(act, M("GetMethodID").invoke(aC, S_("getWindow"), S_("()Landroid/view/Window;")), args([]));
              var lp = M("CallObjectMethod").invoke(win, M("GetMethodID").invoke(wC, S_("getAttributes"), S_("()Landroid/view/WindowManager$LayoutParams;")), args([]));
              M("SetFloatField").invoke(lp, M("GetFieldID").invoke(lC, S_("preferredRefreshRate"), S_("F")), rate);
              M("CallVoidMethod").invoke(win, M("GetMethodID").invoke(wC, S_("setAttributes"), S_("(Landroid/view/WindowManager$LayoutParams;)V")), args([lp]));
              if (!exc("setAttributes")) log("window: preferred refresh rate " + (rate ? rate + " Hz" : "cleared (the phone's own)"));
            } catch (e) { log("! window: " + e); }
          };
          var displayHz = function () {                                // the screen's current rate (any thread)
            if (!act) return 0;
            var aC = M("FindClass").invoke(S_("android/app/Activity")), wmC = M("FindClass").invoke(S_("android/view/WindowManager")), dC = M("FindClass").invoke(S_("android/view/Display"));
            var wm = M("CallObjectMethod").invoke(act, M("GetMethodID").invoke(aC, S_("getWindowManager"), S_("()Landroid/view/WindowManager;")), args([]));
            var dp = M("CallObjectMethod").invoke(wm, M("GetMethodID").invoke(wmC, S_("getDefaultDisplay"), S_("()Landroid/view/Display;")), args([]));
            var hz = M("CallFloatMethod").invoke(dp, M("GetMethodID").invoke(dC, S_("getRefreshRate"), S_("()F")), args([]));
            return exc("getRefreshRate") ? 0 : hz;
          };
          var findAct = function () { if (!act) { var up = M("FindClass").invoke(S_("com/unity3d/player/UnityPlayer"));
            act = M("NewGlobalRef").invoke(M("GetStaticObjectField").invoke(up, M("GetStaticFieldID").invoke(up, S_("currentActivity"), S_("Landroid/app/Activity;")))); } };
          var post = function (hzWanted) {                             // main thread
            rate = hzWanted; findAct();
            var pin = null, run = Il2Cpp.delegate(RK, function () {
              try { body(); } finally { setTimeout(function () { try { pin.free(); } catch (e) {} pins.splice(pins.indexOf(pin), 1); }, 5000); }
            });
            pin = run.ref(true); pins.push(pin);
            var r = H.method("CreateJavaRunnable").invoke(run), aC = M("FindClass").invoke(S_("android/app/Activity"));
            M("CallVoidMethod").invoke(act, M("GetMethodID").invoke(aC, S_("runOnUiThread"), S_("(Ljava/lang/Runnable;)V")), args([r]));
            exc("runOnUiThread");
          };
          return { post: post, displayHz: function () { findAct(); return displayHz(); } };
        } catch (e) { log("! window setup: " + e); return null; }
      })();
      var winSet = null;
      var apply = function (why) { Il2Cpp.perform(function () {
        try {
          setM.invoke(want);
          if (winHz && want <= 60 && winSet) { winSet = 0; try { winHz.post(0); } catch (e) { log("! window: " + e); } }
          if (winHz && want > 60 && winSet !== want) {
            var asked = want;
            setTimeout(function () { Il2Cpp.perform(function () {
              if (want !== asked) return;
              try {
                var hz = winHz.displayHz();
                if (hz >= asked - 5) log("screen runs " + Math.round(hz) + " Hz: no fallback needed");
                else { log("screen held at " + Math.round(hz) + " Hz (phone maker's limit?) - fallback: the window asks for " + asked + " Hz"); winSet = asked; winHz.post(asked); }
              } catch (e) { log("! fallback: " + e); }
            }, "main"); }, 2000);
          }
          log(want + " fps (" + why + ")"); measure();
        } catch (e) { log("! apply: " + e); }
      }, "main"); };
      globalThis.ffecSetFps = function (n) { n = Number(n); want = n === 60 || n === 120 ? n : 30; apply("picked"); };
      // frames counted over 5 s, 10 s after a pick: what this phone actually runs at, for the log
      var Tm = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image.class("UnityEngine.Time"), mGen = 0;
      function measure() { var g = ++mGen; setTimeout(function () { Il2Cpp.perform(function () {
        if (g !== mGen) return; var f0 = Tm.method("get_frameCount").invoke(), t0 = Date.now();
        setTimeout(function () { Il2Cpp.perform(function () { if (g !== mGen) return;
          log("measured " + ((Tm.method("get_frameCount").invoke() - f0) * 1000 / (Date.now() - t0)).toFixed(0) + " fps (asked " + want + ")"); }, "main"); }, 5000);
      }, "main"); }, 10000); }
      if (want !== 30) apply("saved setting, +" + ((Date.now() - T0) / 1000).toFixed(1) + " s"); else log("ready (30 fps, the game's own)");
    } catch (e) { log("! " + (e.stack || e)); }
  }); }, 8000);
})();
// <<< port:frame_rate.js




// >>> port:shop_cols.js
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
// <<< port:shop_cols.js


// >>> port:swap_speed.js
// ---- ffec-swapspeed (11-26, owner: "character swaps slow, especially compared to PC"): Character swap time, key "swaptime"
// (Mods > Battle > Battle Speed, stepper x1.00..x5.00 = 0.70..0.14 s; x1 = the game's own).
// A swap is a battle command, ChangeControlCharacterCommandEntity: built with _duration 0.7 s of battle time, and the new
// character can't act until its _elapsedTime reaches that (on-device 11-26: 15 swaps, all 0.700). The battle clock steps
// 1/30 s per update, at most one per frame, so on a phone drawing ~23 fps in a fight 0.7 s takes ~0.95 s real (PC: 0.7).
// OnStart sets _duration to the pick. The HUD has its own two waits (11-26 on-device: the skill bar still came at ~0.65 s,
// the swap button at ~1.5 s): CharacterStatusManager._changeControlShowDelay ("until the new control character's status
// appears") and _changeableDelay ("until switching is possible again"), awaited by UniTask.Delay in its Setup lambda. At each
// swap start (UserModel.StartChangeControlCharacter) the Player and Friend HUD managers (GetInstance, looked up fresh - never
// a kept pointer) get both scaled by pick / 0.7 (11-26 on-device: the Player one alone left a 2nd lambda, b__23, on the Friend
// one, waiting 0.5 + 0.5 s - the swap button came back at ~1.25 s even at x5; with both ~0.45 s). Enemy/Boss are left alone:
// theirs are 4.5 / 0.5 s, and scaling them too made the fight seem to pause and dim at each swap (owner, 11-26); its own values are kept and put back outside real solo fights. Real solo fights only (globalThis.ffecRealSolo, as battle turbo): co-op is left alone
// so the players stay in step. Logged as [swap-speed].
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  var logs = 0;
  function log(s) { if (logs++ > 40) return; try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [swap-speed] " + s + "\n"); f.close(); } catch (e) {} }
  var want = 0.7, readAt = 0;
  function wanted() {
    var t = Date.now(); if (t - readAt < 1000) return want; readAt = t;
    try { var v = Number(JSON.parse(File.readAllText(FF).replace(/^﻿/, "")).swaptime); want = v >= 0.1 && v < 0.7 ? v : 0.7; } catch (e) {}
    return want;
  }
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image;
      var E = ACS.classes.filter(function (k) { return k.name === "ChangeControlCharacterCommandEntity"; })[0];
      if (!E) { log("NOT installed: no ChangeControlCharacterCommandEntity"); return; }
      var st = E.method("OnStart"), fd = E.field("_duration");
      // a hook overwrites 16 bytes: a shorter function would take the next one with it (11-26: a login hang from that)
      var p = st.virtualAddress;
      for (var i = 0; i < 4; i++) { var ins = Instruction.parse(p); if (/^(ret|b|br)$/.test(ins.mnemonic)) { log("NOT installed: OnStart too short to hook"); return; } p = ins.next; }
      var off = fd.offset, seen = 0, uf = 0, gameTL = null, inStart = false, dims = 0;
      // the swap's dim: OnStart plays a darkening post-process profile, PostProcessManager.PlayTemporaryProfileAsync(timeLayer,
      // duration, profile, curve) (11-26 on-device: the owner wanted the dim gone). Called from our OnStart (inStart), its
      // duration (s0) is cut to 1 ms: the fade is over on its first frame. Other callers (other effects) are left alone.
      try {
        var PPM = null; Il2Cpp.domain.assemblies.forEach(function (x) { if (!PPM) try { PPM = x.image.class("Command.PostProcessManager"); } catch (e) {} });
        var ptp = PPM.method("PlayTemporaryProfileAsync", 4), pq = ptp.virtualAddress, pok = true;
        for (var pi = 0; pi < 4; pi++) { var pin = Instruction.parse(pq); if (/^(ret|b|br)$/.test(pin.mnemonic)) pok = false; pq = pin.next; }
        if (!pok) log("! dim left alone: PlayTemporaryProfileAsync too short to hook");
        else Interceptor.attach(ptp.virtualAddress, { onEnter: function () {
          if (!inStart) return;
          try { var was = this.context.s0; this.context.s0 = 0.001; if (dims++ < 3) log("swap dim " + Number(was).toFixed(2) + " s -> off (now " + Number(this.context.s0).toFixed(3) + ")"); }
          catch (e) { if (dims++ < 3) log("! dim: " + e); }
        } });
      } catch (e) { log("! dim not installed: " + e); }
      try { var TMk = null; Il2Cpp.domain.assemblies.forEach(function (x) { if (!TMk) try { TMk = x.image.class("Command.TimeManager"); } catch (e) {} });
        var gG = TMk.method("get_Game"); gameTL = function () { return gG.invoke(); }; } catch (e) { log("! no Game time layer: " + e); }
      Interceptor.attach(st.virtualAddress, { onEnter: function (a) {
        try {
          var w = wanted(); if (w >= 0.7) return;
          if (globalThis.ffecRealSolo && !globalThis.ffecRealSolo()) return;
          var d = a[0].add(off), was = d.readFloat();
          if (!(was > w)) return;
          d.writeFloat(w);
          if (seen++ < 5) log("swap " + was.toFixed(2) + " s -> " + w.toFixed(2) + " s");
          this.unfreeze = true; inStart = true;
        } catch (e) { log("! " + e); }
      }, onLeave: function () {
        inStart = false;
        // OnStart stops the Game time layer (LocalTimeScale 0) for the whole swap - the fight's picture froze, then jumped
        // ahead (its logic, the GameLogic layer, kept going); 11-26 owner: "frames pause then skip ahead". Set back to 1.
        if (!this.unfreeze || !gameTL) return;
        try { var L = gameTL(); if (L && L.field("_localTimeScale").value === 0) { L.method("set_LocalTimeScale").invoke(1); if (uf++ < 3) log("swap: the fight's picture kept running"); } }
        catch (e) { if (uf++ < 3) log("! unfreeze: " + e); }
      } });
      // the HUD's waits, scaled at each swap start
      try {
        var CSM = ACS.classes.filter(function (k) { return k.name === "CharacterStatusManager"; })[0];
        var UM = ACS.classes.filter(function (k) { return k.name === "UserModel"; })[0];
        var gi = CSM.method("GetInstance", 1), sc = UM.method("StartChangeControlCharacter");
        var q = sc.virtualAddress, okSize = true;
        for (var j = 0; j < 4; j++) { var i2 = Instruction.parse(q); if (/^(ret|b|br)$/.test(i2.mnemonic)) okSize = false; q = i2.next; }
        if (!okSize) log("! HUD waits left alone: StartChangeControlCharacter too short to hook");
        else {
          var ORIG = {}, hl = 0;
          Interceptor.attach(sc.virtualAddress, { onEnter: function () {
            try {
              var w = wanted(), r = (w < 0.7 && !(globalThis.ffecRealSolo && !globalThis.ffecRealSolo())) ? w / 0.7 : 1, now = {};
              for (var hk = 0; hk < 2; hk++) {                         // HudKind Player, Friend (Enemy/Boss: see the header)
                var m = null; try { m = gi.invoke(hk); } catch (e) {}
                if (!m || m.isNull()) continue;
                var f1 = m.field("_changeControlShowDelay"), f2 = m.field("_changeableDelay"), k = m.handle.toString();
                if (now[k]) continue;
                now[k] = ORIG[k] || [f1.value, f2.value];              // a new battle's managers: only they are kept
                var a1 = now[k][0] * r, a2 = now[k][1] * r;
                if (Math.abs(f1.value - a1) > 1e-4 || Math.abs(f2.value - a2) > 1e-4) {
                  f1.value = a1; f2.value = a2;
                  if (hl++ < 8) log("HUD " + hk + " waits " + now[k][0].toFixed(2) + " / " + now[k][1].toFixed(2) + " s -> " + a1.toFixed(2) + " / " + a2.toFixed(2) + " s");
                }
              }
              ORIG = now;
            } catch (e) { if (hl++ < 8) log("! HUD waits: " + e); }
          } });
        }
      } catch (e) { log("! HUD waits not installed: " + e); }
      log("ready (" + wanted().toFixed(2) + " s; _duration at +0x" + off.toString(16) + ")");
    } catch (e) { log("NOT installed: " + (e.stack || e)); }
  }); }, 8000);
})();
// <<< port:swap_speed.js




// >>> port:bridge_cache.js
// ---- ffec-bridgecache (11-26, owner: "the fight pauses at each character swap"): the il2cpp bridge looks a method up by
// name on every obj.method("x") / klass.method("x") call and builds a fresh Il2Cpp.Method - and with it a fresh Frida
// NativeFunction on the first invoke - every time (its @lazy caches live on that one throw-away object). Mods that call
// game methods by name in a loop paid that per call: 11-26 on-device (OnePlus 8 Pro, solo fight, 12 swaps), atb_spacing's
// bar relayout after each swap's HUD rebuild took ~150-180 ms in one frame (stock swap frame ~36 ms of UI work). Here
// Class.tryMethod / tryField keep what they found per class + name (+ parameter count): the same Method object comes back,
// so its NativeFunction, signature and types are built once. il2cpp metadata never changes in a running game, so a found
// member stays valid; a miss is not kept. Bridge-level, so every mod gets it; no il2cpp calls at load (prototype patch only).
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", LG = GD + "/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [bridge-cache] " + s + "\n"); f.close(); } catch (e) {} }
  try {
    var C = globalThis.Il2Cpp && globalThis.Il2Cpp.Class;
    if (!C || !C.prototype.tryMethod || !C.prototype.tryField) { log("NOT installed: no Il2Cpp.Class"); return; }
    var tm = C.prototype.tryMethod, tf = C.prototype.tryField, M = new Map(), F = new Map();
    C.prototype.tryMethod = function (name, parameterCount) {
      var n = parameterCount === undefined ? -1 : parameterCount, k = this.handle.toString() + "|" + name + "|" + n, v = M.get(k);
      if (v) return v;
      v = tm.call(this, name, n); if (v) M.set(k, v); return v;
    };
    C.prototype.tryField = function (name) {
      var k = this.handle.toString() + "|" + name, v = F.get(k);
      if (v) return v;
      v = tf.call(this, name); if (v) F.set(k, v); return v;
    };
    log("ready (method and field lookups cached)");
  } catch (e) { log("NOT installed: " + e); }
})();
// <<< port:bridge_cache.js



// ---- ffec-mods-tab (11-03): a "Mods" tab in the game's own Settings window, its switches the game's own. Each switch
// writes its key to ffec-features.json (the file every mod here reads; a key that isn't there means on).
// How (settings probes, 11-03; Command.OutGame.Option): the window's tabs come from the OptionContentType[] handed to
// OptionModalView.SetupOptionView / RefreshOptionView - MODS (100) is added after the game's own when the list has
// Game (the Settings window, not the battle pause menu). Tapping a tab calls OptionModalPresenter.ActivateContentAsync
// with its type: for MODS it is turned into Game, and the Game page's own sections are hidden for one copy per mod of
// its "Auto-convert" section (pfb_out_game_option_section_weapon: title bar, label, description, SwitchButton). Any
// other tab puts the Game page back. A switch's flip is SwitchButton.<Start>b__22_0(bool), hooked.
(function () {
  var GD = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec", FF = GD + "/ffec-features.json", LG = GD + "/Reunion-log.txt";
  function mlog(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [mods-tab] " + s + "\n"); f.close(); } catch (e) {} }
  var MODS = 100, GAME = 0, TRACKING_AD = -1;
  // 11-26 (owner): laid out as PC Reunion's and iOS's (ff7ec-ios-build 94ebf68). grp = the Menu button a row sits under
  // (Battle, Story, Draws, Menus - PC order), so Battle and Menus can each have a "Skips" section; a new title starts a
  // section. Rows only for mods this script has; FORCED below are fixes with no row, always on.
  var OUT_T = ["Matched", "Random", "Default"];
  var OUTFIT = { n: 3, fmt: function (c) { return OUT_T[c] || "Matched"; },
                 load: function (j) { return j.drawoutfitmix === true ? 1 : j.drawoutfit !== false ? 0 : 2; },
                 apply: function (c) { writeFeat("drawoutfitmix", c === 1); writeFeat("drawoutfit", c !== 2); } };
  // steppers (11-26, as iOS): counts are whole numbers (x100); save/load turn them into the saved value
  var TURBO = { min: 100, max: 300, step: 25, fmt: function (c) { return "x" + (c / 100).toFixed(2); }, save: function (c) { return Math.round(c / 25) / 4; },
                load: function (j) { return Math.round(Math.min(3, Math.max(1, Number(j.turbo) || 1)) * 4) * 25; } };
  // Limit Break speed: lb_skip reads "speed" (1..8, x2 when unset); the row offers x1.5..x6 in halves, as iOS
  var LBSPEED = { min: 150, max: 600, step: 50, fmt: function (c) { return "x" + (c / 100).toFixed(1); }, save: function (c) { return c / 100; },
                  load: function (j) { var v = Number(j.speed); if (!(v >= 1.5 && v <= 6)) v = 2; return Math.round(v * 2) * 50; } };
  var RETRY_V = ["ask", "retry", "quit"], RETRY_T = ["Ask", "Retry", "Quit"];
  var RETRY = { n: 3, fmt: function (c) { return RETRY_T[c] || "Ask"; },
                load: function (j) { var i = RETRY_V.indexOf(j.storyretry); return i < 0 ? 0 : i; },
                apply: function (c) { writeFeat("storyretry", RETRY_V[c] || "ask"); } };
  // Frame Rate (11-26, as iOS): frame_rate.js reads "fps"; a pick applies at once through globalThis.ffecSetFps
  var FPS_V = [30, 60, 120];
  var FPS = { n: 3, fmt: function (c) { return String(FPS_V[c] || 30); },
              load: function (j) { var i = FPS_V.indexOf(Number(j.fps)); return i < 0 ? 0 : i; },
              apply: function (c) { var v = FPS_V[c] || 30; writeFeat("fps", v); try { if (globalThis.ffecSetFps) globalThis.ffecSetFps(v); } catch (e) { mlog("fps apply: " + e); } } };
  // Shop items per row (11-26, PC's ffec-shop-4col port, shop_cols.js reads "shopcols")
  var SHOP_V = [3, 4, 5];
  var SHOPCOLS = { n: 3, fmt: function (c) { return String(SHOP_V[c] || 3); },
                   load: function (j) { var i = SHOP_V.indexOf(Number(j.shopcols)); return i < 0 ? 0 : i; },
                   apply: function (c) { writeFeat("shopcols", SHOP_V[c] || 3); } };
  // Character swap speed (11-26, owner: a stepper, as Battle turbo): x1.00..x5.00 in 0.25 steps (counts x100); saved as the
  // swap time swap_speed.js reads, "swaptime" = 0.7 / speed (x1 = 0.7 s = the game's own)
  var SWAPT = { min: 100, max: 500, step: 25, fmt: function (c) { return "x" + (c / 100).toFixed(2); },
                save: function (c) { return Math.round(70000 / c) / 1000; },
                load: function (j) { var v = Number(j.swaptime); if (!(v >= 0.1 && v <= 0.7)) return 100; return Math.min(500, Math.max(100, Math.round(70 / v / 25) * 25)); } };
  var ITEMS = [
    { grp: "Battle", key: "lbskip", title: "Skips", label: "Limit Break skip button",
      desc: "Solo fights: a skip button on your limit breaks. Races to the final hit, shows it and its damage, then ends." },
    { grp: "Battle", key: "bossskip", title: "Skips", sub: true, label: "Enemy Skill skip button",
      desc: "Solo fights: a skip button on boss skills. Races to the last hit, shows it and its damage, then ends." },
    { grp: "Battle", key: "enemy", title: "Skips", sub: true, label: "Boss movie skip button",
      desc: "A skip button on boss skill movies in battle." },
    { grp: "Battle", key: "battleautoskip", title: "Skips", sub: true, def: false, label: "Press skip by itself",
      desc: "Limit breaks, enemy skills and battle movies skip on their own." },
    { grp: "Battle", key: "intro", title: "Skips", sub: true, def: false, label: "Auto-skip battle intros",
      desc: "Solo fights: the boss entrance plays briefly, then skips." },
    { grp: "Battle", key: "speed", kind: "stepper", st: LBSPEED, title: "Battle Speed", label: "Limit Break speed",
      desc: "How fast a skipped Limit Break plays." },
    { grp: "Battle", key: "turbo", kind: "stepper", st: TURBO, title: "Battle Speed", sub: true, label: "Battle turbo",
      desc: "Speeds up solo fights, from the next fight." },
    { grp: "Battle", key: "swaptime", kind: "stepper", st: SWAPT, title: "Battle Speed", sub: true, label: "Character swap speed",
      desc: "Solo fights: x1 is the game's own swap. Higher, the next character can act and swap sooner." },
    { grp: "Battle", key: "atbeven", title: "Battle HUD", label: "Improve ATB bar spacing",
      desc: "Extra ATB segments are as wide as the normal ones. Slight swap delay." },
    { grp: "Battle", key: "iconrows", title: "Battle HUD", sub: true, label: "Improve buff/debuff icon layout",
      desc: "Every buff, debuff and status icon at once, 7 to a row, up to 3 rows." },
    { grp: "Battle", key: "bufftimers", title: "Battle HUD", sub: true, label: "Buff/debuff countdown timers",
      desc: "Countdown timers on buffs, debuffs and status icons for their last 9 seconds." },
    { grp: "Story", key: "text", title: "Scenes", label: "Faster story text", def: false,
      desc: "Story text types three times as fast." },
    { grp: "Story", key: "storyskip", title: "Scenes", sub: true, label: "Auto-skip story scenes", def: false,
      desc: "Story scenes and battle dialogue skip on their own where the game offers SKIP." },
    { grp: "Story", key: "storychoice", title: "Scenes", sub: true, label: "Random story choices", def: false,
      desc: "A story choice window gets one of its choices picked at random." },
    { grp: "Story", key: "storyretry", kind: "pips", st: RETRY, title: "Story Battles", label: "When you lose a story battle",
      desc: "Takes effect right away." },
    { grp: "Story", key: "dungeonspeed", title: "Story Battles", sub: true, label: "Dungeon Speed in story dungeons", def: false,
      desc: "The game's Dungeon Movement Speed setting works in story dungeons too." },
    { grp: "Story", key: "chapternames", title: "Story Screen", label: "Show chapter names", def: false,
      desc: "Chapter names in the Story chapter list." },
    { grp: "Story", key: "storyheading", title: "Story Screen", sub: true, label: "Title name as the Story heading", def: false,
      desc: "The Story screen's heading shows the title's name." },
    { grp: "Draws", key: "introautotap", title: "Draws", def: false, label: "Auto-tap at standoff",
      desc: "The draw intro's standoff goes on by itself." },
    { grp: "Draws", key: "drawautotap", title: "Draws", sub: true, def: false, label: "Auto-tap the orbs and weapons",
      desc: "Skips what you can, taps the rest." },
    { grp: "Draws", key: "drawskipall", title: "Draws", sub: true, def: false, label: "Skip button skips new weapons too",
      desc: "One press of the draw's skip button skips every card, new weapons included." },
    { grp: "Draws", key: "drawmovieskip", title: "Draws", sub: true, def: false, label: "Skip button on weapon/outfit movies",
      desc: "New weapon and outfit movies get a skip button." },
    // 11-26 (owner, as iOS 94ebf68): one pips row for the two flags draw outfit reads (drawoutfit / drawoutfitmix)
    { grp: "Draws", key: "drawoutfitsel", kind: "pips", st: OUTFIT, title: "Draw Intro Outfit", label: "Outfit + Sword",
      desc: "Outfit and sword combo" },
    { grp: "Draws", key: "drawch_cloud", title: "Draw Intro Swordsman", label: "Cloud",
      desc: "Include Cloud. All off: the normal intro; only one on: just that character." },
    { grp: "Draws", key: "drawch_zack", title: "Draw Intro Swordsman", sub: true, label: "Zack", def: false, desc: "Include Zack." },
    { grp: "Draws", key: "drawch_ysephiroth", title: "Draw Intro Swordsman", sub: true, label: "Young Sephiroth", def: false, desc: "Include Young Sephiroth." },
    { grp: "Draws", key: "drawch_sephiroth", title: "Draw Intro Swordsman", sub: true, label: "Sephiroth", def: false, desc: "Include Sephiroth." },
    { grp: "Draws", key: "drawch_angeal", title: "Draw Intro Swordsman", sub: true, label: "Angeal", def: false, desc: "Include Angeal." },
    { grp: "Draws", key: "drawch_glenn", title: "Draw Intro Swordsman", sub: true, label: "Glenn", def: false, desc: "Include Glenn." },
    { grp: "Draws", key: "drawch_matt", title: "Draw Intro Swordsman", sub: true, label: "Matt", def: false, desc: "Include Matt." },
    { grp: "Draws", key: "stampskip", title: "Stamp Sheet", def: false, label: "Skip the chocobo stamp movie",
      desc: "The stamp sheet movie's skip button skips all of it." },
    { grp: "Draws", key: "stampsheetskip", title: "Stamp Sheet", sub: true, label: "Skip to the final stamp",
      desc: "The stamp sheet animation after a draw races to the last stamp when tapped." },
    { grp: "Draws", key: "stampautotap", title: "Stamp Sheet", sub: true, def: false, label: "Auto-tap the stamp sheet",
      desc: "The stamp sheet after a draw closes by itself." },
    { grp: "Menus", key: "unlockskip", title: "Skips", def: false, label: "Skip button on new limit break movies",
      desc: "The movie for a newly unlocked limit break gets a skip button." },
    { grp: "Menus", key: "tutorialskip", title: "Skips", sub: true, def: false, label: "Close tutorial pop-ups",
      desc: "Tutorial pop-ups close by themselves." },
    { grp: "Menus", key: "eventseen", title: "Skips", sub: true, def: false, label: "Skip Reunion card intros",
      desc: "Event cards open instantly, no first-time intro movie and Event info sheet." },
    { grp: "Menus", key: "menuspeed", title: "Menu Behaviour", def: false, label: "Faster menu animations",
      desc: "Menu pop-ups and panel slides play twice as fast." },
    { grp: "Menus", key: "exchangemax", title: "Menu Behaviour", sub: true, label: "Exchange picker goes up to 9,999",
      desc: "The exchange quantity picker goes up to 9,999 instead of 999." },
    { grp: "Menus", key: "steadytabs", title: "Menu Behaviour", sub: true, label: "Stage cards stay on your tab", def: false,
      desc: "Stage cards stop flipping between Rewards and Battle Effects." },
    { grp: "Menus", key: "shopcols", kind: "pips", st: SHOPCOLS, title: "Menu Behaviour", sub: true, label: "Shop items per row",
      desc: "Reopen the shop to see it." },
    { grp: "Menus", key: "partyshare", title: "Menu Behaviour", sub: true, label: "Party Copy/Paste Team Codes",
      desc: "Copy also gets the team's Reunion code (on the clipboard). Paste opens Paste/Import: Paste puts this device's copied team in the slot, Import brings in a team by its code." },
    { grp: "Menus", key: "homemusic", title: "Menu Behaviour", sub: true, label: "Music Box on Home",
      desc: "A drop-up box in the bottom-right corner of Home: pick the song for Home and the menus that share it (or silence it)." },
    { grp: "Menus", key: "fps", kind: "pips", st: FPS, title: "Display", label: "Frame Rate",
      desc: "Frames per second" }
  ];
  // 11-26 (owner, as iOS): fixes with no menu row, always on (a saved "off" from the old menu is put back on at load)
  var FORCED = ["fastsave", "guildtabs", "homeloop", "drawlist", "makoheader", "synthpages", "exshadow", "menuclean", "bonustabs", "lbkeep", "maxdamage", "gcskip", "noticesnew", "fastdl"];
  // the file's keys; {} if it does not exist yet; null if it can't be read right now (never saved over: it would wipe the other keys)
  function readFeatOrNull() {
    for (var i = 0; i < 3; i++) {
      try { return JSON.parse(File.readAllText(FF).replace(/^﻿/, "")); } catch (e) {}
      try { new File(FF, "r").close(); } catch (e) { return {}; }
      Thread.sleep(0.02);
    }
    return null;
  }
  function readFeat() { return readFeatOrNull() || {}; }
  // swapped in whole: every mod re-reads this file while the game runs
  var RENAME = null;
  function writeFeat(k, v) {
    var j = readFeatOrNull();
    if (j === null) { mlog("NOT saved " + k + " -> " + v + ": could not read the features file"); return false; }
    if (j[k] === v) return true;
    j[k] = v;
    var txt = JSON.stringify(j, null, 2), tmp = FF + ".tab.tmp";
    try {
      var f = new File(tmp, "w"); f.write(txt); f.close();
      if (!RENAME) RENAME = new NativeFunction(Process.getModuleByName("libc.so").getExportByName("rename"), "int", ["pointer", "pointer"]);
      if (RENAME(Memory.allocUtf8String(tmp), Memory.allocUtf8String(FF)) !== 0) { var g = new File(FF, "w"); g.write(txt); g.close(); mlog("rename failed: written in place"); }
      mlog(k + " -> " + v);
      return true;
    } catch (e) { mlog("write: " + e); return false; }
  }
  // the Menu window's buttons, in PC Reunion's order; each shows the rows whose grp is its name
  var GROUPS = [
    { name: "Battle", icon: "img_ui_common_icon_battle_skip" },
    { name: "Story", icon: "img_ui_common_icon_news" },
    { name: "Draws", icon: "img_ui_common_icon_gift" },
    { name: "Menus", icon: "img_ui_common_icon_home_bg" }
  ];
  var YELLOW = "img_ui_common_btn_positive_yellow";   // the buttons' background, so the section stands out
  function inGroup(it, g) { return it.grp === g; }
  (function () { var j = readFeatOrNull(); if (!j) return; var on = FORCED.filter(function (k) { return j[k] === false; }); on.forEach(function (k) { writeFeat(k, true); }); if (on.length) mlog("fixes put back on: " + on.join(", ")); })();
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var I = Il2Cpp, ACS = Il2Cpp.domain.assembly("Assembly-CSharp").image, CORE = Il2Cpp.domain.assembly("UnityEngine.CoreModule").image;
      var CT = ACS.class("Command.OutGame.Option.OptionContentType"), V = ACS.class("Command.OutGame.Option.OptionModalView");
      var P = ACS.class("Command.OutGame.Option.OptionModalPresenter"), TAB = ACS.class("Command.OutGame.Option.OptionModalTab");
      var SW = ACS.class("Command.UI.SwitchButton"), UOBJ = CORE.class("UnityEngine.Object"), BEH = CORE.class("UnityEngine.Behaviour");
      var ADAPTER = ACS.tryClass("Command.UI.TextMeshProLocalizeTextAdapter");
      var TMPC = Il2Cpp.domain.assembly("Unity.TextMeshPro").image.class("TMPro.TMP_Text");
      try { TRACKING_AD = CT.field("TrackingAd").value.field("value__").value; } catch (e) { try { TRACKING_AD = Number(CT.field("TrackingAd").value); } catch (e2) {} }
      mlog("Privacy tab id " + TRACKING_AD);
      var INST = UOBJ.methods.filter(function (m) { return m.name === "Instantiate" && !m.isGeneric && m.parameterCount === 2 && m.parameters[1].type.name === "UnityEngine.Transform"; })[0];
      function nm(o) { return o.method("get_name").invoke().content; }
      function child(t, path) {
        var parts = path.split("/");
        for (var i = 0; i < parts.length && t; i++) {
          var hit = null;
          for (var c = 0, n = t.method("get_childCount").invoke(); c < n && !hit; c++) { var ch = t.method("GetChild", 1).invoke(c); if (nm(ch) === parts[i]) hit = ch; }
          t = hit;
        }
        return t;
      }
      function setText(t, s) { if (!t) return; var tm = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke(); if (!tm.isNull()) tm.method("set_text").invoke(Il2Cpp.string(s)); }
      // the Settings window's types array: only MODS when it was opened from the Menu's Mods section; otherwise the game's
      // own list (Privacy - TrackingAd, 12 - left out: the ads it's about are patched out of this build)
      function withMods(h) {
        var a = new Il2Cpp.Array(h), n = a.length, base = h.add(0x20), has = false, vals = [];
        for (var i = 0; i < n; i++) { var v = base.add(i * 4).readS32(); if (v === MODS) return null; if (v === GAME) has = true; if (v !== TRACKING_AD) vals.push(v); }
        if (!has) return null;
        var w = pend && Date.now() - pendAt < 5000 ? pend : null; pend = null;
        if (!w) w = win;
        if (w) { win = w; vals = [MODS]; }
        else if (vals.length === n) return null;
        var b = Il2Cpp.array(CT, vals.length), bb = b.handle.add(0x20);
        for (i = 0; i < vals.length; i++) bb.add(i * 4).writeS32(vals[i]);
        return b;
      }
      var keep = [], pres = null, page = null, modsOn = false, want = false, wantAt = 0, fixes = 0, ours = {}, switches = {}, syncing = false, pend = null, pendAt = 0, win = null, titled = false;
      ["SetupOptionView", "RefreshOptionView"].forEach(function (mn) {
        Interceptor.attach(V.method(mn).virtualAddress, { onEnter: function (a) {
          try { var b = withMods(a[1]); if (b) { keep.push(b); if (keep.length > 8) keep.shift(); a[1] = b.handle; } } catch (e) { mlog(mn + ": " + e); }
          if (mn === "SetupOptionView") { modsOn = false; want = false; page = null; }
          mlog(mn + " start");
        }, onLeave: function () { mlog(mn + " done"); } });
      });
      // replaced, not attached: the game's own SetText throws on a type it doesn't know, and a C++ exception can't
      // pass through an attach trampoline (the game aborts) - for MODS the game's code isn't run at all
      var tabAddr = TAB.method("SetText").virtualAddress, tabOrig = new NativeFunction(tabAddr, "void", ["pointer", "int", "pointer"]);
      Interceptor.replace(tabAddr, new NativeCallback(function (self, type, mi) {
        if (type !== MODS) { tabOrig(self, type, mi); return; }
        try { new Il2Cpp.Object(self).field("_text").value.method("set_text").invoke(Il2Cpp.string(win || "Mods")); mlog("tab added"); } catch (e) { mlog("tab text: " + e); }
      }, "void", ["pointer", "int", "pointer"]));
      Interceptor.attach(V.method("SetupOptionContentView").virtualAddress, { onEnter: function (a) {
        var mc = new Il2Cpp.Object(a[1]); if (mc.class.name === "OptionMainContentGame") { var pg = mc.method("get_transform").invoke(); if (!page || !pg.handle.equals(page.handle)) mlog("game page " + pg.handle); page = pg; this.gp = true; }
      }, onLeave: function () {
        // swapped as soon as the game has set the page up, before it is drawn (else the game's own page flashes)
        if (this.gp && want) try { show(true); } catch (e) { mlog("show early: " + e); }
      } });
      Interceptor.attach(P.method("SendLogAsync", 3).virtualAddress, { onEnter: function (a) { if (a[3].toInt32() === MODS) a[3] = ptr(GAME); } });
      Interceptor.attach(P.method("ActivateContentAsync").virtualAddress, { onEnter: function (a) {
        var type = a[2].toInt32(), mods = type === MODS || (win !== null && type === GAME); mlog("activate " + type + (win ? " (" + win + ")" : ""));
        pres = new Il2Cpp.Object(a[0]);
        if (win && !titled) setTimeout(function () { Il2Cpp.perform(function () { try { retitle(); } catch (e) { mlog("title: " + e); } }, "main"); }, 60);
        if (mods) a[2] = ptr(GAME);
        want = mods; wantAt = Date.now();
        // back to Game: its sections come back now; to another tab: once that tab is on screen (no flash of Game)
        if (mods || type === GAME) { try { show(mods); } catch (e) { mlog("show: " + (e.stack || e)); } }
        else setTimeout(function () { Il2Cpp.perform(function () { if (!want && pres) try { show(false); } catch (e) { mlog("show: " + e); } }, "main"); }, 400);
      }, onLeave: function () {
        // the page is switched on inside this call: swapped here, before it is drawn
        if (want && !modsOn) try { show(true, true); if (modsOn) mlog("swapped at activate"); } catch (e) { mlog("show at activate: " + e); }
      } });
      // and if it was still not there: tried each frame until it is
      setInterval(function () { if (want && !modsOn && pres) Il2Cpp.perform(function () { if (want && !modsOn) try { show(true, true); } catch (e) {} }, "main"); }, 33);
      // the window closing (or gone): nothing of it is touched again
      ["ModalWillCloseAsync", "OnDestroyInternal"].forEach(function (mn) {
        Interceptor.attach(P.method(mn).virtualAddress, { onEnter: function () { if (pres || want) mlog("window closing"); want = false; win = null; titled = false; modsOn = false; pres = null; page = null; ours = {}; switches = {}; } });
      });
      // a tab change hands the presenter (new tab, previous tab); leaving MODS, the previous tab is reported as Game, the
      // page that was really shown - the game has nothing of its own for MODS to put away (it threw: tabs stuck, a crash)
      var chLogs = 0;
      Interceptor.attach(V.method("<SetupOptionView>b__11_0").virtualAddress, { onEnter: function (a) {
        var to = a[1].and(0xffffffff).toInt32(), from = a[1].shr(32).toInt32();   // (new tab, previous tab)
        if (chLogs++ < 6) mlog("tab change " + from + " -> " + to);
        if (from === MODS) { a[1] = ptr(GAME).shl(32).or(to); }
      } });
      // the Game page is shown for MODS, and with it the game selects the Game tab: while Mods is the tab, Mods is selected
      var LC = ACS.class("Command.OutGame.Option.OptionLeftContent"), selLogs = 0;
      Interceptor.attach(LC.method("Select").virtualAddress, { onEnter: function (a) {
        if (want && a[1].toInt32() === GAME) { a[1] = ptr(MODS); if (selLogs++ < 3) mlog("tab highlight -> Mods"); }
      } });
      // 11-04 (tester: rows under one heading, like the Battle page): a sub row's section has no title bar and is made
      // shorter by the title bar's room (bar + gap = the text block's offset); the text block moves up to the top and the
      // switch keeps its place beside it (both re-placed by local position, whatever their anchors).
      var LE = null, subLogs = 0;
      function vy(v) { return v.field("y").value; }
      // 11-26: a sub stepper row moves its stepper (not a switch) along with the text block
      function subRow(c, t, moverName) {
        var title = child(t, "pfb_out_game_option_parts_section_title"), cont = child(t, "pfb_out_game_option_parts_section_content"), swT = child(t, moverName || "pfb_out_game_toggle_switch_button");
        if (!title || !cont) { mlog("sub row: parts missing"); return; }
        if (!LE) LE = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutElement");
        var RT = CORE.class("UnityEngine.RectTransform");
        var rt = function (x) { return x.method("get_gameObject").invoke().method("GetComponent", 1).inflate(RT).invoke(); };
        var sec = rt(t), cr = rt(cont), sr = swT ? rt(swT) : null, tr = rt(title);
        var cut = -vy(cr.method("get_anchoredPosition").invoke());   // 48: the text block's offset under the title bar
        var swOff = sr ? vy(sr.method("get_localPosition").invoke()) - vy(cr.method("get_localPosition").invoke()) : 0;
        var le = c.method("GetComponent", 1).inflate(LE).invoke();
        var h0 = rectH(t), h1 = h0 - cut;
        if (!le.isNull()) { le.method("set_preferredHeight").invoke(h1); try { if (le.method("get_minHeight").invoke() > h1) le.method("set_minHeight").invoke(h1); } catch (e) {} }
        var sd = sec.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) - cut; sec.method("set_sizeDelta").invoke(sd);
        title.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
        var cap = cr.method("get_anchoredPosition").invoke(); cap.field("y").value = vy(cap) + cut; cr.method("set_anchoredPosition").invoke(cap);
        if (sr) { var lp = sr.method("get_localPosition").invoke(); lp.field("y").value = vy(cr.method("get_localPosition").invoke()) + swOff; sr.method("set_localPosition").invoke(lp); }
        if (subLogs++ < 3) mlog("sub row: height " + Math.round(h0) + " -> " + Math.round(rectH(t)) + " (cut " + cut + "), switch " + Math.round(swOff) + " from its text");
      }
      // 11-04 (tester: rows and categories should be spaced as the game's own - description to the next option name, or
      // to the next category's bar): the game's gap is measured on the Game page (its weapon section's description to the
      // next section's bar) when Mods first opens; each of our sections is then made taller or shorter so the gap from its
      // description to whatever comes next (the next bar, or a sub row's option name) is that same gap. Measured in world
      // units (pivot, height and scale), sizes set in the section's own units, children kept where they were from the top.
      var refGap = null, gapLogs = 0;
      function rtOf(x) { return x.method("get_gameObject").invoke().method("GetComponent", 1).inflate(CORE.class("UnityEngine.RectTransform")).invoke(); }
      function wTop(t) { var r = rtOf(t), p = r.method("get_position").invoke(), pv = r.method("get_pivot").invoke(), sy = r.method("get_lossyScale").invoke().field("y").value; return vy(p) + (1 - vy(pv)) * rectH(t) * sy; }
      function descBottom(t) {   // the description's last line: its box top less the text's own height
        var r = rtOf(t), sy = r.method("get_lossyScale").invoke().field("y").value;
        var tm = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke();
        var th = tm.isNull() ? rectH(t) : tm.method("get_preferredHeight").invoke();
        return wTop(t) - th * sy;
      }
      function setSecH(t, h) {   // a section's height, its children kept at the same distance from its top
        var sec = rtOf(t), kids = [];
        var top0 = (1 - vy(sec.method("get_pivot").invoke())) * rectH(t);
        for (var c = 0, n = t.method("get_childCount").invoke(); c < n; c++) { var k = t.method("GetChild", 1).invoke(c); kids.push({ k: k, off: vy(k.method("get_localPosition").invoke()) - top0 }); }
        if (!LE) LE = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutElement");
        var le = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(LE).invoke();
        if (!le.isNull()) { le.method("set_preferredHeight").invoke(h); try { if (le.method("get_minHeight").invoke() > h) le.method("set_minHeight").invoke(h); } catch (e) {} }
        var sd = sec.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) + (h - rectH(t)); sec.method("set_sizeDelta").invoke(sd);
        var top1 = (1 - vy(sec.method("get_pivot").invoke())) * rectH(t);
        kids.forEach(function (x) { var lp = x.k.method("get_localPosition").invoke(); lp.field("y").value = top1 + x.off; x.k.method("set_localPosition").invoke(lp); });
      }
      var DESC = "pfb_out_game_option_parts_section_content/Content/SectionDescription", BAR = "pfb_out_game_option_parts_section_title/BackGround", NAME = "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText";
      function measureRef(pg) {
        if (refGap !== null) return;
        var a = child(pg, "pfb_out_game_option_section_weapon"), b = child(pg, "pfb_out_game_option_section_dialog_display");
        if (!a || !b || !child(a, DESC) || !child(b, BAR)) { mlog("gaps: game sections not found"); return; }
        // 11-04 (tester: Mods opened from the Sound tab - everything overlapped): the Game page wasn't laid out then
        // (measured -104); only a sane measure counts, otherwise the game's usual 33
        var sy = rtOf(a).method("get_lossyScale").invoke().field("y").value;
        var g = (descBottom(child(a, DESC)) - wTop(child(b, BAR))) / sy;
        refGap = g >= 10 && g <= 80 ? g : 33;
        mlog("gaps: the game's description-to-next gap is " + Math.round(g) + " units" + (refGap !== g ? " - not laid out, 33 used" : ""));
      }
      function evenGaps(o) {
        if (refGap === null || o.gapsDone) return;
        o.gapsDone = true;
        var ch = [];
        for (var i = 0; i + 1 < o.list.length; i++) {
          var t = o.list[i].go.method("get_transform").invoke(), nx = o.list[i + 1].go.method("get_transform").invoke();
          var d = child(t, DESC), nt = child(nx, o.list[i + 1].it.sub ? NAME : BAR); if (!d || !nt) continue;
          var sy = rtOf(t).method("get_lossyScale").invoke().field("y").value;
          var gap = (descBottom(d) - wTop(nt)) / sy;
          ch.push({ t: t, h: rectH(t) + (refGap - gap), gap: gap, k: o.list[i].it.key });
        }
        if (ch.some(function (x) { return Math.abs(x.gap) > 400; })) { o.gapsDone = false; if (gapLogs++ < 4) mlog("gaps: page not laid out yet (" + ch.map(function (x) { return Math.round(x.gap); }).join(", ") + ") - later"); return; }
        o.list.forEach(function (x) { if (x.grp && !x.placed) { x.placed = true; try { placePips(x); } catch (e) { mlog("pips place: " + e); } } });
        // 11-26 (owner, as iOS 085cf94: a big empty space under Frame Rate): the LAST row has no next row to even against -
        // a pips row (the tall quality section, its toggles moved up beside the description) kept its full height. It gets
        // the bottom margin an ordinary row has under its description.
        try {
          var lastX = o.list[o.list.length - 1];
          if (lastX && lastX.grp) {
            var trOf = function (x) { return x.go.method("get_transform").invoke(); }, syOf = function (t) { return rtOf(t).method("get_lossyScale").invoke().field("y").value; };
            var rowBot = function (t) { return wTop(t) - rectH(t) * syOf(t); };
            var plain = null; o.list.forEach(function (x) { if (!plain && !x.grp && x.it.kind !== "stepper" && child(trOf(x), DESC)) plain = x; });
            var lt = trOf(lastX), ld = child(lt, DESC);
            if (ld) {
              var margin = plain ? (descBottom(child(trOf(plain), DESC)) - rowBot(trOf(plain))) / syOf(trOf(plain)) : refGap;
              var extra = (descBottom(ld) - rowBot(lt)) / syOf(lt) - margin;
              if (extra > 1) ch.push({ t: lt, h: rectH(lt) - extra, gap: extra, k: lastX.it.key + " (last, bottom)" });
            }
          }
        } catch (e) { mlog("last row: " + e); }
        ch.forEach(function (x) { setSecH(x.t, x.h); });
        if (gapLogs++ < 2) mlog("gaps: " + ch.map(function (x) { return x.k + " " + Math.round(x.gap) + "->" + Math.round(refGap); }).join(", "));
      }
      function build(pg) {
        var key = pg.handle.toString() + "|" + win; if (ours[key]) return ours[key];
        var tpl = child(pg, "pfb_out_game_option_section_weapon"); if (!tpl) { mlog("no section to copy"); return null; }
        try { measureRef(pg); } catch (e) { mlog("gaps ref: " + e); }
        var list = [];
        ITEMS.filter(function (it) { return !win || inGroup(it, win); }).forEach(function (it) {
          if (it.kind === "pips") {
            var mp = null; try { mp = makePips(pg, it); } catch (e) { mlog("pips " + it.key + ": " + (e.stack || e)); }
            // a pips row under the section above (no title bar of its own); its toggles are placed later (placePips)
            if (mp && it.sub) try { subRow(mp.c, mp.t, "ffec-no-mover"); } catch (e) { mlog("sub pips " + it.key + ": " + e); }
            if (mp) list.push({ go: mp.c, sw: null, it: it, grp: mp.grp });
            return;
          }
          if (it.kind === "stepper") {
            var ms = null; try { ms = makeStepper(pg, it); } catch (e) { mlog("stepper " + it.key + ": " + (e.stack || e)); }
            if (!ms) return;
            setText(child(ms.t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
            if (it.sub) try { subRow(ms.c, ms.t, "pfb_out_game_parts_numeric_stepper"); } catch (e) { mlog("sub stepper " + it.key + ": " + e); }
            setText(child(ms.t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText"), it.label);
            setText(child(ms.t, "pfb_out_game_option_parts_section_content/Content/SectionDescription"), it.desc);
            list.push({ go: ms.c, sw: null, st: ms.st, it: it });
            return;
          }
          var c = INST.invoke(tpl.method("get_gameObject").invoke(), pg), t = c.method("get_transform").invoke();
          c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
          if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
          setText(child(t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
          if (it.sub) try { subRow(c, t); } catch (e) { mlog("sub row " + it.key + ": " + e); }
          setText(child(t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b/TitleText"), it.label);
          setText(child(t, "pfb_out_game_option_parts_section_content/Content/SectionDescription"), it.desc);
          var swT = child(t, "pfb_out_game_toggle_switch_button"), sw = swT.method("get_gameObject").invoke().method("GetComponent", 1).inflate(SW).invoke();
          switches[sw.handle.toString()] = it.key;
          list.push({ go: c, sw: sw, it: it });
        });
        mlog("built " + list.length + " rows");
        return (ours[key] = { list: list, hidden: [] });
      }
      var GPC = ACS.class("Command.OutGame.Option.OptionMainContentGame"), UOLI = null;
      function alive(o) {   // UnityEngine.Object's bool operator: false once the object is destroyed (calls into a dead one throw)
        if (!o || o.isNull()) return false;
        if (!UOLI) UOLI = new NativeFunction(UOBJ.method("op_Implicit", 1).virtualAddress, "bool", ["pointer", "pointer"]);
        return !!UOLI(o.handle, NULL);
      }
      // a switch's saved state: on unless false, or for one marked def: false, off unless true
      function isOn(j, it) {
        var kv = it.key.split("="); if (kv.length === 2) return j[kv[0]] === kv[1];   // a key=value row: on while the key holds that value
        return it.def === false ? j[it.key] === true : j[it.key] !== false;
      }
      // a switch flipped: a key=value row writes its value when on, and "ask" when off (only if it still held its value)
      function saveItem(k, v) {
        var kv = k.split("="); if (kv.length !== 2) return writeFeat(k, v);
        if (v) return writeFeat(kv[0], kv[1]);
        if (readFeat()[kv[0]] === kv[1]) return writeFeat(kv[0], "ask");
        return true;
      }
      function syncSwitches(o) {
        var j = readFeat();
        o.list.forEach(function (x) { if (!x.sw) return; try { x.sw.method("SetState", 2).invoke(isOn(j, x.it), false); } catch (e) { mlog("state: " + e); } });
      }
      // the Game page on screen: the one under the window's current layout (there are two layouts, each with its page)
      function livePage() {
        if (!pres || !alive(pres)) return null;
        var view = pres.field("_view").value; if (!alive(view)) return null;
        var lay = view.method("get_CurrentLayoutContent").invoke(); if (!alive(lay)) return null;
        var par = lay.method("get_MainContentParent").invoke(); if (!alive(par)) return null;
        for (var c = 0, n = par.method("get_childCount").invoke(); c < n; c++) {
          var t = par.method("GetChild", 1).invoke(c), go = t.method("get_gameObject").invoke();
          if (go.method("get_activeInHierarchy").invoke() && !go.method("GetComponent", 1).inflate(GPC).invoke().isNull()) return t;
        }
        return null;
      }
      // 11-03 (tester: with 4 switches the page can't be scrolled to the last one - it springs back): the scroll view's
      // content keeps the height the game's own sections gave it. After the Mods sections go on, the layout is rebuilt
      // from the page up to the scroll view's content; if the content is still shorter than what's on the page, it is
      // made tall enough. What it finds is logged once ("fit:").
      var UIM = null, fitLogs = 0, grown = null;   // grown: {content, y} - the height given back when Mods is left
      function rectH(t) { try { return t.method("get_rect").invoke().field("m_Height").value; } catch (e) { return -1; } }
      function comps(t) { try { var a = t.method("GetComponents", 1).invoke(CORE.class("UnityEngine.Component").type.object); var out = []; for (var i = 0; i < a.length; i++) out.push(a.get(i).class.name); return out.join("+"); } catch (e) { return "?"; } }
      function fitContent() {
        if (!page || !alive(page)) return;
        try { var oo = ours[page.handle.toString() + "|" + win]; if (oo) { evenGaps(oo); } } catch (e) { mlog("gaps: " + e); }
        if (!UIM) UIM = Il2Cpp.domain.assembly("UnityEngine.UI").image;
        var SR = UIM.class("UnityEngine.UI.ScrollRect"), LR = UIM.class("UnityEngine.UI.LayoutRebuilder");
        var chain = [], content = null, sr = null;
        for (var t = page; t && !t.isNull() && chain.length < 8; t = t.method("get_parent").invoke()) {
          chain.push(t);
          var s2 = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(SR).invoke();
          if (!s2.isNull()) { sr = s2; content = s2.method("get_content").invoke(); break; }
        }
        if (fitLogs++ < 3) mlog("fit: " + chain.map(function (t) { return nm(t) + " h=" + Math.round(rectH(t)) + " [" + comps(t) + "]"; }).join(" < ") + (content ? " | content " + nm(content) + " h=" + Math.round(rectH(content)) : " | no ScrollRect"));
        if (!content) return;
        var fr = LR.method("ForceRebuildLayoutImmediate");
        for (var i = 0; i < chain.length; i++) { try { fr.invoke(chain[i]); } catch (e) {} if (chain[i].handle.equals(content.handle)) break; }
        try { fr.invoke(content); } catch (e) {}
        // what's on the page: its active children's heights (the sections stack one under another)
        var need = 0;
        for (var c = 0, n = page.method("get_childCount").invoke(); c < n; c++) {
          var ch = page.method("GetChild", 1).invoke(c);
          if (ch.method("get_gameObject").invoke().method("get_activeSelf").invoke()) need += rectH(ch);
        }
        // 11-04 (tester: with 10 switches the last one springs back again): the children alone miss the gaps between
        // them (the page's layout spacing / padding), so the page's own laid-out height counts too
        var have = rectH(content);
        // in a Menu group window the content keeps the hidden game page's height: cut to our rows (never shorter than the view)
        if (win !== null && need > 0) {
          var vp = 0; try { vp = rectH(content.method("get_parent").invoke()); } catch (e) {}
          var want2 = Math.max(need + 10, vp);
          if (have > want2 + 1) {
            var sd0 = content.method("get_sizeDelta").invoke(), y0 = sd0.field("y").value;
            if (!grown) grown = { content: content, y: y0 };
            sd0.field("y").value = y0 - (have - want2); content.method("set_sizeDelta").invoke(sd0);
            mlog("fit: content " + Math.round(have) + " -> " + Math.round(rectH(content)) + " (rows " + Math.round(need) + ", view " + Math.round(vp) + ")");
            try { if (sr) sr.method("StopMovement").invoke(); var ap0 = content.method("get_anchoredPosition").invoke(); ap0.field("y").value = 0; content.method("set_anchoredPosition").invoke(ap0); } catch (e) { mlog("top: " + e); }
            return;
          }
        }
        // the children alone miss the gaps between them (the page's layout spacing / padding), so the page's own height counts too
        need = Math.max(need, rectH(page));
        if (need > 0 && have < need + 40) {
          var sd = content.method("get_sizeDelta").invoke(), y = sd.field("y").value;
          if (!grown) grown = { content: content, y: y };
          sd.field("y").value = y + (need - have) + 40;
          content.method("set_sizeDelta").invoke(sd);
          mlog("fit: content " + Math.round(have) + " -> " + Math.round(rectH(content)) + " (sections " + Math.round(need) + ")");
        } else if (fitLogs < 4) mlog("fit: content " + Math.round(have) + ", sections " + Math.round(need) + " - fits");
      }
      var sliderFound = true, sliderTries = 0, NSK = null, NS_SETUP = null, steppers = {}, volTpl = null;
      function stepperShow(st) {
        try {
          // 11-04 (tester: the label and the saved speed were one step behind): the stepper sets its internal count (the
          // slider step) first and the public one after the view is drawn - the internal one x step is read instead
          var o = new Il2Cpp.Object(st.h), c = 0;
          if (st.late) c = Number(o.method("get_CurrentSelectedCount").invoke());
          else try { c = Number(o.field("_internalSelectedCount").value.method("get_Value").invoke()) * Number(o.field("_stepCount").value); } catch (e) { c = Number(o.method("get_CurrentSelectedCount").invoke()); }
          var S = st.it.st; if (!(c >= S.min)) return;
          var t = function (f, s) { try { var x = o.field(f).value; if (!x.isNull()) x.method("set_text").invoke(Il2Cpp.string(s)); } catch (e) {} };
          t("_selectedCountText", S.fmt(c)); t("_maxCountText", S.fmt(S.max)); t("_minCountText", S.fmt(S.min));
          if (!syncing) { var v = S.save(c); if (Number(readFeat()[st.it.key]) !== v) writeFeat(st.it.key, v); }
        } catch (e) { mlog("stepper: " + e); }
      }
      // the Sound page's volume row: from a Sound page already made, else from the window's own prefab for it
      function volumeTemplate() {
        if (volTpl && alive(volTpl)) return volTpl;
        var find = function (root) { var hit = null; (function walk(t, d) { if (hit || d > 4) return; for (var c = 0, n = t.method("get_childCount").invoke(); c < n && !hit; c++) { var k = t.method("GetChild", 1).invoke(c); if (nm(k) === "pfb_out_game_option_section_volume") hit = k; else walk(k, d + 1); } })(root, 0); return hit; };
        try {
          var view = pres.field("_view").value, lays = ["_normalLayout", "_headerLayout"];
          for (var i = 0; i < lays.length && !volTpl; i++) { var l = view.field(lays[i]).value; if (alive(l)) { var h = find(l.method("get_MainContentParent").invoke()); if (h) { volTpl = h; mlog("stepper: volume row from the Sound page"); } } }
        } catch (e) { mlog("stepper: page search " + e); }
        if (!volTpl) try {
          var dict = pres.field("_optionContentDictionary").value, set = dict.method("get_Item").invoke(1);
          set.class.fields.forEach(function (f) {
            if (volTpl || f.isStatic) return;
            var v = set.field(f.name).value; if (!v || !v.handle || v.isNull()) return;
            try { var tr = v.method("get_transform").invoke(); var h = find(tr); if (h) { volTpl = h; mlog("stepper: volume row from the Sound page prefab (" + set.class.name + "." + f.name + ")"); } } catch (e) {}
          });
          if (!volTpl) mlog("stepper: no volume row in " + set.class.name + " [" + set.class.fields.map(function (f) { return f.name + ":" + f.type.name; }).join(", ") + "]");
        } catch (e) { mlog("stepper: prefab search " + e); }
        return volTpl;
      }
      // ================= pips (11-26, as iOS 94ebf68): a copy of the Game page's section that holds a
      // Command.UI.ToggleButtonGroup (the graphics quality row). The toggles get the item's labels, extras are hidden; our
      // groups' ToggleButtonGroup.Select is watched and the picked index applied (st.apply). The game's own row is untouched:
      // its presenter is wired to the original, not to our copy.
      var TBGK = ACS.class("Command.UI.ToggleButtonGroup"), TBK = ACS.class("Command.UI.ToggleButton");
      var pipGroups = {}, pipTreeLogged = false;
      function compsIn(t, k) { var a = t.method("GetComponentsInChildren", 2).invoke(k.type.object, true), out = []; for (var i = 0; i < a.length; i++) out.push(a.get(i)); return out; }
      function kidsOf(t) { var out = []; for (var c = 0, n = t.method("get_childCount").invoke(); c < n; c++) out.push(t.method("GetChild", 1).invoke(c)); return out; }
      function goActive(t, v) { t.method("get_gameObject").invoke().method("SetActive", 1).invoke(v); }
      function pipTree(t, d, pre) { if (d > 4) return; kidsOf(t).forEach(function (k) { mlog("pips tree: " + pre + nm(k)); pipTree(k, d + 1, pre + "  "); }); }
      function makePips(pg, it) {
        var tpl = null;
        kidsOf(pg).forEach(function (k) { if (tpl || /^ffec-mod-/.test(nm(k))) return; if (compsIn(k, TBGK).length) tpl = k; });
        if (!tpl) { mlog("pips: no section with a ToggleButtonGroup on the page"); return null; }
        var c = INST.invoke(tpl.method("get_gameObject").invoke(), pg), t = c.method("get_transform").invoke();
        c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
        c.method("SetActive", 1).invoke(true);
        if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        if (!pipTreeLogged) { pipTreeLogged = true; mlog("pips: template " + nm(tpl)); try { pipTree(t, 0, ""); } catch (e) { mlog("pips tree: " + e); } }
        var grp = compsIn(t, TBGK)[0], tgl = compsIn(t, TBK), S = it.st;
        if (tgl.length < S.n) { mlog("pips: only " + tgl.length + " toggles, need " + S.n); c.method("SetActive", 1).invoke(false); return null; }
        tgl.forEach(function (b, i) {
          var bt = b.method("get_transform").invoke();
          kidsOf(bt).forEach(function (k) { if (/^recommend_text_locator/.test(nm(k))) goActive(k, false); });
          if (i >= S.n) { goActive(bt, false); return; }
          var tms = bt.method("GetComponentsInChildren", 2).invoke(TMPC.type.object, true);
          for (var q = 0; q < tms.length; q++) tms.get(q).method("set_text").invoke(Il2Cpp.string(S.fmt(i)));
        });
        // the quality row's own note under the toggles (a top-level SectionDescription) is not ours
        kidsOf(t).forEach(function (k) { if (nm(k) === "SectionDescription") goActive(k, false); });
        setText(child(t, "pfb_out_game_option_parts_section_title/BackGround/TitleText"), it.title);
        setText(child(t, NAME), it.label);
        setText(child(t, DESC), it.desc);
        pipGroups[grp.handle.toString()] = it;
        var cur = S.load(readFeat());
        syncing = true;
        try { grp.method("Select", 3).overload("System.Int32", "System.Boolean", "System.Boolean").invoke(cur, true, false); } finally { syncing = false; }
        mlog("pips: " + it.key + " row made (" + S.n + " of " + tgl.length + " toggles), " + S.fmt(cur));
        return { c: c, t: t, grp: grp };
      }
      // PC layout (as iOS): the toggles on the description's line, a third of the way along the row (the short description
      // to their left); done once the page is laid out (evenGaps)
      function wX(t) { var r = rtOf(t); return r.method("get_position").invoke().field("x").value; }
      function rectW(t) { try { return t.method("get_rect").invoke().field("m_Width").value; } catch (e) { return 0; } }
      function lEdge(t) { var r = rtOf(t), sx = r.method("get_lossyScale").invoke().field("x").value, pv = r.method("get_pivot").invoke().field("x").value; return wX(t) - pv * rectW(t) * sx; }
      function rEdge(t) { var r = rtOf(t), sx = r.method("get_lossyScale").invoke().field("x").value; return lEdge(t) + rectW(t) * sx; }
      function placePips(x) {
        var t = x.go.method("get_transform").invoke(), d = child(t, DESC), line = child(t, NAME), g = x.grp.method("get_transform").invoke(); if (!d || !line) return;
        var sy = rtOf(d).method("get_lossyScale").invoke().field("y").value;
        var tm = d.method("get_gameObject").invoke().method("GetComponent", 1).inflate(TMPC).invoke();
        var lh = (tm.isNull() ? rectH(d) : tm.method("get_preferredHeight").invoke()) * sy;
        var gsy = rtOf(g).method("get_lossyScale").invoke().field("y").value;
        var dy = (wTop(d) - lh / 2) - (wTop(g) - rectH(g) * gsy / 2);
        // as iOS (owner 11-26: the toggles overlapped the subtitle's underline): their top kept a little below the label
        // block, then 15 units back up so they don't sit on the next label
        var lab = child(t, "pfb_out_game_option_parts_section_content/Content/pfb_out_game_title_label_b");
        if (lab) {
          var lsy = rtOf(lab).method("get_lossyScale").invoke().field("y").value;
          var limit = wTop(lab) - (rectH(lab) + 6) * lsy, top = wTop(g) + dy;
          if (top > limit) dy -= top - limit;
          dy += 15 * lsy;
        }
        var dx = (lEdge(d) + (rEdge(line) - lEdge(d)) * 0.3) - lEdge(g);
        var ps = rtOf(t).method("get_lossyScale").invoke(), lp = g.method("get_localPosition").invoke();
        lp.field("x").value = lp.field("x").value + dx / ps.field("x").value; lp.field("y").value = lp.field("y").value + dy / ps.field("y").value;
        g.method("set_localPosition").invoke(lp);
        mlog("pips: moved beside the description (" + Math.round(dx / ps.field("x").value) + ", " + Math.round(dy / ps.field("y").value) + ")");
      }
      var tbgSel = TBGK.methods.filter(function (m) { return m.name === "Select" && m.parameterCount === 3 && m.parameters[0].type.name === "Command.UI.ToggleButton"; })[0];
      Interceptor.attach(tbgSel.virtualAddress, {
        onEnter: function (a) { this.it = (!syncing && modsOn) ? pipGroups[a[0].toString()] : null; this.g = a[0]; },
        onLeave: function () {
          if (!this.it) return;
          var g = this.g, it = this.it;
          // read after the game's own handling, on the main thread
          setTimeout(function () { Il2Cpp.perform(function () {
            try { var cidx = new Il2Cpp.Object(g).method("get_CurrentIndex").invoke(); it.st.apply(cidx); mlog("pips: " + it.key + " -> " + it.st.fmt(cidx)); } catch (e) { mlog("pips save: " + e); }
          }, "main"); }, 0);
        }
      });
      function makeStepper(pg, it) {
        var tpl = volumeTemplate(); if (!tpl) return null;
        // 11-26 on-device: after a fight, all three steppers failed ("abort was called" in Instantiate) - the kept Sound page
        // prefab row had been unloaded with the battle's scene change while its wrapper still read as alive. The row is
        // looked up again once and the copy retried.
        var c;
        try { c = INST.invoke(tpl.method("get_gameObject").invoke(), pg); }
        catch (e) { mlog("stepper: kept volume row unusable (" + e.message + "), looking it up again"); volTpl = null; tpl = volumeTemplate(); if (!tpl) return null; c = INST.invoke(tpl.method("get_gameObject").invoke(), pg); }
        var t = c.method("get_transform").invoke();
        c.method("set_name").invoke(Il2Cpp.string("ffec-mod-" + it.key));
        c.method("SetActive", 1).invoke(true);
        if (ADAPTER) { var ad = c.method("GetComponentsInChildren", 2).invoke(ADAPTER.type.object, true); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        var mute = child(t, "pfb_out_game_toggle_icon_button"); if (mute) mute.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
        // 11-04 (tester screenshot: "Sound Effects/Voices" spilling into the next row): the volume block holds two rows
        // (BGM, then Sound Effects/Voices: a second content, mute button _1 and stepper) - only the first is kept
        var seen = {};
        for (var ci = 0, cn = t.method("get_childCount").invoke(); ci < cn; ci++) {
          var kc = t.method("GetChild", 1).invoke(ci), kn = nm(kc);
          if (seen[kn] || /_1$/.test(kn)) kc.method("get_gameObject").invoke().method("SetActive", 1).invoke(false);
          seen[kn] = true;
        }
        var stT = child(t, "pfb_out_game_parts_numeric_stepper"), st = stT.method("get_gameObject").invoke().method("GetComponent", 1).inflate(NSK).invoke();
        steppers[st.handle.toString()] = it;
        var S = it.st, cur = S.load(readFeat());
        syncing = true;
        // 11-04: the order is (true, max, current, min, step) - turbo's first try (current, max) gave a stuck x1..x1 slider
        try { NS_SETUP(st.handle, 1, S.max, cur, S.min, S.step, 0, 0, 0, 999, 0, NS_SETUP.mi); } finally { syncing = false; }
        // 11-04 (tester: still couldn't move it - log: selectable max 0, every press clamped to 0): the highest value that
        // may be picked is the max, as on the Sound tab (100 of 100); the count put back to the saved speed
        try {
          if (Number(st.field("_selectableMaxCount").value) < S.max) {
            st.field("_selectableMaxCount").value = int64(S.max); st.field("_internalSelectableMaxCount").value = int64(S.max / S.step);
            syncing = true;
            try { st.method("SetSelectedCount", 1).invoke(int64(cur)); st.method("RefreshView").invoke(); } finally { syncing = false; }
            mlog("stepper: selectable max set to " + S.max);
          }
        } catch (e) { mlog("stepper: selectable max " + e); }
        // 11-04 (tester: greyed out): the Sound tab turns its steppers on separately - SetEnable(true)
        try { st.method("SetEnable", 1).invoke(true); } catch (e) { mlog("stepper: enable " + e); }
        // the buttons and slider: wired by SetupEvent, if Setup didn't already (no event subscriptions yet)
        try {
          var ed = st.field("_eventDisposables").value, n0 = ed.isNull() ? 0 : ed.method("get_Count").invoke();
          if (!n0) { st.method("SetupEvent").invoke(); mlog("stepper: events wired (" + (ed.isNull() ? 0 : ed.method("get_Count").invoke()) + ")"); }
          else mlog("stepper: events already wired by Setup (" + n0 + ")");
        } catch (e) { mlog("stepper: events " + e); }
        stepperShow({ h: st.handle, it: it });
        try { mlog("stepper: count-up off " + st.field("_isDisableCountUp").value + ", slider interactable " + st.field("_slider").value.method("get_interactable").invoke()); } catch (e) {}
        mlog("stepper: " + it.key + " row made, " + S.fmt(cur) + ", slider " + st.field("_slider").value.method("get_minValue").invoke() + ".." + st.field("_slider").value.method("get_maxValue").invoke());
        return { c: c, t: t, st: st };
      }
      try {
        var ns = null; Il2Cpp.domain.assemblies.forEach(function (as) { if (!ns) { var k = as.image.tryClass("Command.UI.NumericStepper"); if (k) { ns = k; mlog("stepper class in " + as.name); } } });
        // 11-04 (tester: Battle Turbo as a slider): the Sound tab's volume row (title, name, description, the game's
        // stepper: - / + buttons and a slider) copied from the Sound page's prefab, its mute button hidden. The Sound tab
        // sets its stepper up as Setup(true, current 100, max 100, min 0, step 5, no limit, ...); here: percent, 100..300
        // in steps of 25, shown as "x1.50 / x3.00". Each change (RefreshView) is saved as "turbo" (1..3).
        NSK = ns;
        var nsSetup = ns.methods.filter(function (m) { return m.name === "Setup" && m.parameterCount === 9; })[0];
        NS_SETUP = new NativeFunction(nsSetup.virtualAddress, "void", ["pointer", "bool", "int64", "int64", "int64", "int64", "int64", "int64", "bool", "int", "bool", "pointer"]);
        NS_SETUP.mi = nsSetup.handle;
        Interceptor.attach(ns.method("RefreshView").virtualAddress, { onLeave: function () {
          if (!this.st) return;
          var st = this.st; stepperShow(st);
          // 11-04 (tester: the slider was right, the - / + buttons a step behind): looked at again once the press has
          // settled (next frame), from the stepper's public count
          setTimeout(function () { Il2Cpp.perform(function () { try { st.late = true; stepperShow(st); } catch (e) {} }, "main"); }, 60);
        }, onEnter: function (a) { var k = a[0].toString(); this.st = steppers[k] ? { h: a[0], it: steppers[k] } : null; } });
      } catch (e) { mlog("stepper class: " + e); }
      function show(mods, quiet) {
        if (!mods) {   // every page that has the Mods rows on gets its own sections back
          Object.keys(ours).forEach(function (k) {
            var o = ours[k]; if (!o.on) return; o.on = false;
            o.list.forEach(function (x) { if (alive(x.go)) x.go.method("SetActive", 1).invoke(false); });
            o.hidden.forEach(function (go) { if (alive(go)) go.method("SetActive", 1).invoke(true); });
            o.hidden = [];
          });
          if (grown) { try { if (alive(grown.content)) { var sd = grown.content.method("get_sizeDelta").invoke(); sd.field("y").value = grown.y; grown.content.method("set_sizeDelta").invoke(sd); } } catch (e) {} grown = null; }
          modsOn = false; return;
        }
        var lp = livePage(); if (lp) page = lp;
        if (!page || !alive(page)) return;
        var o = build(page); if (!o) return;
        var ourSet = {}; o.list.forEach(function (x) { ourSet[x.go.handle.toString()] = true; });
        if (mods) {
          var n2 = 0;
          for (var c = 0, n = page.method("get_childCount").invoke(); c < n; c++) {
            var go = page.method("GetChild", 1).invoke(c).method("get_gameObject").invoke();
            if (ourSet[go.handle.toString()]) continue;
            if (go.method("get_activeSelf").invoke()) { if (!o.hidden.some(function (h) { return h.handle.equals(go.handle); })) o.hidden.push(go); go.method("SetActive", 1).invoke(false); n2++; }
          }
          o.list.forEach(function (x) { if (!x.go.method("get_activeSelf").invoke()) { x.go.method("SetActive", 1).invoke(true); n2++; } });
          // 11-04 (tester: the spacing visibly jumps when Mods first opens): the page is laid out now, the gaps evened and
          // laid out again - all before this frame is drawn (it used to wait for the 120 ms fit below)
          if (!o.gapsDone) try {
            var LRB = Il2Cpp.domain.assembly("UnityEngine.UI").image.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate");
            LRB.invoke(page); evenGaps(o); LRB.invoke(page);
          } catch (e) { mlog("gaps now: " + e); }
          if (!o.on) { syncing = true; try { syncSwitches(o); } finally { syncing = false; } setTimeout(function () { Il2Cpp.perform(function () { syncing = true; try { syncSwitches(o); } catch (e) {} syncing = false; }, "main"); }, 200); }
          if (n2 && (!quiet || fixes++ < 10)) mlog((quiet ? "re-applied (" : "mods page on (") + n2 + " changes)");
          if (n2) setTimeout(function () { Il2Cpp.perform(function () { try { fitContent(); } catch (e) { if (fitLogs++ < 5) mlog("fit: " + e); } }, "main"); }, 120);
          o.on = true;
        }
        modsOn = mods;
      }
      // the game may turn the page's sections back on (its in-animation, a fresh page): while Mods is the tab, keep it so
      setInterval(function () { if (want && pres) Il2Cpp.perform(function () { if (!want || !pres) return; try { show(true, true); } catch (e) { if (fixes++ < 10) mlog("keep: " + e); } }, "main"); }, 250);
      Interceptor.attach(SW.method("<Start>b__22_0").virtualAddress, { onEnter: function (a) {
        var k = switches[a[0].toString()]; if (!k || !modsOn || syncing) return;
        var it = ITEMS.filter(function (x) { return x.key === k; })[0];
        var v = (a[1].toInt32() & 1) === 1;
        // 11-04: pairs of switches that can't both be on (draw outfit matching / mixed): turning one on turns the other off
        if (v && it.excl) {
          var others = (typeof it.excl === "string" ? [it.excl] : it.excl).filter(function (x) { return x !== k; });
          others.forEach(function (x) { saveItem(x, false); });
          var me = a[0].toString();
          Object.keys(ours).forEach(function (pk) { ours[pk].list.forEach(function (x) {
            if (others.indexOf(x.it.key) < 0 || !x.sw) return;
            syncing = true; try { x.sw.method("SetState", 2).invoke(false, false); } catch (e) { mlog("excl: " + e); } finally { syncing = false; }
          }); });
          mlog(k + " on - " + others.join(", ") + " turned off");
        }
        saveItem(k, v);
      } });
      // a real title screen: TitleSceneBehaviour's own SetupEvent (11-03: Awake is the base scene class's, run by every
      // scene - it fired on each return to Home). Restart-only switches take effect from here (globalThis.ffecTitleGen).
      try {
        var TS = ACS.class("Command.TitleSceneBehaviour"), tsm = TS.methods.filter(function (x) { return x.name === "SetupEvent"; })[0];
        Interceptor.attach(tsm.virtualAddress, { onEnter: function () { globalThis.ffecTitleGen = (globalThis.ffecTitleGen || 0) + 1; mlog("title screen (" + tsm.class.name + "." + tsm.name + ")"); } });
      } catch (e) { mlog("title hook: " + e); }
      // ---- the window's "Settings" title says the group instead
      function retitle() {
        if (titled || !win || !pres || !alive(pres)) return;
        var arr = pres.method("get_gameObject").invoke().method("GetComponentsInChildren", 2).invoke(TMPC.type.object, true);
        for (var i = 0; i < arr.length; i++) {
          var t = arr.get(i), s = t.method("get_text").invoke().content;
          if (s !== "Settings" && s !== "設定") continue;
          if (ADAPTER) { var ad = t.method("get_gameObject").invoke().method("GetComponent", 1).inflate(ADAPTER).invoke(); if (!ad.isNull()) ad.method("set_enabled").invoke(false); }
          t.method("set_text").invoke(I.string("Reunion Mods: " + win)); titled = true; mlog("title -> Reunion Mods: " + win); return;
        }
        mlog("title: no \"Settings\" text found");
      }
      // ---- the Menu window's Mods section (from the PC's mods-tab.js): a copy of its Missions section at the top, one
      // button per group. A button remembers the group and raises the Menu's own Settings button event.
      var MV = ACS.class("Command.OutGame.GlobalMenuModalView"), STB = ACS.class("Command.UI.SingleTapButton"), BTB = ACS.tryClass("Command.OutGame.Home.BadgeTintButton");
      var FOT = UOBJ.methods.filter(function (m) { return m.name === "FindObjectsOfType" && m.parameterCount === 1 && !m.isGeneric && m.parameters[0].type.name === "System.Type"; })[0];
      var DESTROY = UOBJ.methods.filter(function (m) { return m.name === "Destroy" && m.parameterCount === 1; })[0];
      var CONTENT = "pfb_out_game_design_modal/pfb_out_game_layout_base_modal/Layout/ContentArea/pfb_out_game_parts_scroll_view/ScrollView/Viewport/Content";
      var UIIMG = I.domain.assembly("UnityEngine.UI").image;
      var menuBtns = {}, menuLogs = 0, lastTap = 0, menuGroup = null;
      function inKids(go, k) { return go.method("GetComponentsInChildren", 2).invoke(k.type.object, true); }
      function menuView() { var f = FOT.invoke(MV.type.object); return f && f.length ? f.get(0) : null; }
      function gridPrefH(grid) {
        UIIMG.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate").invoke(grid);
        var g = grid.method("get_gameObject").invoke().method("GetComponent", 1).inflate(UIIMG.class("UnityEngine.UI.GridLayoutGroup")).invoke();
        return g.isNull() ? -1 : g.method("get_preferredHeight").invoke();
      }
      // the section still says what we set (the Menu's own setup can rewrite a section added too early)
      function menuOk(gt) {
        try {
          var tms = inKids(gt.method("GetChild", 1).invoke(0).method("get_gameObject").invoke(), TMPC);
          if (!tms.length || tms.get(0).method("get_text").invoke().content !== "Reunion Mods") return false;
          var t2 = inKids(gt.method("GetChild", 1).invoke(1).method("get_gameObject").invoke(), TMPC);
          for (var i = 0; i < t2.length; i++) if (t2.get(i).method("get_text").invoke().content === GROUPS[0].name) return true;
          return false;
        } catch (e) { return true; }
      }
      function addMenu(v0) {
        var v = v0 || menuView(); if (!v) return false;
        var content = child(v.method("get_transform").invoke(), CONTENT);
        if (!content) { mlog("menu: no Content"); return true; }
        var old = child(content, "ffec-mods-group");
        if (old) {
          if (menuGroup && old.handle.equals(menuGroup.handle) && menuOk(old)) return true;
          var og = old.method("get_gameObject").invoke(); og.method("SetActive", 1).invoke(false); og.method("set_name").invoke(I.string("ffec-mods-group-old")); DESTROY.invoke(og);
          mlog("menu: replaced a section the Menu had rewritten");
        }
        var tpl = child(content, "pfb_out_game_modal_global_menu_group_mission") || content.method("GetChild", 1).invoke(0);
        var h0 = rectH(tpl), p0 = -1; try { p0 = gridPrefH(tpl.method("GetChild", 1).invoke(1)); } catch (e) {}
        var g = INST.invoke(tpl.method("get_gameObject").invoke(), content), gt = g.method("get_transform").invoke();
        g.method("set_name").invoke(I.string("ffec-mods-group")); menuGroup = gt;
        // 11-26 (owner: PC lists them at the top again): first. (11-17 to 11-26 it was last: at the top it had pushed the
        // starter-quest guide's Wallpaper button below the guide's locked scroll - new accounts only.)
        gt.method("SetAsFirstSibling").invoke();
        if (ADAPTER) { var ad = inKids(g, ADAPTER); for (var i = 0; i < ad.length; i++) ad.get(i).method("set_enabled").invoke(false); }
        var tms = inKids(gt.method("GetChild", 1).invoke(0).method("get_gameObject").invoke(), TMPC);
        if (tms.length) tms.get(0).method("set_text").invoke(I.string("Reunion Mods"));
        var grid = gt.method("GetChild", 1).invoke(1), tb = null, kids = [];
        for (var c = 0, n = grid.method("get_childCount").invoke(); c < n; c++) {
          var k = grid.method("GetChild", 1).invoke(c); kids.push(k);
          if (!tb && k.method("get_gameObject").invoke().method("get_activeSelf").invoke()) tb = k;
        }
        if (!tb) { mlog("menu: no button to copy"); return true; }
        kids.forEach(function (k) { if (k.handle.equals(tb.handle)) return; var go = k.method("get_gameObject").invoke(); go.method("SetActive", 1).invoke(false); DESTROY.invoke(go); });
        var tbGo = tb.method("get_gameObject").invoke();
        menuBtns = {};
        // our buttons borrow the icons of the Menu's own buttons
        var IMG = null, icons = {}, yellow = null;
        try {
          IMG = UIIMG.class("UnityEngine.UI.Image");
          var all = inKids(content.method("get_gameObject").invoke(), IMG);
          for (var q = 0; q < all.length; q++) {
            var sp = all.get(q).method("get_sprite").invoke();
            if (!sp.isNull() && nm(sp).indexOf("img_ui_common_icon_") === 0) icons[nm(sp)] = sp;
          }
          // the game's own yellow button; not used by the Menu, so looked up among the loaded sprites
          var t0 = Date.now(), allS = CORE.class("UnityEngine.Resources").method("FindObjectsOfTypeAll", 1).invoke(CORE.class("UnityEngine.Sprite").type.object);
          for (q = 0; q < allS.length && !yellow; q++) if (nm(allS.get(q)) === YELLOW) yellow = allS.get(q);
          mlog("menu: yellow button " + (yellow ? "found" : "NOT loaded") + " in " + (Date.now() - t0) + " ms (" + allS.length + " sprites); icons " + Object.keys(icons).join(", "));
        } catch (e) { mlog("menu: icons: " + e); }
        function styleBtn(bgo, gr) {
          var ims = inKids(bgo, IMG), got = false;
          for (var q = 0; q < ims.length; q++) {
            var im = ims.get(q), sp = im.method("get_sprite").invoke(), on = nm(im.method("get_gameObject").invoke());
            if (sp.isNull()) continue;
            if (on === "Bg") { if (yellow) im.method("set_sprite").invoke(yellow); }
            else if (on === "Icon" && nm(sp) !== "img_ui_common_icon_caution" && icons[gr.icon]) { im.method("set_sprite").invoke(icons[gr.icon]); got = true; }
          }
          if (!got) mlog("menu: no icon for " + gr.name + " (" + gr.icon + ")");
        }
        GROUPS.forEach(function (gr, i) {
          var bgo = i === 0 ? tbGo : INST.invoke(tbGo, grid);
          bgo.method("set_name").invoke(I.string("ffec-mods-" + gr.name));
          if (IMG) try { styleBtn(bgo, gr); } catch (e) { mlog("menu: style " + gr.name + ": " + e); }
          if (BTB) { var bb = inKids(bgo, BTB); for (var j = 0; j < bb.length; j++) try { bb.get(j).method("SetBadgeEnabled").invoke(false, false); } catch (e) {} }
          var bs = inKids(bgo, STB);
          for (j = 0; j < bs.length; j++) {
            var b = bs.get(j); menuBtns[b.handle.toString()] = gr.name;
            var tx = b.field("_text").value;
            if (tx && !tx.isNull()) tx.method("set_text").invoke(I.string(gr.name));
          }
          if (!bs.length) { var t2 = inKids(bgo, TMPC); if (t2.length) t2.get(0).method("set_text").invoke(I.string(gr.name)); }
        });
        // the copied section was as tall as the Missions buttons; made as tall as ours
        var p1 = -1; try { p1 = gridPrefH(grid); } catch (e) {}
        var le = g.method("GetComponent", 1).inflate(UIIMG.class("UnityEngine.UI.LayoutElement")).invoke();
        if (p0 > 0 && p1 > 0) {
          var h1 = h0 - (p0 - p1);
          if (!le.isNull()) { le.method("set_preferredHeight").invoke(h1); if (le.method("get_minHeight").invoke() > h1) le.method("set_minHeight").invoke(h1); }
          var grt = rtOf(gt), sd = grt.method("get_sizeDelta").invoke(); sd.field("y").value = vy(sd) - (p0 - p1); grt.method("set_sizeDelta").invoke(sd);   // the Menu lays sections out by their size
        }
        try { UIIMG.class("UnityEngine.UI.LayoutRebuilder").method("ForceRebuildLayoutImmediate").invoke(content); } catch (e) {}
        mlog("menu: Mods section added (" + GROUPS.length + " buttons; height " + Math.round(h0) + ", grid " + Math.round(p0) + " -> " + Math.round(p1) + ")");
        return true;
      }
      function openGroup(gname) {
        if (Date.now() - lastTap < 700) return; lastTap = Date.now();
        var v = menuView(); if (!v) { mlog("menu: view gone"); return; }
        var infos = v.field("_buttonInfos").value, val = null;
        for (var i = 0; i < infos.length; i++) { var b = infos.get(i), bt = b.field("button").value; if (bt && !bt.isNull() && nm(bt) === "SettingButton") val = b.field("globalMenuButtonType").value; }
        if (val === null) { mlog("menu: no Settings button"); return; }
        pend = gname; pendAt = Date.now();
        v.field("_buttonClickedSubject").value.method("OnNext").invoke(val);
        mlog("menu: " + gname + " opened");
      }
      ["OnPointerClick", "ForceTapSteamUICursor"].forEach(function (mn) {
        var m = STB.tryMethod(mn); if (!m) { mlog("menu: no SingleTapButton." + mn); return; }
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) {
          var gname = menuBtns[a[0].toString()]; if (!gname) return;
          setTimeout(function () { Il2Cpp.perform(function () { try { openGroup(gname); } catch (e) { mlog("menu open: " + (e.stack || e)); } }, "main"); }, 0);
        } });
      });
      // added once the view has set up its own buttons (PC 11-06: at the presenter's Setup it was too early, the view then
      // filled the copy in as a second Missions section). ARM64: `this` is a[0], a struct return goes in x8.
      var GMP = ACS.class("Command.OutGame.GlobalMenuModalPresenter");
      [[MV, "Setup", false], [GMP, "ModalWillOpen", true]].forEach(function (e3) {
        var mn = e3[1], m = e3[0].tryMethod(mn); if (!m) { mlog("menu: no " + mn); return; }
        Interceptor.attach(m.virtualAddress, { onEnter: function (a) { this.p = a[0]; }, onLeave: function () {
          try {
            var o = new I.Object(this.p), v = e3[2] ? o.field("_view").value : o;
            if (v && !v.isNull() && addMenu(v) && menuLogs++ < 3) mlog("menu: section ready at " + mn);
          } catch (e) { if (menuLogs++ < 5) mlog("menu at " + mn + ": " + e); }
        } });
      });
      // fallback: once it is on screen
      Interceptor.attach(GMP.method("ModalDidOpen").virtualAddress, { onEnter: function () {
        var tries = 0;
        var tm = setInterval(function () { Il2Cpp.perform(function () {
          var done = false; try { done = addMenu(); } catch (e) { done = true; mlog("menu: " + (e.stack || e)); }
          if (done || ++tries > 20) clearInterval(tm);
        }, "main"); }, 100);
      } });
      mlog("ready (" + ITEMS.map(function (x) { return x.key; }).join(", ") + ")");
    } catch (e) { mlog("failed: " + (e.stack || e)); }
  }); }, 30000);
})();
// Login waits for the ad SDK to finish starting, and a failed start never tells it to stop waiting. Anyone whose
// network blocks the ad host (an ad-blocking DNS, say) sat on a black "Connecting" screen forever. There are no ads
// to show here, so a failed start counts as finished.
;(function () {
  var LG = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files/ffec/Reunion-log.txt";
  function log(s) { try { var f = new File(LG, "a"); f.write(new Date().toISOString().substr(11, 12) + " [ads-guard] " + s + "\n"); f.close(); } catch (e) {} }
  setTimeout(function () { Il2Cpp.perform(function () {
    try {
      var K = Il2Cpp.domain.assembly("Assembly-CSharp").image.class("Command.CommandIronSourceManager");
      var flag = K.field("_initialized");
      Interceptor.attach(K.method("SdkInitializationFailedEvent").virtualAddress, { onLeave: function () {
        try { flag.value = true; log("ad SDK failed to start; letting login continue"); } catch (e) { log("set: " + e); }
      } });
      log("ready");
    } catch (e) { log("setup: " + (e.stack || e)); }
  }); }, 8000);
})();
