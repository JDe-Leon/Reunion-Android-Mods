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
