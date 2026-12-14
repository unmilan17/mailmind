import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// `npm run icons` turns public/favicon.svg into the PNG app icons (committed).
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#1C2A5E' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#1C2A5E' } },
  },
  images: ['public/favicon.svg'],
});
