"""Negative authorization checks using disposable keys outside the checkout."""
import datetime
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import uuid

os.umask(0o077)
os.environ.update(STAGING_ORIGIN="https://staging.zaysine.online")
with tempfile.TemporaryDirectory() as work:
    src, vault = (Path(work) / name for name in ("input", "vault"))
    src.mkdir()
    vault.mkdir()
    binding = dict(app=str(uuid.uuid4()), package="online.zaysine.merchant.staging",
                   previous=10, source=subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip())
    (src / "binding.json").write_text(json.dumps(binding))
    profile = dict(**binding, origin=os.environ["STAGING_ORIGIN"], state="ACTIVE", floor=10,
                   expires=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=1)).isoformat())
    direct = "STAGING_DIRECT"
    for role in (direct, "STAGING_UPLOAD"):
        password = vault / (role+".pass")
        password.write_text(secrets.token_hex(24))
        args = ["-keystore", vault/(role+".p12"), "-storepass:file", password, "-alias", "stage"]
        subprocess.run(["keytool", "-genkeypair", *args, "-keyalg", "RSA", "-validity", "7",
                        "-dname", "CN=Disposable"], check=True)
        pin = hashlib.sha256(subprocess.check_output(["keytool", "-exportcert", *args])).hexdigest()
        profile[role] = dict(purpose=role, certificate=pin, alias="stage")

    def verify(error="", code=12, **changes):
        (vault/"profile.json").write_text(json.dumps({**profile, **changes}))
        result = subprocess.run([sys.executable, "scripts/stage-sign.py", src, vault, str(code), "--check"],
                                text=True, capture_output=True)
        if bool(result.returncode) != bool(error) or error not in result.stderr:
            raise RuntimeError("Unexpected signing check result for "+(error or "valid identity"))
        print(error or "Valid profile accepted")

    verify()
    verify("Version must increase", 10)
    verify("Inactive or mismatched", expires="2000-01-01T00:00:00Z")
    verify("Inactive or mismatched", package="online.zaysine.merchant")
    for field, value, error in [("alias", "other", "CalledProcessError"),
                                ("purpose", "DEBUG", "Wrong purpose"),
                                ("certificate", "0"*64, "Certificate mismatch")]:
        verify(error, STAGING_DIRECT={**profile[direct], field: value})
    previous = vault/"history"/"11"
    previous.mkdir(parents=True)
    (previous/"report.json").write_text(json.dumps(dict(identity=binding, apk=dict(certificate="0"*64))))
    verify("Signer continuity")
    (vault/(direct+".p12")).unlink()
    verify("Missing or exposed key material")
