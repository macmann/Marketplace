#!/usr/bin/env bash
# CI-only disposable identities. No call to the staging site.
set -euo pipefail
umask 077
export STAGING_ORIGIN=https://staging.zaysine.online
test -n "$RUNNER_TEMP"
work=$(mktemp -d "$RUNNER_TEMP/unsigned.XXXXXXXX")
export work
node --import tsx --input-type=module <<'JS'
import {generate} from './lib/builds/manifest.ts';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const root=process.env.work,source=process.env.GITHUB_SHA;
const example=JSON.parse(await readFile('tests/fixtures/android/example.json'));
for(const name of ['merchant','goldenrose']){
 const dir=root+'/'+name; await mkdir(dir);
 const staff=name==='merchant';
 const app=staff?crypto.randomUUID():example.appId;
 const identifier=staff?'online.zaysine.merchant':example.package;
 if(!staff){
 const m={...example,source,origin:process.env.STAGING_ORIGIN,domain:name+'.staging.zaysine.online',name:'Golden Rose STAGING',signing:{profile:'MERCHANT_PREVIEW',certificate:'a'.repeat(64)}};
 await generate(m,source,await readFile('tests/fixtures/android/'+example.icon+'.webp'),dir);
 delete m.signing;
 await writeFile(dir+'/manifest.json',JSON.stringify(m));
 }
 await writeFile(dir+'/binding.json',JSON.stringify({app,package:identifier+'.staging',store:staff?undefined:example.storeId,source,previous:10}));
}
JS
for app in merchant goldenrose;do
  src=$work/$app
  vault=$work/$app-vault
  mkdir "$vault"
  python3 - "$src" "$vault" <<'PY'
from pathlib import Path
import hashlib,json,os,secrets,subprocess,sys,datetime
src,vault=map(Path,sys.argv[1:])
p=json.loads((src/"binding.json").read_text())
p.update(origin=os.environ["STAGING_ORIGIN"],state="ACTIVE",floor=10,expires=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=1)).isoformat())
for role in ["STAGING_DIRECT","STAGING_UPLOAD"]:
 store=vault/(role+".p12")
 password=vault/(role+".pass")
 password.write_text(secrets.token_hex(24))
 args=["-keystore",store,"-storepass:file",password,"-alias","stage"]
 subprocess.run(["keytool","-genkeypair",*args,"-keyalg","RSA","-validity","7","-dname","CN=Disposable staging"],check=True)
 pin=hashlib.sha256(subprocess.check_output(["keytool","-exportcert",*args])).hexdigest()
 p[role]=dict(purpose=role,certificate=pin,alias="stage")
(vault/"profile.json").write_text(json.dumps(p))
PY
  python3 scripts/stage-sign.py "$src" "$vault" 16
  if python3 scripts/stage-sign.py "$src" "$vault" 16 --check;then exit 1;fi
  if [[ $app == merchant ]];then python3 scripts/stage-sign.py "$src" "$vault" 17;fi
done
