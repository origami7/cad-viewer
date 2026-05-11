import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'

// 导入页面组件
import Frontpage from '../pages/Frontpage.vue'
import Officialpage from '../pages/Officialpage.vue'

// 定义路由规则
const routes: RouteRecordRaw[] = [
  {
    path: '/official',
    name: 'Official',
    component: Officialpage
  },
  {
    path: '/app',
    name: 'Home',
    component: Frontpage
  },
  {
    path: '/',
    redirect: '/official'
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/official'
  }
]

// 创建路由实例
const router = createRouter({
  history: createWebHistory(),
  routes
})

export default router
