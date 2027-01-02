import { type MeshStandardMaterial } from 'three';
import { type Seasonal, seasonOfPage, type SeasonTable } from '../lib/season.ts';
import type { Own } from './own.ts';

/** The colours that leaves, grass and the like have in the season of the page, by their names. */
export async function seasonColours(path: string): Promise<Map<string, [number, number, number]>> {
	const answer = await fetch(path);
	if (!answer.ok) throw new Error(String(answer.status));
	const { colours } = (await answer.json()) as SeasonTable;
	const season = seasonOfPage();
	return new Map(Object.entries(colours).map(([name, year]) => [name, [...year[season]]]));
}
/** Puts them on a material, and into what its own program is made from. A name that is not there leaves it as the file has it. */
export function inItsSeason(material: MeshStandardMaterial, { colour, weights, ...lists }: Seasonal, all: Awaited<ReturnType<typeof seasonColours>>, own: Own | undefined): Own | undefined {
	const one = colour && all.get(colour);
	if (one) material.color.setRGB(...one);
	const rows = Object.fromEntries(Object.entries(lists).flatMap(([name, names]) => {
		const found = (names as string[]).flatMap((n) => { const c = all.get(n); return c ? [c] : []; });
		return found.length === (names as string[]).length ? [[name, found]] : [];
	}));
	if (weights !== undefined) return rows.colours?.length === 3 ? { kind: 'meadow', uv: [0], plain: ['weights'], pictures: { weights }, values: { colours: rows.colours } } : own;
	return own && { ...own, values: { ...own.values, ...Object.fromEntries(Object.entries(rows).filter(([name, r]) => (own.values[name] as number[][] | undefined)?.length === r.length)) } };
}
