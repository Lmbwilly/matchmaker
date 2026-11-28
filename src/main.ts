import { config } from '@fortawesome/fontawesome-svg-core'
import '@fortawesome/fontawesome-svg-core/styles.css'
import '@fontsource-variable/figtree'
import '@fontsource-variable/space-grotesk'

import { createApp } from 'vue'

import App from './App.vue'
import { i18n } from './i18n'
import './style.css'

config.autoAddCss = false
document.documentElement.lang = i18n.global.locale.value

createApp(App).use(i18n).mount('#app')
