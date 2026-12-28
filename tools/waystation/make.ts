/**
 * Makes the materials of the front page from models: one pack of the models and a picture of each view.
 * node tools/waystation/make.ts --items <release of models> --stage <folder of *.glb>… --photos <folder of *.webp> --flames <release of flames> --out <folder>
 * A model in a later `--stage` takes the place of one with the same name.
 * With `--look <x,y,z,x,y,z>…` (from, to) it only makes pictures from there, look-1.webp and so on, for building the scene.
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
import { FIELD, VIEWS } from '../../src/lib/waystation/views.ts';
import { GREETING, modelsOfViews } from '../../src/waystation/scene.ts';
import { ROOT } from '../test-site/build.ts';
import { lighter } from './lighter.ts';

const { values } = parseArgs({ options: { items: { type: 'string' }, stage: { type: 'string', multiple: true }, photos: { type: 'string' }, flames: { type: 'string' }, out: { type: 'string' }, look: { type: 'string', multiple: true } } });
const { items, stage, photos, flames, out } = values;
if (!items || !stage?.length || !out) throw new Error('--items, --stage and --out are needed');

const { near, sets } = modelsOfViews();

const lines = (await readFile(join(items, 'assets.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as AnyLine);
const models = new Map<string, Uint8Array>();
const missing: string[] = [];
for (const name of [...near.keys(), ...Object.values(sets).flat()].sort()) {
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
const furniture = new Set(Object.values(sets).flat());
for (const [name, file] of models) {
	const far = near.get(name);
	if (!far) {
		if (!furniture.has(name)) seen.set(name, file);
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

if (!values.look) await rm(out, { recursive: true, force: true });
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

for (const [id, names] of Object.entries(sets)) {
	const file = gzipSync(pack(new Map(names.flatMap((name) => (models.has(name) ? [[name, models.get(name)!] as const] : [])))), { level: 9 });
	made.push({ about: { type: 'waystation', id }, use: 'set', media: 'application/gzip', ...(await keep(file, 'application/gzip')) });
	console.log(`  ${id}: ${Math.round(file.length / 1000)} KB`);
}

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
	for (const [i, look] of (values.look ?? []).entries()) {
		const p = look.split(',').map(Number);
		const { base64 } = await tab.run<{ base64: string }>(`still('/pack', '/detail', 'home', 1280, 0.85, ${JSON.stringify(p.slice(0, 3))}, ${JSON.stringify(p.slice(3))})`);
		await writeFile(join(out, `look-${i + 1}.webp`), Buffer.from(base64, 'base64'));
	}
	if (values.look) process.exitCode = 0;
	else for (const name of Object.keys(VIEWS) as (keyof typeof VIEWS)[])
		for (const width of name === 'home' ? [1280, 1920, 2560] : [1280, 1920]) {
			const { height, base64, things, missed } = await tab.run<{ height: number; base64: string; things: number; missed: number | null }>(`still('/pack', '/detail', '${name}', ${width}, ${name === 'home' ? 0.82 : 0.72})`);
			if (width === 1280) console.log(`  ${name}: ${things} things drawn${missed === null ? '' : `, the face looks ${missed.toFixed(1)}° beside the camera`}`);
			const still = { about: { type: 'waystation', id: name }, use: 'still', media: 'image/webp', width, height } as const;
			made.push({ ...still, ...(await keep(Buffer.from(base64, 'base64'), 'image/webp')) });
		}
} finally {
	await browser.close();
	server.closeAllConnections();
	server.close();
}
if (!values.look) await writeFile(join(out, 'assets.jsonl'), made.map((l) => JSON.stringify(l)).join('\n') + '\n');
console.log(`${models.size} models in ${(packed.length / 1e6).toFixed(2)} MB and then ${(detail.length / 1e6).toFixed(2)} MB; missing: ${missing.join(', ') || 'none'}`);
for (const l of made) if (l.use === 'still') console.log(`  ${l.about.id} ${l.width}×${l.height} ${Math.round(l.bytes / 1000)} KB`);
