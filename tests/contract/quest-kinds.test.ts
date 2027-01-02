import { describe, expect, it } from 'vitest';
import { QUEST_KINDS, type WebQuest } from '../../src/lib/contracts/web.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { fixture, withPackage, type Fixture } from '../fixtures/package.ts';

async function load(change: (f: Fixture) => void) {
	const f = fixture();
	change(f);
	const { report, projection } = await withPackage(f, (root) => importPackage(root));
	expect(report.status, JSON.stringify(report.issues)).toBe('accepted');
	const quests = projection!.entities.filter((e): e is WebQuest => e.type === 'quest');
	return { codes: report.issues.map((i) => i.code), report, projection: projection!, kinds: quests.map((q) => q.questKind) };
}
const name = (f: Fixture, ...kinds: (string | null)[]) =>
	kinds.forEach((k, i) => (f.datasets.quests![i]!.kind_name = k));
const term = (f: Fixture, locale: string, word: string, text: string) => {
	const key = `UI_QuestType_${word}`;
	f.datasets[`localization/${locale}`]!.push({ dataset: 'glossary', id: key, field: 'text', key, text });
};

describe('the kind of a quest', () => {
	it('is read, with the words of the game for it', async () => {
		const { kinds, codes, projection } = await load((f) => {
			name(f, 'Errand', 'SideQuest');
			term(f, 'en', 'Errand', '<Image.Invented /> Invented errand');
			term(f, 'ja', 'Errand', '架空の用事');
		});
		expect(kinds).toEqual(['errand', 'side_quest']);
		expect(codes).not.toContain('unknown_field');
		expect(projection.kinds).toEqual(
			expect.arrayContaining([
				{ questKind: 'errand', locale: 'en', text: 'Invented errand' },
				{ questKind: 'errand', locale: 'ja', text: '架空の用事' }
			])
		);
		expect(projection.kinds).toHaveLength(2);
	});

	it('is not given in an older package', async () => {
		const { kinds, codes, projection } = await load((f) => term(f, 'en', 'Errand', 'Invented errand'));
		expect(kinds).toEqual(['not_given', 'not_given']);
		expect(codes).not.toContain('unknown_quest_kind');
		expect(projection.kinds).toEqual([]);
	});

	it('is unknown, and does not stop the import, when the word is new or missing', async () => {
		const { kinds, report, projection } = await load((f) => {
			name(f, 'int_NewKind', null);
			term(f, 'en', 'int_NewKind', 'Invented new kind');
		});
		expect(kinds).toEqual(['unknown', 'unknown']);
		expect(report.issues.find((i) => i.code === 'unknown_quest_kind')).toMatchObject({ level: 'warning', count: 1 });
		// Neither the word nor its text goes anywhere.
		expect(JSON.stringify([report, projection])).not.toMatch(/NewKind|Invented new kind/);
	});

	it('does not take a word of every object for a kind', async () => {
		expect((await load((f) => name(f, 'constructor', 'toString'))).kinds).toEqual(['unknown', 'unknown']);
	});

	it('has no text of a kind that no quest here has', async () => {
		const { projection } = await load((f) => {
			name(f, 'Errand', 'Errand');
			term(f, 'en', 'Campaign', 'Invented campaign');
		});
		expect(projection.kinds).toEqual([]);
	});

	it('has no text when the English original is unfinished', async () => {
		const { projection, report } = await load((f) => {
			name(f, 'Errand', 'Errand');
			term(f, 'en', 'Errand', '[TEMP] Invented');
			term(f, 'ja', 'Errand', '架空の用事');
		});
		expect(projection.kinds).toEqual([]);
		expect(report.withheldTexts.key_unfinished_in_english).toBe(1);
	});

	it('uses only words of the contract', () => {
		expect(new Set(QUEST_KINDS).size).toBe(6);
	});
});
