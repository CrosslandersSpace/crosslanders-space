export default {
	worker: {
		name: 'crosslanders-space',
		compatibilityDate: '2026-12-17',
		// Only the name: without it the local runtime drops a value in `.dev.vars` and says nothing.
		env: { SPACE_DATABASE: { type: 'secret' } }
	}
};
