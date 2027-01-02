/** The built server of the site, as the adapter for Cloudflare writes it. */
declare module 'site-server' {
	const site: { fetch(request: Request, env: Record<string, unknown>): Promise<Response> };
	export default site;
}
