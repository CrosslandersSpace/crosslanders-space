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
const CONNECTION_MILLISECONDS = 5_000;

/** The driver is loaded only when a database is configured. */
export const connectTo =
	(connectionString: string): Connect =>
	async () => {
		const { default: pg } = await import('pg');
		const client = new pg.Client({
			connectionString,
			connectionTimeoutMillis: CONNECTION_MILLISECONDS,
			query_timeout: 15_000
		});
		// A lost connection also fails the query that is running; without a listener it would end the process.
		client.on('error', () => {});
		const start = Date.now();
		try {
			await client.connect();
		} catch (error) {
			// The clock of the runtime may be behind by a little.
			throw new NotConnected(Date.now() - start >= CONNECTION_MILLISECONDS - 100, error);
		}
		let answers = true;
		return {
			// Never with a name: behind a pooler a prepared statement would stay for others, or be missing.
			query: async <Row>(sql: string, parameters: unknown[] = []) => {
				try {
					const { rows } = await client.query(sql, parameters);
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
				if (answers) await client.query('rollback').catch(() => {});
				await client.end();
			}
		};
	};
