import { h } from 'vue';
import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import ThemeSwitcher from './ThemeSwitcher.vue';
import SvgDiagram from './SvgDiagram.vue';
import ReadingProgress from './ReadingProgress.vue';
import './themes.css';

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'layout-top': () => h(ReadingProgress),
      'nav-bar-content-after': () => h(ThemeSwitcher, { variant: 'desktop' }),
      'nav-screen-content-after': () => h(ThemeSwitcher, { variant: 'mobile' }),
    });
  },
  enhanceApp({ app }) {
    app.component('SvgDiagram', SvgDiagram);
  },
} satisfies Theme;
