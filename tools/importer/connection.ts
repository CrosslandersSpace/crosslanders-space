/**
 * The connection of the commands to the store. Its address comes from the environment and is never shown:
 * no message here, and none of the driver, may reach the output.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { StoreError, toStoreError, type Database } from './store.ts';

const LOCAL = ['127.0.0.1', 'localhost', '[::1]'];
/** A load checks a whole release in one statement. */
const STATEMENT_MS = 15 * 60_000;

/**
 * SPACE_RELEASE_DATABASE is the address. A server elsewhere also needs SPACE_RELEASE_HOST with exactly
 * its name, and a connection whose certificate is checked.
 */
export function readAddress(env: Record<string, string | undefined>): pg.ClientConfig {
	const { SPACE_RELEASE_DATABASE: address, SPACE_RELEASE_HOST: named } = env;
	if (!address) throw new StoreError('address_missing');
	let url: URL;
	let user: string, password: string, database: string;
	try {
		url = new URL(address);
		user = decodeURIComponent(url.username);
		password = decodeURIComponent(url.password);
		database = decodeURIComponent(url.pathname.slice(1));
	} catch {
		throw new StoreError('address_not_readable');
	}
	if (!/^postgres(ql)?:$/.test(url.protocol) || !url.hostname || !user || !database)
		throw new StoreError('address_not_readable');
	const local = LOCAL.includes(url.hostname);
	if (named ? named !== url.hostname : !local) throw new StoreError('host_not_named');

	// Others could name another host or weaken the connection.
	const options = [...url.searchParams.keys()];
	if (options.some((o) => !['sslmode', 'sslrootcert'].includes(o)) || new Set(options).size < options.length)
		throw new StoreError('address_option_not_allowed');
	const mode = url.searchParams.get('sslmode');
	const certificate = url.searchParams.get('sslrootcert');
	if (mode === null ? !local || certificate !== null : mode !== 'verify-full')
		throw new StoreError('connection_not_verified');
	let ca: string | undefined;
	try {
		if (certificate !== null) ca = readFileSync(certificate, 'utf8');
	} catch {
		throw new StoreError('certificate_not_readable');
	}
	return {
		// The parts and not the address, so that nothing else reads it in another way.
		host: url.hostname.replace(/^\[|\]$/g, ''),
		port: Number(url.port || 5432),
		user,
		...(password ? { password } : {}),
		database,
		// `host`: what the certificate has to be for. The driver passes on a name, but not a number.
		ssl: mode === null ? false : { rejectUnauthorized: true, host: url.hostname.replace(/^\[|\]$/g, ''), ...(ca ? { ca } : {}) }
	};
}

/** The roles of supabase/migrations. Neither can do what the other is for. */
export type StaffRole = 'space_importer' | 'space_operator';

export type Store = {
	/** Each statement is a transaction with the rights of this role. */
	as(role: StaffRole): Database;
	/** One transaction that sees one moment and cannot write, with whichever role the login may take. */
	read<T>(task: (db: Database) => Promise<T>): Promise<T>;
	close(): Promise<void>;
};

export async function openStore(config: pg.ClientConfig): Promise<Store> {
	const client = new pg.Client({
		...config,
		application_name: 'crosslanders-space release',
		connectionTimeoutMillis: 10_000,
		query_timeout: STATEMENT_MS + 10_000,
		keepAlive: true
	});
	// A lost connection also fails the statement that is running.
	client.on('error', () => {});
	const query = async <Row>(sql: string, parameters: unknown[] = []) => {
		try {
			return { rows: (await client.query(sql, parameters)).rows as Row[] };
		} catch (error) {
			throw toStoreError(error);
		}
	};
	// Role and limits end with the transaction: a pooler may give the connection to others after it.
	const within = async <T>(begin: string, role: StaffRole, task: (db: Database) => Promise<T>): Promise<T> => {
		await query(begin);
		try {
			await query(`set local role ${role}`);
			await query(`set local statement_timeout = ${STATEMENT_MS}`);
			const result = await task({ query });
			await query('commit');
			return result;
		} catch (error) {
			await query('rollback').catch(() => {});
			throw error;
		}
	};
	await client.connect().catch((error) => {
		throw toStoreError(error);
	});
	return {
		as: (role) => ({
			query: (sql, parameters) => within('begin', role, (db) => db.query(sql, parameters))
		}),
		read: async (task) => {
			const { rows } = await query<{ role: StaffRole }>(
				`select rolname as role from pg_catalog.pg_roles
				where rolname in ('space_importer', 'space_operator') and pg_has_role(oid, 'member') order by rolname limit 1`
			);
			if (!rows[0]) throw new StoreError('login_without_role');
			return within('begin isolation level repeatable read read only', rows[0].role, task);
		},
		close: () => client.end()
	};
}
