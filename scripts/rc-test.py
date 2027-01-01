"""Offline engineering sign-off for disposable wl_test binaries only."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
from uuid import UUID, uuid4
from xml.etree import ElementTree
from zipfile import ZipFile

os.umask(0o077)
root = Path(os.environ["RC_DIRECTORY"]).resolve()
android = Path("mobile/android").resolve()
origin = "https://uat.zaysine.invalid"
tools = Path(os.environ["ANDROID_HOME"]) / "build-tools/35.0.0"
bundle = ["java", "-jar", os.environ["BUNDLETOOL"]]
purposes = {"apk": "direct-test", "aab": "upload-test"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def run(*args, binary=False):
    return subprocess.check_output(args, text=not binary, timeout=600)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def binding(shop):
    if shop == "merchant":
        return dict(app=str(UUID((root / "merchant-id").read_text().strip())),
                    package="online.zaysine.merchant", previous=10)
    spec = json.loads((root / shop / "binding.json").read_text())
    require(spec["slug"] == shop and spec["package"] == "online.zaysine.shops." + shop,
            "Unexpected application")
    UUID(spec["app"])
    UUID(spec["store"])
    return spec


def check(file, ext, identity, code, pin, expected_origin=origin):
    apk = ext == "apk"
    if apk:
        output = run(tools / "apksigner", "verify", "--print-certs", file)
        require(re.findall(r"certificate SHA-256 digest: (\w+)", output) == [pin], "APK certificate")
        info = run(tools / "aapt", "dump", "badging", file)
        require("targetSdkVersion:'36'" in info and "application-debuggable" not in info and
                f"package: name='{identity['package']}' versionCode='{code}'" in info,
                "APK identity or debug flag")
        tree = run(tools / "aapt", "dump", "xmltree", file, "AndroidManifest.xml")
        for flag in ["debuggable", "usesCleartextTraffic", "allowBackup"]:
            require(not re.search("android:" + flag + r".*0xffffffff", tree), flag)
    else:
        run(*bundle, "validate", "--bundle", file)
        manifest = ElementTree.fromstring(run(*bundle, "dump", "manifest", "--bundle", file))
        ns = "{http://schemas.android.com/apk/res/android}"
        require(manifest.get("package") == identity["package"] and
                manifest.get(ns+"versionCode") == str(code), "AAB identity")
        require(manifest.find("uses-sdk").get(ns+"targetSdkVersion") == "36", "Target SDK")
        app = manifest.find("application")
        for flag in ["debuggable", "usesCleartextTraffic", "allowBackup"]:
            require(app.get(ns+flag, "false") == "false", flag)
        output = run("jarsigner", "-verify", file)
        require("jar verified." in output and "unsigned entries" not in output, "AAB signature")
        cert = run("keytool", "-printcert", "-jarfile", file)
        require(re.findall("SHA256: ([A-Fa-f0-9:]+)", cert) ==
                [":".join(re.findall("..", pin.upper()))], "AAB signer")
    with ZipFile(file) as z:
        names = z.namelist()
        require(not z.testzip() and len(names) == len(set(names)), "Archive integrity")
        require(not any(n.endswith((".jks", ".pem", ".keystore", ".env")) for n in names), "Secret file")
        dex = b"".join(z.read(n) for n in names if n.endswith(".dex"))
        for field in [identity["app"], identity.get("store", ""), expected_origin, identity["package"]]:
            require(field.encode() in dex, "Unexpected application binding")
        for marker in [b"http://localhost:3030", b"10.0.2.2:3030", b"Lonline/zaysine/customer/PreviewActivity;",
                       b"@wl.invalid", b"00000003-0000-4000-8000-000000000003"]:
            require(marker not in dex, "Development content")


def process(shop, mode, code):
    identity = binding(shop)
    folder = root / ("private-" + shop)
    registry = folder / "test.json"
    if mode == "init":
        folder.mkdir(mode=0o700)
        pins = {}
        for use in purposes.values():
            path = folder / use
            password = folder / (use + ".pass")
            password.write_text(secrets.token_hex(24))
            run("keytool", "-genkeypair", "-alias", use, "-keystore", path,
                "-storepass:file", password, "-keyalg", "RSA", "-keysize", "2048",
                "-validity", "60", "-dname", "CN=Disposable WL14 " + shop + " " + use)
            pins[use] = digest(run("keytool", "-exportcert", "-keystore", path, "-alias", use,
                                   "-storepass:file", password, binary=True))
        registry.write_text(json.dumps(dict(binding=identity, pins=pins, state="ACTIVE")))
        return
    record = json.loads(registry.read_text())
    require(record["binding"] == identity and record["state"] == "ACTIVE", "Inactive or mismatched profile")
    require(len(set(record["pins"].values())) == 2, "Distinct purposes required")
    destination = root / "artifacts" / shop / str(code)
    if mode == "verify":
        report = json.loads((destination / "report.json").read_text())
        for ext, use in purposes.items():
            f = destination / (shop + "-TEST." + ext)
            require(digest(f.read_bytes()) == report[ext]["sha256"], "Artifact checksum")
            check(f, ext, identity, code, record["pins"][use])
        return
    prior = [int(f.name) for f in destination.parent.glob("*") if f.name.isdigit()]
    require(max(prior + [identity["previous"]]) < code <= 2100000000, "Version must increase")
    if prior:
        old = json.loads((destination.parent / str(max(prior)) / "report.json").read_text())
        for ext, use in purposes.items():
            require(old[ext]["certificate"] == record["pins"][use], "Signer continuity")
    destination.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=root) as temp:
        out = Path(temp)
        report = dict(identity=identity, versionCode=code, origin=origin, distribution=False)
        for ext, use in purposes.items():
            path, password = folder / use, folder / (use + ".pass")
            for f in (path, password):
                require(f.is_file() and not f.is_symlink() and f.stat().st_mode & 0o077 == 0,
                        "Private signing file required")
            pin = record["pins"][use]
            require(digest(run("keytool", "-exportcert", "-keystore", path, "-alias", use,
                               "-storepass:file", password, binary=True)) == pin, "Wrong signer")
            base = (android / "merchant" if shop == "merchant" else root / shop) / "build/outputs"
            files = list((base / ("apk" if ext == "apk" else "bundle")).glob("**/*release*." + ext))
            require(len(files) == 1, "Expected exactly one release artifact")
            f = out / (shop + "-TEST." + ext)
            if ext == "apk":
                run(tools / "apksigner", "sign", "--ks", path, "--ks-key-alias", use,
                    "--ks-pass", "file:"+str(password), "--v4-signing-enabled", "false", "--out", f, files[0])
            else:
                run("jarsigner", "-keystore", path, "-storepass:file", password,
                    "-signedjar", f, files[0], use)
            check(f, ext, identity, code, pin)
            report[ext] = dict(purpose=use, certificate=pin, sha256=digest(f.read_bytes()), bytes=f.stat().st_size)
        (out / "report.json").write_text(json.dumps(report, indent=2))
        out.rename(destination)
        print(shop, code, "verified", flush=True)


if __name__ == "__main__":
    require(root.is_dir() and not root.is_relative_to(Path.cwd()), "Private external RC_DIRECTORY required")
    mode, shop, version = sys.argv[1:]
    require(mode in ("init", "sign", "verify") and shop in ("goldenrose", "novatech", "merchant"), "Test fixtures only")
    with (root / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        process(shop, mode, int(version))
