import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// `npm run icons` turns public/favicon.svg into the PNG app icons (committed).
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#0E0E10' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#0E0E10' } },
  },
  images: ['public/favicon.svg'],
});
