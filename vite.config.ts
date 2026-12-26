import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const testing = process.env.VITEST !== undefined;

export default defineConfig({
	// Tests need neither SvelteKit nor workerd: most are of plain modules, and those of whole pages
	// have a stand-in for what SvelteKit tells a component about its address.
	plugins: testing
		? [svelte()]
		: [
				sveltekit({
					// No remote bindings: development must never reach a real cloud resource.
					adapter: adapter({ remoteBindings: false, inspectorPort: false })
				})
			],
	resolve: testing
		? {
				alias: [
					{
						find: /^\$app\/(paths|state)$/,
						replacement: fileURLToPath(new URL('tests/fixtures/app.ts', import.meta.url))
					}
				]
			}
		: {},
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		maxWorkers: 2
	}
});
