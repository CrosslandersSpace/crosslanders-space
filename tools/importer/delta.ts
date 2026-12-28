/**
 * Applies lists of changes to the full package that they begin with. The result is the files of a full package, which
 * then goes the way of every package. Records are replaced and removed as a whole, texts by record and field in all
 * languages at once, as the builder counts them (`tracked_dataset` in its export).
 *
 * The number of a revision does not say whose it is: two builds can count to the same number with other records. So the
 * result has to equal a full package of the same state before it can be loaded.
 */
import type { Release } from './releases.ts';
import { changeShape, DEFAULT_LIMITS, lines, readFiles, type Files, type Limits, type Manifest, type ReadOptions } from './package.ts';
import { Problems, Rejected } from './problems.ts';
import { DATASETS, recordKey, type DatasetName } from './source.ts';
import { StoreError } from './store.ts';

export type DeltaOptions = ReadOptions & {
	/** The full package first, then every delta before this one, in their order. */
	onto: string[];
	/** A full package of the state that the delta leads to. */
	control?: string;
};
export type DeltaStep = {
	from: number;
	to: number;
	added: number;
	changed: number;
	removed: number;
	/** Said to be changed and not in the base: removed before it, and back again. */
	returned: number;
	/** Removed and not in the base: added and removed since. */
	passed: number;
};
export type DeltaReport = {
	/** Manifests of the base: a full package, then the deltas on it. */
	base: Pick<Manifest, 'sha256' | 'releaseKey'>[];
	steps: DeltaStep[];
	/** Entries that differ from the control, by dataset. null: there was none. */
	control: { manifest: string; equal: boolean; differences: Record<string, number> } | null;
};
export type Applied = {
	files: Files;
	/** What the last list of changes or one before it removed. */
	removed: Set<string>;
};

/** Datasets with one file for each language. The list of changes names all their files together. */
const BY_LANGUAGE = ['localization', 'dialogue_texts'];
const tracked = (dataset: string) => BY_LANGUAGE.find((name) => dataset.startsWith(`${name}/`)) ?? dataset;
const isKnown = (name: string) => BY_LANGUAGE.includes(name) || Object.hasOwn(DATASETS, name);

/** By dataset and the ID in the list of changes. */
type State = Map<string, Map<string, Uint8Array>>;

function idOf(dataset: string, value: unknown, where: string): string {
	if (typeof value !== 'object' || value === null) throw new Rejected('invalid_field', where);
	const { dataset: of, id, field } = value as Record<string, unknown>;
	if (tracked(dataset) === 'dialogue_texts') return String(id);
	if (tracked(dataset) !== 'localization') return recordKey(dataset as DatasetName, value as never);
	return `${String(of)}:${String(id)}:${String(field)}`;
}

function stateOf(files: Files, limits: Limits, problems: Problems): State {
	const state: State = new Map();
	for (const [dataset, data] of files.data) {
		// A file with the name of the whole is none of a language.
		if (!isKnown(tracked(dataset)) || BY_LANGUAGE.includes(dataset)) {
			problems.hold('unknown_dataset', dataset);
			continue;
		}
		const own = new Map<string, Uint8Array>();
		for (const { line, bytes, value } of lines(data, dataset, limits, problems)) {
			const where = `${dataset} (line ${line})`;
			const id = idOf(dataset, value, where);
			if (own.has(id)) throw new Rejected('duplicate_record', where);
			own.set(id, bytes);
		}
		if (own.size !== files.expected.get(dataset)) throw new Rejected('record_count_mismatch', dataset);
		state.set(dataset, own);
	}
	return state;
}

/** Whether this delta begins where the state ends. */
function checkPlace(at: Files, delta: Files): void {
	const now = at.manifest.datasetRevision;
	const { datasetRevision: to } = delta.manifest;
	const from = delta.baseRevision!;
	if (from > now) throw new Rejected('delta_gap', 'manifest.base_revision');
	if (from < now) throw new Rejected(to <= now ? 'delta_repeated' : 'delta_wrong_base', 'manifest.base_revision');
	// Without a key to compare, and also with the right one, the result still has to equal the full package.
	if (delta.baseKeys && !delta.baseKeys.includes(at.manifest.releaseKey ?? '')) throw new Rejected('delta_of_another_base', 'manifest.base_release_keys');
	// Other rules choose other records, and those that did not change by themselves are in no list.
	if (at.rules === null || delta.rules !== at.rules) throw new Rejected('delta_rules_differ', 'validation.json');
}

function applyTo(state: State, delta: Files, limits: Limits, problems: Problems, removed: Set<string>): DeltaStep {
	const from = delta.baseRevision!;
	const to = delta.manifest.datasetRevision;
	const step: DeltaStep = { from, to, added: 0, changed: 0, removed: 0, returned: 0, passed: 0 };
	const brought = stateOf(delta, limits, problems);
	if (problems.held) return step;
	const broughtIn = (dataset: string, id: string) => [...brought].some(([name, own]) => tracked(name) === dataset && own.has(id));

	const listed = new Map<string, Set<string>>();
	let rows = 0;
	for (const { line, value } of lines(delta.changes!, 'changes', limits, problems)) {
		const where = `changes (line ${line})`;
		const { dataset, id, change, revision } = changeShape(value, 'changes', { problems, line });
		rows++;
		if (!isKnown(dataset)) {
			problems.hold('unknown_dataset', 'changes');
			continue;
		}
		if (revision <= from || revision > to) throw new Rejected('delta_change_outside_its_revisions', where);
		let own = listed.get(dataset);
		if (!own) listed.set(dataset, (own = new Set()));
		if (own.has(id)) throw new Rejected('duplicate_record', where);
		own.add(id);

		const places = [...state].filter(([name]) => tracked(name) === dataset);
		const known = places.some(([, records]) => records.has(id));
		if (change === 'retired') {
			if (broughtIn(dataset, id)) throw new Rejected('delta_removes_what_it_brings', where);
			// What the first revision after the base removed was in the base.
			if (!known && revision === from + 1) throw new Rejected('delta_removes_what_is_not_there', where);
			step[known ? 'removed' : 'passed']++;
			removed.add(id);
		} else {
			if (!broughtIn(dataset, id)) throw new Rejected('delta_change_without_record', where);
			if (known && change === 'added') throw new Rejected('delta_adds_what_is_there', where);
			step[change === 'added' ? 'added' : known ? 'changed' : 'returned']++;
			removed.delete(id);
		}
		for (const [, records] of places) records.delete(id);
	}
	if (rows !== delta.expectedChanges) throw new Rejected('record_count_mismatch', 'changes');
	if (problems.held) return step;

	for (const [dataset, own] of brought) {
		const names = listed.get(tracked(dataset));
		let records = state.get(dataset);
		if (!records) state.set(dataset, (records = new Map()));
		for (const [id, bytes] of own) {
			if (!names?.has(id)) throw new Rejected('delta_record_without_change', dataset);
			records.set(id, bytes);
		}
	}
	const { records: counts } = delta.validation;
	for (const [dataset, own] of state) {
		// A language or dataset that the builder has no more: every record of it has to be in the list.
		if (!delta.expected.has(dataset)) {
			if (own.size > 0) throw new Rejected('delta_leaves_records_over', dataset);
			state.delete(dataset);
		} else if (own.size !== counts.get(dataset)) throw new Rejected('delta_counts_differ', dataset);
	}
	return step;
}

/** One after the other as the builder writes them: by ID. */
function join(records: Map<string, Uint8Array>): Uint8Array {
	const sorted = [...records].sort(([a], [b]) => (a < b ? -1 : 1));
	return Buffer.concat(sorted.flatMap(([, bytes]) => [bytes, NEWLINE]));
}
const NEWLINE = Buffer.from('\n');

function differences(result: Files, control: Files, limits: Limits, problems: Problems): Record<string, number> {
	const found: Record<string, number> = {};
	const [a, b] = [result, control].map((files) => stateOf(files, limits, problems)) as [State, State];
	for (const dataset of new Set([...a.keys(), ...b.keys()])) {
		const [own, other] = [a.get(dataset) ?? new Map<string, Uint8Array>(), b.get(dataset) ?? new Map<string, Uint8Array>()];
		const n = [...new Set([...own.keys(), ...other.keys()])].filter((id) => {
			const [x, y] = [own.get(id), other.get(id)];
			return !x || !y || Buffer.compare(x, y) !== 0;
		}).length;
		// The order is what lists on the pages follow.
		if (n > 0 || !a.has(dataset) || !b.has(dataset) || Buffer.compare(result.data.get(dataset)!, control.data.get(dataset)!) !== 0)
			found[dataset] = n;
	}
	return found;
}

/** Fills `report` as far as it gets. Returns null if something is held before there is a result. */
export async function applyDelta(root: string, options: DeltaOptions, problems: Problems, report: DeltaReport): Promise<Applied | null> {
	const limits = options.limits ?? DEFAULT_LIMITS;
	/** Problems of another package are named as such. Its warnings were said when it was loaded. */
	const other = async <T>(name: string, task: (own: Problems) => Promise<T>): Promise<T> => {
		const own = new Problems();
		try {
			return await task(own);
		} catch (error) {
			if (!(error instanceof Rejected)) throw error;
			throw new Rejected(error.issue.code, `${name}: ${error.issue.where ?? 'package'}`);
		} finally {
			for (const { level, code, where } of own.list()) if (level === 'held') problems.pass(code, `${name}: ${where ?? 'package'}`);
		}
	};

	const [first, ...between] = options.onto;
	const start = await other('base', async (own) => {
		const files = await readFiles(first!, own, { limits });
		return files && !own.held ? { files, state: stateOf(files, limits, own) } : null;
	});
	if (!start || problems.held) return null;
	const { state } = start;
	let at = start.files;
	report.base.push({ sha256: at.manifest.sha256, releaseKey: at.manifest.releaseKey });
	const removed = new Set<string>();
	for (const [n, directory] of between.entries()) {
		const delta = await other(`delta ${n + 1}`, async (own) => {
			const files = await readFiles(directory, own, { limits, mode: 'delta' });
			if (!files || own.held) return null;
			checkPlace(at, files);
			report.steps.push(applyTo(state, files, limits, own, removed));
			return files;
		});
		if (!delta || problems.held) return null;
		at = delta;
		report.base.push({ sha256: at.manifest.sha256, releaseKey: at.manifest.releaseKey });
	}

	const delta = await readFiles(root, problems, { ...options, mode: 'delta' });
	if (!delta || problems.held) return null;
	checkPlace(at, delta);
	report.steps.push(applyTo(state, delta, limits, problems, removed));
	if (problems.held) return null;

	const data = new Map([...state].map(([dataset, records]) => [dataset, join(records)]));
	const files: Files = { ...delta, data, expected: new Map([...state].map(([dataset, own]) => [dataset, own.size])), changes: null, expectedChanges: null };
	if (options.control !== undefined) {
		const control = options.control;
		const full = await other('control', (own) => readFiles(control, own, { limits }));
		if (!full || problems.held) return null;
		const same = (['datasetRevision', 'schemaVersion', 'gameVersion'] as const).every((k) => full.manifest[k] === files.manifest[k]);
		if (!same || full.rules !== files.rules) throw new Rejected('control_is_of_another_state', 'control: manifest.json');
		const found = differences(files, full, limits, problems);
		const equal = Object.keys(found).length === 0;
		report.control = { manifest: full.manifest.sha256, equal, differences: found };
		if (!equal) throw new Rejected('delta_differs_from_full', Object.keys(found)[0]);
	}
	return { files, removed };
}

/**
 * The release in the store that the base was loaded as, by the fingerprint that the base had under the rules of that
 * time. Its number is no proof, and neither is the revision.
 */
export function findBase(releases: Release[], base: DeltaReport['base'], fingerprintOf: (chain: DeltaReport['base'], version: number) => string): Release {
	const found = releases.filter((r) => r.fingerprint === fingerprintOf(base, r.projectionVersion));
	if (found.length === 0) throw new StoreError('base_not_in_store');
	const kept = found.find((r) => r.state === 'ready' && r.approvedAt !== null);
	if (kept) return kept;
	if (found.some((r) => r.state === 'withdrawn')) throw new StoreError('base_withdrawn');
	throw new StoreError('base_not_approved');
}
