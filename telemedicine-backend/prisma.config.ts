import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

/**
 * Prisma 7 configuration (replaces the deprecated `package.json#prisma` block
 * and the datasource `url` in schema.prisma).
 *
 * - `datasource.url` is used only by the CLI (migrate / introspect / studio).
 * - At runtime the app connects via a driver adapter (see PrismaService / seed).
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    // Seed command run by `prisma db seed` (moved from package.json#prisma.seed).
    seed: 'ts-node prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
