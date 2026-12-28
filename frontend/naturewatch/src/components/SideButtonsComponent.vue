<script setup lang="ts">
import AccountButton from './AccountButton.vue';
</script>

<template>
  <!-- Top right. Info sits in the status strip. -->
  <div class="account-button-container">
    <AccountButton />
  </div>
</template>

<style scoped>
.account-button-container {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 10;
  display: flex;
}
</style>
