<script lang="ts">
	import type { WebRelease } from '../contracts/web.ts';
	import type { Messages } from '../messages.ts';
	import type { Outage } from '../server/read-model/source.ts';

	/** Order and wording follow the notices of the product specification. */
	let { m, release, outage, unread = false }: { m: Messages; release: WebRelease | null; outage: Outage | null; unread?: boolean } = $props();
	const f = $derived(m.footer);
</script>

<footer>
	<dl>
		<!-- No release states when it was made, and there is no page for the history yet. -->
		<div><dt>{f.lastUpdated}</dt><dd>{f.unknown}</dd></div>
		<div><dt>{f.gameVersion}</dt><dd>{release?.gameVersion ?? f.unknown}</dd></div>
		<div><dt>{f.updates}</dt><dd>{f.unknown}</dd></div>
		<div><dt>{f.sources}</dt><dd>{outage || unread ? f.unknown : release ? f.gameFiles : m.sampleData}</dd></div>
	</dl>
	<details>
		<summary>{f.about}</summary>
		<p>{f.aboutText}</p>
	</details>
	<!-- The specification also has a contact address here. It is left out until it is approved for publication. -->
	<!-- The specification has these two lines in English only. -->
	{#each f.rights as line (line)}<p lang="en">{line}</p>{/each}
</footer>
