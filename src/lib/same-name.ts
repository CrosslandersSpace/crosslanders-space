import type { AcquisitionMethod } from './contracts/web.ts';
import type { Messages } from './messages.ts';

/** Tells one item of the search from another with the same name. `methods` null: it is no item. */
export const sameNameWords = (m: Messages, id: string, methods: AcquisitionMethod[] | null): string =>
	[m.search.sameName(id), ...(methods ? [`${m.search.method}: ${methods.map((k) => m.method[k]).join(m.search.between) || m.unknown}`] : [])].join(' ');
