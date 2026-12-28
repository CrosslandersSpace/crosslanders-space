<script lang="ts">
	import { isLocale } from '../../../lib/contracts/locales.ts';
	import { CONTACT } from '../../../lib/messages-rights.ts';
	import { messagesFor } from '../../../lib/messages.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const m = $derived(messagesFor(isLocale(data.locale) ? data.locale : 'en').messages);
	const r = $derived(m.rights);
</script>

<svelte:head><title>{r.title} – {m.site}</title></svelte:head>

<article>
	<h1>{r.title}</h1>
	<p class="note">{r.ownWords}</p>
	{#each r.parts as part (part.title)}
		<h2>{part.title}</h2>
		{#each part.text as line (line)}<p>{line}</p>{/each}
	{/each}
	<h2 id="contact">{r.contactTitle}</h2>
	<p>{r.contact}</p>
	<p class="links"><a href="mailto:{CONTACT}">{CONTACT}</a></p>
	<p>{r.helpful}</p>
	<ul>
		{#each r.include as line (line)}<li>{line}</li>{/each}
	</ul>
	<h2>{r.handledTitle}</h2>
	{#each r.handled as line (line)}<p>{line}</p>{/each}
</article>
