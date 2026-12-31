#!/usr/bin/env python3
"""Run locally in a private release workspace. Never commit APKs, key material or temporary files.
Usage: python release.py INPUT_UNSIGNED.apk PREVIOUS_SIGNED.apk VERSION_CODE VERSION_NAME
Set AF_SIGNER_JAR, AF_SIGNING_STORE and AF_PASSWORD_FILE to local paths.
Publish only admin-releases/<code>.bin and admin-app-version.json together after verification.
Keep the last signed APK. It carries the same distribution key for the next release.
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile, zipfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from pathlib import Path
source,prev,code,version=sys.argv[1:]
code=int(code)
signer=['java','-jar',os.environ['AF_SIGNER_JAR']]
def cert(path):
    output=subprocess.check_output(signer+['verify','--print-certs',str(path)],text=True)
    return next(s.split(': ')[-1] for s in output.splitlines() if 'certificate SHA-256 digest:' in s)
fingerprint=cert(prev)
if fingerprint!='181e32f282456b99ad9cb09b343adab90cb7d2b1d80dce803ccdc6b3a67e8dbe':
    raise ValueError('Unexpected previous signer')
asset='assets/release.bin'
with zipfile.ZipFile(prev) as archive:
    key=os.urandom(32) if code==11 and asset not in archive.namelist() else archive.read(asset)
if len(key)!=32: raise ValueError('Invalid distribution key')
output=Path('AF-TOP-UPS-Admin-App-v'+version.removesuffix('.0')+'.apk')
if output.exists(): raise FileExistsError(output)
with tempfile.TemporaryDirectory() as folder:
    work=Path(folder)/'app.apk'
    shutil.copyfile(source,work)
    with zipfile.ZipFile(work,'a') as archive:
        if asset in archive.namelist(): raise ValueError('Unexpected existing asset')
        archive.writestr(asset,key,compress_type=zipfile.ZIP_DEFLATED)
    subprocess.run(signer+['sign','--ks',os.environ['AF_SIGNING_STORE'],'--ks-key-alias','af-admin','--ks-pass','file:'+os.environ['AF_PASSWORD_FILE'],'--out',str(output),str(work)],check=True)
if cert(output)!=fingerprint: raise ValueError('Signing certificate changed')
with zipfile.ZipFile(output) as archive:
    if archive.testzip() or archive.read(asset)!=key: raise ValueError('Invalid archive')
payload=output.read_bytes()
nonce=os.urandom(12)
sealed=nonce+AESGCM(key).encrypt(nonce,payload,None)
if AESGCM(key).decrypt(sealed[:12],sealed[12:],None)!=payload: raise ValueError('Release verification failed')
release=Path('admin-releases')
release.mkdir(exist_ok=True)
(release/f'{code}.bin').write_bytes(sealed)
manifest=dict(versionCode=code,versionName=version,sha256=hashlib.sha256(payload).hexdigest())
Path('admin-app-version.json').write_text(json.dumps(manifest)+'\n')
print(output,manifest)
