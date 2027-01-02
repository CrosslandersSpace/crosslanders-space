import { LIMITS } from './src/lib/limits.ts';

/**
 * A declared secret is a required one: a deployment without it is refused. So it is declared only in
 * the mode `store`; every other build is a site that shows the sample until it is given a store.
 * The local runtime drops a value in `.dev.vars` that is not declared here, and says nothing.
 *
 * The mode `store-kept` also declares the place for kept pages, a namespace of Workers KV. A deployment in
 * that mode may make one, so it needs the approval of the Owner like everything outside this machine.
 *
 * Both also count the calls of one caller for what is a lot of work. The numbers (3 and 8 in 10 seconds) are in
 * `src/lib/limits.ts`. They are a proposed default, which CTRL has to settle before a deployment. Before the first
 * one it also has to be checked in the account that nothing else uses the namespaces 1001 and 1002: a namespace
 * that is used twice is one count for both.
 */
const STORE = { SPACE_DATABASE: { type: 'secret' } };
const COUNTED = Object.fromEntries(
	Object.values(LIMITS).map(({ binding, namespace, limit, period }) => [binding, { type: 'rate-limit', namespace, simple: { limit, period } }])
);
const KEPT = { SPACE_PAGES: { type: 'kv' } };
export default ({ mode }: { mode: string | undefined }) => ({
	worker: {
		// The public test site is another one, so that neither can take the place of the other. See the README.
		name: mode === 'test-site' ? 'crosslanders-space-test' : 'crosslanders-space',
		compatibilityDate: '2026-12-17',
		...(mode === 'store' && { env: { ...STORE, ...COUNTED } }),
		...(mode === 'store-kept' && { env: { ...STORE, ...COUNTED, ...KEPT } }),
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
