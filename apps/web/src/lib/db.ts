// Test seam for the route handlers: the db client is injected via this module.
// In production the client is created lazily from DATABASE_URL / NEON_DATABASE_URL.
import { createNeonDbClient, createQueryFromEnv } from '@zod/neon-db';

let client: ReturnType<typeof createNeonDbClient> | null = null;

export function setDbClientForTests(
  next: ReturnType<typeof createNeonDbClient>,
): void {
  client = next;
}

export function resetDbClientForTests(): void {
  client = null;
}

export function getDb() {
  if (!client) {
    const query = createQueryFromEnv();
    client = createNeonDbClient({ query });
  }
  return client;
}
