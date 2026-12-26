/** A PostgreSQL inside the test process, with the migrations of this repository. No server, no network. */
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
import type { Connection } from '../../src/lib/server/read-model/postgres.ts';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);
export type Role = 'anon' | 'space_importer' | 'space_operator';

/** `owner`: a role without special rights that runs the migrations, as on a hosted server. */
export async function openDatabase(owner?: string): Promise<PGlite> {
	const db = await PGlite.create();
	if (owner)
		await db.exec(`create role ${owner} createrole;
			do $$ begin execute format('grant create on database %I to ${owner}', current_database()); end $$;
			set role ${owner}`);
	for (const file of (await readdir(MIGRATIONS)).sort()) await db.exec(await readFile(new URL(file, MIGRATIONS), 'utf8'));
	await db.exec('reset role');
	return db;
}

/** All further queries run with the rights of this role, as they would over its own connection. */
export const as = (db: PGlite, role: Role) => db.exec(`set role ${role}`);
export const asOwner = (db: PGlite) => db.exec('reset role');

/** As after the migrations. Much faster than a new database. */
export async function emptyDatabase(db: PGlite): Promise<void> {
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
 * its transaction and as the owner, as another connection could. PGlite has only one, so the transaction
 * is ended before and begun again after it. At `read committed` that makes no difference to the request.
 */
export function visitor(db: PGlite, between?: (sql: string) => void | Promise<void>): Connection {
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
