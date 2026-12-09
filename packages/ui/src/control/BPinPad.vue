<script setup lang="ts">
import { t } from '../copy';
import BPressButton from './BPressButton.vue';
import { appendPinDigit, removePinDigit } from './pin';

/** Control: 숫자 PIN 입력 패드. 점(●○) 표시와 0~9·지우기 키패드를 제공한다. */
const props = withDefaults(
  defineProps<{
    label: string;
    length?: 4 | 6;
    disabled?: boolean;
  }>(),
  { length: 4 },
);

const model = defineModel<string>({ default: '' });

const emit = defineEmits<{
  complete: [value: string];
}>();

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

function press(digit: string) {
  if (props.disabled) return;
  const { value, completed } = appendPinDigit(model.value, digit, props.length);
  if (value === model.value) return;
  model.value = value;
  if (completed) {
    emit('complete', value);
  }
}

function backspace() {
  if (props.disabled) return;
  model.value = removePinDigit(model.value);
}

function onKey(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^[0-9]$/.test(e.key)) {
    e.preventDefault();
    press(e.key);
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    backspace();
  }
}
</script>

<template>
  <div class="pin-pad" role="group" :aria-label="label" tabindex="0" @keydown="onKey">
    <span class="pin-label">{{ label }}</span>
    <span
      aria-live="polite"
      style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap"
    >
      {{ t('pin.pad.enteredCount', { count: model.length, length }) }}
    </span>
    <div class="pin-dots" aria-hidden="true">
      <span v-for="i in length" :key="i" class="pin-dot">
        {{ model.length >= i ? '●' : '○' }}
      </span>
    </div>
    <div class="keypad">
      <BPressButton
        v-for="d in KEYS"
        :key="d"
        class="key"
        :label="d"
        :disabled="disabled"
        @click="press(d)"
      >
        {{ d }}
      </BPressButton>
      <span aria-hidden="true" />
      <BPressButton class="key" label="0" :disabled="disabled" @click="press('0')">0</BPressButton>
      <BPressButton class="key" :label="t('pin.pad.backspace')" :disabled="disabled" @click="backspace">⌫</BPressButton>
    </div>
  </div>
</template>

<style scoped>
.pin-pad {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.pin-label {
  font-size: var(--fs-footnote);
  color: var(--ink-muted);
}
.pin-dots {
  display: flex;
  justify-content: center;
  gap: 12px;
  font-size: 1.25rem;
  letter-spacing: 2px;
}
.pin-dot {
  color: var(--ink);
}
.keypad {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  width: 100%;
  max-width: 240px;
}
.key {
  min-height: 52px;
  min-width: 52px;
  font-size: 1.25rem;
}
</style>
