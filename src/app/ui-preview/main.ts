// Entry soltanto di sviluppo: nessun import del bootstrap o dei repository remoti.
import { createApp } from 'vue';
import { createPinia } from 'pinia';
import PreviewApp from './PreviewApp.vue';

if (!import.meta.env.DEV) throw new Error('La preview UI è disponibile solo in sviluppo.');
createApp(PreviewApp).use(createPinia()).mount('#preview-root');
