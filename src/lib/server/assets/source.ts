import { NO_ASSETS, readPlace, type AssetIndex, type Media } from '../../contracts/assets.ts';

/** Where the files are: a folder in tests, object storage on a server. The test site gives its files out itself. */
export interface AssetSource {
	/** Invented ones. The pages say so. */
	readonly sample: boolean;
	/** Only what is named, or all of it: the index is long, and most pages need little of it. */
	index<Part extends keyof AssetIndex = keyof AssetIndex>(...parts: Part[]): Promise<Pick<AssetIndex, Part>>;
	/** null: there is none. `from` and `to` with the last byte, as in the header. */
	file(asked: { file: string; media: Media }, range?: { from: number; to: number }): Promise<{ body: BodyInit; size: number } | null>;
}
export const noAssets: AssetSource = { sample: false, index: async () => NO_ASSETS, file: async () => null };

/** One range, which is all that players of sound ask for. null: the whole file. `none`: no such part. */
export function readRange(header: string | null, size: number): { from: number; to: number } | null | 'none' {
	const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
	if (first === undefined || (first === '' && last === '')) return null;
	const from = first === '' ? Math.max(0, size - Number(last)) : Number(first);
	const to = first === '' || last === '' ? size - 1 : Math.min(Number(last), size - 1);
	return from > to || from >= size ? 'none' : { from, to };
}

export const ASSET_HEADERS = {
	// Its name is its content.
	'cache-control': 'public, max-age=31536000, immutable',
	'x-content-type-options': 'nosniff',
	// No other site puts it into its pages.
	'cross-origin-resource-policy': 'same-origin',
	'x-robots-tag': 'noindex, nofollow',
	'content-security-policy': "default-src 'none'",
	'accept-ranges': 'bytes'
};

export async function giveFile(source: AssetSource, { folder, name }: { folder: string; name: string }, request: Request): Promise<Response> {
	const missing = () => new Response(null, { status: 404, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
	const asked = readPlace(folder, name);
	const site = request.headers.get('sec-fetch-site');
	// Opened on its own, or by another site.
	if (!asked || (site !== null && site !== 'same-origin') || request.headers.get('sec-fetch-dest') === 'document') return missing();
	const whole = await source.file(asked);
	if (!whole) return missing();
	const headers = { ...ASSET_HEADERS, 'content-type': asked.media };
	const range = readRange(request.headers.get('range'), whole.size);
	if (range === 'none') return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${whole.size}` } });
	const part = range && (await source.file(asked, range));
	if (!range || !part) return new Response(whole.body, { headers: { ...headers, 'content-length': String(whole.size) } });
	return new Response(part.body, {
		status: 206,
		headers: { ...headers, 'content-length': String(range.to - range.from + 1), 'content-range': `bytes ${range.from}-${range.to}/${whole.size}` }
	});
}
