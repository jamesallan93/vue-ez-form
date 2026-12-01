import { viteBundler } from '@vuepress/bundler-vite'
import { themeDefault } from '@vuepress/theme-default'
import { defineUserConfig } from 'vuepress'

// Cloudflare Web Analytics beacon token (Cloudflare dashboard > Analytics & Logs >
// Web Analytics > site > JS snippet). Read from .env so the build only injects the
// beacon when a token is set; local dev without one stays analytics-free.
const cfAnalyticsToken = process.env.CF_WEB_ANALYTICS_TOKEN

export default defineUserConfig({
  // Served from the domain root on Cloudflare Pages (https://vue-ez-form.pages.dev).
  // Switch to '/vue-ez-form/' if moving back to GitHub Pages.
  base: '/',
  lang: 'en-US',
  title: 'EzForm',
  description:
    'A validator-agnostic, component-agnostic Vue 3 form engine. Bring your own inputs, bring your own validation library.',

  // Injected via a tiny inline loader because VuePress does not escape the double
  // quotes in a JSON attribute value, which breaks a plain data-cf-beacon attribute.
  head: cfAnalyticsToken
    ? [
        [
          'script',
          {},
          `(function(){var s=document.createElement('script');s.defer=true;` +
            `s.src='https://static.cloudflareinsights.com/beacon.min.js';` +
            `s.setAttribute('data-cf-beacon',${JSON.stringify(JSON.stringify({ token: cfAnalyticsToken }))});` +
            `document.head.appendChild(s);})();`,
        ],
      ]
    : [],

  bundler: viteBundler(),
  theme: themeDefault({
    logo: '/logo.svg',
    // GitHub icon at the top right of the navbar. This theme version takes `socialLinks`;
    // the old `repo` option is ignored, which is why no GitHub link used to show.
    socialLinks: [
      { icon: 'github', link: 'https://github.com/jamesallan93/vue-ez-form', ariaLabel: 'GitHub' },
    ],
    navbar: [
      { text: 'Guide', link: '/guide/' },
      { text: 'Nuxt', link: '/guide/nuxt.md' },
      { text: '☕ Buy me a coffee', link: 'https://buymeacoffee.com/jamesallandev' },
    ],
    // Shown on pages without a sidebar (the home page). Rendered as HTML by the theme.
    footer: {
      message:
        'EzForm is free and built in my spare time. If it saves you some work, a coffee helps keep it going.<br><br>' +
        '<a href="https://buymeacoffee.com/jamesallandev" target="_blank" rel="noopener">' +
        '<img src="/buy-me-a-coffee.png" alt="Buy me a coffee" width="180"></a>',
    },
    // Nested groups use `items`, not `children`. Verified against the installed
    // package's own SidebarItem type (node_modules/@vuepress/theme-default/dist/node/index.d.ts).
    // `children` is silently ignored, which is why these groups rendered with no links at all.
    sidebar: [
      {
        text: 'Introduction',
        collapsed: false,
        items: [
          { text: 'Introduction', link: '/guide/README.md' },
          { text: 'Getting Started', link: '/guide/getting-started.md' },
          { text: 'Nuxt', link: '/guide/nuxt.md' },
        ],
      },
      {
        text: 'Core concepts',
        collapsed: false,
        items: [
          { text: 'The schema shape', link: '/guide/schema.md' },
          { text: 'Bring your own validation', link: '/guide/validation.md' },
          { text: 'Bring your own components', link: '/guide/components.md' },
          { text: 'Global config', link: '/guide/global-config.md' },
          { text: 'Layout (columns)', link: '/guide/layout.md' },
        ],
      },
      {
        text: 'Features',
        collapsed: false,
        items: [
          { text: 'Groups & arrays', link: '/guide/groups-and-arrays.md' },
          { text: 'Default values', link: '/guide/default-values.md' },
          { text: 'Slots', link: '/guide/slots.md' },
          { text: 'Handling forms', link: '/guide/handling-forms.md' },
          { text: 'The Form API', link: '/guide/form-api.md' },
        ],
      },
      {
        text: 'Examples',
        collapsed: false,
        items: [{ text: 'Signup form', link: '/guide/example-signup.md' }],
      },
    ],
  }),
})
