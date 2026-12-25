import type { Locale } from './contracts/locales.ts';
import type { EntityRef, TextField, TextRow } from './contracts/web.ts';
import type { Messages } from './messages.ts';
import type { PageText } from './server/read-model/read.ts';

export type PageContext = {
	locale: Locale;
	m: Messages;
	textOf: (ref: EntityRef, field: TextField, part?: TextRow['part']) => PageText | null;
	nameOf: (ref: EntityRef) => string | null;
};

export function pageContext(locale: Locale, m: Messages, texts: PageText[]): PageContext {
	const textOf: PageContext['textOf'] = (ref, field, part = null) =>
		texts.find(
			(t) =>
				t.ref.type === ref.type &&
				t.ref.id === ref.id &&
				t.field === field &&
				t.part?.kind === part?.kind &&
				t.part?.position === part?.position
		) ?? null;
	return { locale, m, textOf, nameOf: (ref) => textOf(ref, 'name')?.text ?? null };
}
