<script setup lang="ts">
import './neu.css';

/** Control: 누르는 버튼. primary=강조색 채움, secondary=돌출, danger=돌출 + 위험색 글자(되돌릴 수 없는 동작), on-glass=Surface 위 평면형, plain=글자만(Surface의 보조 동작), media=사진·그림 위에 얹는 작은 반투명 원(닫기 등). href가 있으면 같은 모양의 링크(내려받기 등). */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'danger' | 'on-glass' | 'plain' | 'media';
    shape?: 'pill' | 'round';
    disabled?: boolean;
    label?: string;
    loading?: boolean;
    href?: string;
    /** href가 있을 때 '_blank'면 새 탭(opener 끊음). */
    target?: string | undefined;
    download?: string;
  }>(),
  { variant: 'secondary', shape: 'pill' },
);
</script>
<template>
  <a v-if="href" class="pb neu" :class="[variant, shape]" :href="href" :target="target" :rel="target === '_blank' ? 'noopener noreferrer' : undefined" :download="download" :aria-label="label"><slot /></a>
  <button v-else type="button" class="pb neu" :class="[variant, shape, { loading }]" :disabled="disabled || loading" :aria-label="label" :aria-busy="loading || undefined">
    <span v-if="loading" class="spin" aria-hidden="true" /><slot />
  </button>
</template>
<style scoped>
a.pb{text-decoration:none;box-sizing:border-box}
.pb{--lift:var(--raise-md);--sink:var(--inset-sm);min-height:var(--touch);min-width:var(--touch);border-radius:var(--r-pill);padding:0 18px;font-weight:600;font-size:var(--fs-body);white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:6px}
/* 동그란 버튼은 늘 1:1 — 부모 flex가 높이를 늘리면 폭도 같이 늘어 원을 유지한다(타원 금지). */
.pb.round{border-radius:50%;padding:0;aspect-ratio:1;flex:none}
.pb:active:not(:disabled){transform:scale(.96)}
.pb.primary,.pb.primary:active:not(:disabled){background:var(--tint);color:var(--on-tint);border-color:transparent;box-shadow:none}
/* 비활성 주 버튼: 눌림(inset)은 '켜짐' 문법이라 쓰지 않는다. 평면 + 옅은 강조색으로 '주 동작이지만 아직 못 누름'을 표시(M3 disabled container). */
.pb.primary:disabled{opacity:1;background:color-mix(in srgb,var(--tint) 14%,var(--control));color:var(--ink-muted);border-color:var(--control-edge);box-shadow:none}
.pb.primary:active:not(:disabled){filter:brightness(.92)}
.pb.danger{color:var(--danger)}
.pb.on-glass,.pb.on-glass:active:not(:disabled){box-shadow:none;border-color:var(--glass-edge);background:transparent}
.pb.on-glass:active:not(:disabled){background:var(--glass-fill)}
.pb.plain,.pb.plain:active:not(:disabled){box-shadow:none;border-color:transparent;background:none}
.pb.plain:active:not(:disabled){opacity:.6}
/* media: 그림 위 30px 반투명 원(손 닿는 영역은 --touch 그대로). 그림 색을 흐려 비치게 해 어떤 사진 위에서도 읽힌다. */
:where(.pb.media){position:relative}
.pb.media,.pb.media:active:not(:disabled){box-shadow:none;border-color:transparent;background:none;color:#fff}
.pb.media::before{content:'';position:absolute;inset:7px;border-radius:50%;background:rgba(20,18,16,.38);backdrop-filter:blur(16px) saturate(160%);-webkit-backdrop-filter:blur(16px) saturate(160%);box-shadow:inset 0 0 0 .5px rgba(255,255,255,.18);z-index:-1;transition:background var(--dur-fast) ease}
.pb.media{isolation:isolate}
.pb.media:active:not(:disabled)::before{background:rgba(20,18,16,.55)}
.pb.primary.loading:disabled{background:var(--tint);color:var(--on-tint);box-shadow:none;opacity:.85}
.spin{width:14px;height:14px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(1turn)}}
</style>
