package com.square_enix.android_googleplay.ff7ecww;
import android.app.Application;
import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Arrays;
public class EntryApplication extends Application {
  public static Context mContext;
  // Reawakened mods: a Frida gadget (libffecmods.so) that runs the script named in libffecmods.config.so, which is
  // SCRIPT below. That file is put in place first: a copy in the game's external files (ffec/ffec-mods.js, for
  // testing) wins over the one the companion app built into the APK (ffecmods/ffec-mods.js). A missing or failing
  // gadget or script must never stop the game.
  static final String PKG = "com.square_enix.android_googleplay.ff7ecww";
  static final String SCRIPT = "/data/data/" + PKG + "/files/ffec-mods.js";
  static final String DEV = "/storage/emulated/0/Android/data/" + PKG + "/files/ffec/ffec-mods.js";
  static {
    try { placeScript(); } catch (Throwable t) { android.util.Log.w("ffecmods", "script: " + t); }
    try { System.loadLibrary("ffecmods"); } catch (Throwable t) { android.util.Log.w("ffecmods", "not loaded: " + t); }
  }
  static void placeScript() throws Exception {
    byte[] want = null;
    File dev = new File(DEV);
    if (dev.isFile()) { try (InputStream in = new FileInputStream(dev)) { want = read(in); } }
    if (want == null) {
      InputStream in = EntryApplication.class.getClassLoader().getResourceAsStream("ffecmods/ffec-mods.js");
      if (in == null) return;
      try (InputStream i = in) { want = read(i); }
    }
    File out = new File(SCRIPT);
    if (out.isFile() && out.length() == want.length) {
      try (InputStream in = new FileInputStream(out)) { if (Arrays.equals(read(in), want)) return; }
    }
    out.getParentFile().mkdirs();
    File tmp = new File(SCRIPT + ".tmp");
    try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(want); }
    if (!tmp.renameTo(out)) throw new Exception("rename failed");
  }
  static byte[] read(InputStream in) throws Exception {
    ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[1 << 16]; int n;
    while ((n = in.read(b)) > 0) bo.write(b, 0, n);
    return bo.toByteArray();
  }
  protected void attachBaseContext(Context base){ super.attachBaseContext(base); mContext=this; }
  public void onCreate(){ super.onCreate(); }
}
