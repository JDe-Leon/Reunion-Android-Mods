package com.ff7ec.reunion;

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
 * Patches the game's base APK so Unity trusts the private server CA, then re-signs APKs.
 *
 * Unity on Android asks Java's default trust manager for getAcceptedIssuers() and verifies with
 * its own TLS code. That list comes from the network security config's base-config only, so the
 * CA has to be there. This adds the CA as a raw resource (res/raw/ff7ec_ca.cer) and lists it in
 * a base-config next to the system CAs, plus in every existing trust-anchors block.
 *
 * Plain Java with no Android APIs, so it can be run and checked on a PC.
 */
public final class GamePatcher {

    public static final String CA_NAME = "ff7ec_ca";
    public static final String CA_PATH = "res/raw/ff7ec_ca.cer";
    private static final String ARSC = "resources.arsc";
    private static final String NSC_NAME = "network_security_config";

    public interface Progress {
        void step(String message);
    }

    private GamePatcher() {
    }

    // ------------------------------------------------------------------------------------ APKs

    /** Writes an unsigned copy of {@code in} with the CA added and trusted. */
    public static void patchBase(File in, File out, byte[] caDer, Progress progress) throws IOException {
        patchBase(in, out, caDer, null, null, progress);
    }

    /** Where the de-protected EntryApplication finds the mod script in the base APK (a Java resource). */
    public static final String MOD_SCRIPT = "ffecmods/ffec-mods.js";

    /**
     * As above, and when {@code deprotectDex} is non-null it also de-protects the game by replacing classes8.dex
     * (the packer stub) with it: a rebuilt EntryApplication that never loads the anti-tamper library and that
     * fills in the string table it used to. It is made for the game's final build (4.0.x). When {@code modScript}
     * is non-null it is added as {@link #MOD_SCRIPT}: the de-protected EntryApplication copies it to the game's
     * files and the mod loader added by {@link #addEntries} runs it.
     */
    public static void patchBase(File in, File out, byte[] caDer, byte[] deprotectDex, byte[] modScript,
                                 Progress progress) throws IOException {
        try (ZipFile zin = new ZipFile(in)) {
            byte[] arsc = readEntry(zin, ARSC);
            Arsc table = new Arsc(arsc);
            String nscPath = table.filePath("xml", NSC_NAME);
            if (nscPath == null) {
                throw new IOException("The game has no network_security_config; this version isn't supported.");
            }
            int caId = table.addRawFile(CA_NAME, CA_PATH);
            byte[] newArsc = table.build();
            byte[] newNsc = patchNsc(readEntry(zin, nscPath), caId);

            progress.step("Rewriting the game package");
            try (Counting counter = new Counting(new FileOutputStream(out));
                 ZipOutputStream zout = new ZipOutputStream(counter)) {
                Enumeration<? extends ZipEntry> en = zin.entries();
                byte[] buf = new byte[1 << 16];
                while (en.hasMoreElements()) {
                    ZipEntry e = en.nextElement();
                    String name = e.getName();
                    if (isSignatureFile(name) || name.equals(CA_PATH) || name.equals(MOD_SCRIPT)) continue;
                    if (name.equals(ARSC)) {
                        putStored(zout, counter, name, newArsc);
                    } else if (name.equals(nscPath)) {
                        putStored(zout, counter, name, newNsc);
                    } else if (deprotectDex != null && name.equals("classes8.dex")) {
                        putStored(zout, counter, name, deprotectDex);   // de-protect: swap the packer stub dex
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
                putStored(zout, counter, CA_PATH, caDer);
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

    /** True when the base APK carries the client mods script (patched by 1.7 or later). */
    public static boolean hasMods(File base) {
        try (ZipFile z = new ZipFile(base)) {
            return z.getEntry(MOD_SCRIPT) != null;
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    /** True when the base APK already has the CA resource and every trust rule lists it. */
    public static boolean isPatched(File base) {
        try (ZipFile z = new ZipFile(base)) {
            Arsc table = new Arsc(readEntry(z, ARSC));
            String nscPath = table.filePath("xml", NSC_NAME);
            int caId = table.resourceId("raw", CA_NAME);
            if (nscPath == null || caId < 0) return false;
            byte[] nsc = readEntry(z, nscPath);
            return java.util.Arrays.equals(nsc, patchNsc(nsc, caId));
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    /** v2 + v3 signature (all of the game's targets are Android 7+, so no v1 is needed). */
    public static void sign(File in, File out, PrivateKey key, X509Certificate cert) throws Exception {
        ApkSigner.SignerConfig signer =
                new ApkSigner.SignerConfig.Builder("REUNION", key, Collections.singletonList(cert)).build();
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
        private final int pkgId;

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
            pkgId = 0x7F;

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

        /** File path of a default-config file resource such as xml/network_security_config. */
        String filePath(String type, String name) {
            int t = typeId(type), key = keyPool.indexOf(name);
            if (t < 0 || key < 0) return null;
            int ci = defaultTypeChunk(t);
            if (ci < 0) return null;
            byte[] c = pkgChunks.get(ci);
            int start = u32(c, 16);
            for (int off : entries(c).values()) {
                int abs = start + off;
                if (entryKey(c, abs) != key) continue;
                int flags = u16(c, abs + 2);
                if ((flags & 0x08) != 0) return global.strings.get(u32(c, abs + 4));
                int v = abs + u16(c, abs);                          // Res_value after the entry header
                if ((c[v + 3] & 0xFF) == 0x03) return global.strings.get(u32(c, v + 4));
            }
            return null;
        }

        /** ID of a default-config resource, or -1. */
        int resourceId(String type, String name) {
            int t = typeId(type), key = keyPool.indexOf(name);
            if (t < 0 || key < 0) return -1;
            int ci = defaultTypeChunk(t);
            if (ci < 0) return -1;
            byte[] c = pkgChunks.get(ci);
            int start = u32(c, 16);
            for (java.util.Map.Entry<Integer, Integer> e : entries(c).entrySet()) {
                if (entryKey(c, start + e.getValue()) == key) return (pkgId << 24) | (t << 16) | e.getKey();
            }
            return -1;
        }

        /** Adds raw/{name} -> path in the default config (or finds it) and returns its resource ID. */
        int addRawFile(String name, String path) throws IOException {
            int existing = resourceId("raw", name);
            if (existing >= 0) return existing;
            int t = typeId("raw");
            if (t < 0) throw new IOException("The game has no raw resources; this version isn't supported.");
            int ci = defaultTypeChunk(t);
            if (ci < 0) throw new IOException("The game has no default raw resources; this version isn't supported.");
            byte[] c = pkgChunks.get(ci);
            TreeMap<Integer, Integer> map = entries(c);

            int specIdx = -1;
            for (int i = 0; i < pkgChunks.size(); i++) {
                byte[] s = pkgChunks.get(i);
                if (u16(s, 0) == 0x0202 && (s[8] & 0xFF) == t) specIdx = i;
            }
            if (specIdx < 0) throw new IOException("No raw type spec in resources.arsc.");
            byte[] spec = pkgChunks.get(specIdx);
            int index = u32(spec, 12);                                // the new entry goes at the end

            int key = keyPool.indexOrAdd(name);
            int value = global.indexOrAdd(path);

            // typeSpec: one more (zero) config-change flag.
            byte[] ns = new byte[spec.length + 4];
            System.arraycopy(spec, 0, ns, 0, spec.length);
            put32(ns, 4, ns.length);
            put32(ns, 12, index + 1);
            pkgChunks.set(specIdx, ns);

            // type: rebuild offsets and add the entry at the end of the entry data.
            int hs = u16(c, 2), flags = c[9] & 0xFF, start = u32(c, 16);
            byte[] data = slice(c, start, c.length);
            ByteBuffer entry = le(16);
            entry.putShort((short) 8).putShort((short) 0).putInt(key);
            entry.putShort((short) 8).put((byte) 0).put((byte) 0x03).putInt(value);
            map.put(index, data.length);

            boolean sparse = (flags & 0x01) != 0;
            boolean off16 = (flags & 0x02) != 0 && (data.length + 16) / 4 < 0xFFFF;
            if (!off16) flags &= ~0x02;
            int count = sparse ? map.size() : index + 1;
            int arrBytes = sparse ? 4 * count : (off16 ? 2 * count : 4 * count);
            int newStart = align4(hs + arrBytes);
            byte[] n = new byte[newStart + data.length + 16];
            System.arraycopy(c, 0, n, 0, hs);
            if (sparse) {
                int k = 0;
                for (java.util.Map.Entry<Integer, Integer> e : map.entrySet()) {
                    put16(n, hs + 4 * k, e.getKey());
                    put16(n, hs + 4 * k + 2, e.getValue() / 4);
                    k++;
                }
            } else {
                for (int i = 0; i < count; i++) {
                    Integer off = map.get(i);
                    if (off16) put16(n, hs + 2 * i, off == null ? 0xFFFF : off / 4);
                    else put32(n, hs + 4 * i, off == null ? -1 : off);
                }
            }
            System.arraycopy(data, 0, n, newStart, data.length);
            System.arraycopy(entry.array(), 0, n, newStart + data.length, 16);
            n[9] = (byte) flags;
            put32(n, 4, n.length);
            put32(n, 12, count);
            put32(n, 16, newStart);
            pkgChunks.set(ci, n);

            return (pkgId << 24) | (t << 16) | index;
        }

        byte[] build() {
            ByteArrayOutputStream pkg = new ByteArrayOutputStream();
            byte[] ph = pkgHeader.clone();
            int typeOff = ph.length;
            int keyOff = typeOff + typePool.chunk.length;
            put32(ph, 268, typeOff);
            put32(ph, 276, keyOff);
            int pkgSize = keyOff + keyPool.chunk.length;
            for (byte[] c : pkgChunks) pkgSize += c.length;
            put32(ph, 4, pkgSize);
            pkg.write(ph, 0, ph.length);
            pkg.write(typePool.chunk, 0, typePool.chunk.length);
            pkg.write(keyPool.chunk, 0, keyPool.chunk.length);
            for (byte[] c : pkgChunks) pkg.write(c, 0, c.length);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] h = header.clone();
            int total = h.length + global.chunk.length + pkg.size();
            for (byte[] c : trailing) total += c.length;
            put32(h, 4, total);
            out.write(h, 0, h.length);
            out.write(global.chunk, 0, global.chunk.length);
            byte[] p = pkg.toByteArray();
            out.write(p, 0, p.length);
            for (byte[] c : trailing) out.write(c, 0, c.length);
            return out.toByteArray();
        }
    }

    // ------------------------------------------------------------- network_security_config.xml

    private static final int XML_START = 0x0102, XML_END = 0x0103;

    /**
     * Adds a base-config trusting system CAs + the bundled CA (if there is no base-config), adds the
     * bundled CA to every trust-anchors block that lacks it, and removes pin-sets.
     */
    static byte[] patchNsc(byte[] xml, int caId) throws IOException {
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
        int sPinSet = pool.indexOf("pin-set");
        int sRoot = pool.indexOf("network-security-config");

        // Which trust-anchors blocks already list the CA, and is there a base-config?
        boolean hasBase = false;
        List<Boolean> anchorHasCa = new ArrayList<>();
        int open = -1;
        for (byte[] c : chunks) {
            if (u16(c, 0) != XML_START) continue;
            int name = u32(c, 20);
            if (name == sBase) hasBase = true;
            if (name == sAnchors) {
                anchorHasCa.add(false);
                open = anchorHasCa.size() - 1;
            }
            if (name == sCerts && open >= 0 && refersTo(c, sSrc, caId)) anchorHasCa.set(open, true);
        }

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
            if (name == sAnchors && !anchorHasCa.get(++anchor)) {
                out.add(start(line, sCerts, new int[][]{{sSrc, -1, 0x01, caId}}));
                out.add(end(line, sCerts));
            }
            if (name == sRoot && !hasBase) {
                out.add(start(line, sBase, new int[0][]));
                out.add(start(line, sAnchors, new int[0][]));
                out.add(start(line, sCerts, new int[][]{{sSrc, sSystem, 0x03, sSystem}}));
                out.add(end(line, sCerts));
                out.add(start(line, sCerts, new int[][]{{sSrc, -1, 0x01, caId}}));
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

    private static boolean refersTo(byte[] c, int attrName, int resId) {
        int attrStart = 16 + u16(c, 24), attrSize = u16(c, 26), count = u16(c, 28);
        for (int i = 0; i < count; i++) {
            int a = attrStart + attrSize * i;
            if (u32(c, a + 4) == attrName && (c[a + 15] & 0xFF) == 0x01 && u32(c, a + 16) == resId) return true;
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
