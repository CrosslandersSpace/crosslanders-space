/** Tabs of a screen: without this they are links to their parts. */
const SEEN = new WeakSet<Element>();
/** On the front page the name of the place stands in the address, so there a tab has none. */
const onIsland = document.querySelector('.island') !== null;

function connect(root: HTMLElement): void {
	if (SEEN.has(root)) return;
	SEEN.add(root);
	const nav = root.querySelector('nav')!;
	const tabs = [...nav.querySelectorAll<HTMLAnchorElement>('[data-tab]')];
	const bodyOf = (tab: HTMLElement) => root.querySelector<HTMLElement>(`:scope > [data-tab-body="${tab.dataset.tab}"]`)!;
	/** The tab that the address leads to, or into. */
	const asked = () => {
		const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
		return target ? tabs.find((t) => bodyOf(t).contains(target)) : undefined;
	};
	const show = (tab: HTMLAnchorElement) => {
		for (const t of tabs) {
			const now = t === tab;
			t.setAttribute('aria-selected', String(now));
			t.tabIndex = now ? 0 : -1;
			bodyOf(t).toggleAttribute('data-now', now);
		}
	};
	nav.setAttribute('role', 'tablist');
	for (const tab of tabs) {
		tab.setAttribute('role', 'tab');
		tab.setAttribute('aria-controls', bodyOf(tab).id);
		bodyOf(tab).setAttribute('role', 'tabpanel');
		tab.addEventListener('click', (event) => {
			if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
			event.preventDefault();
			show(tab);
			// The address follows, but a tab is no step to go back over. The page below does not move.
			if (!onIsland) history.replaceState(history.state, '', tab.hash);
		});
	}
	nav.addEventListener('keydown', (event) => {
		const at = tabs.indexOf(event.target as HTMLAnchorElement);
		const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1, ' ': at }[event.key];
		if (at < 0 || to === undefined) return;
		event.preventDefault();
		const tab = tabs[(to + tabs.length) % tabs.length]!;
		show(tab);
		tab.focus();
	});
	addEventListener('hashchange', () => {
		const tab = root.isConnected ? asked() : undefined;
		if (tab) show(tab);
	});
	show(asked() ?? tabs[0]!);
	root.dataset.live = '';
}
const all = (within: ParentNode) => within.querySelectorAll<HTMLElement>('[data-tabs]').forEach(connect);
all(document);
document.addEventListener('screen-in', () => all(document));

/** From one thing to another that it names: one step deeper in the same panel, with a way back. */
let last: { name: string } | null = null;
document.addEventListener('click', (event) => {
	const panel = (event.target as Element).closest('a[href]')?.closest('[data-pane="facts"]');
	last = panel ? { name: panel.querySelector('h1, h2')?.textContent ?? '' } : null;
}, { capture: true });
addEventListener('popstate', () => (last = null));
document.addEventListener('screen-in', () => {
	const button = document.querySelector<HTMLElement>('[data-step-back]');
	if (!last || !button) return;
	button.querySelector('[data-part="name"]')!.textContent = last.name;
	button.hidden = false;
	button.addEventListener('click', () => history.back());
	last = null;
});
