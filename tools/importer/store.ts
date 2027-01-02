import { createHash } from 'node:crypto';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { referencesOf } from '../../src/lib/contracts/references.ts';
import { languagesFor, LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import {
	PROJECTION_VERSION,
	type EntityRef,
	type TextRow,
	type WebProjection
} from '../../src/lib/contracts/web.ts';
import { assertPublic } from './guard.ts';
import type { ImportReport } from './import.ts';
import { searchKey } from './search-key.ts';

/** What a PostgreSQL client must offer. The caller connects, with the role for the task. */
export type Database = {
	query<Row>(sql: string, parameters?: unknown[]): Promise<{ rows: Row[] }>;
};
export type Channel = 'preview' | 'public';

/** `code` is a word of the store or the SQLSTATE; values of the package are only in `cause`. */
export class StoreError extends Error {
	readonly code: string;
	constructor(code: string, cause?: unknown) {
		super(code, { cause });
		this.code = code;
	}
}

/** Refusals of the functions in supabase/migrations. */
const REFUSED = 'CS001';

export function toStoreError(error: unknown): StoreError {
	if (error instanceof StoreError) return error;
	const { code, message } = error as { code?: unknown; message?: unknown };
	if (code === REFUSED) return new StoreError(String(message), error);
	if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return new StoreError(`database_${code}`, error);
	return new StoreError('database_not_available', error);
}

export async function call<Row>(db: Database, sql: string, parameters: unknown[]): Promise<Row> {
	try {
		const { rows } = await db.query<Row>(sql, parameters);
		return rows[0]!;
	} catch (error) {
		throw toStoreError(error);
	}
}

export type SearchRow = {
	ref: EntityRef;
	locale: Locale;
	name: string;
	writtenIn: Locale;
	key: string;
};

/** Names as the pages choose them: see `languagesFor`. */
export function searchRows(texts: TextRow[]): SearchRow[] {
	const names = new Map<string, Map<Locale, TextRow>>();
	for (const t of texts) {
		if (t.field !== 'name' || t.part !== null) continue;
		const key = `${t.ref.type}|${t.ref.id}`;
		const known = names.get(key);
		if (known) known.set(t.locale, t);
		else names.set(key, new Map([[t.locale, t]]));
	}
	return LOCALES.flatMap((locale) =>
		[...names.values()].flatMap((own) => {
			const t = languagesFor(locale).flatMap((l) => own.get(l) ?? [])[0];
			return t
				? [{ ref: t.ref, locale, name: t.text, writtenIn: t.locale, key: searchKey(t.text) }]
				: [];
		})
	);
}

/** Rows are sent in parts of about this many characters. */
const PART_SIZE = 1_000_000;

function* parts(rows: unknown[]): Generator<{ first: number; json: string }> {
	let first = 0;
	let size = 0;
	let part: string[] = [];
	for (const [position, row] of rows.entries()) {
		const json = JSON.stringify(row);
		if (part.length > 0 && size + json.length > PART_SIZE) {
			yield { first, json: `[${part.join()}]` };
			first = position;
			size = 0;
			part = [];
		}
		part.push(json);
		size += json.length;
	}
	if (part.length > 0) yield { first, json: `[${part.join()}]` };
}

export type Pointer = { release: string | null; generation: string };

/** IDs and generations are strings, as clients differ in how they return a bigint. */
export async function readPointer(db: Database, channel: Channel): Promise<Pointer> {
	return call<Pointer>(
		db,
		'select release_id::text as release, generation::text from ops.active_release where channel = $1',
		[channel]
	);
}

export type LoadResult = {
	/** `unchanged`: the store has this release and it was in the preview before. Nothing was written. */
	outcome: 'activated' | 'unchanged';
	release: string;
	/** Of the preview. */
	generation: string;
	/** Whether the preview shows this release now. */
	active: boolean;
	rows: Record<string, number>;
	/** States that visitors see as `unresolved` although the target exists. */
	concealed: number;
};

/**
 * Writes an accepted projection as a new release, lets the database check it and then switches the
 * preview to it. Needs the role space_importer, which cannot publish. If anything fails, the
 * preview keeps its release; a later call with the same input starts again.
 */
export async function loadRelease(
	db: Database,
	{ report, projection }: { report: ImportReport; projection: WebProjection | null }
): Promise<LoadResult> {
	const { fingerprint, manifest } = report;
	if (report.status !== 'accepted' || !projection?.release || !fingerprint || !manifest)
		throw new StoreError('package_not_accepted');
	assertPublic(projection);
	const projected: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops])
		projected[type] = (projected[type] ?? 0) + 1;
	const types = new Set([...Object.keys(projected), ...Object.keys(report.projectedRecords)]);
	if ([...types].some((type) => projected[type] !== report.projectedRecords[type]))
		throw new StoreError('projection_differs_from_report');

	// The switch below replaces what is active now, not what may be active by then.
	const before = await readPointer(db, 'preview');
	// Visitors can query the read models directly, so they hold the same words as the pages.
	let concealed = 0;
	const open = conceal({ entities: projection.entities, shops: projection.shops, dialogues: projection.dialogues }, () => concealed++);
	const kinds: Record<string, unknown[]> = {
		entity: open.entities,
		shop: open.shops,
		text: projection.texts,
		template: projection.templates,
		label: projection.labels,
		kind: projection.kinds,
		text_state: projection.textStates,
		search: searchRows(projection.texts),
		// Of what visitors get, so that no reference tells more than the records.
		reference: referencesOf(open.entities),
		dialogue: open.dialogues,
		dialogue_text: projection.dialogueTexts
	};
	const rows = Object.fromEntries(Object.entries(kinds).map(([kind, list]) => [kind, list.length]));
	const digest = createHash('sha256').update(JSON.stringify(projection.release));
	for (const [kind, list] of Object.entries(kinds)) {
		digest.update(`\n${kind}`);
		for (const row of list) digest.update(`\n${JSON.stringify(row)}`);
	}

	const begun = await call<{ release: string; attempt: number; state: string; previewed: boolean }>(
		db,
		`select release_id::text as release, attempt, state, previewed
		from ops.begin_release($1, $2, $3, $4, $5, $6, $7::jsonb)`,
		[
			fingerprint,
			digest.digest('hex'),
			manifest.releaseKey,
			manifest.sha256,
			PROJECTION_VERSION,
			projection.release.gameVersion,
			JSON.stringify(rows)
		]
	);
	const { release, attempt } = begun;
	const result = { release, rows, concealed };
	if (begun.previewed) {
		const { release: active, generation } = await readPointer(db, 'preview');
		return { ...result, outcome: 'unchanged', generation, active: active === release };
	}
	if (begun.state !== 'ready')
		try {
			for (const [kind, list] of Object.entries(kinds))
				for (const { first, json } of parts(list))
					await call(db, 'select ops.stage_rows($1, $2, $3, $4, $5::jsonb)', [release, attempt, kind, first, json]);
			await call(db, 'select ops.promote_release($1, $2)', [release, attempt]);
		} catch (error) {
			const code = error instanceof StoreError ? error.code : 'unknown_error';
			// If this fails too, the release stays in staging: not readable, and the next load begins again.
			await call(db, 'select ops.fail_release($1, $2, $3)', [release, attempt, code]).catch(() => {});
			throw error;
		}
	const { generation } = await call<{ generation: string }>(
		db,
		'select ops.activate_preview($1, $2)::text as generation',
		[release, before.generation]
	);
	return { ...result, outcome: 'activated', generation, active: true };
}

/*
 * Decisions of the owner. They need the role space_operator and are never part of a load.
 * `expected` is the generation the decision was made on.
 */

export async function approveRelease(db: Database, release: string): Promise<void> {
	await call(db, 'select ops.approve_release($1)', [release]);
}

export async function publishRelease(db: Database, release: string, expected: string): Promise<string> {
	const sql = 'select ops.publish_release($1, $2)::text as generation';
	return (await call<{ generation: string }>(db, sql, [release, expected])).generation;
}

/** Back to a release that was active before in the same channel. */
export async function rollbackRelease(
	db: Database,
	channel: Channel,
	release: string,
	expected: string
): Promise<string> {
	const sql = 'select ops.rollback_release($1, $2, $3)::text as generation';
	return (await call<{ generation: string }>(db, sql, [channel, release, expected])).generation;
}

/** Final. Channels that showed the release show nothing until somebody chooses another one. */
/** Removes the data and keeps the line and the log. `attempt`: of the load that was looked at. */
export async function removeRelease(db: Database, release: string, attempt: number): Promise<void> {
	await call(db, 'select ops.remove_release($1, $2)', [release, attempt]);
}

export async function withdrawRelease(db: Database, release: string, reason: string): Promise<void> {
	await call(db, 'select ops.withdraw_release($1, $2)', [release, reason]);
}
