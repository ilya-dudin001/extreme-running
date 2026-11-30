#!/bin/sh
# URBAN FLOW — one-command install on a Linux server (Debian/Ubuntu/RHEL family), as root:
#   curl -fsSL https://raw.githubusercontent.com/ilya-dudin001/extreme-running/claude/serene-bell-aknwvo/deploy/install.sh | sh
# Installs git + nginx + a local Node.js, builds the game from GitHub and serves it on port 80.
set -e
REPO="${REPO:-https://github.com/ilya-dudin001/extreme-running.git}"
BRANCH="${BRANCH:-claude/serene-bell-aknwvo}"
SRC=/opt/urban-flow/src
WEB=/var/www/urban-flow
NODE_VER=v22.12.0

echo "==> installing packages"
if command -v apt-get >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y && apt-get install -y git nginx curl xz-utils ca-certificates
elif command -v dnf >/dev/null; then dnf install -y git nginx curl xz tar
elif command -v yum >/dev/null; then yum install -y git nginx curl xz tar
else echo "unsupported distro"; exit 1; fi

echo "==> Node.js $NODE_VER"
case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64|arm64) ARCH=arm64 ;; *) echo "unsupported CPU $(uname -m)"; exit 1 ;; esac
NODE_DIR=/opt/urban-flow/node-$NODE_VER-linux-$ARCH
if [ ! -x "$NODE_DIR/bin/node" ]; then
  mkdir -p /opt/urban-flow
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-$ARCH.tar.xz" | tar -xJ -C /opt/urban-flow
fi
export PATH="$NODE_DIR/bin:$PATH"

echo "==> fetching the game"
if [ -d "$SRC/.git" ]; then git -C "$SRC" fetch --depth 1 origin "$BRANCH" && git -C "$SRC" reset --hard FETCH_HEAD
else git clone --depth 1 -b "$BRANCH" "$REPO" "$SRC"; fi

echo "==> building"
cd "$SRC"
npm ci --no-audit --no-fund
npx vite build

echo "==> publishing to $WEB"
mkdir -p "$WEB"
rm -rf "$WEB"/*
cp -r dist/* "$WEB"/
CONF=$(sed "s#root /usr/share/nginx/html;#root $WEB;#" nginx.conf)
if [ -d /etc/nginx/sites-available ]; then
  printf '%s\n' "$CONF" > /etc/nginx/sites-available/urban-flow
  ln -sf /etc/nginx/sites-available/urban-flow /etc/nginx/sites-enabled/urban-flow
  rm -f /etc/nginx/sites-enabled/default
else
  printf '%s\n' "$CONF" > /etc/nginx/conf.d/urban-flow.conf
  rm -f /etc/nginx/conf.d/default.conf
fi
nginx -t
systemctl enable nginx >/dev/null 2>&1 || true
systemctl restart nginx 2>/dev/null || nginx -s reload 2>/dev/null || nginx

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow 80/tcp; fi
if command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd --permanent --add-service=http && firewall-cmd --reload; fi

IP=$(curl -fsS -4 --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
echo ""
echo "URBAN FLOW is up:  http://$IP/"
