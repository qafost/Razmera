#!/usr/bin/env bash
# ============================================================
#  RAZMERA — مثبّت لينكس (من غير صلاحيات مدير)
#  بينزّل أحدث نسخة AppImage ويحطها في مكانها، ويعمل اختصار في قائمة
#  التطبيقات بأيقونته، والتطبيق بيفضل يحدّث نفسه بعد كده عادي.
#  الاستخدام:  bash install-linux.sh
# ============================================================
set -euo pipefail

REPO="qafost/Razmera"
APP_DIR="$HOME/.local/share/razmera"
BIN="$HOME/.local/bin/razmera"
DESKTOP_DIR="$HOME/.local/share/applications"
ICON_DIR="$HOME/.local/share/icons/hicolor"
ICON_URL="https://raw.githubusercontent.com/$REPO/main/desktop/build/icon.png"

say() { printf '%s\n' "$*"; }
die() { printf 'خطأ: %s\n' "$*" >&2; exit 1; }

command -v curl >/dev/null || die "محتاج curl."

say "بندوّر على أحدث نسخة…"
URL=$(curl -fsSL "https://api.github.com/repos/$REPO/releases" \
      | grep -o 'https://[^"]*Razmera-[0-9.]*-x86_64\.AppImage' | head -1)
[ -n "${URL:-}" ] || die "مقدرتش ألاقي نسخة AppImage في الإصدارات."

NAME=$(basename "$URL")
mkdir -p "$APP_DIR" "$(dirname "$BIN")" "$DESKTOP_DIR" "$ICON_DIR/512x512/apps"

say "بننزّل $NAME …"
curl -fL --progress-bar -o "$APP_DIR/$NAME.part" "$URL"
chmod +x "$APP_DIR/$NAME.part"
mv -f "$APP_DIR/$NAME.part" "$APP_DIR/$NAME"

# مشغّل ثابت: بيختار أحدث نسخة موجودة، فالتحديث الذاتي بيفضل شغال
# حتى لو اسم الملف اتغيّر لرقم نسخة جديد.
cat > "$BIN" <<'LAUNCH'
#!/usr/bin/env bash
DIR="$HOME/.local/share/razmera"
APP=$(ls -1 "$DIR"/Razmera-*.AppImage 2>/dev/null | sort -V | tail -1)
[ -n "${APP:-}" ] || { echo "مفيش نسخة RAZMERA مثبتة في $DIR"; exit 1; }
chmod +x "$APP" 2>/dev/null || true
# لو الجهاز مفيهوش FUSE شغّال (أو مش مسموح) بنشغّل النسخة المستخرجة
# بدل ما التطبيق يفشل، والتحديث الذاتي بيفضل شغال في الحالتين.
if [ ! -r /dev/fuse ] || [ ! -w /dev/fuse ] || ! (ldconfig -p 2>/dev/null | grep -q 'libfuse\.so\.2'); then
  export APPIMAGE_EXTRACT_AND_RUN=1
fi
exec "$APP" "$@"
LAUNCH
chmod +x "$BIN"

# الأيقونة (لو النت قطع بنكمّل من غيرها)
curl -fsSL -o "$ICON_DIR/512x512/apps/razmera.png" "$ICON_URL" 2>/dev/null || true

cat > "$DESKTOP_DIR/razmera.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=RAZMERA
Name[ar]=رازميرا — إدارة المتجر
Comment=إدارة المتجر: مبيعات ومخزون وحسابات وتقارير
Comment[ar]=إدارة المتجر: مبيعات ومخزون وحسابات وتقارير
Exec=$BIN %U
Icon=razmera
Terminal=false
Categories=Office;Finance;
Keywords=razmera;erp;pos;مبيعات;مخزون;
StartupNotify=true
StartupWMClass=Razmera
DESK
chmod 644 "$DESKTOP_DIR/razmera.desktop"

command -v update-desktop-database >/dev/null && update-desktop-database "$DESKTOP_DIR" >/dev/null 2>&1 || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -qtf "$ICON_DIR" >/dev/null 2>&1 || true

say ""
say "تم. RAZMERA بقى في قائمة التطبيقات باسم «رازميرا»."
say "من غير القائمة:  $BIN"
say "التحديثات بتوصل لوحدها — التطبيق بيسأل GitHub ويثبّت نفسه."
