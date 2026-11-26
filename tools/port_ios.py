#!/usr/bin/env python3
"""port_ios.py - bring the iOS ports of Reunion's PC mods to Android, splice them into the bundle, test with adb.

Why it works: the iOS mods (ff7ec-ios-build/diag/*-logic.js) are written against ffec-bridge.js, a rebuild of
frida-il2cpp-bridge's API (globalThis.Il2Cpp). Android's bundle carries the REAL frida-il2cpp-bridge (cut from Reunion's
PC ffec-core.js) as globalThis.Il2Cpp, so a bridge-style iOS port runs on Android with only its iOS plumbing changed:
paths (Documents/ffec -> Android/data/<game>/files/ffec), the HOOK wrapper, and the "iOS bridge built yet" guard.
What can't be rewritten automatically (iOS RVAs, UnityFramework, ffecR, stack layouts read from iOS disassembly) is
listed by `convert` as NEEDS WORK, with the line, so nothing iOS-only slips through unnoticed.

  python3 -I tools/port_ios.py convert <ios-logic.js> -o mod-sources/<name>.js [--rev HEAD] [--drop a,b] [--only a,b]
        sections are the "// ============ <name> (" blocks inside the file; --drop/--only match the start of <name>
  python3 -I tools/port_ios.py sections <ios-logic.js> [--rev HEAD]     list a file's sections
  python3 -I tools/port_ios.py splice <mod-sources/x.js> [...]           put module(s) in bundled/ffec-mods.js
        (between "// >>> port:<file>" / "// <<< port:<file>" markers; replaced in place on a re-splice; new ones go
        right before the Mods tab module) and check that the mods part of the bundle parses
  (menu_mods.js is special: it replaces the bundle's Mods tab module, the last one)
  python3 -I tools/port_ios.py unsplice <x.js> [...]                     take ported module(s) back out
  python3 -I tools/port_ios.py check                                      parse check only
  python3 -I tools/port_ios.py gap                                        PC switches vs Android vs iOS
  python3 -I tools/port_ios.py push | clear | log [N] | restart | pull    adb test loop (testing copy, see HANDOFF 3)

--rev reads the file from git (e.g. HEAD) instead of the working copy. Rule (user, 11-26): port only COMMITTED iOS work
(always pass --rev HEAD), and before porting check `git diff <last port rev> HEAD` for fixes to sections already ported.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
EC = os.path.dirname(REPO)                                     # C:\Ever Crisis
BUNDLE = os.path.join(REPO, 'bundled', 'ffec-mods.js')
PC_MODS = os.path.join(EC, 'FF7EC Reunion', 'mods', 'ffec-mods')
IOS = os.path.join(EC, 'ff7ec-ios-build')
PKG = 'com.square_enix.android_googleplay.ff7ecww'
GD = '/storage/emulated/0/Android/data/' + PKG + '/files/ffec'
ADB = next((p for p in ['/mnt/c/Android/SDK/platform-tools/adb.exe'] if os.path.exists(p)), 'adb')
BOOT = '// the bridge\'s warnings, errors and start-up lines'      # the bundle's first log line (one_log.js goes before it)
MODS_START = '// ---- ffec-iconrows'                           # first mod module: before it is the bridge (ES2020, esprima can't)
MENU = '// ---- ffec-mods-tab'

# (pattern, replacement, note) - plain rewrites
REWRITES = [
    (r"getenv\(\s*['\"]HOME['\"]\s*\)\s*\+\s*(['\"])/Documents/ffec", lambda m: m.group(1) + GD, 'Documents/ffec path'),
    # the iOS mods wait for the iOS bridge (__ffec); here: wait until il2cpp is up and 20 s have passed, as the Android
    # mods do (11-26: called at script start, the real bridge's perform failed silently - corlib is still null then)
    (r"!\s*globalThis\.Il2Cpp\.__ffec\b", lambda m: '!__portReady()', 'iOS bridge guard -> Android readiness'),
    (r"globalThis\.Il2Cpp\.__stub\b", lambda m: 'false', 'iOS lazy-bridge stub'),
    # the iOS bridge runs every perform block on the main thread; the real one runs it on the calling thread unless
    # asked for "main" - game code called from a timer off the main thread can crash Unity
    (r"var I = globalThis\.Il2Cpp;", lambda m: 'var I = __portIl2Cpp();', 'Il2Cpp -> perform on the main thread (as on iOS)'),
    (r"(?<![\w.])Il2Cpp\.perform\(", lambda m: '__portIl2Cpp().perform(', 'Il2Cpp.perform -> on the main thread (as on iOS)'),
    # 11-26: one log on Android (one_log.js): a mod's own ffec/ffec-<name>.log becomes Reunion-log.txt
    (r"/ffec-[A-Za-z0-9_-]+\.log(['\"])", lambda m: '/Reunion-log.txt' + m.group(1), 'per-mod log file -> Reunion-log.txt'),
    (r"\bsend\(", lambda m: '__portSend(', 'send() -> Reunion-log.txt (a gadget script has no host to send to)'),
    # known ABI fixes, one per ported hook (Apple's arm64 ABI packs stack arguments by size; Android's AAPCS64 gives each
    # an 8-byte slot). exchange-9999: NumericStepper.Setup's digitsCount, the 2nd stack argument (after bool isEnable).
    (r"this\.context\.sp\.add\(4\);", lambda m: 'this.context.sp.add(8);   // Android: 8-byte stack slots (iOS: +4)',
     'exchange-9999 digitsCount stack slot (iOS +4 -> Android +8)'),
]
# (pattern, why) - lines a person has to look at
FLAGS = [
    (r"UnityFramework", 'iOS module name (Android: libil2cpp.so) - RVAs below it are iOS ones'),
    (r"\.add\(0x[0-9a-fA-F]{5,}\)|\[0x[0-9a-fA-F]{5,}\s*,", 'hard-coded address/range (iOS RVA?) - resolve by name on Android'),
    (r"\bffecR\b", 'ffecR (iOS reflection helper) - not on Android; use the bridge'),
    (r"\bObjC\b|NSString|NSFileManager", 'Objective-C'),
    (r"(this\.context\.|\bc\.(x\d+|s0|sp)\b|\bsp\.add\()(?!.*// Android:)", 'registers/stack read from iOS disassembly - check the Android code'),
    (r"Il2Cpp\._internal", 'iOS bridge internals'),
    (r"\bIl2Cpp\.delegate\b|\bI\.delegate\b", 'Il2Cpp.delegate: check the Android bridge version has it'),
    (r"ffwrap", 'iOS wrapper log'),
]
PRELUDE = ("// (port_ios.py) the iOS mods' hook wrapper is Frida's Interceptor itself here; their send() lines go to the log\n"
           "if (!globalThis.HOOK) globalThis.HOOK = Interceptor;\n"
           "if (!globalThis.__portSend) globalThis.__portSend = function (s) { try { var f = new File('" + GD + "/Reunion-log.txt', 'a'); "
           "f.write(new Date().toISOString().substr(11, 12) + ' ' + s + '\\n'); f.close(); } catch (e) {} };\n"
           "if (!globalThis.__portReady) (function () { var t0 = Date.now(); globalThis.__portReady = function () {\n"
           "  if (Date.now() - t0 < 20000) return false;\n"
           "  try { return !Il2Cpp.exports.getCorlib().isNull(); } catch (e) { return false; } }; })();\n"
           "if (!globalThis.__portIl2Cpp) globalThis.__portIl2Cpp = function () { var o = Object.create(Il2Cpp);\n"
           "  o.perform = function (block, flag) { return Il2Cpp.perform(block, flag || 'main'); }; return o; };\n")


def win(p):
    return subprocess.run(['wslpath', '-w', p], capture_output=True, text=True).stdout.strip() if p.startswith('/mnt/') else p


def read_src(path, rev):
    if not rev:
        return open(path, encoding='utf-8').read()
    top = subprocess.run(['git', '-C', os.path.dirname(os.path.abspath(path)), 'rev-parse', '--show-toplevel'],
                         capture_output=True, text=True).stdout.strip()
    rel = os.path.relpath(os.path.abspath(path), top).replace(os.sep, '/')
    r = subprocess.run(['git', '-C', top, 'show', rev + ':' + rel], capture_output=True)
    if r.returncode:
        sys.exit('git show %s:%s failed: %s' % (rev, rel, r.stderr.decode()))
    return r.stdout.decode('utf-8')


SEC = re.compile(r'^(\s*)// ============ (.+?)(?: \(|:|$)')


def split_sections(text):
    """head, [(name, text)], tail. A section runs from its marker to the next marker; the last one ends at the
    line where the perform block closes (the first line after it at a shallower indent than the marker)."""
    lines = text.split('\n')
    marks = [(i, SEC.match(l)) for i, l in enumerate(lines) if SEC.match(l)]
    if not marks:
        return text, [], ''
    ind = len(marks[0][1].group(1))
    end = len(lines)
    for j in range(marks[-1][0] + 1, len(lines)):
        s = lines[j]
        if s.strip() and (len(s) - len(s.lstrip())) < ind:
            end = j; break
    secs = []
    for k, (i, m) in enumerate(marks):
        stop = marks[k + 1][0] if k + 1 < len(marks) else end
        secs.append((m.group(2).strip(), '\n'.join(lines[i:stop])))
    return '\n'.join(lines[:marks[0][0]]), secs, '\n'.join(lines[end:])


def pick(names, want):
    return [w for w in want if w] and any(n.lower().startswith(w.lower()) for w in want for n in [names])


def cmd_sections(a):
    _, secs, _ = split_sections(read_src(a.src, a.rev))
    for n, t in secs:
        print('%-28s %4d lines' % (n, t.count('\n') + 1))


def cmd_convert(a):
    text = read_src(a.src, a.rev)
    head, secs, tail = split_sections(text)
    drop = [s.strip() for s in (a.drop or '').split(',') if s.strip()]
    only = [s.strip() for s in (a.only or '').split(',') if s.strip()]
    kept, gone = [], []
    for n, t in secs:
        hit = lambda ws: any(n.lower().startswith(w.lower()) for w in ws)
        if (only and not hit(only)) or hit(drop):
            gone.append(n)
        else:
            kept.append((n, t))
    out = head + ('\n' if secs else '') + '\n'.join(t for _, t in kept) + ('\n' + tail if secs else '')
    notes = {}
    for pat, rep, why in REWRITES:
        out, k = re.subn(pat, rep, out)
        if k: notes[why] = k
    name = os.path.basename(a.out)
    if a.rev:                                                  # record the commit, so `git diff <it> HEAD` shows later fixes
        a.rev = subprocess.run(['git', '-C', os.path.dirname(os.path.abspath(a.src)), 'rev-parse', '--short', a.rev],
                               capture_output=True, text=True).stdout.strip() or a.rev
    body = ('// ---- port:%s (port_ios.py from %s%s%s)\n' % (name, os.path.relpath(a.src, EC).replace(os.sep, '/'),
            ' @' + a.rev if a.rev else '', ', dropped: ' + ', '.join(gone) if gone else '') + PRELUDE + out.rstrip() + '\n')
    open(a.out, 'w', encoding='utf-8', newline='\n').write(body)
    print('wrote %s: %d sections kept, %d dropped' % (a.out, len(kept), len(gone)))
    for n, _ in kept: print('   + ' + n)
    for n in gone: print('   - ' + n)
    for why, k in notes.items(): print('   rewrote %dx %s' % (k, why))
    bad = 0
    for i, l in enumerate(body.split('\n'), 1):
        for pat, why in FLAGS:
            if re.search(pat, l):
                if not bad: print('NEEDS WORK (iOS-only, not rewritten):')
                bad += 1
                print('  %s:%d  %s\n      %s' % (name, i, why, l.strip()[:150]))
                break
    if not bad: print('nothing iOS-only left')


def mods_part(b):
    i = b.find(MODS_START)
    if i < 0: sys.exit('bundle: no "%s" line - is this the Android bundle?' % MODS_START)
    return b[i:]


def parse_check(js, label):
    p = os.path.join(REPO, 'tools', '.parsecheck.js')
    open(p, 'w', encoding='utf-8', newline='\n').write(js)
    try:
        r = subprocess.run(['py.exe', '-3.11', '-I', '-c', "import esprima,sys\ntry:\n esprima.parseScript(open(sys.argv[1],encoding='utf-8').read()); print('ok')\nexcept Exception as e: print('FAIL', e)",
                            win(p)], capture_output=True, text=True)
    finally:
        os.remove(p)
    res = (r.stdout + r.stderr).strip()
    print('parse %s: %s' % (label, res))
    return res == 'ok'


def cmd_splice(a):
    b = open(BUNDLE, encoding='utf-8', newline='').read()
    for f in a.files:
        name = os.path.basename(f)
        mod = open(f, encoding='utf-8').read().rstrip('\n') + '\n'
        if not parse_check(mod, name): sys.exit('not spliced: %s does not parse' % name)
        if name == 'menu_mods.js':                                 # the Mods tab: the bundle's last module, as make.py puts it
            b = b[:b.index(MENU)] + mod; print('replaced the Mods tab (menu_mods.js)'); continue
        o, c = '// >>> port:%s\n' % name, '// <<< port:%s\n' % name
        blk = o + mod + c
        if o in b:
            i = b.index(o); j = b.index(c, i) + len(c)
            b = b[:i] + blk + b[j:]; print('replaced ' + name)
        elif name == 'one_log.js':                                 # the one log: before the bridge's boot log line, before anything logs
            i = b.find(BOOT)
            if i < 0: sys.exit('bundle: no "%s" line' % BOOT)
            b = b[:i] + blk + b[i:]; print('added one_log.js (before the boot log)')
        else:
            i = b.find(MENU)
            if i < 0: sys.exit('no Mods tab module in the bundle')
            b = b[:i] + blk + '\n' + b[i:]; print('added %s (before the Mods tab)' % name)
    if not parse_check(mods_part(b), 'bundle mods part'): sys.exit('bundle NOT written')
    open(BUNDLE, 'w', encoding='utf-8', newline='').write(b)
    print('wrote %s (%d KB)' % (BUNDLE, len(b.encode()) // 1024))


def cmd_unsplice(a):
    b = open(BUNDLE, encoding='utf-8', newline='').read()
    for name in a.names:
        o, c = '// >>> port:%s\n' % name, '// <<< port:%s\n' % name
        if o not in b: print('not in the bundle: ' + name); continue
        i = b.index(o); j = b.index(c, i) + len(c)
        if b[j:j + 1] == '\n': j += 1
        b = b[:i] + b[j:]; print('removed ' + name)
    if not parse_check(mods_part(b), 'bundle mods part'): sys.exit('bundle NOT written')
    open(BUNDLE, 'w', encoding='utf-8', newline='').write(b)


def cmd_check(a):
    ok = parse_check(mods_part(open(BUNDLE, encoding='utf-8').read()), 'bundle mods part')
    sys.exit(0 if ok else 1)


# PC mod -> its switch key(s) on PC | the Android/iOS key when it differs ("=" same). Checked by hand 11-26 against the
# mods' headers; core = sections of PC ffec-core.js (lazy2 blocks). note: why it isn't for the phone.
PC = [
    ('core lbskip: limitbreaks', 'limitbreaks', 'lbskip', ''), ('core lbskip: enemyskills', 'enemyskills', 'bossskip', ''),
    ('core battleautoskip', 'battleautoskip', '=', ''), ('core intro', 'intro', '=', ''),
    ('core movieskip: enemy', 'enemy', '=', ''), ('core movieskip: unlockskip', 'unlockskip', '=', ''),
    ('core movieskip: drawmovieskip', 'drawmovieskip', '=', ''), ('core text', 'text', '=', ''),
    ('core storyskip (+battletalk)', 'storyskip', '=', ''), ('core storychoice', 'storychoice', '=', ''),
    ('core menuspeed', 'menuspeed', '=', ''), ('core drawskipall', 'drawskipall', '=', ''),
    ('core stampskip', 'stampskip', '=', ''), ('core stampfast', 'stampfast', 'stampsheetskip', ''),
    ('core autotap: drawautotap', 'drawautotap', '=', ''), ('core autotap: stampautotap', 'stampautotap', '=', ''),
    ('core autotap: introautotap', 'introautotap', '=', ''), ('core drawoutfit', 'drawoutfit', '=', ''),
    ('core drawoutfit: drawmatch', 'drawmatch', 'drawoutfit', 'Android drawoutfit = matching'),
    ('core drawoutfit: drawcast', 'drawcast', 'drawch_zack', 'Android picks the swordsman'),
    ('core speed / turbomult', 'turbo', '=', ''), ('core solocards (+solofont, namelen, campaignbadges)', 'solocards', '', 'owner-only'),
    ('core cursor', 'cursor', '', 'PC only (mouse)'), ('core runbg', 'runbg', '', 'PC only (window focus)'),
    ('alexander-arm-tap', 'armtap', '=', ''), ('all-buff-icons', 'iconrows', '=', ''), ('atb-spacing', 'atbeven', '=', ''),
    ('battle-turbo', 'turbo', '=', ''), ('buff-timers', 'bufftimers', '=', ''), ('clean-title-menu', 'titlemenu', '=', ''),
    ('close-tutorials', 'tutorialskip', '=', ''), ('co-op', 'coophost', '=', ''),
    ('dungeon-keep-party', 'scoreend', 'ScoreDungeon', ''), ('escalation-to-bosses', 'carddirect', '', 'owner-only'),
    ('event-bonus-tabs', 'bonustabs', '=', ''), ('exchange-9999', 'exchangemax', '=', ''), ('fast-downloads', 'fastdl', '=', ''),
    ('fast-guild-records', 'guildtabs', '=', ''), ('fast-party-update', 'skillmemo', '=', ''),
    ('fast-scene-changes', 'gcskip', '=', ''), ('keep-ally-limit', 'lbkeep', '=', ''), ('mako-gem-header', 'makoheader', '=', ''),
    ('mirror-hud', 'hudmirror', '=', ''), ('no-load-pause', 'scenegc', '', 'UnityPlayer.dll patch'),
    ('no-quit-crash', 'cleanexit', '', 'Windows quit only'), ('no-save-freeze', 'fastsave', '=', ''),
    ('no-screen-change-pause', 'unloadthrottle', '=', ''), ('no-wallpaper-flash', 'homeloop', '=', ''),
    ('plain-asset-list', 'plainlist', '', 'broke updates on iOS'), ('sharp-3d', 'gfxboost', '=', ''),
    ('short-stage-cards', 'cardheight', '', 'owner-only'), ('skip-card-intros', 'eventseen', '=', 'owner-only on PC'),
    ('skip-logos', 'logoskip', '=', ''), ('solo-cards', 'solocards', '', 'owner-only'), ('stationary-hud', 'hudstationary', '=', ''),
    ('steady-tabs', 'steadytabs', '=', ''), ('story-chapter-names', 'chapternames', '=', ''),
    ('story-dungeon-speed', 'dungeonspeed', '=', ''), ('story-heading', 'storyheading', '=', ''),
    ('story-retry', 'storyretry', '=', ''), ('synthesis-pages', 'synthpages', '=', ''), ('text-shadows', 'exshadow', '=', ''),
    ('text-shadows: menu', 'menuclean', '=', ''), ('victory-draws', 'drawlist', '=', ''),
]


def has_key(text, k):
    return re.search(r"""['"]%s['"]|[{,]\s*%s\s*:|feat\.%s\b""" % (k, k, k), text) is not None if k[0].islower() else k in text


def cmd_gap(a):
    andr = open(BUNDLE, encoding='utf-8').read()
    ios = ''.join(open(os.path.join(IOS, 'diag', f), encoding='utf-8').read()
                  for f in os.listdir(os.path.join(IOS, 'diag')) if f.endswith('-logic.js'))
    on_pc = set(f[5:-3] for f in os.listdir(PC_MODS) if f.endswith('.js'))
    todo = 0
    print('%-44s %-15s %-8s %-6s %s' % ('PC mod', 'key (phone)', 'Android', 'iOS', 'note'))
    for mod, k, ph, note in PC:
        if ph == '': print('%-44s %-15s %-8s %-6s %s' % (mod, k, 'n/a', 'n/a', note)); continue
        key = k if ph == '=' else ph
        A, I = has_key(andr, key), has_key(ios, key)
        todo += not A
        print('%-44s %-15s %-8s %-6s %s' % (mod, key, 'yes' if A else 'TODO', 'yes' if I else '-', note))
    new = sorted(n for n in on_pc - set(m.split(':')[0] for m, *_ in PC) - {'core', 'mods-tab'} if not re.match(r'(log|probe)-', n))
    print('\n%d to port to Android.' % todo + (' PC mod files not in the table yet: ' + ', '.join(new) if new else ''))


def adb(*args, check=True, cap=False):
    r = subprocess.run([ADB] + list(args), capture_output=cap, text=cap)
    if check and r.returncode: sys.exit('adb %s failed' % ' '.join(args))
    return r


def cmd_push(a):
    adb('shell', 'mkdir', '-p', GD)
    adb('push', win(BUNDLE), GD + '/ffec-mods.js')
    print('testing copy pushed: the phone runs it from the next game start (and stops following server updates '
          'until `clear`)')


def cmd_clear(a):
    adb('shell', 'rm', '-f', GD + '/ffec-mods.js'); print('testing copy removed')


def cmd_restart(a):
    adb('shell', 'am', 'force-stop', PKG)
    adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1', cap=True)
    print('game restarted')


def cmd_log(a):
    n = str(a.n or 80)
    files = adb('shell', 'ls', GD, cap=True).stdout.split()
    for f in [x for x in files if x.endswith('.log') or x == 'Reunion-log.txt']:
        if a.name and a.name not in f: continue
        print('==== ' + f); sys.stdout.write(adb('shell', 'tail', '-n', n, GD + '/' + f, cap=True, check=False).stdout)


def cmd_pull(a):
    out = os.path.join(REPO, 'tools', 'device-logs')
    os.makedirs(out, exist_ok=True)
    adb('pull', GD, win(out)); print('pulled to ' + out + ' (not committed: .gitignore is a whitelist)')


def main():
    import argparse
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest='cmd', required=True)
    c = sp.add_parser('convert'); c.add_argument('src'); c.add_argument('-o', dest='out', required=True)
    c.add_argument('--rev'); c.add_argument('--drop'); c.add_argument('--only'); c.set_defaults(f=cmd_convert)
    c = sp.add_parser('sections'); c.add_argument('src'); c.add_argument('--rev'); c.set_defaults(f=cmd_sections)
    c = sp.add_parser('splice'); c.add_argument('files', nargs='+'); c.set_defaults(f=cmd_splice)
    c = sp.add_parser('unsplice'); c.add_argument('names', nargs='+'); c.set_defaults(f=cmd_unsplice)
    sp.add_parser('check').set_defaults(f=cmd_check)
    sp.add_parser('gap').set_defaults(f=cmd_gap)
    sp.add_parser('push').set_defaults(f=cmd_push)
    sp.add_parser('clear').set_defaults(f=cmd_clear)
    sp.add_parser('restart').set_defaults(f=cmd_restart)
    sp.add_parser('pull').set_defaults(f=cmd_pull)
    c = sp.add_parser('log'); c.add_argument('n', nargs='?', type=int); c.add_argument('--name'); c.set_defaults(f=cmd_log)
    a = ap.parse_args(); a.f(a)


if __name__ == '__main__':
    main()
