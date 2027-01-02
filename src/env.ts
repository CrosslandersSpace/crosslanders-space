import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	SPACE_DATABASE: {
		description: 'Connection string of the store. Without it the site shows the invented sample.',
		schema: (value) => value || undefined
	}
});
