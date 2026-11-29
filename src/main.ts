import { mount } from 'svelte';
import './design/base.css';
import App from './ui/App.svelte';
import Catalog from './ui/catalog/Catalog.svelte';

// The component catalogue lives at #/catalog (developer page; real routing arrives with the screens).
const Root = location.hash.startsWith('#/catalog') ? Catalog : App;
mount(Root, { target: document.getElementById('app')! });
