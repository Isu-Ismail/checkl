import { mount } from 'svelte'
import '@fontsource-variable/space-grotesk'
import './styles/theme.css'
import App from './App.svelte'
import { app } from '$core/state/store.svelte'
import { ui } from '$core/state/ui.svelte'
import { startShareRoute } from '$features/share'

ui.init()
await app.init()
startShareRoute()

export default mount(App, {
  target: document.getElementById('app')!,
})
