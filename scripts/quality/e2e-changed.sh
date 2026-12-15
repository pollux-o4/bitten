#!/usr/bin/env bash
# 작업 중 e2e(TEST-001): 화면·e2e가 바뀌었을 때만 돌린다.
# - e2e·스텝이 바뀜 → 그 import 그래프에 걸린 spec(--only-changed)
# - 화면 소스가 바뀜 → 핵심 흐름(생성·재사용·커스텀): 낡은 로케이터를 바로 드러낸다
set -euo pipefail
changed=$( { git diff --name-only main...HEAD; git diff --name-only HEAD; git ls-files --others --exclude-standard; } | sort -u)
if grep -qE '^(apps/web/src|packages/ui/src)/' <<<"$changed"; then
  exec playwright test apps/web/e2e/gen.spec.ts apps/web/e2e/reuse.spec.ts apps/web/e2e/custom.spec.ts --reporter=line
fi
if grep -qE '^apps/web/e2e/' <<<"$changed"; then exec playwright test --only-changed=main --reporter=line; fi
echo "e2e: 화면·e2e 변경 없음"
