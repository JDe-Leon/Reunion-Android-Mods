package com.ff7ec.reawakened;

import com.android.apksig.ApkSigner;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.TreeMap;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * Patches the game's base APK so it trusts the player's own Reawakened CA (fetched from their PC), then
 * re-signs APKs.
 *
 * The CA is added to the game as a raw resource (raw/reawakened_ca), so nothing has to be installed in
 * Android's settings. Unity on Android asks Java's default trust manager for getAcceptedIssuers() and
 * verifies with its own TLS code. That list comes from the network security config's base-config only,
 * so the CA has to be trusted there: this adds a base-config trusting the system CAs, the bundled CA and
 * user-installed CAs, and adds the bundled CA and user CAs to every existing trust-anchors block; pin-sets
 * are removed. User CAs stay trusted as a fallback, for a PC whose certificate changed since the patch.
 *
 * Plain Java with no Android APIs, so it can be run and checked on a PC.
 */
public final class GamePatcher {

    private static final String ARSC = "resources.arsc";
    private static final String NSC_NAME = "network_security_config";
    private static final String CA_NAME = "reawakened_ca";
    private static final String CA_FILE = "res/raw/reawakened_ca.cer";

    public interface Progress {
        void step(String message);
    }

    private GamePatcher() {
    }

    // ------------------------------------------------------------------------------------ APKs

    /**
     * Writes an unsigned copy of {@code in} that trusts the CA certificate {@code caDer}. A game patched
     * before keeps its resource and only gets the new certificate file.
     */
    public static void patchBase(File in, File out, byte[] caDer, Progress progress) throws IOException {
        patchBase(in, out, caDer, null, progress);
    }

    /**
     * As {@link #patchBase(File, File, byte[], Progress)}, and when {@code deprotectDex} is non-null it also
     * de-protects the game by replacing classes8.dex (the packer stub) with it: a rebuilt EntryApplication that
     * never loads lib__57d5__ and that pre-populates the util001.framework.init string table. See
     * memory ff7ec-deprotect-solved. The replacement is version-specific (game 4.0.0); the game is EoS/frozen.
     */
    public static void patchBase(File in, File out, byte[] caDer, byte[] deprotectDex, Progress progress) throws IOException {
        patchBase(in, out, caDer, deprotectDex, null, progress);
    }

    /** Where the de-protected EntryApplication finds the mod script in the base APK (a Java resource). */
    public static final String MOD_SCRIPT = "ffecmods/ffec-mods.js";

    /**
     * As above, and when {@code modScript} is non-null it is added as {@link #MOD_SCRIPT}: the de-protected
     * EntryApplication copies it to the game's files and the mod loader added by {@link #addEntries} runs it.
     */
    public static void patchBase(File in, File out, byte[] caDer, byte[] deprotectDex, byte[] modScript,
                                 Progress progress) throws IOException {
        try (ZipFile zin = new ZipFile(in)) {
            byte[] arscIn = readEntry(zin, ARSC);
            Arsc arsc = new Arsc(arscIn);
            String nscPath = arsc.filePath("xml", NSC_NAME);
            if (nscPath == null) {
                throw new IOException("The game has no network_security_config; this version isn't supported.");
            }
            String caPath = arsc.filePath("raw", CA_NAME);
            byte[] newArsc = null;
            if (caPath == null) {
                if (zin.getEntry(CA_FILE) != null) throw new IOException(CA_FILE + " is already in the game package.");
                arsc.addFile("raw", CA_NAME, CA_FILE);
                caPath = CA_FILE;
                newArsc = arsc.toBytes();
            }
            byte[] newNsc = patchNsc(readEntry(zin, nscPath), arsc.resId("raw", CA_NAME));

            progress.step("Rewriting the game package");
            try (Counting counter = new Counting(new FileOutputStream(out));
                 ZipOutputStream zout = new ZipOutputStream(counter)) {
                Enumeration<? extends ZipEntry> en = zin.entries();
                byte[] buf = new byte[1 << 16];
                while (en.hasMoreElements()) {
                    ZipEntry e = en.nextElement();
                    String name = e.getName();
                    if (isSignatureFile(name) || name.equals(caPath) || name.equals(MOD_SCRIPT)) continue;
                    if (name.equals(nscPath)) {
                        putStored(zout, counter, name, newNsc);
                    } else if (deprotectDex != null && name.equals("classes8.dex")) {
                        putStored(zout, counter, name, deprotectDex);   // de-protect: swap the packer stub dex
                    } else if (name.equals(ARSC) && newArsc != null) {
                        putStored(zout, counter, name, newArsc);
                    } else if (e.getMethod() == ZipEntry.STORED) {
                        ZipEntry o = new ZipEntry(name);
                        o.setMethod(ZipEntry.STORED);
                        o.setSize(e.getSize());
                        o.setCompressedSize(e.getSize());
                        o.setCrc(e.getCrc());
                        align(o, counter.count);
                        zout.putNextEntry(o);
                        copy(zin.getInputStream(e), zout, buf);
                        zout.closeEntry();
                    } else {
                        zout.putNextEntry(new ZipEntry(name));
                        copy(zin.getInputStream(e), zout, buf);
                        zout.closeEntry();
                    }
                }
                putStored(zout, counter, caPath, caDer);
                if (modScript != null) putStored(zout, counter, MOD_SCRIPT, modScript);
            }
        }
    }

    /**
     * Copies a split APK, leaving out its signature, and adds {@code add} (name -> data) as stored entries,
     * replacing any of the same name. Native libraries come out page-aligned, so they load straight from the APK.
     */
    public static void addEntries(File in, File out, java.util.Map<String, byte[]> add) throws IOException {
        try (ZipFile zin = new ZipFile(in);
             Counting counter = new Counting(new FileOutputStream(out));
             ZipOutputStream zout = new ZipOutputStream(counter)) {
            Enumeration<? extends ZipEntry> en = zin.entries();
            byte[] buf = new byte[1 << 16];
            while (en.hasMoreElements()) {
                ZipEntry e = en.nextElement();
                String name = e.getName();
                if (isSignatureFile(name) || add.containsKey(name)) continue;
                if (e.getMethod() == ZipEntry.STORED) {
                    ZipEntry o = new ZipEntry(name);
                    o.setMethod(ZipEntry.STORED);
                    o.setSize(e.getSize());
                    o.setCompressedSize(e.getSize());
                    o.setCrc(e.getCrc());
                    align(o, counter.count);
                    zout.putNextEntry(o);
                    copy(zin.getInputStream(e), zout, buf);
                    zout.closeEntry();
                } else {
                    zout.putNextEntry(new ZipEntry(name));
                    copy(zin.getInputStream(e), zout, buf);
                    zout.closeEntry();
                }
            }
            for (java.util.Map.Entry<String, byte[]> a : add.entrySet()) putStored(zout, counter, a.getKey(), a.getValue());
        }
    }

    /** True when the base APK carries {@code caDer} and every trust rule trusts it and user CAs. */
    public static boolean isPatched(File base, byte[] caDer) {
        byte[] ca = embeddedCa(base);
        return ca != null && (caDer == null || java.util.Arrays.equals(ca, caDer));
    }

    /** The CA certificate a patched base APK trusts, or null when it isn't (fully) patched. */
    public static byte[] embeddedCa(File base) {
        try (ZipFile z = new ZipFile(base)) {
            Arsc arsc = new Arsc(readEntry(z, ARSC));
            String nscPath = arsc.filePath("xml", NSC_NAME), caPath = arsc.filePath("raw", CA_NAME);
            if (nscPath == null || caPath == null) return null;
            byte[] nsc = readEntry(z, nscPath);
            if (!java.util.Arrays.equals(nsc, patchNsc(nsc, arsc.resId("raw", CA_NAME)))) return null;
            return readEntry(z, caPath);
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    /** v2 + v3 signature (all of the game's targets are Android 7+, so no v1 is needed). */
    public static void sign(File in, File out, PrivateKey key, X509Certificate cert) throws Exception {
        ApkSigner.SignerConfig signer =
                new ApkSigner.SignerConfig.Builder("FF7EC", key, Collections.singletonList(cert)).build();
        new ApkSigner.Builder(Collections.singletonList(signer))
                .setInputApk(in)
                .setOutputApk(out)
                .setMinSdkVersion(24)
                .setV1SigningEnabled(false)
                .setV2SigningEnabled(true)
                .setV3SigningEnabled(true)
                .build()
                .sign();
    }

    private static boolean isSignatureFile(String name) {
        if (!name.startsWith("META-INF/")) return false;
        String u = name.toUpperCase();
        return u.equals("META-INF/MANIFEST.MF") || u.endsWith(".SF") || u.endsWith(".RSA")
                || u.endsWith(".DSA") || u.endsWith(".EC");
    }

    private static void putStored(ZipOutputStream z, Counting counter, String name, byte[] data) throws IOException {
        ZipEntry o = new ZipEntry(name);
        o.setMethod(ZipEntry.STORED);
        o.setSize(data.length);
        o.setCompressedSize(data.length);
        CRC32 crc = new CRC32();
        crc.update(data);
        o.setCrc(crc.getValue());
        align(o, counter.count);
        z.putNextEntry(o);
        z.write(data);
        z.closeEntry();
    }

    /**
     * Pads a stored entry's local header (zipalign-style extra field) so its data starts on a 4-byte
     * boundary, or 4096 for native libraries. Android 11+ refuses apps targeting it whose resources.arsc
     * isn't aligned. {@code offset} is where the entry's local header will start.
     */
    private static void align(ZipEntry e, long offset) {
        int alignment = e.getName().endsWith(".so") ? 4096 : 4;
        long data = offset + 30 + e.getName().getBytes(StandardCharsets.UTF_8).length;
        int pad = (int) ((alignment - data % alignment) % alignment);
        if (pad == 0) return;
        while (pad < 6) pad += alignment;                                 // room for the extra field's header
        byte[] extra = new byte[pad];
        put16(extra, 0, 0xD935);                                         // zipalign's alignment extra field
        put16(extra, 2, pad - 4);
        put16(extra, 4, alignment);
        e.setExtra(extra);
    }

    /** Counts the bytes written, so entries can be aligned. */
    private static final class Counting extends java.io.FilterOutputStream {
        long count;

        Counting(OutputStream out) {
            super(out);
        }

        @Override
        public void write(int b) throws IOException {
            out.write(b);
            count++;
        }

        @Override
        public void write(byte[] b, int off, int len) throws IOException {
            out.write(b, off, len);
            count += len;
        }
    }

    private static byte[] readEntry(ZipFile z, String name) throws IOException {
        ZipEntry e = z.getEntry(name);
        if (e == null) throw new IOException("Missing " + name + " in the game package.");
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        copy(z.getInputStream(e), bo, new byte[1 << 16]);
        return bo.toByteArray();
    }

    private static void copy(InputStream in, OutputStream out, byte[] buf) throws IOException {
        try (InputStream i = in) {
            int n;
            while ((n = i.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    // ------------------------------------------------------------------------------ helpers

    private static int u16(byte[] b, int o) {
        return (b[o] & 0xFF) | ((b[o + 1] & 0xFF) << 8);
    }

    private static int u32(byte[] b, int o) {
        return (b[o] & 0xFF) | ((b[o + 1] & 0xFF) << 8) | ((b[o + 2] & 0xFF) << 16) | ((b[o + 3] & 0xFF) << 24);
    }

    private static void put16(byte[] b, int o, int v) {
        b[o] = (byte) v;
        b[o + 1] = (byte) (v >> 8);
    }

    private static void put32(byte[] b, int o, int v) {
        b[o] = (byte) v;
        b[o + 1] = (byte) (v >> 8);
        b[o + 2] = (byte) (v >> 16);
        b[o + 3] = (byte) (v >> 24);
    }

    private static byte[] slice(byte[] b, int from, int to) {
        byte[] r = new byte[to - from];
        System.arraycopy(b, from, r, 0, r.length);
        return r;
    }

    private static int align4(int v) {
        return (v + 3) & ~3;
    }

    private static ByteBuffer le(int size) {
        return ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN);
    }

    // --------------------------------------------------------------------------- string pool

    /** A ResStringPool chunk that can have strings appended (styles are kept as they are). */
    static final class Pool {
        byte[] chunk;
        final List<String> strings = new ArrayList<>();

        Pool(byte[] chunk) {
            if (u16(chunk, 0) != 0x0001) throw new IllegalArgumentException("Not a string pool");
            this.chunk = chunk;
            int hs = u16(chunk, 2), count = u32(chunk, 8), start = u32(chunk, 20);
            boolean utf8 = (u32(chunk, 16) & 0x100) != 0;
            for (int i = 0; i < count; i++) {
                int p = start + u32(chunk, hs + 4 * i);
                if (utf8) {
                    p += (chunk[p] & 0x80) != 0 ? 2 : 1;
                    int len = chunk[p] & 0xFF;
                    if ((len & 0x80) != 0) {
                        len = ((len & 0x7F) << 8) | (chunk[p + 1] & 0xFF);
                        p++;
                    }
                    strings.add(new String(chunk, p + 1, len, StandardCharsets.UTF_8));
                } else {
                    int len = u16(chunk, p);
                    p += 2;
                    if ((len & 0x8000) != 0) {
                        len = ((len & 0x7FFF) << 16) | u16(chunk, p);
                        p += 2;
                    }
                    strings.add(new String(chunk, p, len * 2, StandardCharsets.UTF_16LE));
                }
            }
        }

        int indexOf(String s) {
            return strings.indexOf(s);
        }

        int indexOrAdd(String s) {
            int i = strings.indexOf(s);
            return i >= 0 ? i : add(s);
        }

        int add(String s) {
            byte[] c = chunk;
            int hs = u16(c, 2), size = u32(c, 4), count = u32(c, 8), styles = u32(c, 12);
            int flags = u32(c, 16), strStart = u32(c, 20), styleStart = u32(c, 24);
            boolean utf8 = (flags & 0x100) != 0;

            int strEnd = styles > 0 && styleStart != 0 ? styleStart : size;
            byte[] strData = slice(c, strStart, strEnd);
            byte[] styleData = styles > 0 && styleStart != 0 ? slice(c, styleStart, size) : new byte[0];
            byte[] enc = encode(s, utf8);

            int newStrLen = align4(strData.length + enc.length);
            int newStrStart = hs + 4 * (count + 1) + 4 * styles;
            int newSize = newStrStart + newStrLen + styleData.length;
            byte[] n = new byte[newSize];
            System.arraycopy(c, 0, n, 0, hs);
            System.arraycopy(c, hs, n, hs, 4 * count);                       // string offsets
            put32(n, hs + 4 * count, strData.length);                          // new string's offset
            System.arraycopy(c, hs + 4 * count, n, hs + 4 * (count + 1), 4 * styles);
            System.arraycopy(strData, 0, n, newStrStart, strData.length);
            System.arraycopy(enc, 0, n, newStrStart + strData.length, enc.length);
            System.arraycopy(styleData, 0, n, newStrStart + newStrLen, styleData.length);
            put32(n, 4, newSize);
            put32(n, 8, count + 1);
            put32(n, 16, flags & ~0x1);                                        // no longer sorted
            put32(n, 20, newStrStart);
            put32(n, 24, styleData.length > 0 ? newStrStart + newStrLen : 0);
            chunk = n;
            strings.add(s);
            return count;
        }

        private static byte[] encode(String s, boolean utf8) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            if (utf8) {
                byte[] b = s.getBytes(StandardCharsets.UTF_8);
                writeLen8(o, s.length());
                writeLen8(o, b.length);
                o.write(b, 0, b.length);
                o.write(0);
            } else {
                byte[] b = s.getBytes(StandardCharsets.UTF_16LE);
                o.write(s.length() & 0xFF);
                o.write((s.length() >> 8) & 0xFF);
                o.write(b, 0, b.length);
                o.write(0);
                o.write(0);
            }
            return o.toByteArray();
        }

        private static void writeLen8(ByteArrayOutputStream o, int len) {
            if (len > 0x7F) o.write(0x80 | (len >> 8));
            o.write(len & 0xFF);
        }
    }

    // ------------------------------------------------------------------------- resources.arsc

    static final class Arsc {
        private final byte[] header;
        private final Pool global;
        private final byte[] pkgHeader;
        private final Pool typePool;
        private Pool keyPool;
        private final List<byte[]> pkgChunks = new ArrayList<>();   // after the two pools
        private final List<byte[]> trailing = new ArrayList<>();      // other packages / chunks, unchanged

        Arsc(byte[] b) throws IOException {
            if (u16(b, 0) != 0x0002) throw new IOException("resources.arsc is not a resource table.");
            int hs = u16(b, 2);
            header = slice(b, 0, hs);
            Pool g = null;
            byte[] pkg = null;
            for (int p = hs; p < u32(b, 4); ) {
                int type = u16(b, p), size = u32(b, p + 4);
                byte[] c = slice(b, p, p + size);
                if (type == 0x0001 && g == null) g = new Pool(c);
                else if (type == 0x0200 && pkg == null && u32(c, 8) == 0x7F) pkg = c;
                else trailing.add(c);
                p += size;
            }
            if (g == null || pkg == null) throw new IOException("Unexpected resources.arsc layout.");
            global = g;

            int phs = u16(pkg, 2);
            pkgHeader = slice(pkg, 0, phs);
            int typeOff = u32(pkg, 268), keyOff = u32(pkg, 276);
            Pool tp = null, kp = null;
            int tpos = -1, kpos = -1, idx = 0;
            for (int p = phs; p < pkg.length; ) {
                int size = u32(pkg, p + 4);
                byte[] c = slice(pkg, p, p + size);
                if (p == typeOff) {
                    tp = new Pool(c);
                    tpos = idx++;
                } else if (p == keyOff) {
                    kp = new Pool(c);
                    kpos = idx++;
                } else {
                    pkgChunks.add(c);
                }
                p += size;
            }
            if (tp == null || kp == null || tpos != 0 || kpos != 1) {
                throw new IOException("Unexpected package layout in resources.arsc.");
            }
            typePool = tp;
            keyPool = kp;
        }

        private int typeId(String name) {
            int i = typePool.indexOf(name);
            int offset = pkgHeader.length >= 288 ? u32(pkgHeader, 284) : 0;
            return i < 0 ? -1 : i + 1 + offset;
        }

        private static boolean isDefaultConfig(byte[] c) {
            int cs = u32(c, 20);
            for (int i = 24; i < 20 + cs; i++) if (c[i] != 0) return false;
            return true;
        }

        private int defaultTypeChunk(int typeId) {
            for (int i = 0; i < pkgChunks.size(); i++) {
                byte[] c = pkgChunks.get(i);
                if (u16(c, 0) == 0x0201 && (c[8] & 0xFF) == typeId && isDefaultConfig(c)) return i;
            }
            return -1;
        }

        /** entry index -> byte offset of the entry, relative to entriesStart. */
        private static TreeMap<Integer, Integer> entries(byte[] c) {
            TreeMap<Integer, Integer> m = new TreeMap<>();
            int hs = u16(c, 2), flags = c[9] & 0xFF, count = u32(c, 12);
            for (int i = 0; i < count; i++) {
                if ((flags & 0x01) != 0) {                         // sparse: (index, offset/4) pairs
                    m.put(u16(c, hs + 4 * i), u16(c, hs + 4 * i + 2) * 4);
                } else if ((flags & 0x02) != 0) {                  // 16-bit offsets / 4
                    int v = u16(c, hs + 2 * i);
                    if (v != 0xFFFF) m.put(i, v * 4);
                } else {
                    int v = u32(c, hs + 4 * i);
                    if (v != -1) m.put(i, v);
                }
            }
            return m;
        }

        private static int entryKey(byte[] c, int abs) {
            int flags = u16(c, abs + 2);
            return (flags & 0x08) != 0 ? u16(c, abs) : u32(c, abs + 4);   // compact entries keep the key in 16 bits
        }

        /** Entry index of a default-config resource such as raw/reawakened_ca, or -1. */
        private int entryIndex(String type, String name) {
            int t = typeId(type), key = keyPool.indexOf(name);
            if (t < 0 || key < 0) return -1;
            int ci = defaultTypeChunk(t);
            if (ci < 0) return -1;
            byte[] c = pkgChunks.get(ci);
            int start = u32(c, 16);
            for (java.util.Map.Entry<Integer, Integer> e : entries(c).entrySet()) {
                if (entryKey(c, start + e.getValue()) == key) return e.getKey();
            }
            return -1;
        }

        /** Resource id of a default-config resource, or -1. */
        int resId(String type, String name) {
            int i = entryIndex(type, name);
            return i < 0 ? -1 : (u32(pkgHeader, 8) << 24) | (typeId(type) << 16) | i;
        }

        /** File path of a default-config file resource such as xml/network_security_config. */
        String filePath(String type, String name) {
            int i = entryIndex(type, name);
            if (i < 0) return null;
            byte[] c = pkgChunks.get(defaultTypeChunk(typeId(type)));
            int abs = u32(c, 16) + entries(c).get(i);
            int flags = u16(c, abs + 2);
            if ((flags & 0x08) != 0) return global.strings.get(u32(c, abs + 4));
            if ((flags & 0x01) != 0) return null;                   // a bag (style, array…), not a file
            int v = abs + u16(c, abs);                              // Res_value after the entry header
            return (c[v + 3] & 0xFF) == 0x03 ? global.strings.get(u32(c, v + 4)) : null;
        }

        /**
         * Adds a default-config file resource (type/name -> path) as the type's last entry. Other configs of
         * the type keep their shorter entry lists, which Android reads as "no value in this config".
         */
        void addFile(String type, String name, String path) throws IOException {
            int t = typeId(type);
            int spec = -1;
            for (int i = 0; i < pkgChunks.size(); i++) {
                byte[] c = pkgChunks.get(i);
                if (u16(c, 0) == 0x0202 && (c[8] & 0xFF) == t) spec = i;
            }
            int ci = t < 0 ? -1 : defaultTypeChunk(t);
            if (spec < 0 || ci < 0) throw new IOException("The game has no " + type + " resources to add to.");

            // Type spec: one more entry, with no config flags.
            byte[] s = pkgChunks.get(spec);
            int shs = u16(s, 2), count = u32(s, 12);
            byte[] ns = new byte[shs + 4 * (count + 1)];
            System.arraycopy(s, 0, ns, 0, shs + 4 * count);
            put32(ns, 4, ns.length);
            put32(ns, 12, count + 1);
            pkgChunks.set(spec, ns);

            // Default-config type chunk, rewritten with plain 32-bit offsets and the new entry at the end.
            int key = keyPool.indexOrAdd(name), str = global.indexOrAdd(path);
            byte[] c = pkgChunks.get(ci);
            int hs = u16(c, 2), start = u32(c, 16);
            TreeMap<Integer, Integer> offsets = entries(c);
            byte[] data = slice(c, start, c.length);
            int n = count + 1, newStart = hs + 4 * n;
            byte[] nc = new byte[newStart + data.length + 16];
            System.arraycopy(c, 0, nc, 0, hs);
            nc[9] = (byte) (c[9] & ~0x03);                          // not sparse, 32-bit offsets
            put32(nc, 4, nc.length);
            put32(nc, 12, n);
            put32(nc, 16, newStart);
            for (int i = 0; i < count; i++) put32(nc, hs + 4 * i, offsets.getOrDefault(i, -1));
            put32(nc, hs + 4 * count, data.length);
            System.arraycopy(data, 0, nc, newStart, data.length);
            int e = newStart + data.length;
            put16(nc, e, 8);                                        // ResTable_entry: size, flags, key
            put16(nc, e + 2, 0);
            put32(nc, e + 4, key);
            put16(nc, e + 8, 8);                                    // Res_value: size, res0, string
            nc[e + 10] = 0;
            nc[e + 11] = 0x03;
            put32(nc, e + 12, str);
            pkgChunks.set(ci, nc);
        }

        byte[] toBytes() {
            ByteArrayOutputStream pkg = new ByteArrayOutputStream();
            byte[] ph = pkgHeader.clone();
            pkg.write(ph, 0, ph.length);
            pkg.write(typePool.chunk, 0, typePool.chunk.length);
            pkg.write(keyPool.chunk, 0, keyPool.chunk.length);
            for (byte[] c : pkgChunks) pkg.write(c, 0, c.length);
            byte[] p = pkg.toByteArray();
            put32(p, 4, p.length);
            put32(p, 268, ph.length);                               // typeStrings
            put32(p, 276, ph.length + typePool.chunk.length);       // keyStrings

            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] h = header.clone();
            all.write(h, 0, h.length);
            all.write(global.chunk, 0, global.chunk.length);
            all.write(p, 0, p.length);
            for (byte[] c : trailing) all.write(c, 0, c.length);
            byte[] b = all.toByteArray();
            put32(b, 4, b.length);
            return b;
        }
    }

    // ------------------------------------------------------------- network_security_config.xml

    private static final int XML_START = 0x0102, XML_END = 0x0103;

    /**
     * Adds a base-config trusting system CAs, the bundled CA (resource {@code caId}) and user CAs (if there is
     * no base-config), adds the bundled CA and user CAs to every trust-anchors block that lacks them, and
     * removes pin-sets. An already-patched file comes back unchanged.
     */
    static byte[] patchNsc(byte[] xml, int caId) throws IOException {
        if (caId < 0) throw new IOException("The bundled certificate resource is missing.");
        if (u16(xml, 0) != 0x0003) throw new IOException("network_security_config is not compiled XML.");
        int hs = u16(xml, 2);
        int poolSize = u32(xml, hs + 4);
        Pool pool = new Pool(slice(xml, hs, hs + poolSize));
        List<byte[]> chunks = new ArrayList<>();
        for (int p = hs + poolSize; p < xml.length; ) {
            int size = u32(xml, p + 4);
            chunks.add(slice(xml, p, p + size));
            p += size;
        }

        int sBase = pool.indexOrAdd("base-config");
        int sAnchors = pool.indexOrAdd("trust-anchors");
        int sCerts = pool.indexOrAdd("certificates");
        int sSrc = pool.indexOrAdd("src");
        int sSystem = pool.indexOrAdd("system");
        int sUser = pool.indexOrAdd("user");
        int sPinSet = pool.indexOf("pin-set");
        int sRoot = pool.indexOf("network-security-config");

        // Which trust-anchors blocks already trust user CAs / the bundled CA, and is there a base-config?
        boolean hasBase = false;
        List<Boolean> anchorHasUser = new ArrayList<>(), anchorHasCa = new ArrayList<>();
        int open = -1;
        for (byte[] c : chunks) {
            if (u16(c, 0) != XML_START) continue;
            int name = u32(c, 20);
            if (name == sBase) hasBase = true;
            if (name == sAnchors) {
                anchorHasUser.add(false);
                anchorHasCa.add(false);
                open = anchorHasUser.size() - 1;
            }
            if (name == sCerts && open >= 0 && refersTo(c, sSrc, sUser)) anchorHasUser.set(open, true);
            if (name == sCerts && open >= 0 && references(c, sSrc, caId)) anchorHasCa.set(open, true);
        }
        int[][] caAttr = {{sSrc, -1, 0x01, caId}};                   // src="@raw/reawakened_ca"

        List<byte[]> out = new ArrayList<>();
        int anchor = -1, skipDepth = 0;
        for (byte[] c : chunks) {
            int type = u16(c, 0);
            if (skipDepth > 0) {                                     // inside a removed pin-set
                if (type == XML_START) skipDepth++;
                if (type == XML_END) skipDepth--;
                continue;
            }
            if (type == XML_START && sPinSet >= 0 && u32(c, 20) == sPinSet) {
                skipDepth = 1;
                continue;
            }
            out.add(c);
            if (type != XML_START) continue;
            int name = u32(c, 20), line = u32(c, 8);
            if (name == sAnchors) {
                anchor++;
                if (!anchorHasCa.get(anchor)) {
                    out.add(start(line, sCerts, caAttr));
                    out.add(end(line, sCerts));
                }
                if (!anchorHasUser.get(anchor)) {
                    out.add(start(line, sCerts, new int[][]{{sSrc, sUser, 0x03, sUser}}));
                    out.add(end(line, sCerts));
                }
            }
            if (name == sRoot && !hasBase) {
                out.add(start(line, sBase, new int[0][]));
                out.add(start(line, sAnchors, new int[0][]));
                out.add(start(line, sCerts, new int[][]{{sSrc, sSystem, 0x03, sSystem}}));
                out.add(end(line, sCerts));
                out.add(start(line, sCerts, caAttr));
                out.add(end(line, sCerts));
                out.add(start(line, sCerts, new int[][]{{sSrc, sUser, 0x03, sUser}}));
                out.add(end(line, sCerts));
                out.add(end(line, sAnchors));
                out.add(end(line, sBase));
            }
        }

        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(pool.chunk, 0, pool.chunk.length);
        for (byte[] c : out) body.write(c, 0, c.length);
        byte[] h = slice(xml, 0, hs);
        put32(h, 4, hs + body.size());
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        all.write(h, 0, h.length);
        byte[] b = body.toByteArray();
        all.write(b, 0, b.length);
        return all.toByteArray();
    }

    /** True when the element has attribute attrName set to the string with pool index value. */
    private static boolean refersTo(byte[] c, int attrName, int value) {
        int attrStart = 16 + u16(c, 24), attrSize = u16(c, 26), count = u16(c, 28);
        for (int i = 0; i < count; i++) {
            int a = attrStart + attrSize * i;
            if (u32(c, a + 4) != attrName) continue;
            if (u32(c, a + 8) == value) return true;                                   // raw string value
            if ((c[a + 15] & 0xFF) == 0x03 && u32(c, a + 16) == value) return true;   // typed string value
        }
        return false;
    }

    /** True when the element has attribute attrName set to a reference to resource id. */
    private static boolean references(byte[] c, int attrName, int id) {
        int attrStart = 16 + u16(c, 24), attrSize = u16(c, 26), count = u16(c, 28);
        for (int i = 0; i < count; i++) {
            int a = attrStart + attrSize * i;
            if (u32(c, a + 4) == attrName && (c[a + 15] & 0xFF) == 0x01 && u32(c, a + 16) == id) return true;
        }
        return false;
    }

    /** attrs: {name, rawValue (-1 for none), dataType, data} */
    private static byte[] start(int line, int name, int[][] attrs) {
        ByteBuffer b = le(36 + 20 * attrs.length);
        b.putShort((short) XML_START).putShort((short) 16).putInt(36 + 20 * attrs.length);
        b.putInt(line).putInt(-1);
        b.putInt(-1).putInt(name);
        b.putShort((short) 20).putShort((short) 20).putShort((short) attrs.length);
        b.putShort((short) 0).putShort((short) 0).putShort((short) 0);
        for (int[] a : attrs) {
            b.putInt(-1).putInt(a[0]).putInt(a[1]);
            b.putShort((short) 8).put((byte) 0).put((byte) a[2]).putInt(a[3]);
        }
        return b.array();
    }

    private static byte[] end(int line, int name) {
        ByteBuffer b = le(24);
        b.putShort((short) XML_END).putShort((short) 16).putInt(24);
        b.putInt(line).putInt(-1);
        b.putInt(-1).putInt(name);
        return b.array();
    }
}
