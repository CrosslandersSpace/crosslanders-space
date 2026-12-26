/** Stands in for `$app/paths` and `$app/state` while pages are rendered in tests. */
type Page = {
	url: URL;
	params: Record<string, string>;
	route: { id: string | null };
	status: number;
	error: App.Error | null;
	data: Record<string, unknown>;
};
export const page: Page = {
	url: new URL('http://localhost/'),
	params: {},
	route: { id: null },
	status: 200,
	error: null,
	data: {}
};
export const resolve = (route: string, params: Record<string, string> = {}) =>
	route.replace(/\[(?:\.\.\.)?(\w+)\]/g, (_, name: string) => params[name] ?? '');
