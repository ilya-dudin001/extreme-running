#!/bin/sh
# Removes only what deploy.sh added.
set -eu
NAME=urban-flow
rm -f /etc/nginx/sites-enabled/$NAME /etc/nginx/sites-available/$NAME /etc/nginx/conf.d/$NAME.conf
if command -v nginx >/dev/null 2>&1 && pgrep -x nginx >/dev/null; then nginx -t && nginx -s reload; fi
if [ -f /etc/systemd/system/$NAME.service ]; then systemctl disable --now $NAME || true; rm -f /etc/systemd/system/$NAME.service; systemctl daemon-reload; fi
rm -rf /var/www/urban-flow
echo "URBAN FLOW removed (firewall rule for its port, if added, is left in place)"
