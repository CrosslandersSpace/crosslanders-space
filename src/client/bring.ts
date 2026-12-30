/** Milliseconds. What has not come by then is not waited for any longer. */
export const TOO_LONG = 15_000;
/** A style that does not come must not hold the page. */
const STYLE = 3000;
/** Where a page was read from that is not the one in the window. */
const homes = new WeakMap<Document, string>();
/** Its files are named from where it is, which can be deeper or less deep than the page that reads it. */
export function pageFrom(html: string, address: string): Document {
	const page = new DOMParser().parseFromString(html, 'text/html');
	homes.set(page, new URL(address, location.href).href);
	return page;
}
const absolute = (of: Element, name: string) => new URL(of.getAttribute(name)!, homes.get(of.ownerDocument) ?? location.href).href;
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
/** After the elements they belong to, so that they find them, and in the order of the page. */
export function bringScripts(page: Document): void {
	for (const script of missing(page, 'script[type="module"][src]', 'src')) {
		const own = document.createElement('script');
		own.type = 'module';
		own.async = false;
		own.src = absolute(script, 'src');
		document.head.append(own);
	}
}
