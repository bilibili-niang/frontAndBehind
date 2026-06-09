<template>
  <div class="home-page">
    <h1>文件管理器</h1>
    <p>欢迎使用文件管理器</p>
    <nav>
      <router-link to="/search">文件搜索</router-link> |
      <router-link to="/settings">设置</router-link>
    </nav>
  </div>
</template>

<script setup lang="ts">
// 首页
</script>

<style scoped>
.home-page {
  padding: 20px;
  text-align: center;
}
nav {
  margin-top: 20px;
}
nav a {
  margin: 0 10px;
}
</style>
