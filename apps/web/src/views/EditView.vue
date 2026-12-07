<script setup lang="ts">
import { BBentoGrid, BTile } from '@bitten/ui';
import EditForm from './EditForm.vue';

/** 편집 탭(EDIT-001). 생성 타일과 같은 문법: 타일 안에 조작부. */
defineProps<{ sourceAsset?: string | undefined }>();
</script>
<template>
  <section class="view">
    <header class="head"><h1>편집</h1></header>
    <BBentoGrid>
      <BTile :span="4"><EditForm :source-asset="sourceAsset" /></BTile>
    </BBentoGrid>
  </section>
</template>
