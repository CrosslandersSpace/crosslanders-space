<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Locale } from '../contracts/locales.ts';
	import { isInMenu, OFF_MENU } from '../contracts/menu.ts';
	import { AXES, viewById, VIEWS } from '../contracts/views.ts';
	import { said } from '../languages/plaza.ts';
	import type { Messages } from '../messages.ts';

	/** The pages in one place, whatever stands on the island. It opens without a script. At its end is what few look for. */
	let { locale, m, here }: { locale: Locale; m: Messages; here: string } = $props();
</script>

<details class="menu">
	<summary><span class="long">{m.waystation.menu}</span><span class="short">{m.waystation.menuShort}</span></summary>
	<div>
		<!-- Where a place fills a small window, the header has no room for the field itself. -->
		<a class="find" href={resolve('/[locale]/search', { locale })}>{m.search.site}</a>
		<!-- Shown by the script of the front page, which keeps the choice. Pressed: the places are a picture. -->
		<button type="button" data-scene aria-pressed="false" hidden>{m.waystation.still}</button>
		{#each AXES as axis (axis)}
			<nav aria-labelledby="menu-{axis}">
				<p id="menu-{axis}">{m.axes[axis]}</p>
				<ul>
					{#each VIEWS.filter((v) => v.axis === axis && v.entityId !== 'required' && isInMenu(v)) as view (view.id)}
						<li><a href={resolve('/[locale]/[...path]', { locale, path: view.path })} aria-current={here === view.path ? 'page' : undefined}>{said(view.title, locale)}</a></li>
					{/each}
				</ul>
			</nav>
		{/each}
		<details class="rest">
			<summary>{m.places.rest}</summary>
			<ul>
				{#each OFF_MENU as { view, list } (`${view} ${list}`)}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved, plus the list -->
					<li><a href={resolve('/[locale]/[...path]', { locale, path: viewById(view).path }) + (list ? `?list=${list}` : '')}>{list ? m.systems.sections[list] : said(viewById(view).title, locale)}</a></li>
				{/each}
			</ul>
		</details>
	</div>
</details>
