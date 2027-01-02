"""Inspect a development output using the SDK, JDK and bundletool."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from zipfile import ZipFile


def run(*args):
    return subprocess.check_output(args, text=True, timeout=180)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def fingerprint(*args):
    value = run("keytool", *args)
    return re.search(r"SHA256: ([A-Fa-f0-9:]+)", value)[1].replace(":", "").lower()


root = Path(sys.argv[1])
m = json.loads((root / "manifest.json").read_text())
tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/35.0.0"
home = Path(os.getenv("ANDROID_USER_HOME", Path.home() / ".android"))
expected = m.get("signing",{}).get("certificate") or os.getenv("BUILD_CERTIFICATE") or fingerprint(
    "-list", "-v", "-keystore", home / "debug.keystore",
    "-alias", "androiddebugkey", "-storepass", "android")
unsigned = sys.argv[2:] == ["--unsigned"]
if unsigned:
    require(m["signing"]["managed"] and m["origin"], "Wrong signing mode")
for kind in m["outputs"]:
    apk = kind == "APK"
    file = root / ("build/outputs/apk/custom/debug/app-custom-debug.apk" if apk
                   else "build/outputs/bundle/customDebug/app-custom-debug.aab")
    if apk:
        if not unsigned:
            signature = run(tools / "apksigner", "verify", "--print-certs", file)
            require(re.findall(r"certificate SHA-256 digest: (\w+)", signature) == [expected], "APK certificate")
        info = run(tools / "aapt", "dump", "badging", file)
        for field in [f"package: name='{m['installation']}' versionCode='{m['versionCode']}' versionName='{m['versionName']}'",
                      f"application-label:'{m['name']}'", "sdkVersion:'26'", "targetSdkVersion:'36'",
                      "application-debuggable", "launchable-activity: name='online.zaysine.customer.MainActivity'"]:
            require(field in info, field)
    else:
        bundle = ["java", "-jar", os.environ["BUNDLETOOL"]]
        run(*bundle, "validate", "--bundle", file)
        manifest = ET.fromstring(run(*bundle, "dump", "manifest", "--bundle", file))
        android = "{http://schemas.android.com/apk/res/android}"
        require(manifest.get("package") == m["installation"] and
                manifest.get(android+"versionCode") == str(m["versionCode"]) and
                manifest.get(android+"versionName") == m["versionName"], "Bundle identity")
        if not unsigned:
            result = run("jarsigner", "-verify", file)
            require("jar verified." in result and "unsigned entries" not in result, "Bundle signature")
            require(fingerprint("-printcert", "-jarfile", file) == expected, "Bundle certificate")
    with ZipFile(file) as archive:
        names = archive.namelist()
        require(sum(i.file_size for i in archive.infolist()) <= 500000000, "Expansion")
        if unsigned:
            require(not any(n.upper().startswith("META-INF/") and n.upper().endswith((".SF",".RSA",".EC",".DSA")) for n in names), "Unexpected signature")
        require(not archive.testzip() and len(set(names)) == len(names), "Archive")
        require(sum(n.endswith("/mark.png") for n in names) >= 5, "Icons")
        private_suffixes = (".jks", ".keystore", ".p12", ".pfx", ".pass", ".password", ".env", ".pem", ".key")
        require(not any(n.lower().endswith(private_suffixes) or Path(n).name.lower() == "password"
                        for n in names), "Secrets")
        dex = b"".join(archive.read(n) for n in names if n.endswith(".dex"))
        for field in [m["appId"], m["storeId"], m["package"], m["domain"] if m.get("origin") else m["slug"]+".localhost",
                      m.get("origin","http://localhost:3030"), m["template"]]:
            require(field.encode() in dex, field)
print(expected)
