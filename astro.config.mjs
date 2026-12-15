import { defineConfig } from 'astro/config';

// Fully static site: `dist/` is served directly by Cloudflare Workers assets.
export default defineConfig({
  site: 'https://fundwith.dantezulli.ar',
  // Astro 7 defaults to JSX whitespace rules, which drops spaces between inline
  // elements. Keep the HTML-aware behaviour so the existing copy renders as is.
  compressHTML: true,
  build: {
    // One page and one stylesheet: inlining it removes a request.
    inlineStylesheets: 'always',
  },
  vite: {
    build: {
      // Vite 8 minifies with Lightning CSS. Pin the browser targets explicitly
      // so prefix handling does not silently follow Astro's esnext default.
      cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4'],
    },
  },
});
