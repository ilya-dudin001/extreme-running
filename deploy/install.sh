#!/bin/sh
# Build URBAN FLOW from GitHub and install it SAFELY on a separate port (default 8081).
# Ports 22/80/443/8090 are refused; existing sites/services are never modified.
#   curl -fsSL https://raw.githubusercontent.com/ilya-dudin001/extreme-running/claude/serene-bell-aknwvo/deploy/install.sh | sudo PORT=8081 sh
set -eu
REPO="${REPO:-https://github.com/ilya-dudin001/extreme-running.git}"
BRANCH="${BRANCH:-claude/serene-bell-aknwvo}"
SRC=/opt/urban-flow/src
NODE_VER=v22.12.0
case "$(uname -m)" in x86_64) ARCH=x64 ;; aarch64|arm64) ARCH=arm64 ;; *) echo "unsupported CPU"; exit 1 ;; esac
command -v git >/dev/null || { echo "install git first"; exit 1; }
NODE_DIR=/opt/urban-flow/node-$NODE_VER-linux-$ARCH
if [ ! -x "$NODE_DIR/bin/node" ]; then mkdir -p /opt/urban-flow; curl -fsSL "https://nodejs.org/dist/$NODE_VER/node-$NODE_VER-linux-$ARCH.tar.xz" | tar -xJ -C /opt/urban-flow; fi
export PATH="$NODE_DIR/bin:$PATH"
if [ -d "$SRC/.git" ]; then git -C "$SRC" fetch --depth 1 origin "$BRANCH" && git -C "$SRC" reset --hard FETCH_HEAD; else git clone --depth 1 -b "$BRANCH" "$REPO" "$SRC"; fi
cd "$SRC" && npm ci --no-audit --no-fund && npx vite build
cp deploy/urban-flow.nginx.conf.template deploy/deploy.sh .
PORT="${PORT:-8081}" sh ./deploy.sh
