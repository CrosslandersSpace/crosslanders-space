/** A PostgreSQL inside the test process, with the migrations of this repository. No server, no network. */
import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url);
export type Role = 'anon' | 'space_importer' | 'space_operator';

export async function openDatabase(): Promise<PGlite> {
	const db = await PGlite.create();
	for (const file of (await readdir(MIGRATIONS)).sort()) await db.exec(await readFile(new URL(file, MIGRATIONS), 'utf8'));
	return db;
}

/** All further queries run with the rights of this role, as they would over its own connection. */
export const as = (db: PGlite, role: Role) => db.exec(`set role ${role}`);
export const asOwner = (db: PGlite) => db.exec('reset role');

/** As after the migrations. Much faster than a new database. */
export async function emptyDatabase(db: PGlite): Promise<void> {
	await asOwner(db);
	const { rows } = await db.query<{ name: string }>(
		`select format('%I.%I', schemaname, tablename) as name from pg_tables
		where schemaname in ('ops', 'staging', 'game')`
	);
	await db.exec(`truncate ${rows.map((r) => r.name).join()} restart identity;
		insert into ops.active_release (channel) values ('preview'), ('public');`);
}
