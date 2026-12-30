import { fileURLToPath } from 'node:url';

const at = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
/** What the public test site has nothing of, for its server and for the worker around it: they are built one after the other. */
export const NO_SERVER = [
	{ find: 'pg', replacement: at('src/test-site/nothing.ts') },
	{ find: /^\.{1,2}\/(?:.*\/)?(?:sample|postgres|connect)\.ts$/, replacement: at('src/test-site/no-server.ts') }
];
