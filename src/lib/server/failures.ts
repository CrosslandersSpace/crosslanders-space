import { NotConnected } from './connect.ts';
import { ReleaseChanged } from './read-model/postgres.ts';
import type { SourceUnavailable } from './read-model/source.ts';

/** What went wrong, in words of this site only. */
export const FAILURES = [
	/** Nothing was published yet. */
	'no_release',
	/** The public release was withdrawn. */
	'withdrawn',
	/** The release changed twice during one request. */
	'release_changed',
	/** No connection, or it was lost. */
	'store_unreachable',
	'store_timeout',
	/** The store does not let the site in: the login, or the certificate. */
	'store_login',
	/** The store refused a question: a missing migration or right, or an error in a query. */
	'store_refused',
	/** Anything else of the store. */
	'store_failed',
	/** The place of the articles does not answer. */
	'articles',
	/** An error in the code of the page. */
	'page',
	/** The kept pages cannot be read or written. The page itself was sent. */
	'cache'
] as const;
export type Failure = (typeof FAILURES)[number];

const NETWORK = ['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', 'EAI_AGAIN', 'ECONNABORTED'];
const CERTIFICATE = [
	'CERT_HAS_EXPIRED',
	'DEPTH_ZERO_SELF_SIGNED_CERT',
	'ERR_TLS_CERT_ALTNAME_INVALID',
	'SELF_SIGNED_CERT_IN_CHAIN',
	'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
	'UNABLE_TO_VERIFY_LEAF_SIGNATURE'
];
/** The driver has no code for these. */
const TIMEOUT = ['timeout expired', 'Query read timeout'];
const LOST = ['Connection terminated', 'Connection terminated unexpectedly'];

/** `code` is null unless it is one that is known here: a code can be any text. */
export function failureOf({ outage, cause }: Pick<SourceUnavailable, 'outage' | 'cause'>): { failure: Failure; code: string | null } {
	if (outage !== 'failed') return { failure: outage === 'none' ? 'no_release' : 'withdrawn', code: null };
	if (cause instanceof ReleaseChanged) return { failure: 'release_changed', code: null };
	if (cause instanceof NotConnected) {
		const known = failureOf({ outage, cause: cause.cause });
		if (known.failure !== 'store_failed' && !(cause.late && known.code === null)) return known;
		return { failure: cause.late ? 'store_timeout' : 'store_unreachable', code: null };
	}
	const { code, message } = (cause ?? {}) as { code?: unknown; message?: unknown };
	if (typeof code === 'string') {
		if (code === 'ETIMEDOUT') return { failure: 'store_timeout', code };
		if (NETWORK.includes(code)) return { failure: 'store_unreachable', code };
		if (CERTIFICATE.includes(code)) return { failure: 'store_login', code };
		// SQLSTATE. Those of PostgreSQL begin with a digit, or with F, H, P or X.
		if (/^[0-9FHPX][0-9A-Z]{4}$/.test(code)) {
			if (code === '57014') return { failure: 'store_timeout', code };
			if (code.startsWith('28')) return { failure: 'store_login', code };
			return { failure: /^(08|53|57P)/.test(code) ? 'store_unreachable' : 'store_refused', code };
		}
	}
	if (typeof message === 'string' && TIMEOUT.includes(message)) return { failure: 'store_timeout', code: null };
	if (typeof message === 'string' && LOST.includes(message)) return { failure: 'store_unreachable', code: null };
	return { failure: 'store_failed', code: null };
}

/** The place in the built code where an error was thrown. Its message can have words of the reader or a value. */
export function placeOf(error: unknown): string | null {
	if (!(error instanceof Error) || !error.stack) return null;
	const at = error.stack.indexOf(error.message);
	const frames = at < 0 ? '' : error.stack.slice(at + error.message.length);
	return /^\s+at .*?([\w.-]+\.[jt]s:\d+:\d+)\)?$/m.exec(frames)?.[1] ?? null;
}

/** One line for one request that failed. It has nothing of the reader and nothing of the connection. */
export type FailureRecord = {
	event: 'request_failed';
	at: string;
	view: string;
	release: string | null;
	status: number;
	failure: Failure;
	/** Of the database or the network. */
	code: string | null;
	/** In the code, for `page`. */
	place: string | null;
	milliseconds: number;
};
export const writeRecord = (record: FailureRecord): void => console.error(JSON.stringify(record));
