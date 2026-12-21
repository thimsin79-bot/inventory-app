import { defineConfig } from '@neon/config/v1'

export default defineConfig({
  preview: {
    realtime: true,
  },
  buckets: {
    uploads: {}, // private; already exists on production
    logos: { access: 'public_read' }, // company logo, read anonymously by URL
  },
})
