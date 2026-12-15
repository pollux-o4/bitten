<script setup lang="ts">
import { BSegmented, BTile, type Locale, locale, saveLocale, t } from '@bitten/ui';
import { ref, watch } from 'vue';
import { loadTheme, saveTheme, switchTheme, type Theme } from '../lib/theme';

const theme = ref<Theme>(loadTheme());
watch(theme, (value) => {
  saveTheme(value);
  switchTheme(value);
});
const themes = [
  { value: 'system' as const, label: t('settings.theme.system') },
  { value: 'light' as const, label: t('settings.theme.light') },
  { value: 'dark' as const, label: t('settings.theme.dark') },
];

// UI-011: 언어를 바꾸면 기기에 남기고 화면을 다시 연다(문구는 그릴 때 한 번 읽는다).
const lang = ref<Locale>(locale());
watch(lang, (value) => {
  saveLocale(value);
  location.reload();
});
const langs = [
  { value: 'ko' as const, label: t('settings.locale.ko') },
  { value: 'en' as const, label: t('settings.locale.en') },
];
</script>
<template>
  <BTile :span="4" class="theme">
    <span class="theme__label" aria-hidden="true">{{ t('settings.theme.label') }}</span>
    <BSegmented v-model="theme" :label="t('settings.theme.label')" :options="themes" class="theme__seg" />
  </BTile>
  <BTile :span="4" class="theme">
    <span class="theme__label" aria-hidden="true">{{ t('settings.locale.label') }}</span>
    <BSegmented v-model="lang" :label="t('settings.locale.label')" :options="langs" class="theme__seg" />
  </BTile>
</template>
<style scoped>
.theme{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}
.theme__label{font-size:var(--fs-body);font-weight:650}
.theme__seg{flex:0 1 320px;min-width:240px}
</style>
