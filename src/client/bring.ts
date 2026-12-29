/** Milliseconds. What has not come by then is not waited for any longer. */
export const TOO_LONG = 15_000;
/** A style that does not come must not hold the page. */
const STYLE = 3000;
const absolute = (of: Element, name: string) => new URL(of.getAttribute(name)!, location.href).href;
/** What another page of the site has in its head and this one does not. */
export function missing(page: Document, what: string, name: string): Element[] {
	const have = new Set([...document.head.querySelectorAll(what)].map((e) => absolute(e, name)));
	return [...page.head.querySelectorAll(what)].filter((e) => !have.has(absolute(e, name)));
}
export const bringStyles = (page: Document) =>
	Promise.all(
		missing(page, 'link[rel="stylesheet"][href]', 'href').map(
			(link) =>
				new Promise<void>((done) => {
					const own = document.createElement('link');
					own.rel = 'stylesheet';
					own.href = absolute(link, 'href');
					own.onload = own.onerror = () => done();
					setTimeout(done, STYLE);
					document.head.append(own);
				})
		)
	);
/** After the elements they belong to, so that they find them. */
export function bringScripts(page: Document): void {
	for (const script of missing(page, 'script[type="module"][src]', 'src')) {
		const own = document.createElement('script');
		own.type = 'module';
		own.src = absolute(script, 'src');
		document.head.append(own);
	}
}
