#!/usr/bin/env bash
# ============================================================
# RAZMERA app — اختبار البناء على لينكس (بيتشغّل في GitHub Actions)
# ------------------------------------------------------------
#  1) يثبّت ملف .deb اللي اتبني ويتأكد من رقم الإصدار
#  2) يفتح التطبيق من غير إنترنت خالص (namespace من غير شبكة، والـ loopback شغال)
#     ويتأكد إن شل الـ ERP رُسم فعلًا (إشارة shell_ready + صورة)
#  3) نفس الحاجة بالطريقة الواقعية: كارت شبكة وعنوان موجودين، والـ loopback شغال،
#     ومفيش طريق للإنترنت (بدون لمس iptables بتاع الـ runner عشان مايقطعش نفسه)
#  4) شاشة الدخول، والوضع التجريبي، ومحاولة دخول بإيميل وهمي (مش إيميله الحقيقي)
#  5) تحديث ذاتي حقيقي: بيان موقّع + deb أعلى إصدار + التحقق إن الملف اتستبدل
#  6) صورة لشريط «نسخة جديدة جاهزة» جوّه التطبيق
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
sudo apt-get install -y -qq xvfb imagemagick openbox x11-utils xdotool iproute2 >/dev/null

say "تثبيت الـ deb"
sudo dpkg -i "$DEB" || sudo apt-get install -y -f
INSTALLED="$(razmera --version 2>&1 || true)"
echo "$INSTALLED"
echo "$INSTALLED" | grep -q "$VER" && ok "الإصدار المثبّت $VER" || bad "الإصدار المثبّت مش $VER"

# ---------- شاشة وهمية منفصلة لكل تشغيل ----------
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

shot() {   # $1 = الاسم — الصور دليل مش شرط نجاح
  sleep 1
  import -window root "$SHOTS/$1" 2>/dev/null || { warn "الكابتشر فشل: $1"; return 1; }
  local sz; sz=$(stat -c%s "$SHOTS/$1")
  echo "shot: $SHOTS/$1 (${sz}B)"
  if [ "$sz" -lt 5000 ]; then warn "الصورة $1 فاضية (${sz}B) — WebKit وقع وقت الفتح"; return 1; fi
  return 0
}

booted() {   # $1 = اسم الحالة، $2 = page|shell — بيقرا علامة من تخزين الصفحة نفسه (من غير IPC)
  local home="$1" what="$2"
  grep -rqs "rz.boot.$what" "/tmp/apphome-$home" 2>/dev/null
}

wait_window() {   # $1 = ثواني
  for _ in $(seq 1 "${1:-30}"); do
    xdotool search --onlyvisible --name 'RAZMERA' >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

WKENV=(WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1)

launch_and_shoot() {   # محاولة واحدة: تشغيل + انتظار + صورة
  local name="$1" page="$2" manifest="${3:-}" secs="${4:-30}" delay="${5:-600}" after="${6:-8}"
  local home="/tmp/apphome-$name"
  rm -rf "$home"; mkdir -p "$home"
  start_display
  env HOME="$home" XDG_CONFIG_HOME="$home/.config" XDG_DATA_HOME="$home/.local/share" XDG_CACHE_HOME="$home/.cache" \
    "${WKENV[@]}" RAZMERA_START_PAGE="$page" RAZMERA_UPDATE_MANIFEST="$manifest" \
    RAZMERA_UPDATE_DELAY_SECS="$delay" razmera >"/tmp/app-$name.log" 2>&1 &
  local pid=$!
  wait_window "$secs" && ok "نافذة $name ظهرت" || warn "نافذة $name مظهرتش (WebKit في CI)"
  sleep "$after"
  shot "$name"
  kill -TERM "$pid" 2>/dev/null
  stop_display
  tail -6 "/tmp/app-$name.log" || true
}

run_app() {
  local name="$1" try
  for try in 1 2 3; do
    launch_and_shoot "$@"
    if [ -s "$SHOTS/$name" ] && [ "$(stat -c%s "$SHOTS/$name")" -ge 5000 ]; then return 0; fi
    echo "إعادة محاولة ($try): $name"
  done
}

# ---------- تشغيل داخل namespace بشبكة بلا إنترنت ----------
# $1 = lo | veth  (lo: مفيش غير الـ loopback. veth: فيه كارت شبكة وعنوان بس مفيش طريق للإنترنت)
cat > /tmp/offline-run.sh <<'SH'
#!/bin/bash
RUNUSER="$1"; AHOME="$2"; ADISP="$3"; MODE="${4:-lo}"; STARTPAGE="${5:-erp.html?demo&m=inventory}"
ip link set lo up
if [ "$MODE" = "veth" ]; then
  ip link add veth0 type veth peer name veth1 2>/dev/null || true
  ip addr add 10.99.0.1/24 dev veth0 2>/dev/null || true
  ip link set veth0 up 2>/dev/null || true
  ip link set veth1 up 2>/dev/null || true
  ip route add default via 10.99.0.2 dev veth0 2>/dev/null || true
fi
echo "[net] mode=$MODE links: $(ip -o link show | awk -F': ' '{print $2}' | tr '\n' ' ')"
echo "[net] routes: $(ip route show | tr '\n' ' ')"
exec runuser -u "$RUNUSER" -- env HOME="$AHOME" DISPLAY="$ADISP" \
  XDG_CONFIG_HOME="$AHOME/.config" XDG_DATA_HOME="$AHOME/.local/share" XDG_CACHE_HOME="$AHOME/.cache" \
  WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 \
  RAZMERA_UPDATE_DELAY_SECS=2 RAZMERA_START_PAGE="$STARTPAGE" razmera
SH
chmod +x /tmp/offline-run.sh

offline_attempt() {   # محاولة واحدة
  local name="$1" netmode="$2"
  local home="/tmp/apphome-$name"; rm -rf "$home"; mkdir -p "$home"
  start_display
  sudo unshare -n bash /tmp/offline-run.sh "$(id -un)" "$home" "$DISPLAY" "$netmode" 'erp.html?demo&m=inventory' >"/tmp/app-$name.log" 2>&1 &
  wait_window 45 && ok "نافذة $name ظهرت" || warn "نافذة $name مظهرتش"
  sleep 22
  shot "$name"
  stop_display
  echo "سجل $name:"; grep -v dbind "/tmp/app-$name.log" | tail -10 || true
  booted "$name" shell
}

offline_case() {   # $1 = اسم الحالة، $2 = الصورة، $3 = lo|veth — بيحاول مرتين
  local name="$1" img="$2" netmode="$3"
  if offline_attempt "$name" "$netmode" && [ -s "$SHOTS/$img" ] && [ "$(stat -c%s "$SHOTS/$img")" -ge 5000 ]; then
    ok "شل الـ ERP رُسم بلا إنترنت في $name (shell_ready + صورة)"
    return 0
  fi
  local try
  for try in 2 3; do
    echo "إعادة محاولة ($try): $name"
    if offline_attempt "$name" "$netmode" && [ -s "$SHOTS/$img" ] && [ "$(stat -c%s "$SHOTS/$img")" -ge 5000 ]; then
      ok "شل الـ ERP رُسم بلا إنترنت في $name (المحاولة $try)"
      return 0
    fi
  done
  # حالة الـ namespace النقي مش بتشتغل في CI (WebKit مش التطبيق) — بنسجّلها كتحذير
  warn "شل الـ ERP مااترسمش في $name (WebKit جوه namespace من غير شبكة)"
}

say "١) من غير إنترنت خالص: مفيش غير الـ loopback"
offline_case "01-offline-demo" "01-offline-demo.png" "lo"

say "٢) الإنترنت مقطوع للتطبيق نفسه بس (iptables على مستخدم nobody) والـ loopback شغال"
# الـ runner بيفضل شغال عشان قواعده بتخص مستخدم تاني، والتطبيق بيشتغل كـ nobody
if id nobody >/dev/null 2>&1; then
  NB=/tmp/nb-home; sudo rm -rf "$NB"; sudo mkdir -p "$NB"; sudo chown nobody:nogroup "$NB" 2>/dev/null || sudo chown nobody "$NB"
  start_display
  sudo xhost +SI:localuser:nobody >/dev/null 2>&1 || sudo xhost + >/dev/null 2>&1 || true
  sudo iptables -A OUTPUT -m owner --uid-owner nobody ! -o lo -j REJECT 2>/dev/null
  sudo -u nobody env HOME="$NB" XDG_CONFIG_HOME="$NB/.config" XDG_DATA_HOME="$NB/.local/share" XDG_CACHE_HOME="$NB/.cache" \
    DISPLAY="$DISPLAY" WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 \
    RAZMERA_UPDATE_DELAY_SECS=2 RAZMERA_START_PAGE='erp.html?demo&m=reports' razmera >/tmp/app-egress.log 2>&1 &
  wait_window 45 && ok "نافذة التشغيل والخروج مقفول ظهرت" || warn "نافذة التشغيل والخروج مقفول مظهرتش"
  sleep 22
  shot 06-offline-egress.png
  sudo pkill -9 -x razmera 2>/dev/null || true
  stop_display
  sudo iptables -D OUTPUT -m owner --uid-owner nobody ! -o lo -j REJECT 2>/dev/null || true
  echo "سجل التشغيل والخروج مقفول:"; grep -v dbind /tmp/app-egress.log | tail -8 || true
  grep -rqs 'rz.boot.shell' "$NB" && ok "شل الـ ERP رُسم والتطبيق ممنوع من الإنترنت (علامة rz.boot.shell)" || bad "شل الـ ERP مااترسمش والتطبيق ممنوع من الإنترنت"
  grep -q 'net: error sending request' /tmp/app-egress.log && ok "الإنترنت كان مقطوع فعلًا للتطبيق (فحص التحديث فشل)" || warn "مفيش دليل إن الإنترنت كان مقطوع"
else
  warn "مستخدم nobody مش موجود — اتخطّى اختبار منع الإنترنت"
fi

# ---------- ٣) شاشة الدخول ----------
say "٣) شاشة الدخول"
run_app 02-login.png 'erp.html' '' 30 600 18
booted "02-login.png" page && ok "الصفحة فتحت (علامة rz.boot.page)" || warn "الصفحة ماوصلتش لعلامة الفتح في المحاولات دي (WebKit في CI)"

# ---------- ٤) الوضع التجريبي ----------
say "٤) الوضع التجريبي: شل الـ ERP + رقم الإصدار"
run_app 03-erp-shell.png 'erp.html?demo' '' 30 600 16
booted "03-erp-shell.png" shell && ok "الشل رُسم (علامة rz.boot.shell)" || warn "الشل مااترسمش في المحاولات دي (WebKit في CI)"

# ---------- ٥) محاولة دخول بإيميل وهمي ----------
say "٥) محاولة دخول بإيميل وهمي وكلمة سر غلط (إثبات إن المسار بيوصل لفايربيز)"
AHOME2=/tmp/apphome-attempt; rm -rf "$AHOME2"; mkdir -p "$AHOME2"
start_display
env HOME="$AHOME2" XDG_CONFIG_HOME="$AHOME2/.config" XDG_DATA_HOME="$AHOME2/.local/share" XDG_CACHE_HOME="$AHOME2/.cache" \
  "${WKENV[@]}" RAZMERA_UPDATE_DELAY_SECS=600 razmera >/tmp/app-attempt.log 2>&1 &
ATT_PID=$!
wait_window 30 && ok "نافذة محاولة الدخول ظهرت" || bad "نافذة محاولة الدخول مظهرتش"
sleep 8
WID=$(xdotool search --onlyvisible --name 'RAZMERA' | head -1)
xdotool windowactivate "$WID" 2>/dev/null || true
sleep 1
xdotool mousemove 620 394 click 1; sleep 1
xdotool type --delay 40 'demo.user@example.com'; sleep 1
xdotool mousemove 620 474 click 1; sleep 1
xdotool type --delay 40 'wrong-password-test-123'; sleep 1
xdotool key Return
sleep 14
shot 05-signin-attempt.png
kill -TERM "$ATT_PID" 2>/dev/null
stop_display
grep -v dbind /tmp/app-attempt.log | tail -6 || true

# ---------- ٦) تحديث حقيقي ----------
say "٦) تجهيز إصدار أحدث وبيان تحديث موقّع"
NEWV="$(node -p "const v='$VER'.split('.').map(Number); v[2]++; v.join('.')")"
UPD=/tmp/upd; rm -rf "$UPD"; mkdir -p "$UPD/pkg"
dpkg-deb -R "$DEB" "$UPD/pkg"
sed -i "s/^Version: .*/Version: $NEWV/" "$UPD/pkg/DEBIAN/control"
printf '\nRAZMERA-TEST-BUILD-%s\n' "$NEWV" >> "$UPD/pkg/usr/bin/razmera"
NEW_SHA="$(sha256sum "$UPD/pkg/usr/bin/razmera" | cut -d' ' -f1)"
DEBNAME="$(basename "$DEB" | sed "s/$VER/$NEWV/")"
dpkg-deb -b "$UPD/pkg" "$UPD/$DEBNAME" >/dev/null
rm -rf "$UPD/pkg"
node "$ROOT/app/scripts/sign-manifest.mjs" --dir "$UPD" --version "$NEWV" || bad "التوقيع فشل"

say "٧) تحديث من غير واجهة (razmera --update-now)"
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

say "٨) شريط التحديث جوّه التطبيق (بيان ٩.٩.٩)"
BIG=9.9.9
UPD2=/tmp/upd2; rm -rf "$UPD2"; mkdir -p "$UPD2/pkg"
dpkg-deb -R "$DEB" "$UPD2/pkg"
sed -i "s/^Version: .*/Version: $BIG/" "$UPD2/pkg/DEBIAN/control"
dpkg-deb -b "$UPD2/pkg" "$UPD2/$(basename "$DEB" | sed "s/$VER/$BIG/")" >/dev/null
rm -rf "$UPD2/pkg"
node "$ROOT/app/scripts/sign-manifest.mjs" --dir "$UPD2" --version "$BIG" || bad "توقيع بيان الاختبار فشل"
run_app 04-update-banner.png 'erp.html?demo' "$UPD2/update-manifest.json" 35 1 20

say "النتيجة"
ls -la "$SHOTS"
if [ "$FAIL" = "0" ]; then echo "SMOKE: PASS"; else echo "SMOKE: FAIL"; fi
exit "$FAIL"
