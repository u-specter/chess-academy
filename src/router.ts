import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import TodayView from './views/TodayView.vue';
import { needsOnboarding } from './lib/onboarding';

declare module 'vue-router' {
  interface RouteMeta {
    /** Экран без нижней панели вкладок. */
    focus?: boolean;
  }
}

// Hash-история: приложение работает на любом статическом хостинге и в подпапке без настройки сервера.
const routes: RouteRecordRaw[] = [
  { path: '/', name: 'today', component: TodayView },
  { path: '/course', name: 'course', component: () => import('./views/CourseView.vue') },
  { path: '/puzzles', name: 'puzzles', component: () => import('./views/PuzzlesView.vue') },
  { path: '/library', name: 'library', component: () => import('./views/LibraryView.vue') },
  { path: '/progress', name: 'progress', component: () => import('./views/ProgressView.vue') },
  { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
  { path: '/licenses', name: 'licenses', component: () => import('./views/LicensesView.vue') },
  { path: '/board', name: 'board', component: () => import('./views/lab/BoardLabView.vue') },
  // Урок — «фокус-режим» (07 П-4): без нижних вкладок.
  { path: '/lesson/:id', name: 'lesson', component: () => import('./views/LessonView.vue'), meta: { focus: true } },
  // Экзамен этапа — тоже без нижних вкладок.
  { path: '/exam/:id', name: 'exam', component: () => import('./views/ExamView.vue'), meta: { focus: true } },
  // Знакомство при первом запуске — тоже без вкладок.
  { path: '/welcome', name: 'welcome', component: () => import('./views/WelcomeView.vue'), meta: { focus: true } },
  { path: '/report', name: 'report', component: () => import('./views/report/ReportView.vue') },
  { path: '/service', name: 'service', component: () => import('./views/ServiceView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

// Первый вход на «Сегодня» без пройденного знакомства ведёт на него. Проверяем один раз за запуск.
let onboardingChecked = false;
router.beforeEach(async (to) => {
  if (onboardingChecked || to.name !== 'today') return true;
  onboardingChecked = true;
  return (await needsOnboarding()) ? { name: 'welcome' } : true;
});
