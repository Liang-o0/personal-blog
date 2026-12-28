import { rehypeHeadingIds } from '@astrojs/markdown-remark'
import mermaid from 'astro-mermaid'
//import vercel from '@astrojs/vercel'
import AstroPureIntegration from 'astro-pure'
import { typst } from 'astro-typst'
import { defineConfig, fontProviders } from 'astro/config'
import rehypeKatex from 'rehype-katex'
import remarkMath from 'remark-math'

// Local integrations
import { rehypeAnswerReveal } from './src/plugins/rehype-answer-reveal.ts'
import rehypeAutolinkHeadings from './src/plugins/rehype-auto-link-headings.ts'
import remarkWikilinks from './src/plugins/remark-wikilinks.ts'
// Shiki
import {
  addCollapse,
  addCopyButton,
  addLanguage,
  addTitle,
  updateStyle
} from './src/plugins/shiki-custom-transformers.ts'
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerRemoveNotationEscape
} from './src/plugins/shiki-official/transformers.ts'
import config from './src/site.config.ts'

// https://astro.build/config
export default defineConfig({
  devToolbar: {
    enabled: false
  },

  // [Performance]
  compressHTML: true,

  // [Basic]
  site: 'https://britliang.top',
  // Deploy to a sub path
  // https://astro-pure.js.org/docs/setup/deployment#platform-with-base-path
  // base: '/astro-pure/',
  trailingSlash: 'never',
  // root: './my-project-directory',
  server: { host: true },
  // https://docs.astro.build/en/guides/prefetch/
  prefetch: {
    defaultStrategy: 'viewport'
  },

  // [Adapter]
  // https://docs.astro.build/en/guides/deploy/
  // GitHub Pages 使用静态输出
  // adapter: vercel(),
  // output: 'server',
  output: 'static',
  // Local (standalone)
  // adapter: node({ mode: 'standalone' }),
  // output: 'server',

  // [Assets]
  image: {
    responsiveStyles: true,
    service: { entrypoint: 'astro/assets/services/sharp' },
    // domains: ['ghchart.rshah.org'],
    remotePatterns: [{ protocol: 'https' }]
  },
  // Enable font preloading and optimization
  // https://docs.astro.build/en/guides/fonts/
  fonts: [
    {
      // Satoshi ships with the repo (src/assets/fonts) instead of being pulled
      // from cdn.fontshare.com at build time. The hosted provider made clean
      // installs unbuildable — `npm ci` wipes the font cache that lives in
      // node_modules/.astro, and the rebuild then died with
      // [CannotFetchFontFile] -> `fetch failed`. Vendoring the four woff2 files
      // keeps Cloudflare Pages builds hermetic and offline-safe.
      provider: fontProviders.local(),
      name: 'Satoshi',
      cssVariable: '--font-satoshi',
      fallbacks: ['sans-serif'],
      // Provider-specific config always nests under `options`.
      options: {
        variants: [
          { src: ['./src/assets/fonts/satoshi-400-normal.woff2'], weight: '400', style: 'normal' },
          { src: ['./src/assets/fonts/satoshi-400-italic.woff2'], weight: '400', style: 'italic' },
          { src: ['./src/assets/fonts/satoshi-500-normal.woff2'], weight: '500', style: 'normal' },
          { src: ['./src/assets/fonts/satoshi-500-italic.woff2'], weight: '500', style: 'italic' }
        ]
      }
    }
  ],

  // [Markdown]
  markdown: {
    remarkPlugins: [remarkMath, [remarkWikilinks, { basePath: '/blog' }]],
    rehypePlugins: [
      [rehypeKatex, {}],
      rehypeHeadingIds,
      [
        rehypeAutolinkHeadings,
        {
          behavior: 'append',
          properties: { className: ['anchor'] },
          content: { type: 'text', value: '#' }
        }
      ],
      // Astro 内容层缓存按「markdown 原文 digest + 配置序列化结果」判断是否重渲染，
      // 而函数插件在 JSON 序列化时会变成 null，所以只改插件代码不会让旧缓存失效。
      // 检测规则变化时把 version 加一，重启 dev / 构建时会清空内容缓存并重新渲染。
      [rehypeAnswerReveal, { version: 2 }]
    ],
    // https://docs.astro.build/en/guides/syntax-highlighting/
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark'
      },
      transformers: [
        // Two copies of @shikijs/types (one under node_modules
        // and another nested under @astrojs/markdown-remark → shiki).
        // Use type assertion to work around version mismatch
        // Official transformers
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerNotationDiff(),
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerNotationHighlight(),
        // @ts-ignore this happens due to multiple versions of shiki types
        transformerRemoveNotationEscape(),
        // Custom transformers
        // @ts-ignore this happens due to multiple versions of shiki types
        updateStyle(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addTitle(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addLanguage(),
        // @ts-ignore this happens due to multiple versions of shiki types
        addCopyButton(2000), // timeout in ms
        // @ts-ignore this happens due to multiple versions of shiki types
        addCollapse(15) // max lines that needs to collapse
      ]
    }
  },

  // [Integrations]
  integrations: [
    // astro-pure will automatically add sitemap, mdx & unocss
    // sitemap(),
    // mdx(),
    mermaid(),
    typst(),
    AstroPureIntegration(config)
  ],

  // [Experimental]
  experimental: {
    // Allow compatible editors to support intellisense features for content collection entries
    // https://docs.astro.build/en/reference/experimental-flags/content-intellisense/
    contentIntellisense: true,
    // Enable SVGO optimization for SVG assets
    // https://docs.astro.build/en/reference/experimental-flags/svg-optimization/
    svgo: true,
    // Enables using the new Rust-based compiler for Astro files.
    // https://docs.astro.build/en/reference/experimental-flags/rust-compiler/
    rustCompiler: false,
    // https://docs.astro.build/en/reference/experimental-flags/queued-rendering/
    queuedRendering: {
      enabled: true
    }
  },
  vite: {
    build: {
      minify: 'esbuild',
      cssMinify: 'esbuild',
      rollupOptions: {
        output: {}
      }
    },
    ssr: {
      external: ['@myriaddreamin/typst-ts-node-compiler']
    }
  }
})
