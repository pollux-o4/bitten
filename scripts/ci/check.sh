#!/bin/sh
# 완료 전 검사(TEST-001): 서로 기다릴 필요 없는 정적 검사·단위 테스트·Rust 테스트를 동시에 돌린다. 하나라도 실패하면 실패.
pnpm static & s=$!
pnpm test:coverage & t=$!
pnpm test:desktop; code=$?
wait $s || code=1
wait $t || code=1
exit $code
