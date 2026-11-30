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
