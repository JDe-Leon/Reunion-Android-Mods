package com.ff7ec.reunion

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
import java.security.KeyStore
import java.security.PrivateKey
import java.security.cert.X509Certificate

/** Finds the installed game, builds a patched copy of it, and hands it to Android's installer. */
object GameSetup {
    const val GAME = "com.square_enix.android_googleplay.ff7ecww"
    private const val KEY_PASS = "ff7ec-reunion"
    private const val KEY_ALIAS = "reunion"

    /** The mod loader's config: run the script the de-protected EntryApplication puts in the game's files. */
    private const val MOD_CONFIG =
        """{"interaction":{"type":"script","path":"/data/data/$GAME/files/ffec-mods.js"}}"""

    private fun asset(c: Context, name: String): ByteArray? =
        try { c.assets.open(name).use { it.readBytes() } } catch (_: Exception) { null }

    /** True when this app carries the de-protect and the mods (a game patched without them gets offered a re-patch). */
    private fun bundlesMods(c: Context) = try { c.assets.list("mods")?.contains("ffec-mods.js") == true } catch (_: Exception) { false }

    enum class State { MISSING, ORIGINAL, PATCHED_OLD, PATCHED }

    /** Last install outcome, shown by the activity when it comes back to the front. */
    @Volatile var lastResult: String? = null

    fun patchedDir(c: Context) = File(c.filesDir, "patched")

    fun state(c: Context): State {
        val info = try {
            c.packageManager.getApplicationInfo(GAME, 0)
        } catch (_: PackageManager.NameNotFoundException) {
            return State.MISSING
        }
        if (!signedByUs(c)) return State.ORIGINAL
        val base = File(info.sourceDir)
        if (!GamePatcher.isPatched(base)) return State.PATCHED_OLD
        // Patched by 1.6 or older: trusts the server but has no mods yet.
        return if (bundlesMods(c) && !GamePatcher.hasMods(base)) State.PATCHED_OLD else State.PATCHED
    }

    fun signedByUs(c: Context): Boolean {
        val ours = key(c).second.encoded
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

    @Synchronized
    private fun key(c: Context): Pair<PrivateKey, X509Certificate> {
        cachedKey?.let { return it }
        val ks = KeyStore.getInstance("PKCS12")
        c.assets.open("patch_key.p12").use { ks.load(it, KEY_PASS.toCharArray()) }
        return ((ks.getKey(KEY_ALIAS, KEY_PASS.toCharArray()) as PrivateKey) to
            (ks.getCertificate(KEY_ALIAS) as X509Certificate)).also { cachedKey = it }
    }

    fun hasPatchedFiles(c: Context) = File(patchedDir(c), "ready").isFile

    /** Copies the installed game's APKs, patches the base and signs all of them. Runs on a worker thread. */
    fun build(c: Context, progress: (String) -> Unit) {
        val info = c.packageManager.getApplicationInfo(GAME, 0)
        val sources = listOf(File(info.sourceDir)) + (info.splitSourceDirs ?: emptyArray()).map { File(it) }
        val out = patchedDir(c)
        out.deleteRecursively()
        out.mkdirs()

        val need = sources.sumOf { it.length() } + sources[0].length() + (100L shl 20)
        val free = StatFs(out.path).availableBytes
        if (free < need) {
            throw IllegalStateException(
                "Not enough free space: about ${need shr 20} MB is needed, ${free shr 20} MB is free."
            )
        }

        val (pk, cert) = key(c)
        val ca = c.resources.openRawResource(R.raw.ff7ec_ca).use { it.readBytes() }

        // De-protect (assets/deprotect, made for the game's final build) and mods (assets/mods): the script goes in
        // the base, the loader (a Frida gadget) and its config in the arm64 split. The mods need the de-protect: the
        // game's own start-up class never loads them.
        val deprotectDex = asset(c, "deprotect/classes8.dex")
        val modScript = if (deprotectDex == null) null else asset(c, "mods/ffec-mods.js")
        val modLoader = if (modScript == null) null else asset(c, "mods/libffecmods.so")

        progress("Adding the private server certificate and the mods…")
        val unsigned = File(out, "base.unsigned")
        GamePatcher.patchBase(sources[0], unsigned, ca, deprotectDex, modScript) { progress("$it…") }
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
    /**
     * The display the app is on. Android's install prompt opens there: MuMu and other multi-window setups give
     * each app its own display, and a prompt started without one lands in a window the player never sees.
     */
    @Volatile var displayId = -1

    private fun displayOf(c: Context): Int = try {
        when {
            c !is android.app.Activity -> -1
            Build.VERSION.SDK_INT >= 30 -> c.display?.displayId ?: -1
            else -> @Suppress("DEPRECATION") c.windowManager.defaultDisplay.displayId
        }
    } catch (_: Exception) {
        -1
    }

    /** Starts [i] on the app's display when it isn't the main one, else as usual. */
    fun startOnAppDisplay(c: Context, i: Intent) {
        val id = displayId
        if (id > 0 && Build.VERSION.SDK_INT >= 26) {
            try {
                c.startActivity(i, android.app.ActivityOptions.makeBasic().setLaunchDisplayId(id).toBundle())
                return
            } catch (_: Exception) {
                // not allowed there: fall back to the default
            }
        }
        c.startActivity(i)
    }

    fun install(c: Context) {
        displayId = displayOf(c)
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
                GameSetup.startOnAppDisplay(context, confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            PackageInstaller.STATUS_SUCCESS -> {
                GameSetup.patchedDir(context).deleteRecursively()
                GameSetup.lastResult = "Game patched. Switch on “Private server” and open the game."
                Toast.makeText(context, "Game patched", Toast.LENGTH_LONG).show()
                showApp(context)
            }
            else -> {
                val msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "unknown error"
                GameSetup.lastResult = "Install didn't finish: $msg"
                Toast.makeText(context, "Install didn't finish: $msg", Toast.LENGTH_LONG).show()
                showApp(context)
            }
        }
    }

    /**
     * Brings the app back to the front so its screen rechecks the game. The result can come in after the app
     * was already shown again (Play Protect's scan, a slow install), and until then it still said "not installed".
     * Android ignores this if the app isn't on screen; it rechecks when it's next opened anyway.
     */
    private fun showApp(context: Context) {
        try {
            GameSetup.startOnAppDisplay(context, Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        } catch (_: Exception) {
        }
    }
}
