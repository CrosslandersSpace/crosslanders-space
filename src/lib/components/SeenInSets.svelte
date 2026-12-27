<script lang="ts">
	import type { Sureness } from '../claims.ts';
	import type { Seen } from '../contracts/systems.ts';
	import type { PageContext } from '../page-context.ts';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';

	/** How often something was seen in the set pieces of the game. `said`: what the page has explained above. */
	let { title, seen, words, said = [], page }: { title: string; seen: Seen<string>; words: Record<string, string>; said?: Sureness[]; page: PageContext } = $props();
</script>

<p>
	{title}: <Digits text={(seen.value ?? []).map(({ how, times }) => `${words[how]} ${times}`).join(page.m.search.between)} {page} />
	<ClaimState claim={seen} {said} {page} />
</p>
