import { createApp } from 'vue';
import { installSoundUnlock } from './lib/sound';
import App from './App.vue';
import { router } from './router';
import './styles/base.css';

installSoundUnlock();
createApp(App).use(router).mount('#app');
