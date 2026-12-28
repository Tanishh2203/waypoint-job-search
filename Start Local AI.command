#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v uv >/dev/null || { echo "Install uv to run MLX on Apple Silicon, or configure another endpoint in .env."; exit 1; }
if curl -fsS --max-time 3 http://127.0.0.1:8087/v1/models >/dev/null 2>&1; then
  echo "The local model server is already running on port 8087."
  exit 0
fi
WAYPOINT_MODEL_CACHE="$PWD/data/model-cache"
if [ -d "$PWD/../../work/huggingface" ]; then WAYPOINT_MODEL_CACHE="$PWD/../../work"; fi
export UV_CACHE_DIR="${UV_CACHE_DIR:-$WAYPOINT_MODEL_CACHE/uv-cache}"
export HF_HOME="${HF_HOME:-$WAYPOINT_MODEL_CACHE/huggingface}"
exec uv run --python 3.12 --with mlx-lm mlx_lm.server --model mlx-community/Qwen3.5-4B-4bit --host 127.0.0.1 --port 8087 --chat-template-args '{"enable_thinking":false}'
