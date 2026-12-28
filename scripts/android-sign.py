"""Add JAR signing when the Android debug bundle task emits an unsigned AAB."""
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

bundle = Path(sys.argv[1]) / "build/outputs/bundle/customDebug/app-custom-debug.aab"
home = Path(os.getenv("ANDROID_USER_HOME", Path.home() / ".android"))
with ZipFile(bundle) as archive:
    signed = any(n.startswith("META-INF/") and n.endswith(".SF") for n in archive.namelist())
if not signed:
    subprocess.run(["jarsigner", "-keystore", home / "debug.keystore",
                    "-storepass", "android", bundle, "androiddebugkey"], check=True, timeout=120)
