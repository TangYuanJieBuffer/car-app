#!/usr/bin/env bash
# 手工打包 APK：aapt2 -> javac -> d8 -> zip -> zipalign -> apksigner
set -e
cd "$(dirname "$0")"

# 路径全部相对脚本解析，换机器/换目录都不用改
APKDIR="$(cd "$(dirname "$0")" && pwd)"
ANDIRO="$(cd "$APKDIR/.." && pwd)"
PROJ="$(cd "$ANDIRO/.." && pwd)"
WEB="$PROJ/benz-E300l-andr"   # 前端页面与静态资源所在目录
SDK="$ANDIRO/_sdk/sdk"
JDK="$ANDIRO/_sdk/jdk-17.0.2"
BT="$SDK/build-tools/android-16"
AJAR="$SDK/platforms/android-36/android.jar"
export JAVA_HOME="$(cygpath -w "$JDK")"
export PATH="$(cygpath -u "$JDK")/bin:$PATH"
JAVAC="$JDK/bin/javac.exe"
KEYTOOL="$JDK/bin/keytool.exe"

OUT="build"
# 用 python 清理（rm -rf 在本机会被 safe-delete 拦截，改为移入回收站而失败）
python -c "import shutil; shutil.rmtree('build', ignore_errors=True); shutil.rmtree('assets/www', ignore_errors=True)"
mkdir -p "$OUT/compiled" "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "[0/8] prepare web assets (strip external font CDN)"
mkdir -p assets/www
python - "$WEB" <<'PY'
import os, re, shutil, glob, sys
SRC = sys.argv[1]
if not os.path.isdir(SRC):
    sys.exit('前端目录不存在: ' + SRC)
DST = 'assets/www'
os.makedirs(DST, exist_ok=True)
for name in ['login.html', 'index.html', 'discover.html', 'shop.html', 'profile.html', 'service.html']:
    html = open(os.path.join(SRC, name), encoding='utf-8').read()
    html = '\n'.join(l for l in html.split('\n')
                     if 'fonts.googleapis.com' not in l and 'fonts.gstatic.com' not in l)
    open(os.path.join(DST, name), 'w', encoding='utf-8').write(html)
SKIP = ('.orig.', '.bak', '.preshift.', '.pre_pill.', '~')
def copy(src, dst):
    for p in glob.glob(os.path.join(src, '**', '*'), recursive=True):
        if not os.path.isfile(p):
            continue
        name = os.path.basename(p)
        if any(k in name for k in SKIP):
            continue
        rel = os.path.relpath(p, src)
        t = os.path.join(dst, rel)
        os.makedirs(os.path.dirname(t), exist_ok=True)
        shutil.copy2(p, t)
copy(os.path.join(SRC, 'assets'), os.path.join(DST, 'assets'))
print('  www:', sum(len(f) for _, _, f in os.walk(DST)), 'files')
PY

echo "[1/8] aapt2 compile"
"$BT/aapt2.exe" compile --dir res -o "$OUT/compiled.zip"

echo "[2/8] aapt2 link"
"$BT/aapt2.exe" link \
  -o "$OUT/base.apk" \
  -I "$AJAR" \
  --manifest AndroidManifest.xml \
  -R "$OUT/compiled.zip" \
  -A assets \
  --java "$OUT/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 36 \
  --version-code 18 \
  --version-name "2.7" \
  --auto-add-overlay

echo "[3/8] javac"
find src "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
"$JAVAC" --release 11 -nowarn -encoding UTF-8 \
  -classpath "$AJAR" \
  -d "$OUT/classes" \
  @"$OUT/sources.txt"

echo "[4/8] d8"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
"$BT/d8.bat" --release --min-api 24 --lib "$AJAR" \
  --output "$OUT/dex" @"$OUT/classes.txt"

echo "[5/8] package dex into apk"
python - "$OUT" <<'PY'
import sys, os, zipfile, shutil
out = sys.argv[1]
base = os.path.join(out, 'base.apk')
tmp = os.path.join(out, 'unaligned.apk')
with zipfile.ZipFile(base) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
    for it in zin.infolist():
        zout.writestr(it, zin.read(it.filename))
    zout.write(os.path.join(out, 'dex', 'classes.dex'), 'classes.dex')
shutil.move(tmp, base)
print('  entries:', len(zipfile.ZipFile(base).infolist()))
PY

echo "[6/8] zipalign"
"$BT/zipalign.exe" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "[7/8] sign"
KS="keystore/mercedes.keystore"
mkdir -p keystore
if [ ! -f "$KS" ]; then
  "$KEYTOOL" -genkeypair -v -keystore "$KS" -storepass mercedes -keypass mercedes \
    -alias mercedes -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Mercedes Demo, OU=App, O=Demo, L=Shanghai, S=Shanghai, C=CN" >/dev/null
fi
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass pass:mercedes --key-pass pass:mercedes \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT/MercedesApp.apk" "$OUT/aligned.apk"
"$BT/apksigner.bat" verify --print-certs "$OUT/MercedesApp.apk" | head -5
ls -lh "$OUT/MercedesApp.apk"
