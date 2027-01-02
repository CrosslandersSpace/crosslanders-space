import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { shortPrograms } from './tools/site/short-programs.ts';
import { NO_SERVER } from './tools/test-site/no-server.ts';
import { wordsApart } from './tools/test-site/without-words.ts';
import { defineConfig } from 'vitest/config';

const testing = process.env.VITEST !== undefined;

export default defineConfig(({ mode }) => ({
	// Tests need neither SvelteKit nor workerd: most are of plain modules, and those of whole pages
	// have a stand-in for what SvelteKit tells a component about its address.
	plugins: testing
		? [svelte()]
		: [
				...(mode === 'test-site' ? [wordsApart()] : []),
				sveltekit({
					// The address changes with each step of client/screen.ts while the links around it stay.
					paths: { relative: false },
					// No remote bindings: development must never reach a real cloud resource.
					// Previews of tests run side by side: each has its own state, or they lock the files of each other.
					adapter: adapter({ remoteBindings: false, inspectorPort: false, persistState: !process.env.TEST_PREVIEW })
				})
			],
	worker: { format: 'es', plugins: () => [shortPrograms()] },
	resolve: testing
		? {
				alias: [
					{
						find: /^\$app\/(paths|state)$/,
						replacement: fileURLToPath(new URL('tests/fixtures/app.ts', import.meta.url))
					}
				]
			}
		: // The public test site has no database and no invented sample: its server runs in the browser of the reader.
			{ alias: mode === 'test-site' ? NO_SERVER : [] },
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		// A runner of GitHub has 4 processors for this alone. Elsewhere other work goes on beside it.
		maxWorkers: process.env.CI ? 3 : 2
	}
}));
