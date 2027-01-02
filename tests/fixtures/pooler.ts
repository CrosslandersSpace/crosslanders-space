/**
 * What a pooler in transaction mode does, over one connection of the server: whoever has a transaction
 * open has the connection, and at its end the next one gets it as it is. Nothing is cleaned up between
 * them. It speaks the protocol of PostgreSQL, so the real driver runs against it.
 */
import pg from 'pg';
import { createServer, type AddressInfo, type Socket } from 'node:net';

/** Message to a client: the type, the length with itself, the content. */
function message(type: string, content: Buffer): Buffer {
	const head = Buffer.alloc(5);
	head.write(type, 'latin1');
	head.writeInt32BE(content.length + 4, 1);
	return Buffer.concat([head, content]);
}
const READY = message('Z', Buffer.from('I'));
const AUTHENTICATED = message('R', Buffer.alloc(4));

/** Cuts a stream into whole messages. The first one of a client has no type. */
function messages(startup: boolean, each: (type: string, whole: Buffer) => void): (data: Buffer) => void {
	let rest: Buffer = Buffer.alloc(0);
	return (data) => {
		rest = Buffer.concat([rest, data]);
		for (;;) {
			const at = startup ? 0 : 1;
			if (rest.length < at + 4) return;
			const size = at + rest.readInt32BE(at);
			if (rest.length < size) return;
			const whole = rest.subarray(0, size);
			rest = rest.subarray(size);
			const type = startup ? '' : String.fromCharCode(whole[0]!);
			startup = false;
			each(type, whole);
		}
	};
}

/** The real ones, also for a test with a clock of its own. */
const { setTimeout, clearTimeout } = globalThis;

export type Pooler = {
	/** For the driver. The pooler asks for no password. */
	url: string;
	/** Clients that left in the middle of a transaction: a real pooler throws the connection away then. */
	abandoned: number;
	/** Clients that are connected now. */
	clients(): number;
	/** Clients that have sent a statement and wait until the connection is theirs. */
	waiting(): number;
	/**
	 * Resolves when the pooler has seen every client close that is connected now. A client is done with its own
	 * end a moment before the pooler reads it (on Linux always, by about a millisecond). Rejects after `limit`
	 * milliseconds and says for each client that is left what it did.
	 */
	released(limit?: number): Promise<void>;
	/** Times the connection went from one client to another. */
	turns: number;
	/** Names of prepared statements, which the next client would find or miss. */
	prepared: string[];
	close(): Promise<void>;
};

/** `address`: of the login that holds the one connection. */
export async function openPooler(address: string): Promise<Pooler> {
	const client = new pg.Client({ connectionString: address });
	client.on('error', () => {});
	await client.connect();
	// The driver has done the login; from here on the connection belongs to the pooler.
	const { stream: server } = (client as unknown as { connection: { stream: Socket } }).connection;
	server.removeAllListeners('data');

	let owner: Socket | null = null;
	let last: Socket | null = null;
	const queue: { client: Socket; data: Buffer }[] = [];
	const serve = () => {
		for (;;) {
			const next = queue.findIndex((q) => owner === null || q.client === owner);
			if (next < 0) return;
			const [{ client, data }] = queue.splice(next, 1) as [(typeof queue)[number]];
			if (last !== client) pooler.turns++;
			owner = last = client;
			server.write(data);
		}
	};
	server.on(
		'data',
		messages(false, (type, whole) => {
			const to = owner;
			// Ready, and in no transaction: the next one's turn.
			if (type === 'Z' && whole[5] === 'I'.charCodeAt(0)) owner = null;
			to?.write(whole);
			if (owner === null) serve();
		})
	);

	/** With what each client has done so far. */
	const clients = new Map<Socket, { number: number; accepted: number; saidGoodbye: boolean; closed: Promise<void> }>();
	let accepted = 0;
	// An answer is several small messages. Without `noDelay` Linux holds back all but the first for 40 ms.
	const listener = createServer({ noDelay: true }, (client) => {
		const closed = new Promise<void>((resolve) => client.once('close', () => resolve()));
		clients.set(client, { number: ++accepted, accepted: performance.now(), saidGoodbye: false, closed });
		client.on('error', () => {});
		client.on('close', () => {
			clients.delete(client);
			// Whoever left while waiting gets no turn.
			for (let i = queue.length; i--; ) if (queue[i]!.client === client) queue.splice(i, 1);
			if (owner !== client) return;
			pooler.abandoned++;
			// Give the connection back to the server, which answers with the end of the transaction.
			server.write(message('Q', Buffer.from('rollback\0')));
		});
		client.on(
			'data',
			messages(true, (type, data) => {
				if (type === '') client.write(Buffer.concat([AUTHENTICATED, READY]));
				else if (type === 'X') {
					clients.get(client)!.saidGoodbye = true;
					client.end();
				}
				else {
					if (type === 'P' && data[5] !== 0) pooler.prepared.push(data.toString('utf8', 5, data.indexOf(0, 5)));
					queue.push({ client, data });
					serve();
				}
			})
		);
	});
	await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
	const { port } = listener.address() as AddressInfo;
	const pooler: Pooler = {
		url: `postgresql://pooled_login@127.0.0.1:${port}/pooled`,
		clients: () => clients.size,
		waiting: () => new Set(queue.map((q) => q.client).filter((c) => c !== owner)).size,
		released: async (limit = 1_000) => {
			let timer: NodeJS.Timeout | undefined;
			const late = new Promise<never>((_, reject) => {
				timer = setTimeout(() => {
					const left = [...clients.values()].map(
						(c) => `client ${c.number} of ${accepted}, connected for ${Math.round(performance.now() - c.accepted)} ms, ${c.saidGoodbye ? 'said goodbye' : 'never said goodbye'}`
					);
					reject(new Error(`still connected after ${limit} ms: ${left.join('; ')}`));
				}, limit);
			});
			await Promise.race([Promise.all([...clients.values()].map((c) => c.closed)), late]).finally(() => clearTimeout(timer));
		},
		abandoned: 0,
		turns: 0,
		prepared: [],
		close: async () => {
			for (const client of clients.keys()) client.destroy();
			await new Promise((resolve) => listener.close(resolve));
			server.destroy();
		}
	};
	return pooler;
}
