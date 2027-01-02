import type { QueryConfig } from 'pg';
import type { Connect } from './read-model/postgres.ts';

/**
 * There is no connection. The Workers runtime gives no code for the reasons that Node has one for, so
 * what is known here is kept: whether the time was up.
 */
export class NotConnected extends Error {
	readonly late: boolean;
	constructor(late: boolean, cause: unknown) {
		super('not connected', { cause });
		this.late = late;
	}
}
/**
 * How long one request waits for the store. `turn`: until the first answer over a connection. A pooler takes
 * a connection at once and lets its first statement wait until one of the server is free. `all`: for everything
 * that the request reads, also over a second connection.
 */
const LIMITS = { turn: 5_000, all: 15_000 };
/** The driver has a limit for each statement, which its types do not know. */
const timed = (text: string, values: unknown[], query_timeout: number) => ({ text, values, query_timeout }) as QueryConfig;

/** For one request, whose time begins with its first connection. The driver is loaded only when a database is configured. */
export const connectTo = (connectionString: string, limits = LIMITS): Connect => {
	let end: number | undefined;
	return async () => {
		const { default: pg } = await import('pg');
		const client = new pg.Client({
			connectionString,
			connectionTimeoutMillis: limits.turn
		});
		// A lost connection also fails the query that is running; without a listener it would end the process.
		client.on('error', () => {});
		const start = Date.now();
		end ??= start + limits.all;
		let until = Math.min(end, start + limits.turn);
		try {
			await client.connect();
		} catch (error) {
			// The clock of the runtime may be behind by a little.
			throw new NotConnected(Date.now() - start >= limits.turn - 100, error);
		}
		let answers = true;
		return {
			// Never with a name: behind a pooler a prepared statement would stay for others, or be missing.
			query: async <Row>(sql: string, parameters: unknown[] = []) => {
				// The driver takes no limit of 0. With the smallest one a fast statement would still get its answer, and
				// so would all after it. Nothing is sent, so nothing is running and the transaction can be ended.
				const left = until - Date.now();
				if (left <= 0) throw new Error('Query read timeout');
				try {
					const { rows } = await client.query(timed(sql, parameters, left));
					until = end!;
					return { rows: rows as Row[] };
				} catch (error) {
					// Without an answer the statement may still run, and the next one would wait behind it.
					if (!(error instanceof pg.DatabaseError)) answers = false;
					throw error;
				}
			},
			// Nothing was written. A pooler gives the connection to the next request only when the
			// transaction has ended, and with it the role and the settings; else it throws it away.
			close: async () => {
				if (answers) await client.query(timed('rollback', [], limits.turn)).catch(() => {});
				await client.end();
			}
		};
	};
};
