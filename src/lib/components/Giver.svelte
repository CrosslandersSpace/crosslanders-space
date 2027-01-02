<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import TargetLink from './TargetLink.svelte';

	/** A person from whom something comes: the face, or the sign of a person, and always the name. `sells`: it is a merchant. */
	let { who, face, sells = false, page }: { who: Target; face: Picture | null; sells?: boolean; page: PageContext } = $props();
</script>

<span class="giver">{#if face}<img src={face.path} width={face.width} height={face.height} alt="" loading="lazy" />{:else}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.500a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM3.500 21a8.500 7 0 0 1 17 0z" /></svg>{/if}{#if sells}<small>{page.m.item.merchant}</small>{/if}<TargetLink target={who} {page} /></span>

<style>
	.giver {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	svg {
		width: 2.25rem;
		height: 2.25rem;
		padding: 0.4rem;
		border-radius: 50%;
		fill: var(--ink);
		background: var(--button);
	}
	small {
		font-size: 0.75rem;
		color: var(--quiet);
	}
	img {
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		object-fit: cover;
		object-position: top;
		background: var(--button);
	}
	.giver :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 700;
	}
</style>
