/** Two or three things beside each other, as the address of a list has them: `?…&compare=12,34`. */
export const COMPARE = 'compare';
export const MOST_COMPARED = 3;

/** Empty: the address asks for none, or for fewer than two that can be meant. What it says besides is left out. */
export function readCompared(params: URLSearchParams): string[] {
	const ids = [...new Set((params.get(COMPARE) ?? '').split(','))].filter((id) => /^[1-9]\d{0,17}$/.test(id)).slice(0, MOST_COMPARED);
	return ids.length > 1 ? ids : [];
}
/** `query`: that of the list, with `?` or empty. Of fewer than two things the list alone is left. */
export function comparedQuery(query: string, ids: string[]): string {
	const params = new URLSearchParams(query);
	params.delete(COMPARE);
	const list = params.toString();
	// A comma can stand in an address as it is, and is easier to read.
	const all = [...(list ? [list] : []), ...(ids.length > 1 ? [`${COMPARE}=${ids.join(',')}`] : [])].join('&');
	return all && `?${all}`;
}
