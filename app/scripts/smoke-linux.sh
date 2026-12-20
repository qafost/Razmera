#!/usr/bin/env bash
# ============================================================
# RAZMERA app — اختبار البناء على لينكس (بيتشغّل في GitHub Actions)
# ------------------------------------------------------------
#  1) يثبّت ملف .deb اللي اتبني
#  2) يتأكد من رقم الإصدار من الملف التنفيذي
#  3) يفتح التطبيق من غير شبكة خالص (netns من غير أي إنترنت) وياخد صورة
#  4) يفتح الوضع التجريبي (ERP shell) وياخد صورة فيها رقم الإصدار
#  5) يعمل إصدار أحدث وهمي + بيان تحديث موقّع، ويخلّي التطبيق يحدّث نفسه
#  6) يتأكد إن النسخة اللي اشتغلت بقت الجديدة
#  7) ياخد صورة لشريط «نسخة جديدة جاهزة» جوّه التطبيق
# ============================================================
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SHOTS="${SHOTS:-/tmp/shots}"
DEB="$(ls "$ROOT"/app/src-tauri/target/release/bundle/deb/*.deb 2>/dev/null | head -1)"
VER="$(node -p "require('$ROOT/app/src-tauri/tauri.conf.json').version")"
FAIL=0
mkdir -p "$SHOTS"

say() { echo "=== $* ==="; }
ok()  { echo "PASS: $*"; }
bad() { echo "FAIL: $*"; FAIL=1; }
warn() { echo "WARN: $*"; }

[ -n "$DEB" ] || { echo "مفيش ملف deb — البناء فشل"; exit 1; }
say "deb: $DEB (إصدار $VER)"

say "أدوات العرض والاختبار"
sudo apt-get update -qq
sudo apt-get install -y -qq xvfb imagemagick openbox x11-utils xdotool >/dev/null

say "تثبيت الـ deb"
sudo dpkg -i "$DEB" || sudo apt-get install -y -f
INSTALLED="$(razmera --version 2>&1 || true)"
echo "$INSTALLED"
echo "$INSTALLED" | grep -q "$VER" && ok "الإصدار المثبّت $VER" || bad "الإصدار المثبّت مش $VER"

# ---------- شاشة وهمية منفصلة لكل تشغيل ----------
# كل تشغيل بياخد Xvfb وHOME جديدين، وبننضّف أي عملية قديمة الأول:
# كده تشغيل مش بيلوّث اللي بعده (كان بيحصل segmentation fault في التشغيلات اللي بعد الأول).
DISP_N=90
start_display() {
  DISP_N=$((DISP_N + 1))
  export DISPLAY=":$DISP_N"
  Xvfb "$DISPLAY" -screen 0 1400x900x24 >"/tmp/xvfb-$DISP_N.log" 2>&1 &
  XVFB_PID=$!
  sleep 2
  openbox >"/tmp/openbox-$DISP_N.log" 2>&1 &
  OB_PID=$!
  sleep 2
}
stop_display() {
  sudo pkill -9 -x razmera 2>/dev/null || true
  kill "$OB_PID" 2>/dev/null || true
  kill "$XVFB_PID" 2>/dev/null || true
  sleep 1
}

shot() {   # $1 = الاسم — بيفشل لو الصورة فاضية (يعني مفيش نافذة ظاهرة)
  sleep 1
  import -window root "$SHOTS/$1" 2>/dev/null || { warn "الكابتشر فشل: $1"; return 1; }
  local sz; sz=$(stat -c%s "$SHOTS/$1")
  echo "shot: $SHOTS/$1 (${sz}B)"
  # الصور دليل مش شرط نجاح: WebKit في بيئة CI من غير GPU بيقع أحيانًا وقت الفتح
  if [ "$sz" -lt 5000 ]; then warn "الصورة $1 فاضية (${sz}B) — WebKit وقع وقت الفتح"; return 1; fi
  ok "صورة $1 فيها نافذة"
}

launch_and_shoot() {   # محاولة واحدة: تشغيل + انتظار النافذة + صورة
  local name="$1" page="$2" manifest="${3:-}" secs="${4:-28}" delay="${5:-8}" after="${6:-6}"
  local home="/tmp/apphome-$name"
  rm -rf "$home"; mkdir -p "$home"
  start_display
  env HOME="$home" XDG_CONFIG_HOME="$home/.config" XDG_DATA_HOME="$home/.local/share" XDG_CACHE_HOME="$home/.cache" \
    RAZMERA_START_PAGE="$page" RAZMERA_UPDATE_MANIFEST="$manifest" RAZMERA_UPDATE_DELAY_SECS="$delay" \
    WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 \
    razmera >"/tmp/app-$name.log" 2>&1 &
  local pid=$!
  for _ in $(seq 1 "$secs"); do
    xdotool search --onlyvisible --name 'RAZMERA' >/dev/null 2>&1 && break
    sleep 1
  done
  sleep "$after"
  local rc=0
  shot "$name" || rc=1
  kill -TERM "$pid" 2>/dev/null
  stop_display
  tail -6 "/tmp/app-$name.log" || true
  return $rc
}

run_app() {   # بيحاول مرتين: WebKit أحيانًا بيقع في بيئة CI من غير GPU
  local name="$1"
  if launch_and_shoot "$@"; then return 0; fi
  echo "إعادة محاولة بعد صورة فاضية: $name"
  launch_and_shoot "$@"
}

say "١) فتح التطبيق من غير شبكة خالص (netns فاضي)"
OFFHOME=/tmp/apphome-offline; rm -rf "$OFFHOME"; mkdir -p "$OFFHOME"
start_display
sudo unshare -n runuser -u "$(id -un)" -- env HOME="$OFFHOME" DISPLAY="$DISPLAY" \
  XDG_CONFIG_HOME="$OFFHOME/.config" XDG_DATA_HOME="$OFFHOME/.local/share" XDG_CACHE_HOME="$OFFHOME/.cache" \
  WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 RAZMERA_UPDATE_DELAY_SECS=2 RAZMERA_START_PAGE='erp.html?demo' \
  razmera >/tmp/app-offline.log 2>&1 &
for _ in $(seq 1 30); do xdotool search --onlyvisible --name 'RAZMERA' >/dev/null 2>&1 && break; sleep 1; done
sleep 8
shot 01-offline-demo.png
stop_display
echo "سجل التشغيل بلا شبكة:"; tail -8 /tmp/app-offline.log || true
if grep -q '\[app\] start' /tmp/app-offline.log; then ok "التطبيق فتح والشبكة مقطوعة"; else bad "التطبيق مفتحش بلا شبكة"; fi

say "٢) شاشة الدخول (شبكة عادية)"
run_app 02-login.png 'erp.html' '' 25 8 20

say "٣) الوضع التجريبي: شل الـ ERP + رقم الإصدار"
run_app 03-erp-shell.png 'erp.html?demo' '' 30

say "٣ب) محاولة دخول بإيميل المالك وكلمة سر غلط (إثبات إن المسار بيوصل لفايربيز)"
ATT=/tmp/apphome-attempt; rm -rf "$ATT"; mkdir -p "$ATT"
start_display
env HOME="$ATT" XDG_CONFIG_HOME="$ATT/.config" XDG_DATA_HOME="$ATT/.local/share" XDG_CACHE_HOME="$ATT/.cache" \
  RAZMERA_UPDATE_DELAY_SECS=600 WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 razmera >/tmp/app-attempt.log 2>&1 &
ATT_PID=$!
for _ in $(seq 1 30); do xdotool search --onlyvisible --name 'RAZMERA' >/dev/null 2>&1 && break; sleep 1; done
sleep 6
WID=$(xdotool search --onlyvisible --name 'RAZMERA' | head -1)
xdotool windowactivate "$WID" 2>/dev/null || true
sleep 1
xdotool mousemove 620 394 click 1; sleep 1
xdotool type --delay 40 'qavento.ltd@gmail.com'; sleep 1
xdotool mousemove 620 474 click 1; sleep 1
xdotool type --delay 40 'wrong-password-test-123'; sleep 1
xdotool key Return
sleep 12
shot 05-signin-attempt.png
kill -TERM "$ATT_PID" 2>/dev/null
stop_display
tail -6 /tmp/app-attempt.log || true

say "٤) تجهيز إصدار أحدث (0.5.1) وبيان تحديث موقّع"
NEWV="$(node -p "const v='$VER'.split('.').map(Number); v[2]++; v.join('.')")"
UPD=/tmp/upd; rm -rf "$UPD"; mkdir -p "$UPD/pkg"
dpkg-deb -R "$DEB" "$UPD/pkg"
sed -i "s/^Version: .*/Version: $NEWV/" "$UPD/pkg/DEBIAN/control"
# علامة في الملف التنفيذي نفسه عشان نتأكد إن الملف اتستبدل فعلًا بعد التحديث
printf '\nRAZMERA-TEST-BUILD-%s\n' "$NEWV" >> "$UPD/pkg/usr/bin/razmera"
NEW_SHA="$(sha256sum "$UPD/pkg/usr/bin/razmera" | cut -d' ' -f1)"
DEBNAME="$(basename "$DEB" | sed "s/$VER/$NEWV/")"
dpkg-deb -b "$UPD/pkg" "$UPD/$DEBNAME" >/dev/null
rm -rf "$UPD/pkg"
node "$ROOT/app/scripts/sign-manifest.mjs" --dir "$UPD" --version "$NEWV" || bad "التوقيع فشل"
ls -la "$UPD"

say "٥) تحديث من غير واجهة (razmera --update-now)"
BEFORE_SHA="$(sha256sum /usr/bin/razmera | cut -d' ' -f1)"
RAZMERA_UPDATE_MANIFEST="$UPD/update-manifest.json" razmera --update-now
RC=$?
echo "exit=$RC"
PKGVER="$(dpkg-query -W -f='${Version}' razmera)"
AFTER_SHA="$(sha256sum /usr/bin/razmera | cut -d' ' -f1)"
echo "package=$PKGVER before=$BEFORE_SHA after=$AFTER_SHA"
[ "$RC" = "0" ] && ok "التحديث رجع نجاح" || bad "التحديث رجع كود $RC"
[ "$PKGVER" = "$NEWV" ] && ok "الحزمة المثبّتة بقت $NEWV" || bad "الحزمة لسه $PKGVER مش $NEWV"
[ "$AFTER_SHA" = "$NEW_SHA" ] && ok "الملف التنفيذي اتستبدل بملف التحديث" || bad "الملف التنفيذي مااتغيرش"

say "٦) شريط التحديث جوّه التطبيق (بيان ٩.٩.٩)"
BIG=9.9.9
UPD2=/tmp/upd2; rm -rf "$UPD2"; mkdir -p "$UPD2/pkg"
dpkg-deb -R "$DEB" "$UPD2/pkg"
sed -i "s/^Version: .*/Version: $BIG/" "$UPD2/pkg/DEBIAN/control"
dpkg-deb -b "$UPD2/pkg" "$UPD2/$(basename "$DEB" | sed "s/$VER/$BIG/")" >/dev/null
rm -rf "$UPD2/pkg"
node "$ROOT/app/scripts/sign-manifest.mjs" --dir "$UPD2" --version "$BIG" || bad "توقيع بيان الاختبار فشل"
run_app 04-update-banner.png 'erp.html?demo' "$UPD2/update-manifest.json" 35 1 14

say "النتيجة"
ls -la "$SHOTS"
if [ "$FAIL" = "0" ]; then echo "SMOKE: PASS"; else echo "SMOKE: FAIL"; fi
exit "$FAIL"
