import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const testing = process.env.VITEST !== undefined;

export default defineConfig({
	// The importer and the contracts are plain modules: their tests need neither SvelteKit nor workerd.
	plugins: testing
		? []
		: [
				sveltekit({
					// No remote bindings: development must never reach a real cloud resource.
					adapter: adapter({ remoteBindings: false, inspectorPort: false })
				})
			],
	test: {
		include: ['tests/**/*.test.ts'],
		environment: 'node',
		maxWorkers: 2
	}
});
