<script lang="ts">
	import { said } from '../languages/plaza.ts';
	import type { Locale } from '../contracts/locales.ts';
	import type { PageContext } from '../page-context.ts';
	import { say } from '../talk/sayings.ts';
	import { TALK } from '../waystation/talk.ts';
	import GameScreen from './GameScreen.svelte';
	import Talk from './Talk.svelte';
	import TalkChoices from './TalkChoices.svelte';
	import TalkScripts from './TalkScripts.svelte';

	/** The easels of the plaza, as long as nobody can send a photo. */
	let { title, language, page }: { title: string; language: Locale; page: PageContext } = $props();
	const plaza = $derived({ href: `/${page.locale}#island`, words: page.m.talk.plaza });
</script>

<TalkScripts />
<GameScreen form="talk" {title} back={plaza}>
	<Talk who={said(TALK.photos.who, language)} pieces={say(page.m.places.photos, language)} {page}>
		<TalkChoices label={page.m.talk.choices} choices={[{ ...plaza, go: true }]} />
	</Talk>
</GameScreen>
