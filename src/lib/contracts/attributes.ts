import type { ViewId } from './views.ts';

/**
 * Which view is responsible for which attribute of the game data (`main`), and which ones show it too (`also`),
 * as in the approved screen specification. `I01.01+02` are the attributes 01 and 02 of the area I01.
 * This is a duty, not a promise: whether a release has an attribute, and whether it may be shown, is not said here.
 */
const DUTIES: Record<ViewId, { main: string; also: string }> = {
	G01: { main: '', also: 'I01.01+02 I02.01+03+04+05 I03.01+03 I04.01+02+03+04 I06.01+02+03+05 I14.01+02+05 I27.01+02+03+04 I29.01+02+03' },
	G02: { main: '', also: 'I01.01+02+03+04 I02.01+02 I03.03 I04.01+02+03+04' },
	G03: { main: 'I01.01+02+03+04 I02.01+02+03+04+05 I03.01+02+03 I04.01+02+03+04', also: 'I05.01+02+03+04 I09.03 I13.01 I30.04+05' },
	G04: { main: 'I06.01+02+03+04+05', also: '' },
	G05: { main: 'I13.01+02+03+04+05+06 I14.01+02+03+04+05', also: 'I01.03 I05.02 I30.02+05' },
	G06: { main: '', also: 'I08.01+02+03+04+05 I09.01+02 I10.01+02+03+04+05' },
	G07: { main: 'I10.01+02+03+04+05 I17.01+02+03+04+05', also: 'I09.01+02' },
	G08: { main: 'I15.01+02+03+04 I21.01+02+03+04', also: '' },
	G09: { main: 'I16.01+02+03+04 I26.01+02+03+04', also: '' },
	G10: { main: 'I18.01+02+03+04 I19.01+02+03+04 I25.01+02+03+04', also: 'I31.01+02+03+04' },
	G11: { main: 'I20.01+02+03+04 I22.01+02+03+04', also: 'I17.01+02+03+04+05 I30.01+05' },
	G12: { main: 'I23.01+02+03 I24.01+02+03+04', also: '' },
	G13: { main: 'I27.01+02+03+04 I28.01+02+03 I29.01+02+03', also: '' },
	G14: { main: 'I05.01+02+03+04 I30.01+02+03+04+05', also: 'I13.01+02+05 I20.01+02+03+04' },
	G15: { main: 'I31.01+02+03+04', also: 'I19.01+02+03' },
	I01V: { main: '', also: 'I07.01+02+03+04+05 I09.01 I11.01+02 I12.01' },
	I02V: { main: 'I07.01+02+03+04+05 I08.01+02+03+04+05 I09.01+02+03 I12.01+02+03+04', also: 'I02.03+04 I03.01+02+03 I06.04 I10.01+02+03+04+05 I11.01+02+03 I13.03+04+06 I14.04+05 I17.01+02+03+04+05 I18.01+02+03+04 I19.01+02+03+04 I21.01+02+03+04 I22.01+02+03+04 I23.01+02+03 I25.01+02+03+04 I26.01+02+03+04' },
	I03V: { main: 'I11.01+02+03', also: 'I07.01+02+03+04+05' },
	I04V: { main: '', also: 'I12.01+02+03+04 I15.01+02+03+04 I21.01+02+03+04 I22.01+02+03+04 I23.01+02+03' },
	A01: { main: '', also: 'I12.01 I15.01+02+03+04 I20.01+02+03+04 I21.01+02+03+04 I22.01+02+03+04 I23.01+02+03' },
	C01: { main: '', also: '' },
	C02: { main: '', also: 'I18.01+02+03 I24.01+02+03+04 I25.01+02+03' },
	C03: { main: '', also: 'I31.01+02+03+04' }
};

/** Attributes that the data has got since. The specification names no view for them yet. */
export const WITHOUT_VIEW: readonly string[] = ['I21.05'];

const read = (list: string) =>
	list.split(' ').filter(Boolean).flatMap((part) => {
		const [area, numbers] = part.split('.') as [string, string];
		return numbers.split('+').map((n) => `${area}.${n}`);
	});

export const ATTRIBUTES_OF = Object.fromEntries(
	Object.entries(DUTIES).map(([view, { main, also }]) => [view, { main: read(main), also: read(also) }])
) as Record<ViewId, { main: string[]; also: string[] }>;
