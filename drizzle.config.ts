import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './backend/schema.ts',
  out: './supabase/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: '.wrangler/state/v3/d1/miniflare-D1DatabaseObject/mergecraft-db.sqlite',
  },
})
