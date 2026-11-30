import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import vuetify from 'vite-plugin-vuetify';
import { defineConfig, postcssIsolateStyles } from 'vitepress';
import { crosslinksConfig } from 'vitepress-plugin-crosslinks';

// every vuetify/components/<Name> entry point
const vuetifyComponentsDir = join(dirname(createRequire(import.meta.url).resolve('vuetify')), 'components');
const vuetifyComponentEntries = readdirSync(vuetifyComponentsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `vuetify/components/${entry.name}`);

// VitePress's page stylesheets, the ones postcssIsolateStyles scopes
const pageStyles = [/vp-doc\.css/, /base\.css/];

// joins each selector list of the page stylesheets without whitespace: postcssIsolateStyles inserts its prefix after
// the whitespace that starts a selector on its own line, so `*,\n::before` would become `:not(...) ::before`, which
// matches the pseudo-elements inside the demos as well
const joinSelectorLists = {
  postcssPlugin: 'join-selector-lists',
  Once(root: { source?: { input: { file?: string } }; walkRules: (cb: (rule: any) => void) => void }) {
    const file = root.source?.input.file;
    if (!file || !pageStyles.some((re) => re.test(file))) return;
    root.walkRules((rule) => {
      if (rule.selector) rule.selector = rule.selectors.join(',');
    });
  },
};

export default defineConfig({
  title: 'DynamicForms Vuetify Inputs',
  description: 'Vuetify 4 fields that share one layout, so text fields, selects, checkboxes and date pickers align. Density and variant are set per app, section or field.',
  srcExclude: ['readme.md'],
  transformHead({ pageData, siteConfig }) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '.html');
    return [['link', { rel: 'canonical', href: `https://docs.velis.si${siteConfig.site.base}${path}` }]];
  },
  markdown: {
    config: crosslinksConfig({
      projects: {
        'vue-forms': 'https://docs.velis.si/dynamicforms/vue-forms',
        'vuetify-modal-form-kit': 'https://docs.velis.si/dynamicforms/vuetify-modal-form-kit',
      },
    }),
  },
  ignoreDeadLinks: [
    /^http:\/\/localhost/,
  ],
  themeConfig: {
    logo: '/logo.png',
    nav: [
      { text: 'Home', link: '/' },
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'API', link: '/examples/index' }
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Rationale',
          items: [
            { text: 'Why the library exists', link: '/guide/rationale' },
          ]
        },
        {
          text: 'Getting Started',
          items: [
            { text: 'Installation', link: '/guide/getting-started#installation' },
            { text: 'Basic Usage', link: '/guide/getting-started#basic-usage' },
            { text: 'Using with DynamicForms', link: '/guide/getting-started#using-with-dynamicforms' },
            { text: 'Using without DynamicForms', link: '/guide/getting-started#using-without-dynamicforms' },
            { text: 'Available Components', link: '/guide/getting-started#available-components' },
            { text: 'Server-side rendering', link: '/guide/ssr' },
            { text: 'Accessibility', link: '/guide/accessibility' },
            { text: 'TypeScript types', link: '/guide/typescript' },
          ]
        },
        {
          text: 'Migration',
          items: [
            { text: 'Changelog', link: '/guide/changelog' },
            { text: 'Migration guide', link: '/guide/migration' },
          ]
        }
      ],
      '/examples/': [
        {
          text: 'API with Examples',
          items: [
            { text: 'input base', link: '/examples/input-base' },
            { text: 'validation and i18n', link: '/examples/validators' },
            { text: 'groups', link: '/examples/groups' },
            { text: 'density', link: '/examples/density' },
            { text: 'configuration', link: '/examples/configuration' },
            { text: 'responsive options', link: '/examples/responsive-render-options' },
            { text: 'localisation', link: '/examples/localisation' },
            { text: 'df-actions', link: '/examples/df-actions' },
            { text: 'df-checkbox', link: '/examples/df-checkbox' },
            { text: 'df-color', link: '/examples/df-color' },
            { text: 'df-date-time', link: '/examples/df-datetime' },
            { text: 'df-file', link: '/examples/df-file' },
            { text: 'df-image', link: '/examples/df-image' },
            { text: 'df-input', link: '/examples/df-input' },
            { text: 'df-input-group', link: '/examples/df-input-group' },
            { text: 'df-input-hint', link: '/examples/df-input-hint' },
            { text: 'df-rtf-editor', link: '/examples/df-rtf-editor' },
            { text: 'df-select', link: '/examples/df-select' },
            { text: 'df-text-area', link: '/examples/df-text-area' },
          ]
        }
      ]
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/dynamicforms/vuetify-inputs' }
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2025 Jure Erznožnik'
    }
  },
  vite: {
    plugins: [vuetify()],
    css: {
      postcss: {
        // a demo renders as in an application: the page's styles (.vp-doc, not layered, and the base reset) do not
        // reach inside it or the overlays it opens
        plugins: [
          joinSelectorLists,
          postcssIsolateStyles({
            prefix: ':not(:where(.demo-container, .demo-container *, .v-overlay-container, .v-overlay-container *))',
          }),
        ],
      },
    },
    optimizeDeps: {
      // all of Vuetify in one pre-bundle: a module served outside it has its own overlay stack in dev, and a menu
      // opened in a dialog then renders behind the dialog
      include: ['vuetify', 'vuetify/components', 'vuetify/directives', ...vuetifyComponentEntries],
    },
    ssr: {
      noExternal: [
        /vuetify/,
        'isomorphic-dompurify',
        'vue-cached-icon',
      ],
    }
  },
});

