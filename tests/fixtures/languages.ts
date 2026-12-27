import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { EntityRef, TextField, TextRow, WebProjection } from '../../src/lib/contracts/web.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';

const said = (type: EntityRef['type'], id: string, field: TextField, texts: Partial<Record<Locale, string>>, part: TextRow['part'] = null) =>
	Object.entries(texts).map(([locale, text]) => ({ ref: { type, id }, part, field, locale: locale as Locale, text }));
const [goal, message] = [{ kind: 'objective', position: 0 }, { kind: 'message', position: 0 }] as const;

/** The sample with texts that are there in some languages only. What is not named here has no text at all. */
export const patchy: WebProjection = {
	...sample,
	texts: [
		// Each field for itself: the name is there in English, the description only in French and Turkish.
		...said('item', '2', 'name', { en: 'Patchy Lantern', de: 'Flickenlaterne' }),
		...said('item', '2', 'description', { tr: 'Uydurma bir fener.', fr: 'Une lanterne inventée.' }),
		// Not in English.
		...said('character', '3', 'name', { 'zh-Hans': '虚构邻居', ko: '지어낸 이웃', de: 'Erfundener Nachbar' }),
		...said('quest', '4', 'name', { ja: '架空の用事', it: 'Commissione inventata' }),
		...said('quest', '4', 'hint', { it: 'Raccogli le canne.' }, goal),
		...said('tutorial', '18', 'message_default', { pl: 'Możesz szybować.' }, message)
	],
	templates: sample.templates.filter((t) => t.ref.type === 'quest' && t.part?.position === 0)
};
