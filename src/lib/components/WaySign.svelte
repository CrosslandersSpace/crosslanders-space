<script lang="ts">
	/** What kind of way a line is about, as a drawing. The words are read out, and stand there on hover. */
	let { of, words }: { of: string; words: string } = $props();
	const SIGNS: Record<string, string> = {
		where: 'M12 2.500a7 7 0 0 1 7 7c0 4.600-4.300 8.800-7 12-2.700-3.200-7-7.400-7-12a7 7 0 0 1 7-7zm0 4.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400z',
		'way-buy': 'M8 8V6.500a4 4 0 0 1 8 0V8h3l1 12.500H4L5 8zm1.800 0h4.400V6.500a2.200 2.200 0 0 0-4.400 0z',
		'way-craft': 'M13.500 3 21 10.500l-2.500 2.500-2-2L6.500 21 3 17.500 13 7.500l-2-2z',
		'system-building': 'M13.500 3 21 10.500l-2.500 2.500-2-2L6.500 21 3 17.500 13 7.500l-2-2z',
		'way-quest_reward': 'M3 3h18v14h-7l-5 5v-5H3zm8 9.500v2h2v-2zm0-7v5.500h2V5.500z',
		'way-level_reward': 'M12 21 3.500 12.500a5.300 5.300 0 0 1 7.500-7.500l1 1 1-1a5.300 5.300 0 0 1 7.500 7.500z',
		'way-level_unlock': 'M6 10V7.500a6 6 0 0 1 11.500-2.300l-2.200 1A3.600 3.600 0 0 0 8.400 7.500V10H19v11H5V10zm5 4v3.500h2V14z',
		'opened-by': 'M6 10V7.500a6 6 0 0 1 11.500-2.300l-2.200 1A3.600 3.600 0 0 0 8.400 7.500V10H19v11H5V10zm5 4v3.500h2V14z',
		'way-reward_table': 'M3 8h4.500a3 3 0 0 1 4.500-3.800A3 3 0 0 1 16.500 8H21v4h-8V8h-2v4H3zm1 5.500h7V21H4zm9 0h7V21h-7z',
		place: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z'
	};
</script>

{#if SIGNS[of]}
	<span class="way" title={words}><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d={SIGNS[of]} /></svg><span class="raw">{words}</span></span>
{:else}<span class="words">{words}</span>{/if}

<style>
	.way {
		display: grid;
		flex: none;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: 50%;
		background: var(--button);
	}
	svg {
		width: 1.2rem;
		fill: var(--ink);
	}
	.words {
		font-size: 0.8125rem;
		color: var(--quiet);
	}
</style>
