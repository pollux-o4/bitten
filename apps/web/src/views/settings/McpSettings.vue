<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { copyText } from '../../lib/clipboard';
import { loadMcpGuide } from '../../lib/mcp-guide';
import McpGuide from '../McpGuide.vue';

/** MCP-001 설정 칸: McpGuide를 host(/api/mcp-status·/api/remote)에 잇는다. 잠김은 묶음(SettingsGroup pro)이 맡는다. */
const guide = ref<Awaited<ReturnType<typeof loadMcpGuide>>>();
onMounted(async () => {
  guide.value = await loadMcpGuide();
});
</script>
<template>
  <McpGuide v-if="guide" v-bind="guide" @copy="(text) => void copyText(text)" />
</template>
