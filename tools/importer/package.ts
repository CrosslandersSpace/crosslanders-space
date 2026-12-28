import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import { isLocale, LOCALES, type Locale } from '../../src/lib/contracts/locales.ts';
import { DIALOGUE_TEXTS, dialogueTexts, type DialogueTextSource } from './dialogue-source.ts';
import { count, ignored, int, key, list, nullable, object, oneOf, optional } from './decode.ts';
import { Problems, Rejected } from './problems.ts';
import { SEEN_DATASETS } from './seen.ts';
import {
	ADDED_WITH_SCHEMA,
	DATASETS,
	localization,
	recordKey,
	VERIFIED_SCHEMA,
	type DatasetName,
	type Source,
	type SourceText
} from './source.ts';

export type Limits = {
	fileBytes: number;
	expandedBytes: number;
	lineBytes: number;
	totalRecords: number;
};
/** Provisional: far above the largest package seen, low enough to stop a decompression bomb. */
export const DEFAULT_LIMITS: Limits = {
	fileBytes: 64 * 1024 * 1024,
	expandedBytes: 512 * 1024 * 1024,
	lineBytes: 16 * 1024 * 1024,
	totalRecords: 5_000_000
};

export type Manifest = {
	sha256: string;
	legacy: boolean;
	schemaVersion: number;
	datasetRevision: number;
	releaseKey: string | null;
	gameVersion: string | null;
};
export type Package = {
	manifest: Manifest;
	source: Source;
	texts: Map<Locale, SourceText[]>;
	/** The texts of `source.dialogues`. */
	dialogueTexts: Map<Locale, DialogueTextSource[]>;
	/** Records per dataset as counted here, including datasets that are held. */
	counts: Record<string, number>;
};
/** The files of a package as they are: every size, hash and name is checked, no record was read. */
export type Files = {
	manifest: Manifest;
	/** Of a delta: the revision that its changes begin after. */
	baseRevision: number | null;
	/** Release keys of the packages that a delta says it can be applied to. null: it does not say. */
	baseKeys: string[] | null;
	/** Hash of the rules by which the builder chose what is in the package. */
	rules: string | null;
	/** Records of the whole state, which are more than those in the files of a delta. */
	records: number;
	/** Changes that the manifest counts. null: not comparable with the list. */
	revisionChanges: number | null;
	validation: ReturnType<typeof validationShape>;
	/** By dataset, languages as `localization/ja`; without a file that is over a limit. */
	data: Map<string, Uint8Array>;
	/** Every listed dataset, with the records its file should have. */
	expected: Map<string, number | null>;
	changes: Uint8Array | null;
	expectedChanges: number | null;
};

const SHA256 = /^[0-9a-f]{64}$/;
const DATA_FILE = /^(data|localization|dialogue_texts)\/([A-Za-z0-9_-]+)\.jsonl\.zst$/;
const PLAIN_FILES = ['changes.jsonl', 'validation.json'];

const manifestShape = object({
	format: key,
	format_version: int,
	mode: key,
	compression: key,
	cdb_version: optional(key),
	gdb_version: optional(key),
	schema_version: count,
	dataset_revision: count,
	base_revision: optional(nullable(count)),
	release_key: optional(key),
	game_version: optional(nullable(key)),
	config_sha256: ignored,
	base_release_keys: optional(nullable(list(key))),
	/** Digest of the whole state. It is no proof here: only a full package of the same state is one. */
	state_sha256: optional(key),
	assets: ignored,
	records: count,
	revision_changes: optional(object({ added: count, changed: count, retired: count })),
	files: list(
		object({
			path: key,
			bytes: count,
			sha256: key,
			dataset: optional(nullable(key)),
			records: optional(nullable(count))
		})
	)
});

const validationShape = object({
	integrity_check: key,
	foreign_key_violations: count,
	unresolved_references: count,
	references_to_unpublished: count,
	references_to_unpublished_examples: ignored,
	publication_rules_sha256: optional(nullable(key)),
	/** Digest of the list of what was seen in the game. The values themselves are at their items. */
	ingame_observations_sha256: optional(nullable(key)),
	/** How many of that list are at their records, and how many are left out and why. Absent: the export has no such field. */
	seen_in_game: optional(object({ shown: count, not_in_package: count, without_id: count, not_applied: count })),
	/** Counts of what the export left out because of its internal name. Nothing here depends on it. */
	withheld_by_name: ignored,
	/** How the builder compared its references with the records. Nothing here depends on it. */
	claim_references: ignored,
	/** Counts of what is in `sources`, `uses` and `stations`, for the checker of the export. */
	item_links: ignored,
	unlocks: ignored,
	/** Records without a public ID, counted by attribute: they are not in the export. Nothing here depends on it. */
	left_out_records: ignored,
	/** Values that were left out, counted by reason. Nothing here depends on it: a missing value is never a "no". */
	left_out_values: ignored,
	records: (v, at, ctx) => {
		if (typeof v !== 'object' || v === null || Array.isArray(v))
			throw new Rejected('invalid_field', at);
		return new Map(Object.entries(v).map(([k, n]) => [k, count(n, `${at}[]`, ctx)]));
	}
});

export const changeShape = object({
	dataset: key,
	id: key,
	change: oneOf(['added', 'changed', 'retired']),
	revision: count
});

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

function parseJson(data: Uint8Array, where: string): unknown {
	try {
		return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data));
	} catch {
		throw new Rejected('invalid_json', where);
	}
}

export function* lines(data: Uint8Array, where: string, limits: Limits, problems: Problems) {
	let start = 0;
	let line = 0;
	while (start < data.length) {
		line++;
		const end = data.indexOf(10, start);
		// A last line without its newline is a cut-off file.
		if (end < 0) throw new Rejected('truncated_file', where);
		if (end === start) throw new Rejected('empty_line', `${where} (line ${line})`);
		if (end - start > limits.lineBytes) {
			problems.hold('limit_exceeded', where);
			return;
		}
		const bytes = data.subarray(start, end);
		yield { line, bytes, value: parseJson(bytes, `${where} (line ${line})`) };
		start = end + 1;
	}
}

/** Lists files and refuses links, other directories and anything that is not a plain file. */
async function inventory(root: string): Promise<Map<string, number>> {
	const found = new Map<string, number>();
	const visit = async (prefix: string) => {
		for (const name of await readdir(join(root, prefix))) {
			const path = prefix ? `${prefix}/${name}` : name;
			const info = await lstat(join(root, path));
			if (info.isDirectory() && !prefix && ['data', 'localization', 'dialogue_texts'].includes(name))
				await visit(name);
			else if (info.isFile()) found.set(path, info.size);
			else throw new Rejected('unexpected_entry', 'package');
		}
	};
	await visit('');
	return found;
}

type Raw = ReturnType<typeof manifestShape>;

/** Accepts the current format and its earlier name. Contradicting names are an error. */
function checkFormat(raw: Raw, mode: 'full' | 'delta', problems: Problems): boolean {
	const legacy = raw.format === 'gdb-export';
	if (raw.format !== 'cdb-export' && !legacy) problems.hold('unknown_format', 'manifest.format');
	else if (legacy ? raw.cdb_version !== undefined : raw.gdb_version !== undefined)
		throw new Rejected('contradicting_format_keys', 'manifest');
	else if ((legacy ? raw.gdb_version : raw.cdb_version) === undefined)
		throw new Rejected('missing_builder_version', 'manifest');
	if (raw.format_version !== 1) problems.hold('unknown_format_version', 'manifest.format_version');
	if (raw.compression !== 'zstd') problems.hold('unknown_compression', 'manifest.compression');
	if (raw.mode !== 'full' && raw.mode !== 'delta') problems.hold('unknown_mode', 'manifest.mode');
	else if (mode === 'delta') {
		if (raw.mode === 'full') throw new Rejected('not_a_delta', 'manifest.mode');
		if (raw.base_revision == null) throw new Rejected('delta_without_base_revision', 'manifest');
		if (raw.base_revision > raw.dataset_revision) throw new Rejected('invalid_field', 'manifest.base_revision');
	} else if (raw.mode === 'delta') problems.hold('delta_without_base', 'manifest.mode');
	else if (raw.base_revision != null || raw.base_release_keys != null) throw new Rejected('full_with_base_revision', 'manifest');
	return legacy;
}

export type ReadOptions = { expectedManifestSha256?: string; limits?: Limits };

/**
 * Reads and verifies a package. Throws `Rejected` for a broken one. Returns null when the format
 * itself is held, because its files cannot be interpreted then.
 */
export async function readPackage(root: string, problems: Problems, options: ReadOptions = {}): Promise<Package | null> {
	const files = await readFiles(root, problems, options);
	return files && decodePackage(files, problems, options.limits);
}

/** The first half: everything that can be said without knowing a record. */
export async function readFiles(
	root: string,
	problems: Problems,
	options: ReadOptions & { mode?: 'full' | 'delta' } = {}
): Promise<Files | null> {
	const limits = options.limits ?? DEFAULT_LIMITS;
	const ctx = { problems, line: 1 };
	const found = await inventory(root);
	const manifestSize = found.get('manifest.json');
	if (manifestSize === undefined) throw new Rejected('missing_file', 'manifest.json');
	if (manifestSize > limits.lineBytes) throw new Rejected('invalid_manifest', 'manifest.json');
	const manifestBytes = await readFile(join(root, 'manifest.json'));
	const manifestSha = sha256(manifestBytes);
	if (options.expectedManifestSha256 === undefined)
		problems.warn('manifest_not_compared_with_an_approved_hash');
	else if (options.expectedManifestSha256 !== manifestSha)
		throw new Rejected('manifest_hash_mismatch', 'manifest.json');

	const raw = manifestShape(parseJson(manifestBytes, 'manifest.json'), 'manifest', ctx);
	const legacy = checkFormat(raw, options.mode ?? 'full', problems);
	if (problems.held) return null;
	if (raw.release_key === undefined) problems.warn('release_key_missing', 'manifest');
	else if (!SHA256.test(raw.release_key)) throw new Rejected('invalid_field', 'manifest.release_key');
	if (raw.state_sha256 !== undefined && !SHA256.test(raw.state_sha256)) throw new Rejected('invalid_field', 'manifest.state_sha256');
	if (raw.base_release_keys?.some((k) => !SHA256.test(k))) throw new Rejected('invalid_field', 'manifest.base_release_keys');
	if (raw.schema_version > VERIFIED_SCHEMA)
		problems.warn('schema_newer_than_verified', 'manifest.schema_version');

	// The manifest and the directory must name exactly the same files.
	const listed = new Set<string>();
	for (const file of raw.files) {
		if (listed.has(file.path)) throw new Rejected('duplicate_file', 'manifest.files');
		listed.add(file.path);
		if (!SHA256.test(file.sha256)) throw new Rejected('invalid_field', 'manifest.files[].sha256');
		const dataset = DATA_FILE.exec(file.path);
		if (!dataset && !PLAIN_FILES.includes(file.path))
			throw new Rejected('unexpected_file', 'manifest.files');
		const expected = dataset && (dataset[1] === 'data' ? dataset[2] : `${dataset[1]}/${dataset[2]}`);
		if ((file.dataset ?? null) !== expected) throw new Rejected('dataset_path_mismatch', 'manifest.files');
		if (!found.has(file.path)) throw new Rejected('missing_file', file.path);
	}
	for (const path of found.keys())
		if (path !== 'manifest.json' && !listed.has(path)) throw new Rejected('unlisted_file', 'package');
	for (const path of PLAIN_FILES) if (!listed.has(path)) throw new Rejected('missing_file', path);

	const data = new Map<string, Uint8Array>();
	const expected = new Map<string, number | null>();
	let changes: Uint8Array | null = null;
	let expectedChanges: number | null = null;
	let validation: Files['validation'] | undefined;
	for (const file of raw.files) {
		if (file.dataset) expected.set(file.dataset, file.records ?? null);
		if (file.bytes !== found.get(file.path)) throw new Rejected('size_mismatch', file.path);
		if (file.bytes > limits.fileBytes) {
			problems.hold('limit_exceeded', file.path);
			continue;
		}
		const stored = await readFile(join(root, file.path));
		if (stored.length !== file.bytes) throw new Rejected('size_mismatch', file.path);
		if (sha256(stored) !== file.sha256) throw new Rejected('hash_mismatch', file.path);

		if (file.path === 'validation.json')
			validation = validationShape(parseJson(stored, file.path), 'validation', ctx);
		else if (!file.dataset) {
			changes = stored;
			expectedChanges = file.records ?? null;
		} else
			try {
				data.set(file.dataset, zstdDecompressSync(stored, { maxOutputLength: limits.expandedBytes }));
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== 'ERR_BUFFER_TOO_LARGE')
					throw new Rejected('damaged_compression', file.path);
				problems.hold('limit_exceeded', file.path);
			}
	}
	const r = raw.revision_changes;
	return {
		manifest: {
			sha256: manifestSha,
			legacy,
			schemaVersion: raw.schema_version,
			datasetRevision: raw.dataset_revision,
			releaseKey: raw.release_key ?? null,
			gameVersion: raw.game_version ?? null
		},
		baseRevision: raw.base_revision ?? null,
		baseKeys: raw.base_release_keys ?? null,
		rules: validation!.publication_rules_sha256 ?? null,
		records: raw.records,
		// Those of the last revision, while the list of a delta has those of every revision since its base.
		revisionChanges: r && raw.mode === 'full' ? r.added + r.changed + r.retired : null,
		validation: validation!,
		data,
		expected,
		changes,
		expectedChanges
	};
}

/** The second half: reads every record of a whole state. */
export function decodePackage(files: Files, problems: Problems, limits: Limits = DEFAULT_LIMITS): Package {
	const { manifest, validation } = files;
	const source = Object.fromEntries(Object.keys(DATASETS).map((k) => [k, []])) as unknown as Source;
	const texts = new Map<Locale, SourceText[]>();
	const dialogue = new Map<Locale, DialogueTextSource[]>();
	const counts: Record<string, number> = {};
	for (const [dataset, data] of [...files.data, ...(files.changes ? [['changes', files.changes] as const] : [])]) {
		const isChanges = data === files.changes;
		const ofDialogue = dataset.startsWith(DIALOGUE_TEXTS);
		const locale = ofDialogue || dataset.startsWith('localization/') ? dataset.slice(dataset.indexOf('/') + 1) : null;
		const name = !isChanges && locale === null && Object.hasOwn(DATASETS, dataset) ? (dataset as DatasetName) : null;
		if (locale !== null && !isLocale(locale)) problems.hold('unknown_locale', dataset);
		if (!isChanges && locale === null && name === null) problems.hold('unknown_dataset', dataset);

		let records = 0;
		const keys = new Set<string>();
		const rows: unknown[] = [];
		for (const { line, value } of lines(data, dataset, limits, problems)) {
			records++;
			const at = { problems, line };
			let identity: string;
			if (name !== null) {
				const record = DATASETS[name](value, name, at);
				identity = recordKey(name, record);
				rows.push(record);
			} else if (ofDialogue) {
				const record = dialogueTexts(value, 'dialogue_texts', at);
				identity = String(record.id);
				rows.push(record);
			} else if (locale !== null) {
				const record = localization(value, 'localization', at);
				identity = JSON.stringify([record.dataset, record.id, record.field]);
				if (isLocale(locale)) rows.push(record);
			} else if (isChanges) {
				const record = changeShape(value, 'changes', at);
				identity = JSON.stringify([record.dataset, record.id]);
			} else continue; // Unknown dataset: counted, never interpreted.
			if (keys.has(identity)) throw new Rejected('duplicate_record', `${dataset} (line ${line})`);
			keys.add(identity);
		}
		if (records !== (isChanges ? files.expectedChanges : files.expected.get(dataset)))
			throw new Rejected('record_count_mismatch', dataset);
		if (isChanges) {
			if (files.revisionChanges !== null && files.revisionChanges !== records)
				throw new Rejected('record_count_mismatch', 'changes');
			continue;
		}
		counts[dataset] = records;
		if (name !== null) (source as Record<string, unknown[]>)[name] = rows;
		else if (isLocale(locale) && ofDialogue) dialogue.set(locale, rows as DialogueTextSource[]);
		else if (isLocale(locale)) texts.set(locale, rows as SourceText[]);
	}

	for (const name of Object.keys(DATASETS) as DatasetName[]) {
		if (manifest.schemaVersion < (ADDED_WITH_SCHEMA[name] ?? 0) && !(name in counts)) {
			problems.warn('dataset_not_in_this_schema', name);
			continue;
		}
		if (!files.expected.has(name)) throw new Rejected('missing_dataset', name);
		// Valid as a file, but losing a whole dataset needs a person to look at it.
		if (counts[name] === 0) problems.hold('empty_dataset', name);
	}
	// One without the other says nothing.
	if (files.expected.has('dialogues') !== [...files.expected.keys()].some((d) => d.startsWith(DIALOGUE_TEXTS)))
		throw new Rejected('missing_dataset', files.expected.has('dialogues') ? 'dialogue_texts' : 'dialogues');
	// The pages say "not given" for these. Whoever loads the package has to know that it is all of them.
	for (const where of problems.absent)
		if (!/^(manifest|localization)\b/.test(where)) problems.warn('field_in_no_record', where);
	const listedLocales = LOCALES.filter((l) => files.expected.has(`localization/${l}`));
	if (listedLocales.length === 0 && !problems.held) throw new Rejected('missing_dataset', 'localization');
	for (const locale of LOCALES)
		if (!listedLocales.includes(locale)) problems.warn('missing_locale', `localization/${locale}`);

	const total = Object.values(counts).reduce((a, b) => a + b, 0);
	if (total > limits.totalRecords) problems.hold('limit_exceeded', 'package');
	if (validation.integrity_check !== 'ok' || validation.foreign_key_violations !== 0)
		throw new Rejected('source_validation_failed', 'validation.json');
	if (validation.unresolved_references > 0)
		problems.warn('source_reports_unresolved_references', 'validation.json');
	// A file over a limit was not counted, so totals cannot be compared; it is held already.
	if (!problems.list().some((i) => i.code === 'limit_exceeded')) {
		if (total !== files.records) throw new Rejected('record_count_mismatch', 'manifest.records');
		const reported = validation.records;
		if (
			reported.size !== Object.keys(counts).length ||
			Object.entries(counts).some(([k, n]) => reported.get(k) !== n)
		)
			throw new Rejected('record_count_mismatch', 'validation.json');
		// None may get lost on the way, and none may be there that the export does not count.
		const seen = SEEN_DATASETS.flatMap((d) => source[d].flatMap((r) => r.seen_in_game ?? []));
		if (seen.reduce((n, s) => n + s.records, 0) !== (validation.seen_in_game?.shown ?? 0))
			throw new Rejected('observation_count_mismatch', 'validation.json');
	}

	return { manifest, source, texts, dialogueTexts: dialogue, counts };
}
