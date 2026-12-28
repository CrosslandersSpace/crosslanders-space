import { createServer, type Server } from 'node:http';
import type { Socket } from 'node:net';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };

/** The rules of a `_headers` file: a path, which can end in `*`, and its headers below it. */
function rulesOf(text: string): { path: string; headers: [string, string][] }[] {
	const rules: { path: string; headers: [string, string][] }[] = [];
	for (const line of text.split('\n')) {
		if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: [] });
		else if (line.trim()) rules.at(-1)!.headers.push([line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]);
	}
	return rules;
}

/**
 * Gives out the files as Cloudflare documents it for the settings that build.ts writes: the headers of `_headers`, an
 * address without `.html`, and the starting page with status 200 for every other one. Only for this machine.
 * `folder` is asked for each time, so that a test can put another version in its place.
 * `cut` is asked for each new connection and, with its path, for each request: true cuts it as a bad network does.
 */
export async function serve(folder: () => string, port = 0, cut: (path?: string) => boolean = () => false): Promise<{ origin: string; server: Server }> {
	const server = createServer(async (request, response) => {
		const path = decodeURIComponent(new URL(request.url!, 'http://localhost').pathname);
		if (cut(path)) return void request.socket.resetAndDestroy();
		const root = folder();
		const isFile = async (name: string) => (await stat(name).catch(() => null))?.isFile() === true;
		const asked = normalize(join(root, path));
		const inside = asked.startsWith(normalize(root)) && !path.endsWith('_headers');
		const file = inside && (await isFile(asked)) ? asked : inside && (await isFile(`${asked}.html`)) ? `${asked}.html` : join(root, 'index.html');
		const [rules, content] = await Promise.all([readFile(join(root, '_headers'), 'utf8'), readFile(file)]).catch(() => []);
		// A folder that is not there, or is being written anew.
		if (rules === undefined || content === undefined) return void response.writeHead(500).end();
		for (const { path: rule, headers } of rulesOf(rules))
			if (rule.endsWith('*') ? path.startsWith(rule.slice(0, -1)) : path === rule) for (const [name, value] of headers) response.setHeader(name, value);
		if (!response.hasHeader('cache-control')) response.setHeader('cache-control', 'public, max-age=0, must-revalidate');
		response.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
		const packed = /gzip/.test(String(request.headers['accept-encoding']));
		if (packed) response.setHeader('content-encoding', 'gzip');
		response.end(packed ? gzipSync(content) : content);
	});
	server.on('connection', (socket: Socket) => void (cut() && socket.resetAndDestroy()));
	await new Promise<void>((resolve) => server.listen(port, 'localhost', resolve));
	const address = server.address() as { port: number };
	// Service workers need a secure address. This one counts as such.
	return { origin: `http://localhost:${address.port}`, server };
}
