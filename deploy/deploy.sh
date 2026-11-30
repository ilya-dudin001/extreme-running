#!/bin/sh
# URBAN FLOW — careful install next to existing services.
#   sudo sh deploy.sh            -> port 8081
#   sudo PORT=8095 sh deploy.sh  -> another port
# Never touches other sites, never restarts nginx (reload only), never deletes existing config.
set -eu
cd "$(dirname "$0")"
PORT="${PORT:-8081}"
WEB=/var/www/urban-flow
NAME=urban-flow
PROTECTED="22 80 443 8090"

[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
for p in $PROTECTED; do [ "$PORT" = "$p" ] && { echo "port $PORT is reserved for existing services"; exit 1; }; done
if ss -ltnH 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]$PORT\$"; then
  # allowed only if it is our own previous install
  if ! grep -qs "listen $PORT;" /etc/nginx/conf.d/$NAME.conf /etc/nginx/sites-available/$NAME && ! grep -qs "http.server $PORT " /etc/systemd/system/$NAME.service; then
    echo "port $PORT is already in use by something else — choose another: PORT=xxxx sh deploy.sh"; exit 1
  fi
fi

echo "==> files -> $WEB"
mkdir -p "$WEB"
find "$WEB" -mindepth 1 -delete
cp -r dist/. "$WEB"/

if command -v nginx >/dev/null 2>&1 && { systemctl is-active --quiet nginx 2>/dev/null || pgrep -x nginx >/dev/null; }; then
  echo "==> existing nginx detected: adding a separate server block on :$PORT (other sites untouched)"
  CONF=$(sed "s#__PORT__#$PORT#; s#__WEB__#$WEB#" urban-flow.nginx.conf.template)
  if [ -d /etc/nginx/sites-enabled ] && grep -q "sites-enabled" /etc/nginx/nginx.conf; then
    TARGET=/etc/nginx/sites-available/$NAME
    printf '%s\n' "$CONF" > "$TARGET"
    ln -sf "$TARGET" /etc/nginx/sites-enabled/$NAME
  else
    TARGET=/etc/nginx/conf.d/$NAME.conf
    printf '%s\n' "$CONF" > "$TARGET"
  fi
  if ! nginx -t; then
    echo "nginx config test failed — rolling back our file, nothing else changed"
    rm -f "$TARGET" /etc/nginx/sites-enabled/$NAME
    exit 1
  fi
  nginx -s reload
  MODE=nginx
else
  echo "==> no running nginx: serving with a small systemd service (python3) on :$PORT"
  command -v python3 >/dev/null || { echo "python3 not found (install python3 or nginx)"; exit 1; }
  cat > /etc/systemd/system/$NAME.service <<UNIT
[Unit]
Description=URBAN FLOW static game server
After=network.target

[Service]
ExecStart=$(command -v python3) -m http.server $PORT --bind 0.0.0.0 --directory $WEB
Restart=always
User=nobody
Group=nogroup

[Install]
WantedBy=multi-user.target
UNIT
  getent group nogroup >/dev/null || sed -i 's/^Group=nogroup/Group=nobody/' /etc/systemd/system/$NAME.service
  systemctl daemon-reload
  systemctl enable --now $NAME
  systemctl restart $NAME
  MODE=systemd
fi

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow "$PORT"/tcp; fi
if command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd --permanent --add-port="$PORT"/tcp && firewall-cmd --reload; fi

CODE=000
for i in 1 2 3 4 5 6 7 8 9 10; do
  CODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)
  [ "$CODE" = 200 ] && break
  sleep 1
done
echo "local check: HTTP $CODE ($MODE)"
echo "URBAN FLOW: http://<server-ip>:$PORT/"
