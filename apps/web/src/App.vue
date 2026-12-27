<script setup lang="ts">
import { useTheme } from 'vork-ui';
import SpaceTunnelTransition from '@/components/SpaceTunnelTransition.vue';

useTheme();
</script>

<template>
  <router-view />
  <space-tunnel-transition />
</template>
