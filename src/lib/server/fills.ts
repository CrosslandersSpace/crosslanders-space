import { fillsWindow } from '../fills.ts';

/**
 * Notes for `<html>`, which no part of the page can write, that the page is one window. Only when everything for it is
 * there: a page that says what went wrong is not one.
 */
export async function withFills<T extends object>({ locals, route, parent }: { locals: App.Locals; route: { id: string | null }; parent: () => Promise<unknown> }, data: T): Promise<T> {
	await parent();
	locals.fills = fillsWindow(route.id, data) !== null;
	return data;
}
