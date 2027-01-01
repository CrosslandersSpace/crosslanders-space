import type { AssetIndex, ShownPicture } from '../contracts/assets.ts';
import type { EntityRef } from '../contracts/web.ts';

/** Thousands of pictures have the same few forms, so each says only its file and the number of its form. */
type Kind = Omit<ShownPicture, 'about' | 'use' | 'file'>;
export type PicturesFile = { kinds: Kind[]; /** The thing, and of each of its pictures the file and the place in `kinds`. */ rows: [key: string, ...(string | number)[]][] };

export function packed(pictures: AssetIndex['pictures']): PicturesFile {
	const kinds = new Map<string, number>();
	const kindOf = ({ media, width, height, variant, stage, rarity, season }: ShownPicture) => {
		const kind = JSON.stringify({ media, width, height, variant, stage, rarity, season } satisfies Record<keyof Kind, unknown>);
		if (!kinds.has(kind)) kinds.set(kind, kinds.size);
		return kinds.get(kind)!;
	};
	const rows = Object.entries(pictures).map(([key, lines]): PicturesFile['rows'][number] => [key, ...lines.flatMap((line) => [line.file, kindOf(line)])]);
	return { kinds: [...kinds.keys()].map((kind) => JSON.parse(kind) as Kind), rows };
}
export function unpacked({ kinds, rows }: PicturesFile): AssetIndex['pictures'] {
	return Object.fromEntries(
		rows.map(([key, ...of]) => {
			const about = { type: key.slice(0, key.indexOf('|')), id: key.slice(key.indexOf('|') + 1) } as EntityRef;
			return [key, Array.from({ length: of.length / 2 }, (_, i): ShownPicture => ({ about, use: 'picture', file: of[2 * i] as string, ...kinds[of[2 * i + 1] as number]! }))];
		})
	);
}
