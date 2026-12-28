/**
 * Makes the materials of the front page from models: one pack of the models and a picture of each view.
 * node tools/waystation/make.ts --items <release of models> --stage <folder of *.glb>… --photos <folder of *.webp> --out <folder>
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
import { placeOfFile, type ModelLine, type WaystationLine } from '../../src/lib/contracts/assets.ts';
import { pack } from '../../src/lib/waystation/pack.ts';
import { VIEWS } from '../../src/lib/waystation/views.ts';
import { ROOT } from '../test-site/build.ts';

const { values } = parseArgs({ options: { items: { type: 'string' }, stage: { type: 'string', multiple: true }, photos: { type: 'string' }, out: { type: 'string' }, look: { type: 'string', multiple: true } } });
const { items, stage, photos, out } = values;
if (!items || !stage?.length || !out) throw new Error('--items, --stage and --out are needed');

const source = await readFile(join(ROOT, 'src/waystation/scene.ts'), 'utf8');
const names = new Set([...source.matchAll(/\b(?:at|wall|inGarden)\('([\w-]+)'/g)].map((m) => m[1]!));
for (const [, list] of source.matchAll(/const FAR[^=]*= \[([\s\S]*?)\n\];/g)) for (const [, kind] of list!.matchAll(/\[(\d), /g)) names.add(`sky-island-${kind}`);

const lines = (await readFile(join(items, 'assets.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l) as ModelLine);
const models = new Map<string, Uint8Array>();
const missing: string[] = [];
for (const name of [...names].sort()) {
	const line = /^\d+$/.test(name) ? lines.find((l) => l.use === 'model' && l.about.type === 'item' && l.about.id === name && !l.variant) : null;
	let file: Uint8Array | null = null;
	for (const path of line ? [join(items, 'files', placeOfFile(line))] : stage.map((folder) => join(folder, `${name}.glb`)).reverse()) file ??= await readFile(path).catch(() => null);
	if (file) models.set(name, file);
	else missing.push(name);
}
for (const [i, name] of (photos ? await readdir(photos) : []).filter((f) => f.endsWith('.webp')).sort().entries()) models.set(`photo-${i + 1}`, await readFile(join(photos!, name)));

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
const packed = gzipSync(pack(models), { level: 9 });
made.push({ about: { type: 'waystation', id: 'home' }, use: 'scenery', media: 'application/gzip', ...(await keep(packed, 'application/gzip')) });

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
		const { base64 } = await tab.run<{ base64: string }>(`still('/pack', 'home', 1280, 0.85, ${JSON.stringify(p.slice(0, 3))}, ${JSON.stringify(p.slice(3))})`);
		await writeFile(join(out, `look-${i + 1}.webp`), Buffer.from(base64, 'base64'));
	}
	if (values.look) process.exitCode = 0;
	else for (const name of Object.keys(VIEWS) as (keyof typeof VIEWS)[])
		for (const width of name === 'home' ? [1280, 1920, 2560] : [1280, 1920]) {
			const { height, base64 } = await tab.run<{ height: number; base64: string }>(`still('/pack', '${name}', ${width}, ${name === 'home' ? 0.82 : 0.72})`);
			const still = { about: { type: 'waystation', id: name }, use: 'still', media: 'image/webp', width, height } as const;
			made.push({ ...still, ...(await keep(Buffer.from(base64, 'base64'), 'image/webp')) });
		}
} finally {
	await browser.close();
	server.closeAllConnections();
	server.close();
}
if (!values.look) await writeFile(join(out, 'assets.jsonl'), made.map((l) => JSON.stringify(l)).join('\n') + '\n');
console.log(`${models.size} models in ${(packed.length / 1e6).toFixed(1)} MB; missing: ${missing.join(', ') || 'none'}`);
for (const l of made) if (l.use === 'still') console.log(`  ${l.about.id} ${l.width}×${l.height} ${Math.round(l.bytes / 1000)} KB`);
