import { createHash } from 'node:crypto';
import { GAME_VERSION, PROJECTION_VERSION, type WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from './guard.ts';
import { applyDelta, type Applied, type DeltaReport } from './delta.ts';
import type { GameTexts } from '../../src/lib/server/editorial/facts.ts';
import { gameTextsOf } from './game-texts.ts';
import { decodePackage, readPackage, type Manifest, type ReadOptions } from './package.ts';
import { Problems, Rejected, type Issue } from './problems.ts';
import { project } from './project.ts';

export type ImportReport = {
	status: 'accepted' | 'held' | 'rejected';
	/** The importer has no authority to publish, so this is never true. */
	releaseEligible: false;
	issues: (Issue & { count?: number })[];
	manifest: Manifest | null;
	/** Same input and same projection rules give the same value. */
	fingerprint: string | null;
	sourceRecords: Record<string, number>;
	projectedRecords: Record<string, number>;
	projectedTexts: Record<string, number>;
	/** Hints with gaps: whether each language can fill them is decided when they are shown. */
	projectedTemplates: number;
	projectedLabels: number;
	/** Quests with a dialogue, and the texts of these in all languages. */
	projectedDialogues: number;
	projectedDialogueTexts: number;
	withheldRecords: Record<string, number>;
	withheldTexts: Record<string, number>;
	/** Localization keys whose English text is marked: hidden in every language. */
	unfinishedKeys: number;
	internalKeys: number;
	/** Only for a list of changes: what it was applied to, and how that was checked. */
	delta?: DeltaReport;
};

/** Of a full package, or of the last delta together with all that it was applied to. */
export function fingerprintOf(chain: Pick<Manifest, 'sha256' | 'releaseKey'>[], version = PROJECTION_VERSION): string {
	const base = chain.slice(0, -1);
	const manifest = chain.at(-1)!;
	const identity = [
		'crosslanders-space/projection',
		version,
		manifest.releaseKey,
		manifest.sha256,
		// Rights policy and asset manifest: neither exists yet.
		null,
		null,
		...(base.length > 0 ? [fingerprintOf(base, version)] : [])
	];
	return createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}

/**
 * Verifies and projects one package. Records are returned only when it is accepted. `texts` is only for the tools of
 * the editors, and no part of a release. A list of changes needs `onto`,
 * and `control` to be accepted.
 */
export async function importPackage(
	root: string,
	options: ReadOptions & { onto?: string[]; control?: string } = {}
): Promise<{ report: ImportReport; projection: WebProjection | null; texts: GameTexts | null }> {
	const problems = new Problems();
	const report: ImportReport = {
		status: 'rejected',
		releaseEligible: false,
		issues: [],
		manifest: null,
		fingerprint: null,
		sourceRecords: {},
		projectedRecords: {},
		projectedTexts: {},
		projectedTemplates: 0,
		projectedLabels: 0,
		projectedDialogues: 0,
		projectedDialogueTexts: 0,
		withheldRecords: {},
		withheldTexts: {},
		unfinishedKeys: 0,
		internalKeys: 0
	};
	const { onto } = options;
	let applied: Applied | null = null;
	try {
		if (onto) {
			report.delta = { base: [], steps: [], control: null };
			applied = await applyDelta(root, { ...options, onto }, problems, report.delta);
		}
		const pack = onto ? applied && decodePackage(applied.files, problems, options.limits) : await readPackage(root, problems, options);
		if (pack) {
			report.manifest = pack.manifest;
			report.sourceRecords = pack.counts;
		}
		if (pack && !problems.held) {
			const result = project(pack.source, pack.texts, problems, pack.dialogueTexts);
			const { gameVersion: stated } = pack.manifest;
			const gameVersion = stated !== null && GAME_VERSION.test(stated) ? stated : null;
			if (gameVersion === null) problems.warn('game_version_not_shown', 'manifest.game_version');
			const projection: WebProjection = { release: { gameVersion }, ...result.projection };
			assertPublic(projection);
			for (const { type } of [...projection.entities, ...projection.shops])
				report.projectedRecords[type] = (report.projectedRecords[type] ?? 0) + 1;
			for (const { locale } of projection.texts)
				report.projectedTexts[locale] = (report.projectedTexts[locale] ?? 0) + 1;
			report.projectedTemplates = projection.templates.length;
			report.projectedLabels = new Set(projection.labels.map((l) => l.label)).size;
			report.projectedDialogues = projection.dialogues.length;
			report.projectedDialogueTexts = projection.dialogueTexts.reduce((n, r) => n + r.texts.filter((t) => t !== null).length, 0);
			report.withheldRecords = result.withheldRecords;
			report.withheldTexts = result.withheldTexts;
			report.unfinishedKeys = result.unfinishedKeys;
			report.internalKeys = result.internalKeys;
			if (report.delta && !report.delta.control) problems.hold('delta_without_control', 'package');
			if (!problems.held) {
				report.status = 'accepted';
				report.fingerprint = fingerprintOf([...(report.delta?.base ?? []), pack.manifest]);
				report.issues = problems.list();
				return { report, projection, texts: gameTextsOf(pack.texts) };
			}
		}
		report.status = 'held';
		report.issues = problems.list();
	} catch (error) {
		if (!(error instanceof Rejected)) throw error;
		const first = error.missing !== null && applied?.removed.has(error.missing) ? [new Rejected('delta_removes_what_is_referred_to', error.issue.where).issue] : [];
		report.issues = [...first, error.issue, ...problems.list()];
	}
	return { report, projection: null, texts: null };
}
