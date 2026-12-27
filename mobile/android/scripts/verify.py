"""Verify the assembled demonstration APKs and stage only public build artifacts."""
import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
import shutil
import subprocess
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/35.0.0"
out = root / "build/artifacts"
out.mkdir(exist_ok=True, parents=True)
commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
icons = set()


def verify(condition, detail):
    if not condition:
        raise SystemExit("APK verification failed for " + detail)


for slug, display, suffix in [("xyz", "XYZ Fashion", "1"), ("abc", "ABC Electronics", "2")]:
    apk = root / f"app/build/outputs/apk/{slug}/debug/app-{slug}-debug.apk"
    package = "online.zaysine.shops." + slug + ".debug"
    uuid = "00000003-0000-4000-8000-00000000000" + suffix
    signing = subprocess.check_output([tools / "apksigner", "verify", "--print-certs", apk], text=True)
    verify("CN=Android Debug" in signing, "debug certificate")
    manifest = subprocess.check_output([tools / "aapt", "dump", "badging", apk], text=True)
    for expected in [f"package: name='{package}' versionCode='10' versionName='1.0.0'",
                     f"application-label:'{display}'", "application-debuggable",
                     "launchable-activity: name='online.zaysine.customer.MainActivity'"]:
        verify(expected in manifest, expected)
    with ZipFile(apk) as archive:
        mark = archive.read("res/drawable/mark.xml")
        verify(mark and mark not in icons, "unique launcher artwork")
        icons.add(mark)
        for qualifier in ["-v26", "-v33"]:
            verify(archive.read(f"res/mipmap-anydpi{qualifier}/launcher.xml"), "adaptive icon")
        dex = b"".join(archive.read(n) for n in archive.namelist() if n.endswith(".dex"))
        for expected in [uuid, package.removesuffix(".debug"), slug + ".localhost", "online/zaysine/customer/CustomerModel"]:
            verify(expected.encode() in dex, expected)
        verify(b"Sample stores" in dex and sum(n.endswith(".webp") and "/shop" in n for n in archive.namelist()) >= 64, "isolated debug catalogue")
        verify(b"00000003-0000-4000-8000-00000000000" + (b"2" if suffix == "1" else b"1") not in dex, "identity isolation")
        verify(not any(x in dex for x in [b"BEGIN PRIVATE KEY", b"postgres://", b"FIXTURE_PASSWORD"]), "credential markers")
        verify(not any(x.endswith((".jks", ".keystore", ".env", ".pem")) for x in archive.namelist()), "sensitive files")
    dest = out / f"ZaySine-{display.replace(' ', '-')}-debug-{commit[:12]}.apk"
    shutil.copyfile(apk, dest)
    metadata = dict(commit=commit, package=package, applicationId=uuid, displayName=display,
                    versionCode=10, versionName="1.0.0", demonstration="opt-in sample stores only", engine="2.0.0", channel="debug", bytes=dest.stat().st_size,
                    verifiedAt=datetime.now(timezone.utc).isoformat(),
                    sha256=hashlib.sha256(dest.read_bytes()).hexdigest())
    dest.with_suffix(".json").write_text(json.dumps(metadata, indent=2) + "\n")
    print(dest.name, metadata["bytes"], metadata["sha256"])
