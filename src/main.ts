import { mount } from 'svelte';
import './index.css';
import App from './App.svelte';
import { initGrainTextures } from './lib/noise';

initGrainTextures();

const app = mount(App, {
  target: document.getElementById('app')!,
});

export default app;
