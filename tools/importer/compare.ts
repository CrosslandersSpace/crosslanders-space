/**
 * What a release says, as one digest per record, to compare it with another release or with a package.
 * A record includes its texts and the words of its labels, whose numbers change with a release. Its place
 * in the lists is not part of it.
 */
import { createHash } from 'node:crypto';
import { conceal } from '../../src/lib/contracts/conceal.ts';
import { referencesOf, type ReferenceRow } from '../../src/lib/contracts/references.ts';
import type { EntityRef, KindRow, LabelRow, TemplateRow, TextRow, WebProjection } from '../../src/lib/contracts/web.ts';
import type { Database } from './store.ts';

/**
 * Type, then ID, then digest. Kinds of quests count as a type; a shop has the ID of its merchant and a number;
 * a reference is called by its kind and both of its ends.
 */
export type Content = Map<string, Map<string, string>>;

export type Difference = {
	before: number;
	after: number;
	added: string[];
	changed: string[];
	removed: string[];
};

const digest = (text: string) => createHash('sha256').update(text).digest('base64');

/** PostgreSQL does not keep the order of names in an object. */
function sorted(value: unknown, labels: Map<number, string>): unknown {
	if (Array.isArray(value)) return value.map((v) => sorted(v, labels));
	if (typeof value !== 'object' || value === null) return value;
	return Object.entries(value)
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([name, v]) => [name, name === 'label' && typeof v === 'number' ? (labels.get(v) ?? null) : sorted(v, labels)]);
}

type Digested = { type: string; id: string; digest: string };

/** Labels have to come before the records that use them. */
class Builder {
	readonly #labels = new Map<number, string[]>();
	#words: Map<number, string> | undefined;
	readonly #parts = new Map<string, Map<string, string[]>>();
	readonly #shops = new Map<string, number>();

	#add(type: string, id: string, part: unknown) {
		let own = this.#parts.get(type);
		if (!own) this.#parts.set(type, (own = new Map()));
		const known = own.get(id);
		const value = digest(JSON.stringify(part));
		if (known) known.push(value);
		else own.set(id, [value]);
	}
	#record(payload: unknown) {
		this.#words ??= new Map([...this.#labels].map(([label, words]) => [label, digest(words.sort().join('\n'))]));
		return ['record', sorted(payload, this.#words)];
	}
	label({ label, locale, text }: LabelRow) {
		const words = JSON.stringify([locale, text]);
		const known = this.#labels.get(label);
		if (known) known.push(words);
		else this.#labels.set(label, [words]);
	}
	entity(payload: EntityRef) {
		this.#add(payload.type, payload.id, this.#record(payload));
	}
	shop(payload: WebProjection['shops'][number]) {
		const { merchant } = payload;
		const name = 'ref' in merchant ? merchant.ref.id : merchant.state;
		const number = (this.#shops.get(name) ?? 0) + 1;
		this.#shops.set(name, number);
		this.#add('shop', `${name}#${number}`, this.#record(payload));
	}
	text({ ref, part, field, locale, ...rest }: TextRow | TemplateRow) {
		const words = 'text' in rest ? rest.text : rest.segments;
		this.#add(ref.type, ref.id, ['text', part?.kind ?? null, part?.position ?? null, field, locale, words]);
	}
	/** All texts of a record, or all its templates, as the database digests them. */
	digested({ type, id, digest: own }: Digested) {
		this.#add(type, id, own);
	}
	kind({ questKind, locale, text }: KindRow) {
		this.#add('quest_kind', questKind, [locale, text]);
	}
	/** Apart from the records: a release from before they were stored has the same records and no references. */
	reference({ kind, from, to, state, condition }: Omit<ReferenceRow, 'listPosition'>) {
		this.#add('reference', `${kind}:${from.type}/${from.id}>${to.type}/${to.id}`, this.#record({ state, condition }));
	}
	content(): Content {
		return new Map(
			[...this.#parts].map(([type, own]) => [type, new Map([...own].map(([id, parts]) => [id, digest(parts.sort().join())]))])
		);
	}
}

/** As a load would write it. */
export function contentOfProjection(projection: WebProjection): Content {
	const builder = new Builder();
	for (const row of projection.labels) builder.label(row);
	const entities = conceal(projection.entities);
	for (const entity of entities) builder.entity(entity);
	for (const row of referencesOf(entities)) builder.reference(row);
	for (const shop of projection.shops) builder.shop(conceal(shop));
	for (const row of projection.texts) builder.text(row);
	for (const row of projection.templates) builder.text(row);
	for (const row of projection.kinds) builder.kind(row);
	return builder.content();
}

const PART = `jsonb_build_object('type', entity_type, 'id', entity_id) as ref,
	case when part_kind is not null then jsonb_build_object('kind', part_kind, 'position', part_position) end as part,
	field, locale`;

/** One row for each record. `words` is the column that a text has and a template has not, or the other way round. */
const digestsOf = (table: string, words: string) =>
	`select entity_type as type, entity_id as id, encode(sha256(convert_to(string_agg(
		jsonb_build_array('${words}', part_kind, part_position, field, locale, ${words})::text, ',' order by part_kind, part_position, field, locale
	), 'UTF8')), 'base64') as digest
	from ${table} where release_id = $1 group by entity_type, entity_id`;

/** Needs one transaction, in which nobody can withdraw the release. */
export const contentOfRelease = (db: Database, release: string): Promise<Content> => readContent(db, release, false);

/**
 * What changes from one release to another of the same store. The texts, by far the most rows, stay in the
 * database, which digests them: no digest of a package is made that way, so these contents never leave here.
 * Needs one transaction, like `contentOfRelease`.
 */
export async function differenceOfReleases(db: Database, before: string | null, after: string): Promise<Record<string, Difference>> {
	const own = await readContent(db, after, true);
	return compare(before === null ? new Map() : before === after ? own : await readContent(db, before, true), own);
}

async function readContent(db: Database, release: string, textsStay: boolean): Promise<Content> {
	const builder = new Builder();
	const each = async <Row>(sql: string, use: (row: Row) => void) => {
		await db.query(`declare content no scroll cursor for ${sql}`, [release]);
		for (;;) {
			const { rows } = await db.query<Row>('fetch 10000 from content');
			if (rows.length === 0) break;
			rows.forEach(use);
		}
		await db.query('close content');
	};
	await each<LabelRow>('select label, locale, text from game.label where release_id = $1', (r) => builder.label(r));
	await each<{ payload: EntityRef }>('select payload from game.entity where release_id = $1', (r) => builder.entity(r.payload));
	await each<{ payload: WebProjection['shops'][number] }>(
		'select payload from game.shop where release_id = $1 order by position',
		(r) => builder.shop(r.payload)
	);
	if (textsStay) {
		await each<Digested>(digestsOf('game.localized_text', 'text'), (r) => builder.digested(r));
		await each<Digested>(digestsOf('game.text_template', 'segments'), (r) => builder.digested(r));
	} else {
		await each<TextRow>(`select ${PART}, text from game.localized_text where release_id = $1`, (r) => builder.text(r));
		await each<TemplateRow>(`select ${PART}, segments from game.text_template where release_id = $1`, (r) => builder.text(r));
	}
	await each<KindRow>('select quest_kind as "questKind", locale, text from game.quest_kind where release_id = $1', (r) =>
		builder.kind(r)
	);
	await each<Omit<ReferenceRow, 'listPosition'>>(
		`select kind, jsonb_build_object('type', from_type, 'id', from_id) as "from",
			jsonb_build_object('type', to_type, 'id', to_id) as "to", state, condition
		from game.reference where release_id = $1`,
		(r) => builder.reference(r)
	);
	return builder.content();
}

export function compare(before: Content, after: Content): Record<string, Difference> {
	const none = new Map<string, string>();
	return Object.fromEntries(
		[...new Set([...before.keys(), ...after.keys()])].sort().map((type) => {
			const old = before.get(type) ?? none;
			const now = after.get(type) ?? none;
			return [
				type,
				{
					before: old.size,
					after: now.size,
					added: [...now.keys()].filter((id) => !old.has(id)),
					changed: [...now].filter(([id, value]) => old.has(id) && old.get(id) !== value).map(([id]) => id),
					removed: [...old.keys()].filter((id) => !now.has(id))
				}
			];
		})
	);
}

export const isEqual = (difference: Record<string, Difference>) =>
	Object.values(difference).every((d) => d.added.length + d.changed.length + d.removed.length === 0);
