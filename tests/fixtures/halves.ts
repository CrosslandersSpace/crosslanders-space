/** The same site, but one page of it comes in two parts: it stops for a while before the tag that has `cut` in it. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

export async function inHalves(site: string, path: string, cut: string, { last = false, pause = 1500 } = {}): Promise<{ origin: string; halves: () => number; close: () => Promise<void> }> {
	let halves = 0;
	const slow = createServer(async (request, response) => {
		const answer = await fetch(site + request.url, { headers: { accept: request.headers.accept ?? '*/*' } });
		const body = Buffer.from(await answer.arrayBuffer());
		response.writeHead(answer.status, Object.fromEntries([...answer.headers].filter(([name]) => !/^(content-(length|encoding)|transfer-encoding|connection)$/.test(name))));
		const found = request.url === path && request.headers.accept?.includes('text/html') ? (last ? body.lastIndexOf(cut) : body.indexOf(cut)) : -1;
		if (found < 0) return void response.end(body);
		const at = body.lastIndexOf('<', found);
		response.write(body.subarray(0, at));
		await sleep(pause, undefined, { ref: false });
		halves++;
		response.end(body.subarray(at));
	});
	await new Promise<void>((ready) => slow.listen(0, '127.0.0.1', ready));
	return {
		origin: `http://127.0.0.1:${(slow.address() as AddressInfo).port}`,
		halves: () => halves,
		close: () => {
			slow.closeAllConnections();
			return new Promise((done) => slow.close(() => done()));
		}
	};
}
