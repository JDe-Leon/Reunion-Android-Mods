package com.ff7ec.reawakened

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.os.Build
import android.os.StatFs
import android.widget.Toast
import java.io.File
import java.security.PrivateKey
import java.security.cert.X509Certificate

/** Finds the installed game, builds a patched copy of it, and hands it to Android's installer. */
object GameSetup {
    const val GAME = "com.square_enix.android_googleplay.ff7ecww"

    /** The mod loader's config: run the script the de-protected EntryApplication puts in the game's files. */
    private const val MOD_CONFIG =
        """{"interaction":{"type":"script","path":"/data/data/$GAME/files/ffec-mods.js"}}"""

    private fun asset(c: Context, name: String): ByteArray? =
        try { c.assets.open(name).use { it.readBytes() } } catch (_: Exception) { null }

    enum class State { MISSING, ORIGINAL, PATCHED_OLD, PATCHED }

    /** Last install outcome, shown by the activity when it comes back to the front. */
    @Volatile var lastResult: String? = null

    /**
     * Set by the visible screen, so an install result updates it at once. Android often reports the result after
     * the screen has already come back to the front, where onResume can't see it yet.
     */
    @Volatile var onResult: (() -> Unit)? = null

    fun patchedDir(c: Context) = File(c.filesDir, "patched")

    fun state(c: Context): State {
        val info = try {
            c.packageManager.getApplicationInfo(GAME, 0)
        } catch (_: PackageManager.NameNotFoundException) {
            return State.MISSING
        }
        if (!signedByUs(c)) return State.ORIGINAL
        return if (GamePatcher.embeddedCa(File(info.sourceDir)) != null) State.PATCHED else State.PATCHED_OLD
    }

    /** The PC certificate the installed game was patched to trust, or null. */
    fun patchedCa(c: Context): ByteArray? = try {
        GamePatcher.embeddedCa(File(c.packageManager.getApplicationInfo(GAME, 0).sourceDir))
    } catch (_: PackageManager.NameNotFoundException) {
        null
    }

    /** True when the installed game carries this app's patch signature, so a new patch updates it in place. */
    fun signedByUs(c: Context): Boolean {
        val ours = try {
            key(c).second.encoded
        } catch (_: Exception) {
            return false
        }
        return try {
            val pm = c.packageManager
            val sigs = if (Build.VERSION.SDK_INT >= 28) {
                pm.getPackageInfo(GAME, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(GAME, PackageManager.GET_SIGNATURES).signatures
            }
            sigs?.any { it.toByteArray().contentEquals(ours) } == true
        } catch (_: Exception) {
            false
        }
    }

    private var cachedKey: Pair<PrivateKey, X509Certificate>? = null

    /** This phone's own patch signing key, made on first use (see PatchKey). */
    @Synchronized
    private fun key(c: Context): Pair<PrivateKey, X509Certificate> {
        cachedKey?.let { return it }
        val entry = PatchKey.loadOrCreate(File(c.noBackupFilesDir, "patch_key.p12"))
        return (entry.privateKey to (entry.certificate as X509Certificate)).also { cachedKey = it }
    }

    fun hasPatchedFiles(c: Context) = File(patchedDir(c), "ready").isFile

    /**
     * Copies the installed game's APKs, patches the base to trust the PC certificate [caDer] and signs all of
     * them. Runs on a worker thread.
     */
    fun build(c: Context, caDer: ByteArray, progress: (String) -> Unit) {
        val info = c.packageManager.getApplicationInfo(GAME, 0)
        val sources = listOf(File(info.sourceDir)) + (info.splitSourceDirs ?: emptyArray()).map { File(it) }
        val out = patchedDir(c)
        out.deleteRecursively()
        out.mkdirs()

        val need = sources.sumOf { it.length() } + sources[0].length() + (50L shl 20)
        val free = StatFs(out.path).availableBytes
        if (free < need) {
            throw IllegalStateException(
                "Not enough free space: about ${need shr 20} MB is needed, ${free shr 20} MB is free."
            )
        }

        val (pk, cert) = key(c)

        progress("De-protecting and building your PC's certificate into the game…")
        val unsigned = File(out, "base.unsigned")
        // De-protect dex bundled in assets/deprotect (version-specific, EoS build). Null -> cert-only patch.
        val deprotectDex = try {
            c.assets.open("deprotect/classes8.dex").use { it.readBytes() }
        } catch (_: Exception) {
            null
        }
        // Mods (assets/mods): the script goes in the base, the loader (a Frida gadget) and its config in the arm64
        // split. They need the de-protect: the old EntryApplication never loads them.
        val modScript = if (deprotectDex == null) null else asset(c, "mods/ffec-mods.js")
        val modLoader = if (modScript == null) null else asset(c, "mods/libffecmods.so")
        GamePatcher.patchBase(sources[0], unsigned, caDer, deprotectDex, modScript) { progress("$it…") }
        progress("Signing the game…")
        GamePatcher.sign(unsigned, File(out, "base.apk"), pk, cert)
        unsigned.delete()

        sources.drop(1).forEachIndexed { i, src ->
            progress("Signing game data (${i + 1} of ${sources.size - 1})…")
            if (modLoader != null && src.name.contains("arm64_v8a")) {
                val split = File(out, "${src.name}.unsigned")
                GamePatcher.addEntries(src, split, mapOf(
                    "lib/arm64-v8a/libffecmods.so" to modLoader,
                    "lib/arm64-v8a/libffecmods.config.so" to MOD_CONFIG.toByteArray()
                ))
                GamePatcher.sign(split, File(out, src.name), pk, cert)
                split.delete()
            } else {
                GamePatcher.sign(src, File(out, src.name), pk, cert)
            }
        }
        File(out, "ready").writeText(info.sourceDir)
    }

    /** Installs the patched APKs as one session. Android asks the user to confirm. */
    fun install(c: Context) {
        val files = patchedDir(c).listFiles { f -> f.name.endsWith(".apk") }?.sortedBy { it.name != "base.apk" }
            ?: throw IllegalStateException("The patched files are missing; patch the game again.")
        val installer = c.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(GAME)
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            for (f in files) {
                f.inputStream().use { input ->
                    s.openWrite(f.name, 0, f.length()).use { out ->
                        input.copyTo(out, 1 shl 16)
                        s.fsync(out)
                    }
                }
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val pi = PendingIntent.getBroadcast(c, id, Intent(c, InstallReceiver::class.java), flags)
            s.commit(pi.intentSender)
        }
    }
}

class InstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            PackageInstaller.STATUS_SUCCESS -> {
                GameSetup.patchedDir(context).deleteRecursively()
                GameSetup.lastResult = "Game patched. " +
                    (if (DnsVpnService.running) "Fully close" else "Switch on “Connect to my PC” above, then fully close") +
                    " the game if it is open, reopen it and tap the title screen."
                Toast.makeText(context, "Game patched", Toast.LENGTH_LONG).show()
            }
            else -> {
                val msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "unknown error"
                GameSetup.lastResult = "Install didn't finish: $msg"
                Toast.makeText(context, "Install didn't finish: $msg", Toast.LENGTH_LONG).show()
            }
        }
        GameSetup.onResult?.invoke()           // receivers run on the main thread
    }
}
