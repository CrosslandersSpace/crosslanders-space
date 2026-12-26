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
		return {
			query: async <Row>(sql: string, parameters: unknown[] = []) => {
				const { rows } = await client.query(sql, parameters);
				return { rows: rows as Row[] };
			},
			// Closing ends the transaction. Nothing was written.
			close: () => client.end()
		};
	};
