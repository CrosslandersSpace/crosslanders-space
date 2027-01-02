/**
 * A PostgreSQL with the migrations of this repository, for the tests of the store.
 *
 * Without settings it is PGlite: inside the test process, one connection, no server, no network. With
 * TEST_POSTGRES, the address of a throwaway server on this machine and its superuser, each call makes
 * a database of its own there. The server keeps the roles, so it must have no other use.
 */
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import type { Connection } from '../../src/lib/server/read-model/postgres.ts';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);
const SERVER = process.env.TEST_POSTGRES || null;
/** Whether the tests run on a server, with real parallel connections. */
export const NATIVE = SERVER !== null;
export type Role = 'anon' | 'space_importer' | 'space_operator';

export type TestDatabase = {
	/** One statement. A bigint comes as a string, as from the driver of the website. */
	query<Row>(sql: string, parameters?: unknown[]): Promise<{ rows: Row[] }>;
	/** Any number of statements. */
	exec(sql: string): Promise<unknown>;
	close(): Promise<void>;
};

/** SQL. The roles of a server outlive the databases of the tests. */
export const createRole = (name: string, attributes = '') =>
	`do $$ begin
		if not exists (select from pg_roles where rolname = '${name}') then
			create role ${name} ${attributes};
		end if;
	end $$;`;
/** Supabase has it before the first migration. The others are made by the migrations. */
const PROVIDED = createRole('anon', 'nologin noinherit');

async function migrate(db: TestDatabase): Promise<void> {
	for (const file of (await readdir(MIGRATIONS)).sort()) await db.exec(await readFile(new URL(file, MIGRATIONS), 'utf8'));
}

/** `owner`: a role without special rights that runs the migrations, as on a hosted server. */
export async function openDatabase(owner?: string): Promise<TestDatabase> {
	if (NATIVE) return openOnServer(owner);
	const db = await PGlite.create({ parsers: { 20: (value) => value } });
	await db.exec(PROVIDED);
	if (owner)
		await db.exec(`${createRole(owner, 'createrole')}
			do $$ begin execute format('grant create on database %I to ${owner}', current_database()); end $$;
			set role ${owner}`);
	await migrate(db);
	await db.exec('reset role');
	return db;
}

/** Of the databases on the server. */
const addresses = new WeakMap<TestDatabase, string>();
const addressOf = (db: TestDatabase): string => {
	const known = addresses.get(db);
	if (!known) throw new Error('only a server has separate connections');
	return known;
};

/** Of another database on the server, or for another login. All logins have the password of the server. */
function address(from: string, change: { database?: string; login?: string }): string {
	const url = new URL(from);
	// Databases and roles are made and dropped there. An option in the address could name another host.
	if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.search)
		throw new Error('TEST_POSTGRES must be a throwaway server on this machine, without options');
	if (change.database) url.pathname = `/${change.database}`;
	if (change.login) url.username = change.login;
	return url.href;
}

async function connect(url: string): Promise<TestDatabase> {
	const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
	// Dropping a database ends its connections.
	client.on('error', () => {});
	await client.connect();
	// One after the other, also when a test does not wait.
	let last: Promise<unknown> = Promise.resolve();
	const next = <T>(task: () => Promise<T>): Promise<T> => {
		const result = last.then(task);
		last = result.catch(() => {});
		return result;
	};
	const db: TestDatabase = {
		query: <Row>(sql: string, parameters?: unknown[]) =>
			next(async () => ({ rows: (await client.query(sql, parameters)).rows as Row[] })),
		exec: (sql) => next(() => client.query(sql)),
		close: () => client.end()
	};
	addresses.set(db, url);
	return db;
}

/** Roles and databases belong to the whole server, and test files run in parallel: one at a time. */
async function administer<T>(task: (server: TestDatabase) => Promise<T>): Promise<T> {
	const server = await connect(address(SERVER!, { database: 'postgres' }));
	try {
		await server.exec('select pg_advisory_lock(1)');
		return await task(server);
	} finally {
		await server.close();
	}
}

async function createLogin(server: TestDatabase, name: string, attributes: string): Promise<void> {
	const password = pg.escapeLiteral(decodeURIComponent(new URL(SERVER!).password));
	await server.exec(createRole(name, `login ${attributes} password ${password}`));
}

function openOnServer(owner?: string): Promise<TestDatabase> {
	const database = `space_test_${randomUUID().replaceAll('-', '')}`;
	const url = address(SERVER!, { database });
	return administer(async (server) => {
		await server.exec(`create database ${database}`);
		await server.exec(PROVIDED);
		if (owner) {
			await createLogin(server, owner, 'createrole');
			await server.exec(`grant create on database ${database} to ${owner}`);
		}
		const own = await connect(owner ? address(url, { login: owner }) : url);
		await migrate(own).finally(() => own.close());

		const db = await connect(url);
		// Statistics must come from the load alone, as in PGlite, and not from the server at any moment.
		await db.exec(`do $$ declare name text; begin
			for name in select format('%I.%I', schemaname, tablename) from pg_tables
				where schemaname in ('ops', 'staging', 'game')
			loop execute format('alter table %s set (autovacuum_enabled = false)', name); end loop;
		end $$`);
		const close = async () => {
			await db.close();
			await administer((again) => again.exec(`drop database ${database} with (force)`));
		};
		const opened = { ...db, close };
		addresses.set(opened, url);
		return opened;
	});
}

/** The address for a login that has no right but to take this role, as the website would log in. */
export async function loginFor(db: TestDatabase, role: Role): Promise<string> {
	const login = `login_${role}`;
	await administer(async (server) => {
		await createLogin(server, login, 'noinherit');
		await server.exec(`grant ${role} to ${login}`);
	});
	return address(addressOf(db), { login });
}

/** A separate connection with the rights of this role, or of the superuser. The caller closes it. */
export async function connectAs(db: TestDatabase, role: Role | null): Promise<TestDatabase> {
	const connection = await connect(role ? await loginFor(db, role) : addressOf(db));
	if (role) await as(connection, role);
	return connection;
}

/** The address of this database for the driver, until `stop`: after that nobody can connect. */
export async function listen(db: TestDatabase): Promise<{ url: string; stop(): Promise<unknown> }> {
	if (NATIVE) {
		const url = addressOf(db);
		const database = new URL(url).pathname.slice(1);
		return { url, stop: () => administer((server) => server.exec(`alter database ${database} allow_connections false`)) };
	}
	const server = new PGLiteSocketServer({ db: db as PGlite, host: '127.0.0.1', port: 0 });
	const listening = new Promise<number>((resolve) =>
		server.addEventListener('listening', (event) => resolve((event as CustomEvent<{ port: number }>).detail.port))
	);
	await server.start();
	return { url: `postgresql://postgres@127.0.0.1:${await listening}/postgres`, stop: () => server.stop() };
}

/** All further queries run with the rights of this role, as they would over its own connection. */
export const as = (db: TestDatabase, role: Role) => db.exec(`set role ${role}`);
export const asOwner = (db: TestDatabase) => db.exec('reset role');

/** As after the migrations. Much faster than a new database. */
export async function emptyDatabase(db: TestDatabase): Promise<void> {
	// A failed test may have left one open.
	await db.exec('rollback');
	await asOwner(db);
	const { rows } = await db.query<{ name: string }>(
		`select format('%I.%I', schemaname, tablename) as name from pg_tables
		where schemaname in ('ops', 'staging', 'game')`
	);
	await db.exec(`truncate ${rows.map((r) => r.name).join()} restart identity;
		insert into ops.active_release (channel) values ('preview'), ('public');`);
}

/**
 * The connection of a visitor's request. `between` runs ahead of each statement of the request, outside
 * its transaction and as the owner, as another connection could. It shares the one connection of `db`, so
 * the transaction is ended before and begun again after it. At `read committed` that makes no difference
 * to the request. tests/integration/native.test.ts does the same with two connections.
 */
export function visitor(db: TestDatabase, between?: (sql: string) => void | Promise<void>): Connection {
	const opening: [string, unknown[] | undefined][] = [];
	return {
		query: async <Row>(sql: string, parameters?: unknown[]) => {
			if (between) {
				await db.exec('rollback; reset role');
				await between(sql);
				for (const [again, values] of opening) await db.query(again, values);
			}
			if (/^begin|set_config/.test(sql)) opening.push([sql, parameters]);
			return db.query<Row>(sql, parameters);
		},
		close: async () => {
			await db.exec('rollback; reset role');
		}
	};
}

/**
 * For tests that read thousands of pages in one transaction while nobody writes: a page asks for much that
 * the page before has asked for too. An equal read with equal parameters gets the answer of the first one,
 * as a copy. It lasts as long as the connection. Not for a test in which something changes meanwhile.
 */
export function remembering(connection: Connection): Connection {
	const answers = new Map<string, { rows: unknown[] }>();
	return {
		query: async <Row>(sql: string, parameters?: unknown[]) => {
			// The reads of store data, and nothing that begins, ends or sets something.
			if (!sql.startsWith('select answer.*')) return connection.query<Row>(sql, parameters);
			const key = JSON.stringify([sql, parameters ?? []]);
			let answer = answers.get(key);
			if (!answer) answers.set(key, (answer = await connection.query(sql, parameters)));
			return structuredClone(answer) as { rows: Row[] };
		},
		close: () => connection.close()
	};
}
