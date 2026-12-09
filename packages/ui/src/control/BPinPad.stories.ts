import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BPinPad } from '../index';

const meta: Meta = { title: 'Components/Control/PinPad' };
export default meta;

export const FourDigits: StoryObj = {
  render: () => ({
    components: { BPinPad },
    setup: () => ({ pin: ref('') }),
    template: `<div style="max-width:340px;padding:12px"><BPinPad v-model="pin" label="PIN 4자리" :length="4" /></div>`,
  }),
};

export const SixDigits: StoryObj = {
  render: () => ({
    components: { BPinPad },
    setup: () => ({ pin: ref('') }),
    template: `<div style="max-width:340px;padding:12px"><BPinPad v-model="pin" label="복구 비밀번호 6자리" :length="6" /></div>`,
  }),
};
