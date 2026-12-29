import { parse, type AST } from 'svelte/compiler';

/** An element of a finished page. The parser is the one of Svelte, so that no other is needed. */
export type Element = {
	name: string;
	attributes: Record<string, string>;
	parent: Element | null;
	children: (Element | { text: string; parent: Element })[];
};

const isElement = (node: Element['children'][number]): node is Element => 'name' in node;

export function readHtml(html: string): Element {
	const root: Element = { name: '#root', attributes: {}, parent: null, children: [] };
	const add = (nodes: AST.Fragment['nodes'], parent: Element) => {
		for (const node of nodes) {
			if (node.type === 'Text') parent.children.push({ text: node.data, parent });
			if (!('fragment' in node) || !('attributes' in node)) continue;
			const attributes: Element['attributes'] = {};
			for (const a of node.attributes) {
				if (a.type !== 'Attribute') continue;
				const [value] = a.value === true ? [] : [a.value].flat();
				attributes[a.name] = value?.type === 'Text' ? value.data : '';
			}
			const element: Element = { name: node.name, attributes, parent, children: [] };
			parent.children.push(element);
			add(node.fragment.nodes, element);
		}
	};
	// A brace is only a character in a finished page.
	add(parse(html.replaceAll('{', '&#123;'), { modern: true }).fragment.nodes, root);
	return root;
}

export const elements = (root: Element, ...names: string[]): Element[] =>
	root.children.flatMap((c) =>
		isElement(c) ? [...(names.length === 0 || names.includes(c.name) ? [c] : []), ...elements(c, ...names)] : []
	);
export const textNodes = (root: Element): { text: string; parent: Element }[] =>
	root.children.flatMap((c) => (isElement(c) ? textNodes(c) : [c]));
export const textOf = (root: Element) =>
	textNodes(root).map((t) => t.text).join('').replace(/\s+/g, ' ').trim();
export const within = (element: Element, ...names: string[]): boolean =>
	element.parent !== null && (names.includes(element.parent.name) || within(element.parent, ...names));
/** The language that applies to an element. */
export const languageOf = (element: Element): string | null =>
	element.attributes.lang ?? (element.parent && languageOf(element.parent));

/** The elements after a heading. Of a part that is folded behind its heading: those in it. */
export function afterHeading(heading: Element): Element[] {
	const at = heading.parent!.name === 'summary' ? heading.parent! : heading;
	const after = at.parent!.children.slice(at.parent!.children.indexOf(at) + 1).filter(isElement);
	return at === heading ? after : after.flatMap((e) => e.children.filter(isElement));
}

/** What a screen says at its end about where it has things from and what is not known: its one fold, and nothing else of it. */
export const foldOf = (root: Element): string =>
	elements(root).filter((e) => 'data-about' in e.attributes).map(textOf).join(' ');
/** The part behind a tab, or null if there is no such tab. */
export const tabOf = (root: Element, id: string): Element | null => elements(root, 'section').find((s) => s.attributes['data-tab-body'] === id) ?? null;
/** All that a reader sees before opening the details. */
export const beforeDetails = (root: Element): string => {
	const isIn = (e: Element | null): boolean => e !== null && ('data-about' in e.attributes || e.attributes['data-tab-body'] === 'about' || isIn(e.parent));
	return textNodes(root).filter((t) => !isIn(t.parent)).map((t) => t.text).join('').replace(/\s+/g, ' ').trim();
};
