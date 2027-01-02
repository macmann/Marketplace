import java.nio.file.*;
import java.security.*;
import java.io.*;
import java.util.*;

// Source-file launcher on the protected runner. Report only fixed exit statuses.
class PreviewKey {
    public static void main(String[] args) {
        try {
            System.exit(check());
        } catch (Exception ignored) {
            System.exit(16);
        }
    }

    static int check() throws Exception {
        var env = System.getenv();
        var file = Path.of(env.get("BUILD_KEYSTORE"));
        char[] password = Files.readString(Path.of(env.get("BUILD_PASSWORD_FILE")))
            .replaceFirst("[\\r\\n]+$", "").toCharArray();
        // Inspect structure separately before attempting integrity verification.
        var store = KeyStore.getInstance(env.get("BUILD_STORE_TYPE"));
        try (var stream = Files.newInputStream(file)) {
            store.load(stream, null);
        } catch (IOException invalid) { return 11; }
        try (var stream = Files.newInputStream(file)) {
            store.load(stream, password);
        } catch (IOException invalid) {
            return invalid.getCause() instanceof UnrecoverableKeyException ? 12 : 11;
        }
        var alias = env.get("BUILD_KEY_ALIAS");
        if (!store.containsAlias(alias)) return 13;
        if (!store.isKeyEntry(alias)) return 14;
        try {
            if (!(store.getKey(alias,password) instanceof PrivateKey)) return 14;
        } catch (UnrecoverableKeyException invalid) { return 14; }
        var cert = store.getCertificate(alias);
        if (cert == null) return 14;
        var digest = MessageDigest.getInstance("SHA-256").digest(cert.getEncoded());
        return HexFormat.of().formatHex(digest).equals(env.get("BUILD_CERTIFICATE")) ? 0 : 15;
    }
}
