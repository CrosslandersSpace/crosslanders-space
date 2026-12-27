/** Records and single texts that an operator has taken from every reader. Only the role space_operator reads or changes this. */
import { ENTITY_TYPES, TEXT_FIELDS, TEXT_PARTS, type EntityRef, type EntityType, type TextField } from '../../src/lib/contracts/web.ts';
import { call, type Channel, type Database } from './store.ts';

/** A record, or one text of it in every language. `part` null: the field wherever the record has it. */
export type Subject = { ref: EntityRef; field: TextField | null; part: { kind: (typeof TEXT_PARTS)[number]; position: number } | null };
/** Who did it is only in the table: a login is part of the address of the store, which no command prints. */
export type Withdrawal = Subject & {
	/** Its number, to lift it again. */
	withdrawal: string;
	reason: string;
	withdrawnAt: string;
	/** null: it holds. */
	lifted: { at: string; reason: string } | null;
};

/** `item/12`. null: no such thing. */
export function readRef(text: string): EntityRef | null {
	const [, type, id] = /^([a-z_]+)\/([1-9]\d{0,17})$/.exec(text) ?? [];
	return id && ENTITY_TYPES.includes(type as EntityType) ? { type: type as EntityType, id } : null;
}
export const readField = (text: string): TextField | null => TEXT_FIELDS.find((f) => f === text) ?? null;
/** `objective:3`. */
export function readPart(text: string): Subject['part'] {
	const [, kind, position] = /^([a-z]+):(\d{1,9})$/.exec(text) ?? [];
	const known = TEXT_PARTS.find((k) => k === kind);
	return known ? { kind: known, position: Number(position) } : null;
}
export const nameOfSubject = ({ ref, field, part }: Subject) =>
	`${ref.type}/${ref.id}${field ? `, only its ${field}${part ? ` of ${part.kind} ${part.position}` : ''}, in every language` : ''}`;

const time = (column: string) => `to_char(w.${column} at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"')`;

/** Newest first. */
export async function listWithdrawals(db: Database): Promise<Withdrawal[]> {
	const { rows } = await db.query<Withdrawal>(
		`select w.id::text as withdrawal, jsonb_build_object('type', w.entity_type, 'id', w.entity_id) as ref, w.field,
			case when w.part_kind is not null then jsonb_build_object('kind', w.part_kind, 'position', w.part_position) end as part,
			w.reason, ${time('withdrawn_at')} as "withdrawnAt",
			case when w.lifted_at is not null then
				jsonb_build_object('at', ${time('lifted_at')}, 'reason', w.lifted_reason) end as lifted
		from ops.withdrawal w order by w.id desc`
	);
	return rows;
}

export type Affected = { release: string; channels: Channel[]; there: boolean; texts: number; namedBy: number };
/** What a withdrawal takes away in each release that can be read. Counts only. `namedBy`: records and shops that name the record. */
export async function affectedBy(db: Database, { ref, field, part }: Subject): Promise<Affected[]> {
	const { rows } = await db.query<Affected>(
		`select r.release_id::text as release,
			(select coalesce(jsonb_agg(a.channel order by a.channel), '[]') from ops.active_release a where a.release_id = r.release_id) as channels,
			exists (select from game.entity e where e.release_id = r.release_id and e.entity_type = $1 and e.entity_id = $2) as there,
			(select count(*)::integer from (
				select t.field, t.part_kind, t.part_position from game.localized_text t
				where t.release_id = r.release_id and t.entity_type = $1 and t.entity_id = $2
				union all
				select t.field, t.part_kind, t.part_position from game.text_template t
				where t.release_id = r.release_id and t.entity_type = $1 and t.entity_id = $2
			) t where $3::text is null or (t.field = $3 and ($4::text is null or (t.part_kind = $4 and t.part_position = $5::integer)))) as texts,
			(select count(*)::integer from (
				select e.payload from game.entity e
				where e.release_id = r.release_id and not (e.entity_type = $1 and e.entity_id = $2)
				union all
				select s.payload from game.shop s where s.release_id = r.release_id
			) p where jsonb_path_exists(p.payload, '$.**.ref ? (@.type == $type && @.id == $id)', jsonb_build_object('type', $1::text, 'id', $2::text))) as "namedBy"
		from game.release r order by r.release_id desc`,
		[ref.type, ref.id, field, part?.kind ?? null, part?.position ?? null]
	);
	return rows;
}

/** At once, in every release that is there and in every one that is loaded later. Returns the number to lift it with. */
export async function withdrawRecord(db: Database, { ref, field, part }: Subject, reason: string): Promise<string> {
	const sql = 'select ops.withdraw_record($1, $2, $3, $4, $5, $6)::text as withdrawal';
	return (await call<{ withdrawal: string }>(db, sql, [ref.type, ref.id, field, part?.kind ?? null, part?.position ?? null, reason])).withdrawal;
}
/** What was withdrawn is shown again, unless another withdrawal still covers it. */
export async function liftWithdrawal(db: Database, withdrawal: string, reason: string): Promise<void> {
	await call(db, 'select ops.lift_withdrawal($1, $2)', [withdrawal, reason]);
}
