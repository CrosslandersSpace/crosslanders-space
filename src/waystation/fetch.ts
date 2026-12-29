import { unpack } from '../lib/waystation/pack.ts';

/** One file with many models. */
export async function fetchPack(file: string, priority: RequestPriority = 'auto') {
	const answer = await fetch(file, { priority });
	if (!answer.ok || !answer.body) throw new Error('no pack');
	return unpack(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}
