/**
 * 路由設定
 * GitHub Pages 不支援 SPA 的路由回退，所以使用 Hash 模式（網址形如 /#/play），
 * 重新整理頁面時才不會出現 404。
 */
import { createRouter, createWebHashHistory } from 'vue-router'
import PlayView from '../views/PlayView.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/play' },
    { path: '/play', component: PlayView },
    // 之後加入：首頁、選關、設定等畫面
  ],
})
