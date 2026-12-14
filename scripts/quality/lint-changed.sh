#!/usr/bin/env bash
# 작업 중 Biome 검사: main 이후 바뀐 파일 + 아직 추적 안 한 새 파일.
# biome --changed는 git diff만 봐서 새 파일을 건너뛴다(포맷 오류가 전체 검사에서야 드러남).
set -euo pipefail
mapfile -t fresh < <(git ls-files --others --exclude-standard -- '*.ts' '*.vue' '*.js' '*.mjs' '*.cjs' '*.json' '*.css')
biome check --changed --since=main --no-errors-on-unmatched
if ((${#fresh[@]})); then biome check --no-errors-on-unmatched "${fresh[@]}"; fi
