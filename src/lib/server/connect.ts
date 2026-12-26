import type { Connect } from './read-model/postgres.ts';

/** The driver is loaded only when a database is configured. */
export const connectTo =
	(connectionString: string): Connect =>
	async () => {
		const { default: pg } = await import('pg');
		const client = new pg.Client({
			connectionString,
			connectionTimeoutMillis: 5_000,
			query_timeout: 15_000
		});
		// A lost connection also fails the query that is running; without a listener it would end the process.
		client.on('error', () => {});
		await client.connect();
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
