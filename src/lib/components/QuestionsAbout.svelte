<script lang="ts">
	import starter from '../../client/questions-about.ts?worker&url';
	import { viewById } from '../contracts/views.ts';
	import type { EntityRef } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';

	/**
	 * The way from a thing to the questions about it, on its own screen: for an item, a person, a quest and whatever else has
	 * one. The page only has the link. A script brings the first titles when the reader comes to this part, so nobody waits for them.
	 */
	let { about, page }: { about: EntityRef; page: PageContext } = $props();
	const m = $derived(page.m.talk.questions);
</script>

<svelte:head><script type="module" src={starter}></script></svelte:head>
<section class="card" data-questions-about>
	<h3 class={{ raw: about.type === 'character' }}>{m.title}</h3>
	{#if about.type === 'quest'}<p>{m.hintFirst}</p>{/if}
	<ul data-titles hidden></ul>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the language is in the path -->
	<p><a href="/{page.locale}/{viewById('C01').path}?about={about.type}:{about.id}">{about.type === 'character' ? m.aboutPerson : m.about}</a></p>
</section>

<style>
	a,
	ul :global(a) {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
	}
</style>
