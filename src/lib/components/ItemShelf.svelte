<script lang="ts">
	import { resolve } from '$app/paths';
	import viewer from '../../viewer/view.ts?worker&url';
	import type { Locale } from '../contracts/locales.ts';
	import { viewById } from '../contracts/views.ts';
	import { ITEM_KINDS } from '../contracts/web.ts';
	import { viewerWords } from '../messages-models.ts';
	import type { Messages } from '../messages.ts';
	import { MAX_TEXT } from '../search-address.ts';
	import ItemIcon from './ItemIcon.svelte';
	import ModelNotes from './ModelNotes.svelte';
	import ModelStage from './ModelStage.svelte';
	import ModelViews from './ModelViews.svelte';

	/**
	 * The bag of the librarian, at the place of the items on the island. Without the script it is a form and links to the
	 * full list. The script of the shelves, which the shelf of the songs loads, makes a tray of pictures and a card of it.
	 */
	let { locale, m: all, open }: { locale: Locale; m: Messages; /** The words of the link to the full list. */ open: string } = $props();
	const m = $derived(all.item.bag);
	const t = $derived(all.models);
	const root = $derived(resolve('/[locale]', { locale }));
	const list = $derived(`${root}/${viewById('I01V').path}`);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the path of a view -->
<div
	class="shelf"
	data-shelf="items"
	data-from="{root}/shelf/items"
	data-list={list}
	data-models="{root}/models"
	data-locale={locale}
	data-loading={m.loading}
	data-failed={m.failed}
	data-wait={m.wait}
	data-none={m.nothing}
	data-found={m.shown('{from}', '{to}', '{total}')}
>
	<div class="bag" data-part="bag">
		<form class="find" role="search" aria-label={all.search.items} action="{list}#found" method="get">
			<input type="search" name="q" aria-label={m.search} placeholder={m.search} maxlength={MAX_TEXT} autocomplete="off" />
			<button type="submit" aria-label={all.search.submit}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3a7 7 0 0 1 5.600 11.200l5 5-1.900 1.900-5-5A7 7 0 1 1 10 3zm0 2.600a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800z" /></svg></button>
		</form>
		<!-- Where there is no room for all of them they are behind the button; it works without the script. -->
		<button class="kind-now" type="button" popovertarget="bag-kinds"><span class="raw">{all.search.type}: </span><span data-part="kind-now">{m.all}</span> <span aria-hidden="true">▾</span></button>
		<nav id="bag-kinds" popover aria-label={all.search.type}>
			<ul class="kinds" data-part="kinds">
				<li><a href={list} data-kind-choice="" data-chosen aria-current="true">{m.all}</a></li>
				{#each ITEM_KINDS as kind (kind)}
					<li><a href="{list}?kind={kind}" data-kind-choice={kind}><ItemIcon {kind} />{all.item.kinds[kind]}</a></li>
				{/each}
			</ul>
		</nav>
		<p class="state" data-part="state" role="status"></p>
		<div class="filled" data-part="filled" hidden><ul data-part="rows" aria-label={m.title}></ul></div>
		<div class="foot">
			<div class="turn" data-part="turn" role="group" aria-label={m.leaves} hidden>
				<button type="button" data-part="before" aria-label={m.before}>‹</button>
				<span data-part="found" role="status"></span>
				<button type="button" data-part="next" aria-label={m.next}>›</button>
			</div>
			<small data-part="pictured" hidden>{m.pictured}</small>
			<a class="door" data-part="door" href={list}>{open}</a>
		</div>
	</div>
	<section class="card" data-part="card" tabindex="-1" aria-labelledby="bag-name" hidden>
		<button class="shut" type="button" data-part="shut" aria-label={m.close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4 12 10 18 4 20 6 14 12 20 18 18 20 12 14 6 20 4 18 10 12 4 6z" /></svg></button>
		<div class="thing" data-part="picture"></div>
		<h3 id="bag-name" data-part="name" role="status">{m.title}</h3>
		<section
			class="model"
			data-part="model"
			aria-label={t.title}
			data-model=""
			data-viewer={viewer}
			data-picture={t.picture('{name}')}
			{...viewerWords(t)}
			hidden
		>
			<button type="button" data-part="open">{t.open}</button>
			<p data-part="status" role="status"></p>
			<ModelStage page={{ m: all }}>
				{#snippet views()}<ModelViews m={all} />{/snippet}
				{#snippet size()}<p data-part="size" hidden></p>{/snippet}
				{#snippet notes()}
					<ModelNotes m={all} />
					<p class="note" data-part="dye-note" hidden>{t.dyeNote}</p>
					<p class="note" data-part="accent" hidden>{t.accent}</p>
					<p class="note" data-part="note"></p>
				{/snippet}
				<div data-part="forms" hidden></div>
				<fieldset data-part="dyes" hidden>
					<legend>{t.dyes}</legend>
					<div data-part="places"></div>
				</fieldset>
			</ModelStage>
		</section>
		<p class="state" data-part="card-state" role="status"></p>
		<dl data-part="facts"></dl>
		<a class="door" data-part="page" href={list}>{m.page}</a>
	</section>
	<template data-part="row"><li><a href={list} data-item=""><span class="thing" data-part="picture"></span><span class="name" data-part="name">{m.title}</span></a></li></template>
	<template data-part="fact"><div><dt data-part="title"></dt><dd data-part="lines"></dd></div></template>
</div>

<!-- What the script makes has no class of this file, so the rules are for the place. -->
<style>
	:global {
		#items .speech {
			display: flex;
			flex-direction: column;
			max-height: calc(100svh - var(--above) - var(--place-top) - 4.75rem);
		}
		#items .shelf {
			display: contents;
		}
		#items :is(.bag, .card) {
			min-width: 0;
			min-height: 0;
			padding: 0.75rem;
			border-radius: 1.6rem;
			color: var(--ink);
			background: var(--paper);
			box-shadow: 0 0.3rem 0 var(--shadow);
			pointer-events: auto;
		}
		#items .bag {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
			width: 100%;
		}
		#items .bag > :not([popover]) {
			flex: none;
			min-width: 0;
			margin: 0;
		}
		#items .state:empty {
			display: none;
		}
		#items .find {
			display: flex;
			gap: 0.4rem;
		}
		#items .find input {
			flex: 1;
			min-width: 0;
			min-height: 2.75rem;
			padding-inline: 1.1rem;
			border: 1px solid var(--control);
			border-radius: 1.5rem;
			font: inherit;
		}
		#items :is(.find button, .turn button, .shut) {
			display: grid;
			place-items: center;
			flex: none;
			width: 2.75rem;
			height: 2.75rem;
			padding: 0;
			border: 0;
			border-radius: 50%;
			font-size: 1.5rem;
			line-height: 1;
			color: var(--ink);
			background: var(--chosen);
			cursor: pointer;
		}
		#items .turn button:disabled {
			opacity: 0.4;
			cursor: default;
		}
		#items .kinds {
			display: flex;
			gap: 0.35rem;
			margin: 0;
			padding: 0.15rem;
			flex-wrap: wrap;
			list-style: none;
		}
		#items .kind-now {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 0.4rem;
			min-height: 2.75rem;
			border: 1px solid var(--line);
			border-radius: 1.4rem;
			font: inherit;
			font-weight: 700;
			color: var(--ink);
			background: none;
			cursor: pointer;
		}
		#items .kind-now:hover {
			background: var(--chosen);
		}
		#items .kind-now svg {
			width: 1.3rem;
		}
		#bag-kinds {
			width: min(26rem, 100% - 1.5rem);
			max-height: 90svh;
			margin: auto;
			padding: 0.75rem;
			border: 0;
			border-radius: 1.6rem;
			color: var(--ink);
			background: var(--paper);
			box-shadow: 0 0.3rem 0 var(--shadow);
		}
		#bag-kinds::backdrop {
			background: var(--veil);
		}
		#items .kinds li {
			flex: none;
			margin: 0;
		}
		#items .kinds a {
			display: flex;
			align-items: center;
			gap: 0.3rem;
			min-height: 2.75rem;
			padding: 0 0.7rem;
			border-radius: 1.4rem;
			font-size: 0.85rem;
			font-weight: 700;
			white-space: nowrap;
			text-decoration: none;
			color: var(--ink);
			border: 1px solid var(--line);
		}
		#items .kinds svg {
			width: 1.3rem;
			fill: var(--go);
		}
		#items .kinds a:hover {
			background: var(--chosen);
		}
		#items .kinds a[data-chosen] {
			color: var(--on-dark);
			background: var(--ink);
		}
		#items .kinds a[data-chosen] svg {
			fill: var(--on-dark);
		}
		#items .bag > .filled:not([hidden]) {
			flex: 0 1 auto;
			display: flex;
			min-height: 5rem;
		}
		#items [data-part='rows'] {
			flex: 1;
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr));
			align-content: start;
			gap: 0.4rem;
			margin: 0;
			padding: 0.2rem;
			overflow-y: auto;
			overscroll-behavior: contain;
			list-style: none;
		}
		#items [aria-busy='true'] [data-part='rows'] {
			opacity: 0.5;
		}
		#items [data-part='rows'] li {
			margin: 0;
			min-width: 0;
		}
		#items [data-item] {
			display: grid;
			grid-template-rows: auto 1fr;
			height: 100%;
			padding: 0.3rem;
			border-radius: 0.9rem;
			text-align: center;
			text-decoration: none;
			color: var(--ink);
		}
		#items [data-item]:is(:hover, [aria-current]) {
			background: var(--chosen);
		}
		#items [data-item][aria-current] {
			box-shadow: inset 0 0 0 2px var(--ink);
		}
		#items .thing {
			display: grid;
			place-items: center;
			aspect-ratio: 1;
		}
		#items .thing :is(img, svg) {
			width: 100%;
			height: 100%;
			object-fit: contain;
		}
		#items .thing svg {
			width: 60%;
		}
		#items [data-item] .name {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			overflow: hidden;
			font-size: 0.75rem;
			font-weight: 700;
			line-height: 1.3;
			overflow-wrap: anywhere;
			word-break: auto-phrase;
		}
		#items .foot {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 0.4rem;
		}
		#items .foot small {
			flex: 1 1 5rem;
			line-height: 1.3;
		}
		#items .turn:not([hidden]) {
			display: flex;
			align-items: center;
			gap: 0.5rem;
			font-size: 0.85rem;
		}
		#items .door {
			display: grid;
			place-items: center;
			min-height: 2.75rem;
			margin-inline-start: auto;
			padding: 0 1.1rem;
			border-radius: 1.5rem;
			font-weight: 700;
			text-decoration: none;
			color: var(--on-dark);
			background: var(--go);
		}
		#items .door:hover {
			color: var(--ink);
			background: var(--chosen);
		}
		#items .card {
			position: relative;
			width: 100%;
			margin: 0;
			scrollbar-width: thin;
			overflow-y: auto;
			outline-offset: -3px;
		}
		#items .card[hidden] {
			display: none;
		}
		#items .shut {
			position: sticky;
			z-index: 1;
			top: 0;
			float: inline-end;
		}
		#items .shut svg {
			width: 1.4rem;
		}
		#items .card > .thing {
			height: 9rem;
			aspect-ratio: auto;
		}
		#items .card > .thing img {
			height: 9rem;
		}
		#items .card > .thing svg {
			width: 5rem;
		}
		/* The model takes the place of the picture. */
		#items .card:has([data-part='stage']:not([hidden])) > .thing {
			display: none;
		}
		#items h3 {
			margin: 0.4rem 0;
			text-align: center;
			font-size: 1.15rem;
			word-break: auto-phrase;
		}
		#items .model :is(fieldset, select, canvas) {
			min-width: 0;
			max-width: 100%;
		}
		#items .model {
			margin-block-end: 0.6rem;
			text-align: center;
		}
		#items .model p {
			margin: 0.3rem 0;
		}
		/* The room of the dots that wait, so that no button moves when they come and go. */
		#items .model > [data-part='status'] {
			min-height: 1.7rem;
		}
		/* With the choices above it, it fits into the card. */
		#items .model canvas {
			height: min(26rem, 42svh);
		}
		#items .model > [data-part='open'] {
			min-height: 2.75rem;
			padding: 0 1.1rem;
			border: 0;
			border-radius: 1.5rem;
			font: inherit;
			font-weight: 700;
			color: var(--ink);
			background: var(--chosen);
			cursor: pointer;
		}
		#items .model > [data-part='open'][hidden] {
			display: none;
		}
		#items dl {
			display: grid;
			gap: 0.5rem;
			margin: 0 0 0.75rem;
		}
		#items dl > div {
			display: grid;
			grid-template-columns: 6.5rem minmax(0, 1fr);
			gap: 0 0.6rem;
			align-items: baseline;
		}
		#items dt {
			padding: 0.1rem 0.4rem;
			border-radius: 1rem;
			font-size: 0.8rem;
			text-align: center;
			color: var(--on-dark);
			background: var(--ink);
		}
		#items dd {
			margin: 0;
			overflow-wrap: anywhere;
		}
		#items .mini {
			width: 1.7rem;
			height: 1.7rem;
			margin-inline-end: 0.25rem;
			vertical-align: middle;
			object-fit: contain;
		}
		#items dd > * {
			display: block;
		}
		#items .card > .door {
			width: fit-content;
			margin-inline: auto;
		}
		/* The bag at the left, the resident in the middle, the card at the right. */
		@media (min-width: 52.01rem) {
			#items .speech {
				inset: var(--place-top) clamp(0.75rem, 2vw, 1.5rem) 1.25rem;
				translate: none;
				width: auto;
				/* The script sets a height for the narrow window. Here each of the two has its own. */
				max-height: none !important;
				display: grid;
				grid-template: minmax(0, 1fr) / min(36rem, 38vw) minmax(0, 1fr) minmax(0, 22rem);
				align-items: end;
				justify-items: stretch;
				gap: 1rem;
				pointer-events: none;
			}
			#items .hi {
				grid-area: 1 / 3;
			}
			#items .speech:has(.card:not([hidden])) .hi {
				display: none;
			}
			#items .bag {
				grid-area: 1 / 1;
				/* The line of the footer is below it. */
				max-height: calc(100% - 2.9rem);
				margin-block-end: 2.9rem;
			}
			#items .card {
				grid-area: 1 / 3;
				/* Below the button that leads back. */
				max-height: calc(100% - 4rem);
			}
		}
		@media (min-width: 52.01rem) and (min-height: 50rem) {
			#items .kind-now {
				display: none;
			}
			#items .bag > #bag-kinds {
				display: block;
				/* The tray gives way, not the kinds. */
				flex: none;
				position: static;
				width: auto;
				max-height: none;
				padding: 0;
				box-shadow: none;
			}
		}
		@media (max-width: 52rem) {
			#items .speech > .shelf > * {
				max-height: 62svh;
			}
			/* The tray needs the room. */
			#items .speech:has(.filled:not([hidden])) .hi {
				display: none;
			}
			/* The card lies over the bag. */
			#items .speech:has(.card:not([hidden])) .bag {
				display: none;
			}
			#items .foot .door {
				padding-inline: 0.8rem;
				font-size: 0.88rem;
			}
		}
	}
</style>
