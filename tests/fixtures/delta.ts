/** Lists of changes between two invented packages, as the builder of the exports writes them. */
import { createHash } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { afterAll } from 'vitest';
import { filesOf, fixture, withStates, writePackage, type Fixture } from './package.ts';

type Row = Fixture['datasets'][string][number];

const isText = (dataset: string) => dataset.startsWith('localization/');
/** A dataset with a file for each language is one to those who follow the changes. */
const whole = (dataset: string) => dataset.split('/')[0]!;
/** The ID that the builder follows a record by. */
export const trackedId = (dataset: string, row: Row): string =>
	isText(dataset) ? `${row.dataset}:${row.id}:${row.field}` : String(dataset === 'festivals' ? row.progression_id : (row.id ?? row.name ?? row.key));

/** A full package of a revision, in the order of the builder. `letter` makes it another package. */
export function state(revision: number, letter: string, change: (f: Fixture) => void = () => {}): Fixture {
	const f = fixture();
	withStates(f);
	f.manifest.dataset_revision = revision;
	f.manifest.release_key = letter.repeat(64);
	change(f);
	for (const [dataset, rows] of Object.entries(f.datasets)) {
		rows.sort((a, b) => (trackedId(dataset, a) < trackedId(dataset, b) ? -1 : 1));
	}
	return f;
}

/** What changed after each state up to the last one, as one list. */
export function deltaOf(...states: [Fixture, ...Fixture[]]): Fixture {
	const base = states[0];
	const last = states.at(-1)!;
	const tracked = (f: Fixture) => {
		const all = new Map<string, string>();
		for (const [dataset, rows] of Object.entries(f.datasets))
			for (const row of rows) {
				const key = JSON.stringify([whole(dataset), trackedId(dataset, row)]);
				all.set(key, `${all.get(key) ?? ''}${dataset.includes('/') ? dataset : ''}${JSON.stringify(row)}`);
			}
		return all;
	};
	type Life = { first: number; changed: number; retired: number | null; content: string };
	const lives = new Map<string, Life>();
	for (const [n, f] of states.entries()) {
		// Whatever the base has is older than every change.
		const revision = f.manifest.dataset_revision as number;
		const now = tracked(f);
		for (const [key, content] of now) {
			const life = lives.get(key);
			if (!life) lives.set(key, { first: n === 0 ? 0 : revision, changed: n === 0 ? 0 : revision, retired: null, content });
			else if (life.content !== content || life.retired !== null) Object.assign(life, { changed: revision, retired: null, content });
		}
		for (const [key, life] of lives) if (!now.has(key) && life.retired === null) life.retired = revision;
	}
	const from = base.manifest.dataset_revision as number;
	const f = fixture();
	f.manifest = { ...last.manifest, mode: 'delta', base_revision: from, release_key: 'd'.repeat(64) };
	f.changes = [];
	const wanted = new Set<string>();
	for (const [key, life] of [...lives].sort(([a], [b]) => (a < b ? -1 : 1))) {
		if ((life.retired ?? life.changed) <= from) continue;
		const [dataset, id] = JSON.parse(key) as [string, string];
		f.changes.push({ change: life.retired !== null ? 'retired' : life.first > from ? 'added' : 'changed', dataset, id, revision: life.retired ?? life.changed });
		if (life.retired === null) wanted.add(key);
	}
	f.datasets = Object.fromEntries(
		Object.entries(last.datasets).map(([dataset, rows]) => [
			dataset,
			rows.filter((row) => wanted.has(JSON.stringify([whole(dataset), trackedId(dataset, row)])))
		])
	);
	f.validation = { ...last.validation, records: Object.fromEntries(Object.entries(last.datasets).map(([dataset, rows]) => [dataset, rows.length])) };
	return f;
}

/**
 * Packages by their content. Nearly every case compares with the same two full ones; they are written once for a file of
 * tests, because the first reading of a new file takes many times as long as everything else here.
 */
const written = new Map<string, Promise<string>>();
afterAll(async () => {
	for (const root of await Promise.all(written.values())) await rm(root, { recursive: true, force: true });
	written.clear();
});

/** Whoever uses them only reads them. */
export async function withPackages<T>(packages: Fixture[], use: (...roots: string[]) => Promise<T>): Promise<T> {
	const roots = packages.map((f) => {
		const files = filesOf(f);
		const hash = createHash('sha256');
		for (const [path, data] of files) hash.update(`${path} ${data.length} `).update(data);
		const key = hash.digest('hex');
		if (!written.has(key)) written.set(key, writePackage(files));
		return written.get(key)!;
	});
	return use(...(await Promise.all(roots)));
}
