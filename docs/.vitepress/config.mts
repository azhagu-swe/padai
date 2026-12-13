import { defineConfig, type HeadConfig } from 'vitepress';
import { withMermaid } from 'vitepress-plugin-mermaid';
import llmstxt from 'vitepress-plugin-llms';

const SITE_URL = 'https://azhagu-swe.github.io/padai';
const BASE_PATH = '/padai/';

const CHAPTER_SLUGS = [
  '01-USER-GUIDE',
  '02-DEVELOPER-GUIDE',
  '03-API-AND-DATA-REFERENCE',
  '04-CONTRIBUTING-AND-TROUBLESHOOTING',
] as const;

const EN_SIDEBAR = [
  {
    text: 'Getting Started & Guides',
    items: [
      { text: 'Overview', link: '/en/' },
      { text: '01. User Guide', link: '/en/01-USER-GUIDE' },
      { text: '02. Developer Guide', link: '/en/02-DEVELOPER-GUIDE' },
    ],
  },
  {
    text: 'Reference & Operations',
    items: [
      { text: '03. API & Data Reference', link: '/en/03-API-AND-DATA-REFERENCE' },
      { text: '04. Contributing & Troubleshooting', link: '/en/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
    ],
  },
];

const TANGLISH_SIDEBAR = [
  {
    text: 'Getting Started & Guides',
    items: [
      { text: 'Overview', link: '/tanglish/' },
      { text: '01. User Guide', link: '/tanglish/01-USER-GUIDE' },
      { text: '02. Developer Guide', link: '/tanglish/02-DEVELOPER-GUIDE' },
    ],
  },
  {
    text: 'Reference & Operations',
    items: [
      { text: '03. API & Data Reference', link: '/tanglish/03-API-AND-DATA-REFERENCE' },
      { text: '04. Contributing & Troubleshooting', link: '/tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
    ],
  },
];

const TA_SIDEBAR = [
  {
    text: 'தொடக்கம் & கையேடுகள்',
    items: [
      { text: 'முகப்பு (Overview)', link: '/ta/' },
      { text: '01. பயனர் கையேடு', link: '/ta/01-USER-GUIDE' },
      { text: '02. Developer வழிகாட்டி', link: '/ta/02-DEVELOPER-GUIDE' },
    ],
  },
  {
    text: 'குறிப்பு & பங்களிப்பு',
    items: [
      { text: '03. API & Data குறிப்பு', link: '/ta/03-API-AND-DATA-REFERENCE' },
      { text: '04. பங்களிப்பு & சிக்கல் தீர்வு', link: '/ta/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
    ],
  },
];

function toCleanRoute(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/');
  if (normalized === 'index.md') return '/';
  if (normalized.endsWith('/index.md')) {
    return `/${normalized.slice(0, -'index.md'.length)}`;
  }
  return `/${normalized.replace(/\.md$/i, '')}`;
}

function detectLanguageInfo(route: string): {
  langCode: 'en' | 'ta-Latn' | 'ta';
  ogLocale: string;
  chapterSlug: string | null;
  isLocaleIndex: boolean;
} {
  if (route.startsWith('/ta/')) {
    const rest = route.slice('/ta/'.length).replace(/\/$/, '');
    return {
      langCode: 'ta',
      ogLocale: 'ta_IN',
      chapterSlug: CHAPTER_SLUGS.find((s) => s === rest) ?? null,
      isLocaleIndex: rest === '',
    };
  }
  if (route.startsWith('/tanglish/')) {
    const rest = route.slice('/tanglish/'.length).replace(/\/$/, '');
    return {
      langCode: 'ta-Latn',
      ogLocale: 'en_IN',
      chapterSlug: CHAPTER_SLUGS.find((s) => s === rest) ?? null,
      isLocaleIndex: rest === '',
    };
  }
  const rest = route.startsWith('/en/') ? route.slice('/en/'.length).replace(/\/$/, '') : '';
  return {
    langCode: 'en',
    ogLocale: 'en_US',
    chapterSlug: CHAPTER_SLUGS.find((s) => s === rest) ?? null,
    isLocaleIndex: route === '/' || route === '/en/',
  };
}

export default withMermaid(
  defineConfig({
    base: BASE_PATH,
    title: 'PadAI (படை) Docs',
    description:
      'Local-first BYOK multi-agent engineering workspace documentation in English, Tanglish, and Tamil.',
    cleanUrls: true,
    appearance: false,
    lastUpdated: true,
    ignoreDeadLinks: 'localhostLinks',
    srcExclude: ['ai/**', 'features/**', 'TECHNICAL_DOCUMENTATION.md'],

    sitemap: {
      hostname: `${SITE_URL}/`,
    },

    head: [
      ['link', { rel: 'icon', type: 'image/svg+xml', href: `${BASE_PATH}favicon.svg` }],
      ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
      ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
      [
        'link',
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+Tamil:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap',
        },
      ],
      ['link', { rel: 'alternate', type: 'text/plain', href: `${BASE_PATH}llms.txt`, title: 'PadAI LLMs Index' }],
      [
        'script',
        {},
        `(() => {
  try {
    const saved = localStorage.getItem('padai-docs-theme');
    const theme = saved === 'dark' || saved === 'light' || saved === 'abyss' || saved === 'paper' ? saved : 'dark';
    const root = document.documentElement;
    root.setAttribute('data-padai-theme', theme);
    root.classList.toggle('dark', theme === 'dark' || theme === 'abyss');
  } catch {}
})();`,
      ],
    ],

    locales: {
      en: {
        label: 'English',
        lang: 'en-US',
        link: '/en/',
        themeConfig: {
          nav: [
            { text: 'User Guide', link: '/en/01-USER-GUIDE' },
            { text: 'Developer', link: '/en/02-DEVELOPER-GUIDE' },
            { text: 'API & Data', link: '/en/03-API-AND-DATA-REFERENCE' },
            { text: 'FAQ', link: '/en/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
          ],
          sidebar: { '/en/': EN_SIDEBAR },
          outline: { level: [2, 3], label: 'On this page' },
          docFooter: { prev: 'Previous', next: 'Next' },
          returnToTopLabel: 'Return to top',
          sidebarMenuLabel: 'Menu',
          langMenuLabel: 'Language',
        },
      },
      tanglish: {
        label: 'Tanglish',
        lang: 'ta-Latn',
        link: '/tanglish/',
        themeConfig: {
          nav: [
            { text: 'User Guide', link: '/tanglish/01-USER-GUIDE' },
            { text: 'Developer', link: '/tanglish/02-DEVELOPER-GUIDE' },
            { text: 'API & Data', link: '/tanglish/03-API-AND-DATA-REFERENCE' },
            { text: 'FAQ', link: '/tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
          ],
          sidebar: { '/tanglish/': TANGLISH_SIDEBAR },
          outline: { level: [2, 3], label: 'Indha Page-la' },
          docFooter: { prev: 'Munthayadhu', next: 'Aduthadhu' },
          returnToTopLabel: 'Mela Poga',
          sidebarMenuLabel: 'Menu',
          langMenuLabel: 'Language',
        },
      },
      ta: {
        label: 'தமிழ்',
        lang: 'ta-IN',
        link: '/ta/',
        themeConfig: {
          nav: [
            { text: 'பயனர் கையேடு', link: '/ta/01-USER-GUIDE' },
            { text: 'Developer', link: '/ta/02-DEVELOPER-GUIDE' },
            { text: 'API குறிப்பு', link: '/ta/03-API-AND-DATA-REFERENCE' },
            { text: 'FAQ', link: '/ta/04-CONTRIBUTING-AND-TROUBLESHOOTING' },
          ],
          sidebar: { '/ta/': TA_SIDEBAR },
          outline: { level: [2, 3], label: 'இந்தப் பக்கத்தில்' },
          docFooter: { prev: 'முந்தையது', next: 'அடுத்தது' },
          returnToTopLabel: 'மேலே செல்',
          sidebarMenuLabel: 'பட்டியல்',
          langMenuLabel: 'மொழி',
        },
      },
    },

    themeConfig: {
      logo: '/favicon.svg',
      siteTitle: 'PadAI Docs',
      nav: [
        { text: 'English', link: '/en/01-USER-GUIDE' },
        { text: 'Tanglish', link: '/tanglish/01-USER-GUIDE' },
        { text: 'தமிழ்', link: '/ta/01-USER-GUIDE' },
      ],
      sidebar: {
        '/en/': EN_SIDEBAR,
        '/tanglish/': TANGLISH_SIDEBAR,
        '/ta/': TA_SIDEBAR,
      },
      outline: { level: [2, 3], label: 'On this page' },
      docFooter: { prev: 'Previous', next: 'Next' },
      returnToTopLabel: 'Return to top',
      sidebarMenuLabel: 'Menu',
      langMenuLabel: 'Language',
      search: {
        provider: 'local',
      },
      socialLinks: [{ icon: 'github', link: 'https://github.com/azhagu-swe/padai' }],
      editLink: {
        pattern: 'https://github.com/azhagu-swe/padai/edit/main/docs/:path',
        text: 'Edit this page on GitHub',
      },
      footer: {
        message: 'Released under the MIT License.',
        copyright: 'PadAI (படை) — Local-First BYOK Multi-Agent Engineering Workspace',
      },
    },

    vite: {
      plugins: [
        llmstxt({
          domain: 'https://azhagu-swe.github.io',
          ignoreFiles: ['ai/**', 'features/**', 'TECHNICAL_DOCUMENTATION.md'],
        }),
      ],
    },

    mermaid: {
      theme: 'neutral',
    },

    transformHead({ pageData, siteData }) {
      const route = toCleanRoute(pageData.relativePath);
      const canonicalUrl = `${SITE_URL}${route === '/' ? '/' : route}`;
      const pageTitle = pageData.title ? `${pageData.title} | ${siteData.title}` : siteData.title;
      const pageDescription = pageData.description || siteData.description;
      const ogImage = `${SITE_URL}/og-image.svg`;
      const { langCode, ogLocale, chapterSlug, isLocaleIndex } = detectLanguageInfo(route);

      const head: HeadConfig[] = [
        ['link', { rel: 'canonical', href: canonicalUrl }],
        ['meta', { property: 'og:type', content: chapterSlug ? 'article' : 'website' }],
        ['meta', { property: 'og:site_name', content: 'PadAI — படை' }],
        ['meta', { property: 'og:title', content: pageTitle }],
        ['meta', { property: 'og:description', content: pageDescription }],
        ['meta', { property: 'og:url', content: canonicalUrl }],
        ['meta', { property: 'og:image', content: ogImage }],
        ['meta', { property: 'og:locale', content: ogLocale }],
        ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
        ['meta', { name: 'twitter:title', content: pageTitle }],
        ['meta', { name: 'twitter:description', content: pageDescription }],
        ['meta', { name: 'twitter:image', content: ogImage }],
      ];

      if (chapterSlug) {
        head.push(
          ['link', { rel: 'alternate', hreflang: 'en', href: `${SITE_URL}/en/${chapterSlug}` }],
          ['link', { rel: 'alternate', hreflang: 'ta-Latn', href: `${SITE_URL}/tanglish/${chapterSlug}` }],
          ['link', { rel: 'alternate', hreflang: 'ta', href: `${SITE_URL}/ta/${chapterSlug}` }],
          ['link', { rel: 'alternate', hreflang: 'x-default', href: `${SITE_URL}/en/${chapterSlug}` }],
        );
      } else if (isLocaleIndex) {
        head.push(
          ['link', { rel: 'alternate', hreflang: 'en', href: `${SITE_URL}/en/` }],
          ['link', { rel: 'alternate', hreflang: 'ta-Latn', href: `${SITE_URL}/tanglish/` }],
          ['link', { rel: 'alternate', hreflang: 'ta', href: `${SITE_URL}/ta/` }],
          ['link', { rel: 'alternate', hreflang: 'x-default', href: `${SITE_URL}/` }],
        );
      }

      const jsonLd = chapterSlug
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'TechArticle',
              headline: pageData.title || chapterSlug,
              description: pageDescription,
              inLanguage: langCode,
              mainEntityOfPage: canonicalUrl,
              url: canonicalUrl,
              author: { '@type': 'Organization', name: 'PadAI (படை)', url: `${SITE_URL}/` },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'PadAI Docs', item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: pageData.title || chapterSlug, item: canonicalUrl },
              ],
            },
          ]
        : [
            {
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name: 'PadAI (படை)',
              applicationCategory: 'DeveloperApplication',
              operatingSystem: 'Windows, macOS, Linux',
              license: 'https://opensource.org/licenses/MIT',
              inLanguage: ['en', 'ta-Latn', 'ta'],
              url: `${SITE_URL}/`,
              description: pageDescription,
            },
          ];

      head.push(['script', { type: 'application/ld+json' }, JSON.stringify(jsonLd)]);
      return head;
    },
  }),
);
