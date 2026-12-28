/**
 * Checks a product export, loads it into the store and handles its releases. Run it without arguments for
 * the commands; the README describes a whole release in order.
 * Exit code: 0 done, 1 rejected or refused, 2 held for a decision, 64 wrong use.
 */
import { parseArgs } from 'node:util';
import { compare, contentOfProjection, contentOfRelease, isEqual, type Content, type Difference } from './compare.ts';
import { openStore, readAddress, type StaffRole, type Store } from './connection.ts';
import { explain, WITHHELD } from './explain.ts';
import { findBase } from './delta.ts';
import { fingerprintOf, importPackage, type ImportReport } from './import.ts';
import { findRelease, listHoldings, listReleases, obstacle, type Holding, type Release } from './releases.ts';
import {
	approveRelease,
	loadRelease,
	publishRelease,
	readPointer,
	removeRelease,
	rollbackRelease,
	StoreError,
	withdrawRelease,
	type Channel,
	type Database
} from './store.ts';
import type { Issue } from './problems.ts';
import {
	affectedBy,
	liftWithdrawal,
	listWithdrawals,
	nameOfSubject,
	readField,
	readPart,
	readRef,
	withdrawRecord,
	type Subject,
	type Withdrawal
} from './withdrawals.ts';

const USAGE = `Usage: npm run release -- <command>

  check <package directory>        checks a package; needs no store
  load <package directory>         writes an accepted package as a new release and shows it in the preview
      --manifest-sha256 <hash>     for both: refuse any other manifest than the approved one
      --onto <directory>           for a list of changes: the full package it is applied to. More than once:
                                   then every list between them, in their order
      --control <directory>        and a full package of the new state, which the result has to equal
  list                             all releases with their state
  unused                           what each release takes up, and which data is not needed any more
  compare <number>                 with the public release
      --with <public|preview|number>   with another one
      --package <directory>        also with its package; exit code 1 if they differ

  Without --key these only show what would change:
  approve <number> --key <release key>
  publish <number> --channel <public|preview> --generation <number> --key <release key>
  rollback <number> --channel <public|preview> --generation <number> --key <release key>
  withdraw <number> --reason <words> --key <release key>
  remove <number> --key <release key>   the data of a release that is not needed any more

  One record, or one text of it, in all releases and in those to come; without --key they only show what would change:
  withdrawn                        what is withdrawn or was
  withdraw-record <type>/<number> --reason <words> --key <type>/<number>
      --text <field>               only this text, in every language
      --part <kind>:<position>     and only that of one part, such as objective:2
  restore-record <number of the withdrawal> --reason <words> --key <type>/<number>

  --json   the result as data
  --ids    the IDs behind the counts of a comparison

The address of the store is read from SPACE_RELEASE_DATABASE only. A server that is not on this machine
must also be named in SPACE_RELEASE_HOST.`;

const EXPLAINED: Record<string, string> = {
	address_missing: 'SPACE_RELEASE_DATABASE is not set.',
	address_not_readable: 'SPACE_RELEASE_DATABASE is not a complete PostgreSQL address.',
	address_option_not_allowed: 'The address may only have the options sslmode and sslrootcert.',
	host_not_named: 'The server is not on this machine, or is another one than SPACE_RELEASE_HOST names.',
	connection_not_verified: 'A server elsewhere needs sslmode=verify-full in its address.',
	certificate_not_readable: 'The file of sslrootcert cannot be read.',
	database_not_available: 'The store did not answer or the connection was lost. The command list shows what has happened.',
	package_not_readable: 'The directory of the package cannot be read.',
	database_28P01: 'The store refused the login.',
	database_42501: 'The login may not take the role that this command needs.',
	login_without_role: 'The login may take neither space_importer nor space_operator.',
	generation_conflict: 'The channel was switched in the meantime. Look again before you decide.',
	base_not_approved: 'The release that the changes are applied to is not approved, or not complete.',
	base_not_in_store: 'No release was loaded from the package that the changes are applied to.',
	base_withdrawn: 'The release that the changes are applied to was withdrawn.',
	attempt_is_over: 'Another load of the same release has begun and goes on instead.',
	key_differs: 'The key is not the one of this release.',
	release_is_active: 'The channel shows this release already.',
	release_not_approved: 'It has to be approved first.',
	release_not_ready: 'Its load is not complete. Load the package again.',
	release_was_replaced: 'It was shown there before. Use rollback to go back to it.',
	release_was_never_active: 'It was never shown there. Use publish.',
	release_withdrawn: 'It was withdrawn, which is final.',
	release_is_to_return_to: 'It is the one to go back to if the public one is wrong.',
	nothing_to_remove: 'It has no data. Its line and its log stay.',
	unknown_record: 'No release in the store has it.',
	unknown_text: 'It has no such text in any release in the store.',
	already_withdrawn: 'It is withdrawn already. The command withdrawn shows it.',
	not_withdrawn: 'There is no such withdrawal, or it was lifted already.'
};

class WrongUse extends Error {}

type Result = { lines: string[]; data: unknown; code?: number };

/** Codes with their counts and meaning first, then the places. None holds a value of the package. */
function describeIssues(issues: ImportReport['issues']): string[] {
	const groups = new Map<string, { count: number; places: { where: string; count: number }[] }>();
	for (const { level, code, where, count = 1 } of issues) {
		const group = groups.get(`${level} ${code}`) ?? { count: 0, places: [] };
		groups.set(`${level} ${code}`, group);
		group.count += count;
		if (where) group.places.push({ where, count });
	}
	const order = ['rejected', 'held', 'warning'];
	const rank = (name: string) => order.indexOf(name.split(' ')[0]!);
	return [...groups]
		.sort(([a, x], [b, y]) => rank(a) - rank(b) || y.count - x.count)
		.flatMap(([name, { count, places }]) => [
			`  ${name}: ${count}`,
			`    ${explain({ level: name.split(' ')[0] as Issue['level'], code: name.split(' ')[1]! })}`,
			...places
				.sort((a, b) => b.count - a.count)
				.slice(0, 12)
				.map((p) => `      ${p.where}: ${p.count}`),
			...(places.length > 12 ? [`      and ${places.length - 12} more places`] : [])
		]);
}

function describeWithheld(title: string, counts: Record<string, number>): string[] {
	const some = Object.entries(counts).filter(([, n]) => n > 0);
	return some.length > 0 ? [`${title}:`, ...some.map(([code, n]) => `  ${code}: ${n} (${WITHHELD[code] ?? 'not explained yet'})`)] : [];
}

function describeDelta({ delta }: ImportReport): string[] {
	if (!delta) return [];
	const { steps, control } = delta;
	const differences = Object.entries(control?.differences ?? {}).map(([dataset, n]) => `  ${dataset}: ${n > 0 ? `${n} differ` : 'another order'}`);
	return [
		...steps.map(
			(s) => `Changes from revision ${s.from} to ${s.to}: ${s.added} added, ${s.changed} changed, ${s.removed} removed, ${s.returned} back again, ${s.passed} added and removed in between`
		),
		...(control ? [`The result ${control.equal ? 'equals' : 'DIFFERS from'} the full package.`, ...differences] : [])
	];
}

function describeReport(report: ImportReport): string[] {
	const counts = Object.entries(report.projectedRecords).map(([type, n]) => `${type} ${n}`);
	return [
		`Package: ${report.status}`,
		...describeDelta(report),
		...describeIssues(report.issues),
		...(report.status === 'accepted'
			? [
					`Records: ${counts.join(', ')}`,
					...describeWithheld('Records left out on purpose', report.withheldRecords),
					...describeWithheld('Texts left out on purpose, in all languages together', report.withheldTexts)
				]
			: ['Nothing of it can be loaded.'])
	];
}

function describeDifference(difference: Record<string, Difference>, ids: boolean): string[] {
	const table = [
		['type', 'before', 'after', 'added', 'changed', 'removed'],
		...Object.entries(difference).map(([type, d]) => [
			type,
			...[d.before, d.after, d.added.length, d.changed.length, d.removed.length].map(String)
		])
	];
	const lines = table.map((row) => `  ${row[0]!.padEnd(14)}${row.slice(1).map((cell) => cell.padStart(9)).join('')}`);
	if (ids)
		for (const [type, d] of Object.entries(difference))
			for (const what of ['added', 'changed', 'removed'] as const)
				if (d[what].length > 0) lines.push(`  ${type} ${what}: ${d[what].join(' ')}`);
	return lines;
}

function describeRelease(r: Release): string[] {
	const state = { staging: 'incomplete: a load is running or was interrupted', failed: r.failure === 'removed' ? 'removed: it has no data any more; its package can be loaded again' : `failed: ${r.failure}`, ready: 'ready', withdrawn: 'withdrawn' };
	return [
		`Release ${r.release}: ${state[r.state]}${r.channels.length > 0 ? `; shown in: ${r.channels.join(', ')}` : ''}`,
		`  key ${r.key}${r.keyIsFingerprint ? ' (fingerprint: the package names no key)' : ''}`,
		`  game version ${r.gameVersion ?? 'not known'}, projection ${r.projectionVersion}, begun ${r.createdAt}, attempt ${r.attempt}`,
		`  approved ${r.approvedAt ?? 'no'}, first in preview ${r.previewedAt ?? 'never'}, first public ${r.publishedAt ?? 'never'}`
	];
}

const contentOf = (db: Database, release: string | null): Promise<Content> =>
	release === null ? Promise.resolve(new Map()) : contentOfRelease(db, release);

function readable(release: Release): void {
	if (release.state !== 'ready') throw new StoreError(release.state === 'withdrawn' ? 'release_withdrawn' : 'release_not_ready');
}

const { values, positionals } = readArguments();

function readArguments() {
	const given = process.argv.slice(2);
	const wrong = { values: {}, positionals: [] };
	// It would stay in the history of the shell and in the list of processes.
	if (given.some((a) => a.includes('://'))) {
		console.error('An address is never an argument. Use SPACE_RELEASE_DATABASE, and change the password if this one had any.');
		return wrong;
	}
	try {
		return parseArgs({
			args: given,
			allowPositionals: true,
			options: {
				'manifest-sha256': { type: 'string' },
				with: { type: 'string' },
				package: { type: 'string' },
				onto: { type: 'string', multiple: true },
				control: { type: 'string' },
				channel: { type: 'string' },
				generation: { type: 'string' },
				key: { type: 'string' },
				reason: { type: 'string' },
				text: { type: 'string' },
				part: { type: 'string' },
				json: { type: 'boolean' },
				ids: { type: 'boolean' }
			}
		});
	} catch {
		return wrong;
	}
}

type Options = Partial<Record<'manifest-sha256' | 'with' | 'package' | 'control' | 'channel' | 'generation' | 'key' | 'reason' | 'text' | 'part', string>> &
	Partial<Record<'json' | 'ids', boolean>> & { onto?: string[] };
const options: Options = values;

const isNumber = (text: string | undefined): text is string => text !== undefined && /^(0|[1-9]\d{0,17})$/.test(text);

/** Refuses what the command does not know, so that nobody relies on an option without effect. */
function allow(...names: (keyof Options)[]): void {
	if (Object.keys(options).some((name) => name !== 'json' && !names.includes(name as keyof Options))) throw new WrongUse();
}

async function withStore<T>(task: (store: Store) => Promise<T>): Promise<T> {
	const store = await openStore(readAddress(process.env));
	try {
		return await task(store);
	} finally {
		await store.close().catch(() => {});
	}
}

const check = (directory: string) => {
	const expected = options['manifest-sha256'];
	if (expected !== undefined && !/^[0-9a-f]{64}$/.test(expected)) throw new WrongUse();
	const { onto, control } = options;
	if (control !== undefined && !onto) throw new WrongUse();
	return importPackage(directory, {
		...(expected ? { expectedManifestSha256: expected } : {}),
		...(onto ? { onto } : {}),
		...(control !== undefined ? { control } : {})
	});
};
/** The options that say which package it is. */
const PACKAGE = ['manifest-sha256', 'onto', 'control'] as const;
const CODES = { accepted: 0, rejected: 1, held: 2 };

async function load(directory: string): Promise<Result> {
	// Wrong settings show before the long check, and the connection does not wait for it.
	readAddress(process.env);
	const imported = await check(directory);
	const { report } = imported;
	if (report.status !== 'accepted') return { lines: describeReport(report), data: { report }, code: CODES[report.status] };
	return withStore(async (store) => {
		const base = report.delta?.base;
		if (base) await store.read(async (db) => findBase(await listReleases(db), base, fingerprintOf));
		const loaded = await loadRelease(store.as('space_importer'), imported);
		const [release, pointer] = await store.read(async (db) => [await findRelease(db, loaded.release), await readPointer(db, 'public')] as const);
		return {
			data: { loaded, release, public: pointer },
			lines: [
				...describeReport(report),
				loaded.outcome === 'unchanged' ? 'The store had this release already. Nothing was written.' : 'Loaded and checked.',
				...describeRelease(release),
				loaded.active ? 'The preview shows it.' : 'The preview shows another release.',
				`Visitors are not affected: public is ${pointer.release ? `release ${pointer.release}` : 'empty'}.`
			]
		};
	});
}

const list = (): Promise<Result> =>
	withStore((store) =>
		store.read(async (db) => {
			const releases = await listReleases(db);
			const channels = { public: await readPointer(db, 'public'), preview: await readPointer(db, 'preview') };
			return {
				data: { channels, releases },
				lines: [
					...Object.entries(channels).map(
						([name, p]) => `${name}: ${p.release ? `release ${p.release}` : 'nothing'}, generation ${p.generation}`
					),
					...releases.flatMap(describeRelease)
				]
			};
		})
	);

async function compareRelease(number: string): Promise<Result> {
	const other = options.with ?? 'public';
	if (options.package === undefined && PACKAGE.some((name) => options[name] !== undefined)) throw new WrongUse();
	if (!['public', 'preview'].includes(other) && !isNumber(other)) throw new WrongUse();
	if (options.package !== undefined) readAddress(process.env);
	const imported = options.package === undefined ? null : await check(options.package);
	if (imported && !imported.projection)
		return { lines: describeReport(imported.report), data: { report: imported.report }, code: CODES[imported.report.status] };
	return withStore((store) =>
		store.read(async (db) => {
			const release = await findRelease(db, number);
			readable(release);
			const against = isNumber(other) ? other : (await readPointer(db, other as Channel)).release;
			if (against !== null) readable(await findRelease(db, against));
			const own = await contentOf(db, number);
			const difference = compare(against === number ? own : await contentOf(db, against), own);
			const lines = [
				...describeRelease(release),
				`From ${against === null ? `nothing: ${other} is empty` : `release ${against}`} to release ${number}:`,
				...describeDifference(difference, options.ids ?? false)
			];
			if (!imported) return { lines, data: { release, against, difference } };
			const fromPackage = compare(contentOfProjection(imported.projection!), own);
			const same = imported.report.fingerprint === release.fingerprint;
			const equal = isEqual(fromPackage);
			return {
				lines: [
					...lines,
					`From the package to release ${number}:`,
					...describeDifference(fromPackage, options.ids ?? false),
					`The release ${equal ? 'has what the package has' : 'DIFFERS from the package'}${same ? '' : ', and was loaded from another package or by other rules'}.`
				],
				data: { release, against, difference, package: { sameFingerprint: same, equal, difference: fromPackage } },
				code: equal && same ? 0 : 1
			};
		})
	);
}

type Decision = {
	role: StaffRole;
	/** Reads what will change. A code stops the decision. */
	look(db: Database, release: Release): Promise<{ lines: string[]; data: object; refused: string | null }>;
	/** What has to be typed besides the key. */
	missing?: (keyof Options)[];
	act(db: Database, release: Release): Promise<unknown>;
};

async function decide(number: string, { role, look, missing = [], act }: Decision): Promise<Result> {
	if (options.key !== undefined && missing.some((name) => options[name] === undefined)) throw new WrongUse();
	return withStore(async (store) => {
		const seen = await store.read(async (db) => {
			const release = await findRelease(db, number);
			return { release, ...(await look(db, release)) };
		});
		const lines = [...describeRelease(seen.release), ...seen.lines];
		const data = { release: seen.release, ...seen.data };
		if (seen.refused)
			return {
				lines: [...lines, `Not possible: ${seen.refused}. ${EXPLAINED[seen.refused] ?? ''}`.trim(), 'Nothing was changed.'],
				data: { ...data, done: false, refused: seen.refused },
				code: 1
			};
		if (options.key === undefined)
			return { lines: [...lines, 'Nothing was changed. To do it, repeat the command with --key and the release key.'], data: { ...data, done: false } };
		if (options.key !== seen.release.key) throw new StoreError('key_differs');
		// Shown before it happens, also if the answer is lost afterwards.
		if (!options.json) console.log(lines.join('\n'));
		await act(store.as(role), seen.release);
		return { lines: ['Done.'], data: { ...data, done: true } };
	});
}

const approve = (number: string) =>
	decide(number, {
		role: 'space_operator',
		look: async (_db, release) => ({
			lines: ['Approving lets this release become public. It does not publish it.', ...(release.approvedAt ? ['It is approved already.'] : [])],
			data: {},
			refused: release.state === 'ready' ? null : release.state === 'withdrawn' ? 'release_withdrawn' : 'release_not_ready'
		}),
		act: (db) => approveRelease(db, number)
	});

function show(number: string, rollback: boolean): Promise<Result> {
	const { channel, generation } = options;
	if ((channel !== 'public' && channel !== 'preview') || (generation !== undefined && !isNumber(generation))) throw new WrongUse();
	return decide(number, {
		// Only the first time in the preview belongs to loading.
		role: channel === 'preview' && !rollback ? 'space_importer' : 'space_operator',
		missing: ['generation'],
		look: async (db, release) => {
			const pointer = await readPointer(db, channel);
			const refused =
				obstacle(release, channel, rollback) ??
				(generation !== undefined && generation !== pointer.generation ? 'generation_conflict' : null);
			const lines = [
				`${channel} shows ${pointer.release ? `release ${pointer.release}` : 'nothing'} now, generation ${pointer.generation}.`
			];
			if (refused) return { lines, data: { channel, pointer }, refused };
			// Going back is for when something is wrong. What it changes was shown before the key was typed, and reading both releases again takes long.
			if (rollback && options.key !== undefined)
				return { lines: [...lines, `It is going back to release ${number}. Without --key the command shows what this changes.`], data: { channel, pointer }, refused };
			const difference = compare(await contentOf(db, pointer.release), await contentOf(db, number));
			lines.push(
				`It would show release ${number} instead${channel === 'public' ? ', at once and to every visitor of a site with this store' : ''}:`,
				...describeDifference(difference, options.ids ?? false)
			);
			return { lines, data: { channel, pointer, difference }, refused };
		},
		act: async (db) => {
			if (rollback) await rollbackRelease(db, channel, number, generation!);
			else if (channel === 'public') await publishRelease(db, number, generation!);
			else await db.query('select ops.activate_preview($1, $2)', [number, generation]);
		}
	});
}

/** For the log of the store. */
function readReason(): string | undefined {
	const { reason } = options;
	if (reason !== undefined && !/^\S.{0,198}\S$/.test(reason)) throw new WrongUse();
	return reason;
}

const withdraw = (number: string) => {
	const reason = readReason();
	return decide(number, {
		role: 'space_operator',
		missing: ['reason'],
		look: async (_db, release) => ({
			lines: [
				'Withdrawing is final: nobody can read this release or show it again.',
				release.channels.length > 0
					? `These channels show nothing from then on, until another release is chosen: ${release.channels.join(', ')}.`
					: 'No channel shows it now.'
			],
			data: {},
			refused: release.state === 'withdrawn' ? 'release_withdrawn' : null
		}),
		act: (db) => withdrawRelease(db, number, reason!)
	});
};

const describeWithdrawal = (w: Withdrawal): string[] => [
	`Withdrawal ${w.withdrawal}: ${nameOfSubject(w)}${w.lifted ? '; LIFTED' : ''}`,
	`  ${w.withdrawnAt}: ${w.reason}`,
	...(w.lifted ? [`  lifted ${w.lifted.at}: ${w.lifted.reason}`] : [])
];

const withdrawn = (): Promise<Result> =>
	withStore(async (store) => {
		const withdrawals = await listWithdrawals(store.as('space_operator'));
		return {
			data: { withdrawals },
			lines: withdrawals.length > 0 ? withdrawals.flatMap(describeWithdrawal) : ['Nothing is or was withdrawn, apart from whole releases.']
		};
	});

/** Shows the consequences, and goes on only with the record as its key. */
async function decideRecord(subject: Subject, looked: { lines: string[]; data: object; refused: string | null }, act: (reason: string) => Promise<object>): Promise<Result> {
	const reason = readReason();
	const { lines, refused } = looked;
	const data = { subject, ...looked.data };
	if (refused)
		return { lines: [...lines, `Not possible: ${refused}. ${EXPLAINED[refused]}`, 'Nothing was changed.'], data: { ...data, done: false, refused }, code: 1 };
	const key = `${subject.ref.type}/${subject.ref.id}`;
	if (options.key === undefined)
		return { lines: [...lines, `Nothing was changed. To do it, repeat the command with --reason and --key ${key}.`], data: { ...data, done: false } };
	if (reason === undefined) throw new WrongUse();
	if (options.key !== key) throw new StoreError('key_differs');
	if (!options.json) console.log(lines.join('\n'));
	return { lines: ['Done.'], data: { ...data, ...(await act(reason)), done: true } };
}

const isSame = (a: Subject, b: Subject) => nameOfSubject(a) === nameOfSubject(b);

function withdrawOne(text: string): Promise<Result> {
	const ref = readRef(text);
	const field = options.text === undefined ? null : readField(options.text);
	const part = options.part === undefined ? null : readPart(options.part);
	if (!ref || (options.text !== undefined && !field) || (options.part !== undefined && (!part || !field))) throw new WrongUse();
	readReason();
	const subject: Subject = { ref, field, part };
	return withStore(async (store) => {
		const db = store.as('space_operator');
		const releases = (await affectedBy(db, subject)).filter((r) => r.there);
		const known = (await listWithdrawals(db)).find((w) => !w.lifted && isSame(w, subject));
		const lines = [
			`Withdrawing ${nameOfSubject(subject)}.`,
			...releases.map(
				(r) =>
					`  release ${r.release}${r.channels.length > 0 ? ` (${r.channels.join(', ')})` : ''}: ${r.texts} texts` +
					(field ? '' : `; named by ${r.namedBy} other records and shops, which then say that it is not shown`)
			),
			'It holds from then on in every release, also in later ones, until restore-record. Nothing is deleted.',
			'Not covered: its name inside the words of other records or of an article. Look for these and withdraw them too.'
		];
		const refused = releases.length === 0 ? 'unknown_record' : field && releases.every((r) => r.texts === 0) ? 'unknown_text' : known ? 'already_withdrawn' : null;
		return decideRecord(subject, { lines, data: { releases }, refused }, async (reason) => ({ withdrawal: await withdrawRecord(db, subject, reason) }));
	});
}

const restoreOne = (number: string): Promise<Result> =>
	withStore(async (store) => {
		const db = store.as('space_operator');
		const all = await listWithdrawals(db);
		const found = all.find((w) => w.withdrawal === number);
		if (!found) throw new StoreError('not_withdrawn');
		const others = all.filter((w) => w !== found && !w.lifted && w.ref.type === found.ref.type && w.ref.id === found.ref.id);
		const lines = [
			...describeWithdrawal(found),
			'Readers get it back at once.',
			...(others.length > 0 ? ['These still hold for the same record:', ...others.flatMap(describeWithdrawal)] : [])
		];
		const { ref, field, part } = found;
		return decideRecord({ ref, field, part }, { lines, data: { withdrawal: found, others }, refused: found.lifted ? 'not_withdrawn' : null }, async (reason) => {
			await liftWithdrawal(db, number, reason);
			return {};
		});
	});

const removable = (r: Holding) => r.needed === null && (r.stored > 0 || r.staged > 0 || r.state === 'staging');

function describeHolding(r: Holding): string[] {
	const why = r.needed === 'shown' ? 'needed: it is shown' : r.needed === 'to_return_to' ? 'needed: the one to go back to' : null;
	return [
		...describeRelease(r),
		`  rows: ${r.stored}${r.staged > 0 ? `, and ${r.staged} of a load that is not complete` : ''}`,
		`  ${why ?? (removable(r) ? 'NOT NEEDED: remove can take its data away' : 'nothing to remove')}`
	];
}

const unused = (): Promise<Result> =>
	withStore((store) =>
		store.read(async (db) => {
			const releases = await listHoldings(db);
			const not = releases.filter(removable).map((r) => r.release);
			return {
				data: { releases, unused: not },
				lines: [
					...releases.flatMap(describeHolding),
					not.length > 0
						? `Not needed any more: ${not.join(', ')}. This is only a list: each one is removed by itself, with remove and its key.`
						: 'Everything is needed.'
				]
			};
		})
	);

const remove = (number: string) =>
	decide(number, {
		role: 'space_operator',
		look: async (db) => {
			const held = (await listHoldings(db)).find((r) => r.release === number)!;
			const { staged, stored, needed } = held;
			const refused = needed === 'shown' ? 'release_is_active' : needed ? 'release_is_to_return_to' : removable(held) ? null : 'nothing_to_remove';
			return {
				lines: [
					`Removing takes away ${stored + staged} rows for good. The line of the release and its log stay.`,
					...(held.state === 'withdrawn' ? ['It stays withdrawn, and can never be loaded again.'] : []),
					...(held.state === 'ready' ? ['To have it again, its package must be loaded and approved again.'] : []),
					...(held.state === 'staging' ? ['If its load is still running, it is stopped by this. Nothing shows whether it is.'] : [])
				],
				data: { staged, stored },
				refused
			};
		},
		act: (db, { attempt }) => removeRelease(db, number, attempt)
	});

async function run(): Promise<Result> {
	const [command, subject, ...rest] = positionals as string[];
	if (rest.length > 0) throw new WrongUse();
	if (command === 'list' && subject === undefined) return allow(), list();
	if (command === 'unused' && subject === undefined) return allow(), unused();
	if (command === 'withdrawn' && subject === undefined) return allow(), withdrawn();
	if (!subject) throw new WrongUse();
	if (command === 'check') {
		allow(...PACKAGE);
		const { report } = await check(subject);
		return { lines: describeReport(report), data: report, code: CODES[report.status] };
	}
	if (command === 'load') return allow(...PACKAGE), load(subject);
	if (command === 'withdraw-record') return allow('text', 'part', 'reason', 'key'), withdrawOne(subject);
	if (!isNumber(subject)) throw new WrongUse();
	switch (command) {
		case 'compare':
			return allow('with', 'package', ...PACKAGE, 'ids'), compareRelease(subject);
		case 'approve':
			return allow('key'), approve(subject);
		case 'publish':
		case 'rollback':
			return allow('channel', 'generation', 'key', 'ids'), show(subject, command === 'rollback');
		case 'remove':
			return allow('key'), remove(subject);
		case 'restore-record':
			return allow('reason', 'key'), restoreOne(subject);
		case 'withdraw':
			return allow('reason', 'key'), withdraw(subject);
	}
	throw new WrongUse();
}

try {
	const { lines, data, code = 0 } = await run();
	console.log(options.json ? JSON.stringify(data, null, 2) : lines.join('\n'));
	process.exitCode = code;
} catch (error) {
	if (error instanceof WrongUse) {
		console.error(USAGE);
		process.exitCode = 64;
	} else {
		// A message of the driver may have the address in it, and another one a value of the package.
		const { code: reason, name } = error as { code?: unknown; name?: unknown };
		const code =
			error instanceof StoreError
				? error.code
				: ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM'].includes(String(reason))
					? 'package_not_readable'
					: `unexpected_error (${String(name)})`;
		console.error(`Refused: ${code}. ${EXPLAINED[code] ?? ''}`.trim());
		process.exitCode = 1;
	}
}
