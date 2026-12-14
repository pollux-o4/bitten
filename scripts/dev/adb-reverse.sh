#!/usr/bin/env bash
# dev 동안 adb로 붙은 모든 폰에서 localhost:<web>·<host>가 이 PC로 가게 유지한다.
# 무선 adb는 재연결마다 reverse가 사라지므로 한 번 걸기로는 부족하다: 주기적으로 빠진 것만 다시 건다.
command -v adb >/dev/null 2>&1 || exit 0
ports=("$@")
while :; do
  for dev in $(adb devices | awk 'NR>1 && $2=="device"{print $1}'); do
    have=$(adb -s "$dev" reverse --list 2>/dev/null)
    for p in "${ports[@]}"; do
      grep -q "tcp:$p tcp:$p" <<<"$have" || adb -s "$dev" reverse "tcp:$p" "tcp:$p" >/dev/null 2>&1 || true
    done
  done
  sleep 3
done
