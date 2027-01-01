"""Offline staging build. Only public binding data crosses from the controller."""
import datetime as dt
import fcntl
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile
from uuid import UUID

os.umask(0o077)
stage = "https://staging.zaysine.online"
repo = Path.cwd()
inputs, vault = [Path(p).resolve() for p in sys.argv[1:3]]
os.environ["RC_DIRECTORY"] = str(vault)
core = runpy.run_path("scripts/rc-test.py")
require, digest, run = [core[k] for k in ("require","digest","run")]
code = int(sys.argv[3])
require(os.environ["STAGING_ORIGIN"] == stage, "Staging only")
require(not vault.is_relative_to(repo) and not inputs.is_relative_to(repo)
        and not vault.is_relative_to(inputs) and not inputs.is_relative_to(vault)
        and vault.stat().st_mode & 0o077 == 0, "Separate protected folders required")
binding = json.loads((inputs/"binding.json").read_text())
package = binding["package"]
require(re.fullmatch(r"online\.zaysine\.(merchant|shops\.[a-z][a-z0-9]{1,62})\.staging",package), "Unexpected package")
require(binding["source"] == run("git","rev-parse","HEAD").strip(), "Wrong source")
app = str(UUID(binding["app"]))
merchant = package == "online.zaysine.merchant.staging"
directory = repo/"mobile/android"
if merchant:
    require(not binding.get("store"), "Unexpected store")
    args = [":merchant:assembleRelease",":merchant:bundleRelease","-PmerchantUuid="+app,
            "-PmerchantOrigin="+stage,"-PmerchantCode="+str(code)]
    base = directory/"merchant"
else:
    m = json.loads((inputs/"manifest.json").read_text())
    require(m["appId"] == app and m["storeId"] == str(UUID(binding["store"]))
            and m["package"]+".staging" == package and m["origin"] == stage
            and m["source"] == binding["source"] and "signing" not in m
            and m["domain"] == m["slug"]+".staging.zaysine.online", "Manifest mismatch")
    args = [":app:assembleCustomRelease",":app:bundleCustomRelease",
            "-PgeneratedShop="+str(inputs),"-PrcCode="+str(code)]
    base = inputs

def credentials(role):
    record = profile[role]
    require(record["purpose"] == role and re.fullmatch(r"[a-zA-Z0-9_.-]+",record["alias"]), "Wrong purpose or alias")
    key, password = vault/(role+".p12"), vault/(role+".pass")
    for f in [key,password]:
        require(f.is_file() and not f.is_symlink() and f.stat().st_mode & 0o077 == 0, "Missing or exposed key material")
    pin = digest(run("keytool","-exportcert","-keystore",key,"-storepass:file",password,
                     "-alias",record["alias"],binary=True))
    require(pin == record["certificate"], "Certificate mismatch")
    return key,password,record["alias"],pin

with (vault/".lock").open("a") as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    profile=json.loads((vault/"profile.json").read_text())
    require(profile["package"] == package and profile["app"] == app and profile.get("store")==binding.get("store")
            and profile["state"]=="ACTIVE" and profile["origin"]==stage
            and dt.datetime.fromisoformat(profile["expires"].replace("Z","+00:00"))>dt.datetime.now(dt.timezone.utc), "Inactive or mismatched authorization")
    purposes={"apk":"STAGING_DIRECT","aab":"STAGING_UPLOAD"}
    signers={ext:credentials(role) for ext,role in purposes.items()}
    require(signers["apk"][3]!=signers["aab"][3],"Use independent certificates")
    history=vault/"history"
    history.mkdir(exist_ok=True)
    prior=[int(p.name) for p in history.iterdir() if p.name.isdigit()]
    require(max(prior+[binding["previous"],profile["floor"]])<code<=2100000000,"Version must increase")
    if prior:
        old=json.loads((history/str(max(prior))/"report.json").read_text())
        require(old["identity"]["app"]==app and old["identity"]["package"]==package and
                all(old[k]["certificate"]==v[3] for k,v in signers.items()),"Signer continuity")
    if "--check" in sys.argv:
        print("Profile and binding verified")
        sys.exit(0)
    subprocess.run(["./gradlew","--no-configuration-cache","-PrcOrigin="+stage,*args],cwd=directory,check=True)
    with tempfile.TemporaryDirectory(dir=vault) as temp:
        out=Path(temp)/"release"
        out.mkdir()
        report=dict(identity=binding,versionCode=code,origin=stage,distribution=False)
        for ext,(key,password,alias,pin) in signers.items():
            files=list((base/"build/outputs"/("apk" if ext=="apk" else "bundle")).glob("**/*release*."+ext))
            require(len(files)==1,"Ambiguous output")
            f=out/(package+"."+ext)
            if ext=="apk":
                run(core["tools"]/"apksigner","sign","--ks",key,"--ks-key-alias",alias,"--ks-pass","file:"+str(password),"--v4-signing-enabled","false","--out",f,files[0])
            else:
                run("jarsigner","-keystore",key,"-storepass:file",password,"-signedjar",f,files[0],alias)
            core["check"](f,ext,binding,code,pin,stage)
            report[ext]=dict(purpose=purposes[ext],certificate=pin,sha256=digest(f.read_bytes()))
        (out/"report.json").write_text(json.dumps(report,indent=2))
        out.rename(history/str(code))
        print(package,code,"staging verified")
