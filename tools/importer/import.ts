import { createHash } from 'node:crypto';
import { GAME_VERSION, PROJECTION_VERSION, type WebProjection } from '../../src/lib/contracts/web.ts';
import { assertPublic } from './guard.ts';
import { readPackage, type Limits, type Manifest } from './package.ts';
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
	withheldRecords: Record<string, number>;
	withheldTexts: Record<string, number>;
	/** Localization keys whose English text is marked: hidden in every language. */
	unfinishedKeys: number;
	internalKeys: number;
};

function fingerprint(manifest: Manifest): string {
	const identity = [
		'crosslanders-space/projection',
		PROJECTION_VERSION,
		manifest.releaseKey,
		manifest.sha256,
		// Rights policy and asset manifest: neither exists yet.
		null,
		null
	];
	return createHash('sha256').update(JSON.stringify(identity)).digest('hex');
}

/** Verifies and projects one package. Records are returned only when it is accepted. */
export async function importPackage(
	root: string,
	options: { expectedManifestSha256?: string; limits?: Limits } = {}
): Promise<{ report: ImportReport; projection: WebProjection | null }> {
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
		withheldRecords: {},
		withheldTexts: {},
		unfinishedKeys: 0,
		internalKeys: 0
	};
	try {
		const pack = await readPackage(root, problems, options);
		if (pack) {
			report.manifest = pack.manifest;
			report.sourceRecords = pack.counts;
		}
		if (pack && !problems.held) {
			const result = project(pack.source, pack.texts, problems);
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
			report.withheldRecords = result.withheldRecords;
			report.withheldTexts = result.withheldTexts;
			report.unfinishedKeys = result.unfinishedKeys;
			report.internalKeys = result.internalKeys;
			if (!problems.held) {
				report.status = 'accepted';
				report.fingerprint = fingerprint(pack.manifest);
				report.issues = problems.list();
				return { report, projection };
			}
		}
		report.status = 'held';
		report.issues = problems.list();
	} catch (error) {
		if (!(error instanceof Rejected)) throw error;
		report.issues = [error.issue, ...problems.list()];
	}
	return { report, projection: null };
}
