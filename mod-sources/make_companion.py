# Companion copy of ffec-mods.js (guild members, full script incl. the Reunion battle-server pieces): the full build
# plus, first, making files/ffec (a fresh install has no such folder; the Mods tab keeps its switches and the log there).
# Usage: python make_companion.py ffec-mods.js ffec-mods.companion.js
import sys, esprima
s = open(sys.argv[1], encoding='utf-8').read()
pro = '''(function () {
  try {
    var mk = new NativeFunction(Module.findGlobalExportByName("mkdir"), "int", ["pointer", "int"]);
    var base = "/storage/emulated/0/Android/data/com.square_enix.android_googleplay.ff7ecww/files";
    var go = function () { try { mk(Memory.allocUtf8String(base), 0x1f8); mk(Memory.allocUtf8String(base + "/ffec"), 0x1f8); } catch (e) {} };
    go(); [2000, 8000, 20000].forEach(function (t) { setTimeout(go, t); });
  } catch (e) {}
})();
'''
esprima.parseScript(pro)
assert 'example' in s
open(sys.argv[2], 'w', encoding='utf-8', newline='\n').write(pro + s)
print('companion ok', len(pro + s))
