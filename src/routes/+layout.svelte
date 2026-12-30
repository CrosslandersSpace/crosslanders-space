<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import TestMark from '../lib/components/TestMark.svelte';
	import { isLocale } from '../lib/contracts/locales.ts';
	import { TEST_SITE } from '../lib/test-site/mode.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const locale = $derived(isLocale(page.params.locale) ? page.params.locale : 'en');
</script>

<!-- The book has the mark in its own head, so that nothing lies above its lists. -->
{#if TEST_SITE && !(page.status === 200 && page.route.id?.startsWith('/[locale]/book'))}<TestMark {locale} />{/if}
{@render children()}
