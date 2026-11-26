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
