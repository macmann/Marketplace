"""Add JAR signing when the Android debug bundle task emits an unsigned AAB."""
import os
import json
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

bundle = Path(sys.argv[1]) / "build/outputs/bundle/customDebug/app-custom-debug.aab"
home = Path(os.getenv("ANDROID_USER_HOME", Path.home() / ".android"))
with ZipFile(bundle) as archive:
    signed = any(n.startswith("META-INF/") and n.endswith(".SF") for n in archive.namelist())
if not signed and json.loads((Path(sys.argv[1]) / "manifest.json").read_text()).get("signing"):
    subprocess.run(["jarsigner", "-storetype", os.environ["BUILD_STORE_TYPE"], "-keystore", os.environ["BUILD_KEYSTORE"], "-storepass:file",
                    os.environ["BUILD_PASSWORD_FILE"], bundle, os.environ["BUILD_KEY_ALIAS"]], check=True, timeout=120)
elif not signed:
    subprocess.run(["jarsigner", "-keystore", home / "debug.keystore",
                    "-storepass", "android", bundle, "androiddebugkey"], check=True, timeout=120)
