import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import TodayView from './views/TodayView.vue';

// Hash-история: приложение работает на любом статическом хостинге и в подпапке без настройки сервера.
const routes: RouteRecordRaw[] = [
  { path: '/', name: 'today', component: TodayView },
  { path: '/course', name: 'course', component: () => import('./views/CourseView.vue') },
  { path: '/puzzles', name: 'puzzles', component: () => import('./views/PuzzlesView.vue') },
  { path: '/library', name: 'library', component: () => import('./views/LibraryView.vue') },
  { path: '/progress', name: 'progress', component: () => import('./views/ProgressView.vue') },
  { path: '/board', name: 'board', component: () => import('./views/lab/BoardLabView.vue') },
  { path: '/report', name: 'report', component: () => import('./views/report/ReportView.vue') },
  { path: '/service', name: 'service', component: () => import('./views/ServiceView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});
