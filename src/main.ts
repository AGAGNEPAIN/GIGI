import { mount } from 'svelte';
import './design/base.css';
import App from './ui/App.svelte';
import { appliquerTheme, type Theme } from './ui/theme';

// ?theme=sombre|clair permet aux tests visuels de forcer le thème.
const t = new URLSearchParams(location.search).get('theme');
appliquerTheme(t === 'sombre' || t === 'clair' ? (t as Theme) : 'systeme');

mount(App, { target: document.getElementById('app')! });
