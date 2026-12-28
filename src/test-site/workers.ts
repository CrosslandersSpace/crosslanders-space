import type { SiteFiles } from '../lib/test-site/files.ts';

/** Takes the place of the module `cloudflare:workers` when the server runs in the browser. */
export const env: { SPACE_FILES?: SiteFiles; [name: string]: unknown } = {};
export const waitUntil = (task: Promise<unknown>) => void task.catch(() => {});
