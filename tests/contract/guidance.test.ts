import { describe, expect, it } from 'vitest';
import type { EntityType } from '../../src/lib/contracts/web.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import { assertPublic } from '../../tools/importer/guard.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { BUTTON_MARKER, hasClientMarkup, plainText } from '../../tools/importer/markup.ts';
import { textProblem } from '../../tools/importer/project.ts';
import { VERIFIED_SCHEMA } from '../../tools/importer/source.ts';
import { withGuidance } from '../fixtures/guidance.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';
import { claim, withSystems } from '../fixtures/systems.ts';

/** The base of the fixtures has two languages and the fields of an older export. */
const EXPECTED = ['missing_locale', 'field_in_no_record', 'dataset_not_in_this_schema'];

async function load(change: (f: Fixture) => void = () => {}, prepare = withGuidance) {
	const f = fixture();
	prepare(f);
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	return {
		report,
		projection,
		codes: report.issues.map((i) => i.code).filter((c) => !EXPECTED.includes(c)),
		entity: (type: EntityType, id: string) => projection?.entities.find((e) => e.type === type && e.id === id),
		words: (type: EntityType, locale = 'en') =>
			projection!.texts.filter((t) => t.ref.type === type && t.locale === locale).map((t) => [t.ref.id, t.part?.position ?? null, t.field, t.text])
	};
}
/** A record that a test changes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const at = (f: Fixture, dataset: string, index = 0): any => f.datasets[dataset]![index];
const same = 'manifest_not_compared_with_an_approved_hash';

describe('landmarks, tournaments, tutorials and announcements', () => {
	it('are read, and nothing internal is left', async () => {
		const { report, projection, codes } = await load();
		expect(report.status).toBe('accepted');
		expect(codes).toEqual([same]);
		// Only a schema that no real export was checked with is reported.
		expect((await load((f) => (f.manifest.schema_version = VERIFIED_SCHEMA + 1))).codes).toContain('schema_newer_than_verified');
		expect(JSON.stringify(projection)).not.toMatch(/\bint_|Int[A-Z]|\/Game\//);
		expect(report.projectedRecords).toMatchObject({ landmark: 1, tournament: 2, tutorial: 1, announcement: 1 });
	});

	it('keep that a landmark is only known by its name', async () => {
		const { entity, words } = await load();
		expect(entity('landmark', '81')).toEqual({
			type: 'landmark',
			id: '81',
			nameState: 'confirmed_source',
			location: 'not_read',
			discovery: 'not_read',
			facilities: 'not_read'
		});
		expect(words('landmark')).toEqual([['81', null, 'name', 'Old Mill']]);
	});

	it('keep entry and rewards as candidates, raw quantities, and what tells one title from another', async () => {
		const { entity } = await load();
		expect(entity('tournament', '82')).toEqual({
			type: 'tournament',
			id: '82',
			nameState: 'confirmed_source',
			described: true,
			entry: {
				state: 'candidate',
				value: { kind: 'condition', tags: [{ role: 'all', state: 'resolved', label: expect.any(Number) }], matches: null, quantity: { state: 'not_given' } },
				reasons: ['condition_on_submitted_item_inferred', 'other_requirements_not_read']
			},
			rewards: {
				state: 'candidate',
				value: [
					{
						placeKind: 'rank',
						number: 1,
						rewards: [
							{ kind: 'target', target: { state: 'resolved', ref: { type: 'item', id: '11' } }, conditional: false, tags: [], quantity: { state: 'given', value: 300 } }
						]
					},
					{ placeKind: 'top_percent', number: 10, rewards: null }
				],
				reasons: ['place_meaning_inferred']
			},
			sameTitle: [{ target: { state: 'resolved', ref: { type: 'tournament', id: '83' } }, differsIn: ['rewards'] }],
			schedule: 'not_read',
			limits: 'not_read',
			playerRequirements: 'not_read'
		});
	});

	it('keep the texts of a tutorial by step and input, with no hint', async () => {
		const { entity, words } = await load();
		expect(entity('tutorial', '84')).toMatchObject({
			texts: {
				state: 'candidate',
				value: [
					{ step: 0, messages: [{ position: 0, inputs: ['default'] }] },
					{ step: 2, messages: [{ position: 1, inputs: ['gamepad', 'keyboard'] }] }
				]
			},
			hint: { state: 'unknown', value: null },
			conditions: { state: 'candidate', value: 'given_not_understood', reasons: ['condition_types_not_understood'] },
			playerGroup: 'not_given'
		});
		expect(words('tutorial')).toEqual([
			['84', 0, 'message_default', 'You can glide.'],
			['84', 1, 'message_gamepad', 'Hold [button] to glide.'],
			['84', 1, 'message_keyboard', 'Press [button] to glide.']
		]);
		expect(words('tutorial', 'ja')[1]![3]).toBe('[ボタン]長押しで滑空。');
	});

	it('keep an announcement as a text of the client, with its gaps', async () => {
		const { entity, words, projection } = await load();
		expect(entity('announcement', '85')).toMatchObject({
			text: { state: 'confirmed_source', value: { title: true, description: true, button: false } },
			origin: 'client_definition',
			region: 'not_given',
			period: 'not_given',
			currentlyShown: 'not_given'
		});
		expect(words('announcement')).toEqual([['85', null, 'title', 'Mill News']]);
		expect(projection!.templates.filter((t) => t.ref.type === 'announcement' && t.locale === 'en')).toEqual([
			{ ref: { type: 'announcement', id: '85' }, part: null, field: 'description', locale: 'en', segments: ['It closes at ', null, '.'] }
		]);
	});

	it('show the gap in a name, without what the files call it', async () => {
		const { projection, report } = await load((f) => {
			for (const t of f.datasets['localization/en']!) if (t.dataset === 'landmarks') t.text = 'Mill of {IntOwner}';
		});
		const own = [...projection!.texts, ...projection!.templates].filter((t) => t.ref.type === 'landmark' && t.locale === 'en');
		expect(own.map((t) => 'text' in t && t.text)).toEqual(['Mill of [filled in by the game]']);
		expect(report.withheldTexts).not.toHaveProperty('unfilled_placeholder');
		expect(JSON.stringify(projection)).not.toContain('IntOwner');
	});
});

/** What exports say about them since schema 65. */
function withOrigins(f: Fixture): void {
	withGuidance(f);
	at(f, 'tutorials').features = claim('candidate', { named_kinds: ['input_action', 'ui_element'] }, ['feature_link_not_given']);
	Object.assign(at(f, 'announcements'), {
		regions: claim('not_observed', { values: null }, ['region_not_in_config']),
		period: claim('not_observed', { start: null, end: null }, ['period_not_in_config']),
		source: claim('confirmed_source', { source_kind: 'client_definition' }, ['other_notice_not_in_config'])
	});
}
const numbered = (f: Fixture) => {
	at(f, 'announcements').period = claim('unknown', { start: null, end: null }, ['raw_number_not_read']);
	at(f, 'announcements').states.period = 'not_read';
};

describe('region, period and origin of an announcement, and what a tutorial explains', () => {
	it('are read, and no kind of a named thing is taken over', async () => {
		const { report, projection, codes, entity } = await load(undefined, withOrigins);
		expect(report.status).toBe('accepted');
		expect(codes).toEqual([same]);
		expect(entity('announcement', '85')).toMatchObject({ origin: 'client_definition', region: 'not_given', period: 'not_given' });
		expect(entity('tutorial', '84')).toMatchObject({ feature: 'not_given' });
		expect(JSON.stringify(projection)).not.toMatch(/input_action|ui_element/);
		expect(() => assertPublic(projection!)).not.toThrow();
	});
	it('keep a number that nobody has interpreted as that, and not as a period', async () => {
		const { report, codes, entity } = await load(numbered, withOrigins);
		expect(report.status).toBe('accepted');
		expect(codes).toEqual([same]);
		expect(entity('announcement', '85')).toMatchObject({ region: 'not_given', period: 'not_read' });
	});
	it('are no statement when an export does not have them', async () => {
		const { entity } = await load();
		expect(entity('tutorial', '84')).not.toHaveProperty('feature');
		expect(entity('announcement', '85')).toMatchObject({ region: 'not_given', period: 'not_given' });
	});
	it.each<[string, string, string, (f: Fixture) => void]>([
		['a period', 'held', 'unknown_value', (f) => (at(f, 'announcements').period = claim('confirmed_source', { start: 5, end: 6 }))],
		['a region', 'held', 'unknown_value', (f) => (at(f, 'announcements').regions = claim('confirmed_source', { values: ['int_region'] }))],
		['another origin', 'held', 'unknown_value', (f) => (at(f, 'announcements').source.source_kind = 'int_new')],
		['a new kind of a named thing', 'held', 'unknown_value', (f) => at(f, 'tutorials').features.named_kinds.push('int_new')],
		['a confirmed link to a function', 'held', 'candidate_stated_as_confirmed', (f) => (at(f, 'tutorials').features.state = 'confirmed_source')],
		['two states that disagree', 'rejected', 'value_contradicts_its_state', (f) => (at(f, 'announcements').states.period = 'not_read')]
	])('%s: the package is %s', async (_, status, code, change) => {
		const { report, projection } = await load(change, withOrigins);
		expect(report.status).toBe(status);
		expect(projection).toBeNull();
		expect(report.issues.map((i) => i.code)).toContain(code);
	});
});

describe('a package', () => {
	it('of an older schema is complete without them', async () => {
		const { report, projection } = await load((f) => (f.manifest.schema_version = 57), withSystems);
		expect(report.status).toBe('accepted');
		expect(JSON.stringify(projection)).not.toMatch(/"(landmark|tournament|tutorial|announcement)"/);
	});
	it('of an older schema may have them already', async () => {
		const { report, codes } = await load((f) => (f.manifest.schema_version = 57));
		expect(report.status).toBe('accepted');
		expect(codes).toEqual([same]);
	});
	it.each(['landmarks', 'tournaments', 'tutorials', 'announcements'])('of schema 58 is not complete without %s', async (dataset) => {
		const { report } = await load((f) => delete f.datasets[dataset]);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code: 'missing_dataset', where: dataset });
	});

	it.each<[string, (f: Fixture) => void]>([
		['a state of a landmark', (f) => (at(f, 'landmarks').states.location = 'int_new')],
		['a kind of place', (f) => (at(f, 'tournaments').rewards.places[0].place_kind = 'int_new')],
		['a difference', (f) => (at(f, 'tournaments').same_title[0].differs_in = ['int_new'])],
		['a schedule', (f) => (at(f, 'tournaments').states.schedule = 'int_new')],
		['a state of the conditions', (f) => (at(f, 'tutorials').display_conditions.conditions_state = 'int_new')],
		['a hint', (f) => (at(f, 'tutorials').hint.steps = [])],
		['a player group', (f) => (at(f, 'tutorials').states.player_group = 'int_new')],
		['a period', (f) => (at(f, 'announcements').states.period = 'int_new')],
		['an origin', (f) => (at(f, 'announcements').states.origin = 'int_new')]
	])('with %s that nobody knows is held', async (_, change) => {
		const { report, projection } = await load(change);
		expect(report.status).toBe('held');
		expect(projection).toBeNull();
		expect(report.issues.filter((i) => i.level === 'held').map((i) => i.code)).toEqual(['unknown_value']);
		expect(JSON.stringify(report)).not.toContain('int_new');
	});

	it.each<[string, (f: Fixture) => void]>([
		['an entry', (f) => (at(f, 'tournaments').entry.state = 'confirmed_source')],
		['rewards', (f) => (at(f, 'tournaments').rewards.state = 'confirmed_observation')],
		['the use of a text', (f) => (at(f, 'tutorials').texts.state = 'confirmed_source')],
		['a condition', (f) => (at(f, 'tutorials').display_conditions.state = 'confirmed_source')]
	])('that calls %s confirmed is held', async (_, change) => {
		const { report } = await load(change);
		expect(report.status).toBe('held');
		expect(report.issues.map((i) => i.code)).toContain('candidate_stated_as_confirmed');
	});

	it('with a text for a message that the tutorial does not have is held', async () => {
		const { report } = await load((f) => {
			for (const t of f.datasets['localization/en']!) if (t.field === 'step_2_message_0_gamepad') t.field = 'step_1_message_0_gamepad';
		});
		expect(report.issues).toContainEqual(expect.objectContaining({ level: 'held', code: 'unknown_text_field' }));
	});

	it.each<[string, string, (f: Fixture) => void]>([
		['a place that contradicts its setting', 'place_contradicts_its_setting', (f) => (at(f, 'tournaments').rewards.places[0].raw_percent_flag = true)],
		['a tournament that names itself', 'record_names_itself', (f) => (at(f, 'tournaments').same_title[0].tournament_id = 82)],
		['a tournament of the same title that is missing', 'resolved_reference_is_missing', (f) => (at(f, 'tournaments').same_title[0].tournament_id = 999)],
		['a step named twice', 'step_named_twice', (f) => (at(f, 'tutorials').texts.steps[1].step = 0)],
		['one ID for two things', 'id_used_twice', (f) => (at(f, 'landmarks').id = 82)]
	])('with %s is rejected', async (_, code, change) => {
		const { report } = await load(change);
		expect(report.issues[0]).toMatchObject({ level: 'rejected', code });
	});
});

describe('the symbol of a button', () => {
	const path = '/Game/Invented/Int_Jump.Int_Jump';
	it.each(LOCALES)('leaves a marker without its path in %s', (locale) => {
		for (const icon of ['<inticon/>', '<inticon />', `<inticon action="${path}"/>`, `<IntIcon action="${path}" />`]) {
			const text = plainText(`A ${icon} B`, locale);
			expect(text).toBe(`A ${BUTTON_MARKER[locale]} B`);
			expect(textProblem(text)).toBeNull();
			expect(hasClientMarkup(text)).toBe(false);
		}
		expect(BUTTON_MARKER[locale]).toMatch(/^\[[^[\]{}<>]+\]$/);
	});
	it('is told from a picture and from a style, which leave nothing', () => {
		expect(plainText('Win <Y>5</> <Image.IntCoin /> now', 'en')).toBe('Win 5  now');
		// The name has to end there.
		expect(plainText('A <inticons/> B <int.icon.other /> C', 'en')).toBe('A  B  C');
	});
	it('is not shown when the element is damaged', () => {
		for (const text of [`Press <inticon action="${path}" to jump`, `See ${path}`]) {
			const clean = plainText(text, 'en');
			expect(textProblem(clean)).toBe('damaged_markup');
		}
		expect(textProblem('3 < 5')).toBeNull();
	});
	it('never brings a path into the projection, whatever the dataset', async () => {
		const { projection } = await load((f) => {
			for (const locale of ['en', 'ja'])
				for (const t of f.datasets[`localization/${locale}`]!) t.text += ` <inticon action="${path}"/>`;
		});
		const rows = [
			...projection!.texts.map((t) => t.text),
			...projection!.labels.map((t) => t.text),
			...projection!.templates.flatMap((t) => t.segments.filter((s) => typeof s === 'string'))
		];
		expect(rows.length).toBeGreaterThan(20);
		expect(rows.filter((text) => /\/Game|Int_Jump|inticon/i.test(text))).toEqual([]);
		expect(projection!.texts.every((t) => t.text.includes(BUTTON_MARKER[t.locale]))).toBe(true);
	});
	it('is refused by the guard if it comes through', async () => {
		for (const text of [`Go ${path}`, 'Press <inticon/>', 'A <Y>kite</>']) {
			const { projection } = await load();
			projection!.texts[0]!.text = text;
			expect(() => assertPublic(projection!), text).toThrow('invalid_text_row');
		}
	});
});
