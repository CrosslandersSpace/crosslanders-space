/**
 * Makes the materials of the front page from models: one pack of the models and a picture of each view.
 * node tools/waystation/make.ts --items <release of models> --stage <folder of *.glb>… --photos <folder of *.webp> --flames <release of flames> --out <folder>
 * A model in a later `--stage` takes the place of one with the same name.
 * With `--draft <degrees>…` it only makes small pictures of all views, the first one also from so high above, for building the scene.
 * The result is given to `npm run test-site` with `--assets`. It never goes into Git.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { openBrowser } from '../../tests/fixtures/browser.ts';
import { type AnyLine, type Flame, type ModelLine, placeOfFile, type WaystationLine } from '../../src/lib/contracts/assets.ts';
import { pack } from '../../src/lib/waystation/pack.ts';
import { FIELD, NEAR_STILLS, STILLS, type ViewName } from '../../src/lib/waystation/views.ts';
import { PLACES } from '../../src/lib/waystation/places.ts';
import { modelsOfViews } from '../../src/waystation/scene.ts';
import { ROOT } from '../test-site/build.ts';
import { lighter } from './lighter.ts';

const { values } = parseArgs({ options: { items: { type: 'string' }, stage: { type: 'string', multiple: true }, photos: { type: 'string' }, flames: { type: 'string' }, out: { type: 'string' }, draft: { type: 'string', multiple: true } } });
const { items, stage, photos, flames, out } = values;
if (!items || !stage?.length || !out) throw new Error('--items, --stage and --out are needed');

const near = modelsOfViews();

const lines = (await readFile(join(items, 'assets.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as AnyLine);
const models = new Map<string, Uint8Array>();
const missing: string[] = [];
for (const name of [...near.keys()].sort()) {
	const line = /^\d+$/.test(name) ? lines.find((l): l is ModelLine => l.use === 'model' && l.about.type === 'item' && l.about.id === name && !l.variant) : null;
	let file: Uint8Array | null = null;
	for (const path of line ? [join(items, 'files', placeOfFile(line))] : stage.map((folder) => join(folder, `${name}.glb`)).reverse()) file ??= await readFile(path).catch(() => null);
	if (file) models.set(name, await lighter(file));
	else missing.push(name);
}
for (const [i, name] of (photos ? await readdir(photos) : []).filter((f) => f.endsWith('.webp')).sort().entries()) models.set(`photo-${i + 1}`, await readFile(join(photos!, name)));

/** The fire burns as in the game: how, and its two pictures. */
const flame = flames && (await readFile(join(flames, 'assets.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as { kind: string } & Flame).find((l) => l.kind === 'fire');
if (flame) {
	models.set('flame', Buffer.from(JSON.stringify({ bands: flame.bands, top: flame.top, bottom: flame.bottom, noise_scale: flame.noise_scale, erode: flame.erode, speed: flame.speed })));
	for (const name of ['shape', 'noise'] as const) models.set(`flame-${name}`, await readFile(join(flames, 'files', placeOfFile({ file: flame[name].file, media: 'image/webp' }))));
} else missing.push('flame');

/** The first view is alive with these. From there nobody can tell them from the others: they differ by less than half a point of a screen 1080 points high. */
const HALF_POINT = Math.tan((FIELD * Math.PI) / 360) / 1080;
const [seen, fine] = [new Map<string, Uint8Array>(), new Map<string, Uint8Array>()];
for (const [name, file] of models) {
	const far = near.get(name);
	if (!far) {
		seen.set(name, file);
		continue;
	}
	seen.set(name, await lighter(file, { error: far.home * HALF_POINT, clips: (clip) => clip === 'idle' }));
	const close = await lighter(file, { bare: true, error: Math.min(far.nearest, far.home) * HALF_POINT, clips: (clip) => clip !== 'idle' });
	// What nobody comes near to looks the same, and only what moves has more to bring.
	if (far.nearest < far.home * 0.7 || (await clipsOf(file)) > 1) fine.set(name, close);
}

/** How many movements a model has. */
async function clipsOf(file: Uint8Array): Promise<number> {
	const words = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
	return (JSON.parse(words.toString('utf8', 20, 20 + words.readUInt32LE(12))) as { animations?: unknown[] }).animations?.length ?? 0;
}

if (!values.draft) await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const made: WaystationLine[] = [];
const keep = async (bytes: Uint8Array, media: WaystationLine['media']) => {
	const file = createHash('sha256').update(bytes).digest('hex');
	const to = join(out, 'files', placeOfFile({ file, media }));
	await mkdir(join(to, '..'), { recursive: true });
	await writeFile(to, bytes);
	return { file, bytes: bytes.length };
};
const [packed, detail] = [gzipSync(pack(seen), { level: 9 }), gzipSync(pack(fine), { level: 9 })];
for (const [use, file] of [['scenery', packed], ['detail', detail]] as const) made.push({ about: { type: 'waystation', id: 'home' }, use, media: 'application/gzip', ...(await keep(file, 'application/gzip')) });

const bundled = await build({
	root: ROOT,
	configFile: false,
	envDir: false,
	publicDir: false,
	logLevel: 'error',
	build: { write: false, target: 'es2022', rollupOptions: { input: join(ROOT, 'src/waystation/still.ts'), output: { format: 'iife' } } }
});
const code = ([bundled].flat()[0] as { output: { code: string }[] }).output[0]!.code;
const server = createServer((request, response) => {
	if (request.url === '/pack') return void response.end(packed);
	if (request.url === '/detail') return void response.end(detail);
	if (request.url === '/code.js') return void response.setHeader('content-type', 'text/javascript').end(code);
	response.setHeader('content-type', 'text/html').end('<!doctype html><canvas></canvas><script src="/code.js"></script>');
});
await new Promise<void>((done) => server.listen(0, 'localhost', done));
const browser = await openBrowser();
try {
	const tab = await browser.tab();
	await tab.open(`http://localhost:${(server.address() as { port: number }).port}/`);
	type Still = { height: number; base64: string; things: number; missed: number | null };
	const still = ({ plan, across, down }: { plan: string; across: number; down: number }, name: string, width: number, quality: number, pitch?: number) => tab.run<Still>(`still('/pack', '/detail', '${plan}', '${name}', ${width}, ${quality}, ${across}, ${down}${pitch ? `, ${pitch}` : ''})`);
	const names: ViewName[] = ['home', ...PLACES.map(({ id }) => id)];
	const keepStill = async (shape: { plan: string; across: number; down: number }, name: ViewName, widths: number[], quality: number) => {
		for (const [i, width] of widths.entries()) {
			const { height, base64, things, missed } = await still(shape, name, width, quality);
			if (i === 0) console.log(`  ${shape.plan} ${name}: ${things} things drawn${missed === null ? '' : `, the face looks ${missed.toFixed(1)}° beside the camera`}`);
			made.push({ about: { type: 'waystation', id: name }, use: 'still', media: 'image/webp', width, height, ...(await keep(Buffer.from(base64, 'base64'), 'image/webp')) });
		}
	};
	const WIDTHS = { wide: [1360, 2040, 2880], broad: [1024, 1600], tall: [1000, 1500], high: [560, 1120] };
	for (const plan of ['wide', 'high'] as const) {
		if (values.draft) {
			for (const name of names)
				for (const pitch of name === 'home' ? [undefined, ...values.draft.map(Number)] : [undefined])
					await writeFile(join(out, `${plan}-${name}${pitch ?? ''}.webp`), Buffer.from((await still({ plan, across: 1, down: 1 }, name, plan === 'wide' ? 1366 : 420, 0.85, pitch)).base64, 'base64'));
			continue;
		}
		for (const [look, shape] of Object.entries(STILLS)) if (shape.plan === plan) await keepStill(shape, 'home', WIDTHS[look as keyof typeof STILLS], 0.8);
		for (const { id } of PLACES) await keepStill(NEAR_STILLS[plan], id, plan === 'high' ? [560, 1120] : [1280, 1920], 0.72);
	}
} finally {
	await browser.close();
	server.closeAllConnections();
	server.close();
}
if (!values.draft) await writeFile(join(out, 'assets.jsonl'), made.map((l) => JSON.stringify(l)).join('\n') + '\n');
console.log(`${models.size} models in ${(packed.length / 1e6).toFixed(2)} MB and then ${(detail.length / 1e6).toFixed(2)} MB; missing: ${missing.join(', ') || 'none'}`);
for (const l of made) if (l.use === 'still') console.log(`  ${l.about.id} ${l.width}×${l.height} ${Math.round(l.bytes / 1000)} KB`);
