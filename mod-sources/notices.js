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
        Interceptor.attach(CANVAS.method("SendWillRenderCanvases").virtualAddress, { onEnter: function () {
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
