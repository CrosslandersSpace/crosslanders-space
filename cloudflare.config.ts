/**
 * A declared secret is a required one: a deployment without it is refused. So it is declared only in
 * the mode `store`; every other build is a site that shows the sample until it is given a store.
 * The local runtime drops a value in `.dev.vars` that is not declared here, and says nothing.
 */
export default ({ mode }: { mode: string | undefined }) => ({
	worker: {
		name: 'crosslanders-space',
		compatibilityDate: '2026-12-17',
		...(mode === 'store' && { env: { SPACE_DATABASE: { type: 'secret' } } }),
		// The address of a search has the words of the reader, so requests are not recorded at all. The
		// query is also redacted, in case somebody turns the records on.
		logpush: false,
		observability: {
			enabled: false,
			redactQueryString: true,
			issues: { enabled: false },
			logs: { enabled: false, invocationLogs: false, persist: false },
			traces: { enabled: false, persist: false }
		}
	}
});
