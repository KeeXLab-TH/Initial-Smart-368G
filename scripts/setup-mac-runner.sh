#!/bin/sh
# One-command setup guide for MacBook Air M1 as a GitHub Actions self-hosted runner
# Repo: https://github.com/KeeXLab-TH/Initial-Smart-368G
set -e

REPO_URL="https://github.com/KeeXLab-TH/Initial-Smart-368G"
RUNNER_DIR="$HOME/actions-runner-368g"
RUNNER_VER="2.338.2"

echo "=== Initial SMART 368G · Mac M1 Runner Setup ==="
echo "1) Go to: $REPO_URL/settings/actions/runners/new"
echo "2) Select macOS + ARM64 and copy the registration TOKEN."
printf "Paste runner TOKEN here: "
read -r TOKEN

if [ -z "$TOKEN" ]; then
  echo "Token is required."
  exit 1
fi

mkdir -p "$RUNNER_DIR"
cd "$RUNNER_DIR"

if [ ! -f "config.sh" ]; then
  echo "Downloading GitHub Actions runner v${RUNNER_VER} (osx-arm64)..."
  curl -fsSL -o actions-runner.tar.gz "https://github.com/actions/runner/releases/download/v${RUNNER_VER}/actions-runner-osx-arm64-${RUNNER_VER}.tar.gz"
  tar xzf actions-runner.tar.gz
  rm -f actions-runner.tar.gz
fi

./config.sh --url "$REPO_URL" --token "$TOKEN" --name "macbook-air-m1" --labels "self-hosted,macOS,ARM64" --unattended --replace
./svc.sh install
./svc.sh start

echo ""
echo "Done! Your MacBook Air M1 is now online as a self-hosted runner."
echo "You can trigger builds directly from the Web Control Panel."
