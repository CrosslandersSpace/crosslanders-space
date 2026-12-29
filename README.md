# Crosslanders’ Space

Web application. Approved architecture: SvelteKit / TypeScript / Cloudflare Workers / Supabase PostgreSQL. CDB is the sole game-data construction pipeline: this repository checks and projects its export and never interprets original game files.

## Development boundaries

- Synthetic fixtures only in this public repository. No game originals, private exports, credentials or unapproved assets.
- No deployment, DNS changes or paid cloud resources until separately approved.

| Step | Content | State |
| --- | --- | --- |
| V0-A | Application shell, locale routing, view registry, checks and build | implemented |
| V0-B | Manifest and typed import contract | implemented |
| V0-C | PostgreSQL store: staging, checks, atomic switch, rollback, withdrawal, access rules | implemented; tested in an in-process PostgreSQL and, in the CI, on a PostgreSQL 17 server. Not tested: Supabase itself. No project exists, and nothing has been loaded into one. The commands for a release run against throwaway databases only |
| V0-D | Pages from the store | all pages and both searches can read a published release; tested like V0-C, with real parallel connections and logins. Not tested: Supabase and its pooler, the connection from Cloudflare Workers (Hyperdrive). Kept pages are built and off, see “Kept pages” |
| V0-E–F | Integration and update verification | not started |

The site shows invented sample data unless a store is configured, and none is. Pages without a source say so.

## Commands

Node 24 or newer.

```
npm ci
npm run dev
npm run check      # types
npm run lint
npm test
npm run build
npm run import:check -- <package directory> [--manifest-sha256 <approved hash>]
npm run release    # loading and publishing: shows its commands
npm run rehearse -- <package that is public> <package that follows>   # all of that on this machine, for practice
```

`import:check` reads a private export package and prints a report as JSON. It writes no records. Exit code 0 is accepted, 1 rejected, 2 held for a decision. Do not commit its input or output. `npm run release` is described under “A release, step by step”.

## Layout

| Path | Content |
| --- | --- |
| `src/lib/contracts/` | Locales, views, web records and links: what the website may know |
| `src/lib/server/read-model/` | Data for the pages: `read.ts` makes a page from a `PageSource`, which is the sample in memory (`memory.ts`) or the store (`postgres.ts`) |
| `src/lib/server/editorial/` | The articles of the editors, and what a release says about the things in them |
| `src/lib/records/`, `src/lib/boards/`, `src/client/` | The reader's own records and boards: the rules, and the script in the browser |
| `src/routes/` | The way from `/` to the language of the browser (`browser-language.ts`, English if the site has none of its languages), and one route for all views, resolved by the view registry |
| `tools/importer/` | Package verification, private source records, projection, final guard, loading into the store |
| `tools/editorial/` | The list of what editors have to read again |
| `supabase/migrations/` | The store: `ops` and `staging` are private, `game` is what the website may read |
| `tests/` | Tests and the fixture builder, with invented names and numbers |

## Languages of the game texts

A text that is missing, blank or the same as the English one says nothing about the thing it belongs to: it never keeps a thing off a page, a list or the search. What is unfinished or internal is withheld for reasons of its own, as before.

- One order for every text: the language of the reader, English, then the others as they stand in `LOCALES` (Japanese, German, Spanish, Spanish of Spain, French, Italian, Korean, Polish, Portuguese of Brazil, Turkish, Chinese in simplified and in traditional characters). `languagesFor` in `src/lib/contracts/locales.ts` is the only place that has it; the pages, the store, the importer and the search ask it.
- Each field for itself: a name can be in English and the description next to it in French. A hint that is finished and one with gaps are compared by the same order; in the same language the finished one is taken.
- A text in another language has that language in its `lang` and in words behind it (`ShownIn.svelte`). Nothing is copied into the language where it is missing.
- A record without a name in any language is called "Name not confirmed" with its number, is linked, and is in its lists after the named ones. No internal name takes the place of the name.
- A name that exists but is unfinished or internal in every language is another case: such a thing is in no list of names, not found, not even by its number, and not linked. The release has only `nameWithheld` for it, neither the name nor the reason; a list says how many things are not in it.
- A label without a name in any language is shown with its number and can be chosen like any other. Its number is good for one release, so the lowest ID that has the label stands in the address (`series:~123`).
- `game.search_entry` has the names as this order gives them. A release that was loaded before `PROJECTION_VERSION` 17 knows only English and Japanese there: load it again. Before 18 it knows neither who speaks in a quest nor who the settings for gifts name. Before 19 it has none of the facts under "Dyes, gifts, states and candidates". Before 20 it has no links from a dye to the items that have it at first, and none from an item to the quests with its recipe as a reward. Before 29 it has none from an item to the quests that it is used in or that may hand it out. Before 34 it has none from a thing to the item that unlocks it. Before 36 it knows nothing of what a level or a quest unlocks beyond published items. Before 37 it has no dialogues. Before 38 it knows no song: their pages have no player and the list of songs is empty.

## Search

`src/lib/server/read-model/search.ts` is the only place that knows how items are found. The common search and the items page use its interface `NameSearch`, so a database can take the place of the index in memory.

- Only names for readers are searched, in all languages. If the name that was found is not the one on the page, the result says it with its language. What has no name in any language is found by its number, and is at the end if nothing is typed. Withheld texts are not in the projection and cannot be found.
- `searchKey` makes equal what people type in another way, for the comparison only: width, compatibility forms, case, accents of Latin letters, hiragana and katakana, forms of quotes and hyphens, the middle dot, and spaces between characters of scripts without spaces. The words shown stay as in the game. Voiced and small kana, the long-vowel mark and variants of ideographs stay different, because they tell words apart. The keys are stored with a release: one that was loaded before `PROJECTION_VERSION` 28 has the old ones, so load it again.
- If nothing is found, up to five names that are written nearly like the text are suggested (`near.ts`): with one error from three letters on, with two from seven on, for texts of up to 40; only those with the fewest errors, in the language of the reader if there are any, else in English, else in another one. Here small kana count as large ones and long-vowel marks for nothing. They are called suggestions, are not counted, and lead to a search for the name without other conditions. Only the side on which a thing is placed is kept: with it, names of things on that side are suggested and no others. This asks the store once more, and only then.
- The list of the quests and the filters of the guide lists suggest names too (`NearNames.svelte` for all of them), but only names that find something in this list by the same way: `fits` of a `NearQuery` says which of the things with such names do. What only meets a condition stays apart here as well. A list that has no such name still leads to the common search with the text as it was typed.
- The common search covers what has a page of its own and can have a name: items, quests, people, recipes, landmarks, tournaments, shared goals and bounties. A recipe is found by the name of its product. Tutorials and announcements have no name and are not found.
- `store-search.ts` answers the same interface from `game.search_entry` with the rights of a visitor. The items page and the common search use it when a store is configured, over the same connection and in the same release as the rest of the page. It compares by plain text functions, never by patterns, and reads all names of the release for each question: under row security PostgreSQL uses no trigram index for this role, so none is made. The index `search_entry_by_entity` has the names in the order of the entities, so that a letter that most names have needs no sorting.
- Every answer names its release, and links to later pages carry it. If the release has changed in between, the list starts again at its first page and says so.
- Order (`PLACES`): a whole name; then a beginning of a name or of a word in it; then any other part. Within each of these the name that the reader sees comes before an English one, and that before one of another language. In a script without spaces every part counts as a word. Then the ID, so the order is complete. A result that is there for a name in another language says that name and its language, also above a list that is narrowed by name.
- The conditions are all in the address; categories are named there by their English name (`plainKey`), because label numbers change with a release. For the same reason no form and no result shows such a number, only the running text of a page, which speaks of one release: a category without a name in any language is called that. If one group has several, they are not offered, because nobody could tell them apart, and the form says how many. Their addresses go on working.

## Rules of the pages

The aim is WCAG 2.2 AA. `tests/app/accessibility.test.ts` renders whole pages and holds the rules that a test can hold. Add every new kind of page to its list of addresses. `tests/browser/reading.test.ts` looks at the built pages in a browser: contrast as it is drawn, nothing cut off or wider than the screen at 320 px, with letters of twice the size and with wide spacing, the size of targets, the way of the keyboard, and that nothing moves when the script starts. A new kind of page belongs in its list too. What a screen reader says, and how Safari behaves, no test here can show.

- Pages are finished HTML and work without a script (`src/routes/+layout.ts`): forms, links and `details` do the work. The only script is that of the reader's own records and boards, see below.
- One state has one wording. The words for what is not confirmed, not stated, not interpreted, inferred, a candidate, a conflict or not applicable stand in `src/lib/messages-states.ts`, and the other interface texts take them from there. “Not stated” is only for game files that were read: a field that this version of the export does not have is “not confirmed”. `wording.test.ts` looks for second wordings, and for a text that is sure in one language and not in the other.
- Every text of the game is shown through `GameText`, `TargetLink`, `HintText` or `WordText`, because these state its language. Words of the interface never stand inside an element with the language of the game, and a text made of parts gives each part its own.
- Light and dark follow the setting of the device, by `src/app.css` alone. Every colour has a name and a value in both schemes; the test holds the contrast (4.5:1 for text, 3:1 for the edge of a control and the focus).
- What holds for many entries is said once, above them. Each entry keeps a short mark for its state: a filled-in hint, for example, says so itself.
- Large numbers go through `Digits`: they are shown in groups, and a screen reader gets the number of the data. IDs never do.
- One `h1`, no level left out, and no heading inside a list entry: the title of a part of an entry is a `p` with the class `part`. A heading says something in words, not only a number.
- Each `nav` and `form` of a page has its own name. An address with `#…` leads to an ID that is there. The order of the page is the order of the focus; nothing has a positive `tabindex`.
- A form that searches or narrows, and the steps of its results, lead to `#found`, which is where the results begin. Otherwise a reader would be before the form again, with nothing on the screen of a phone that has changed.
- Two entries of a list with one name have their number beside it. A `summary` or link that comes up several times with the same words says in `raw` what it is of.
- What the script shows at its start (`data-when="on"`) has its room before that, so that nothing moves. What it needs many times on a page stands there once in a `template`: a browser looks through every field of a page when it is loaded, also those that are folded away, and lays the page out again for each folded part.
- What is chosen or open now has `aria-current`. What went wrong or changed is said in words, in the page and not only by a colour or a line.
- A link that stands alone gets the class `links`, or is in a list that has it: its target is at least 44 px high. So is that of a `summary`.
- Lists without markers use `list-style-type: ''`, not `none`, with which Safari no longer calls them lists.

## Quests and their connections

- A connection has a kind and a direction, both said in words: needed for completion, step of a guidance, the story goes on, listed at a level. One of a kind that the site does not know is shown as such. None of them is a condition to accept a quest.
- The page of a quest shows its connections in both directions. Each is stated once, by one of the two; the other end is found like every link back, in `game.reference`.
- A guidance joins its quest with each of its steps, never the steps with each other. It only points to them: on the map its lines have a ring at the quest that it points to and no arrowhead, and they move no quest into another column. An arrowhead is only for what needs another quest or leads on in the story. A stage that names no quest stays in view. Words about days (`calendarGuidance`) are wording only: they join no quests and are no number of days. They and the levels are never drawn, only said on the page of the quest; the page of the levels names the quests of each level.
- Who speaks in the texts of a quest (`speakers`) is no statement about who gives it. The two stand apart, on the page of the quest and on that of the person. A speaker that is not known is counted. Where a dialogue calls a speaker something else than the name of the record (`words`), the page shows that word beside the link and says that it is the name in the text: it never becomes the name of the record, and a record without a name stays without one.
- The later references for the giver and the targets (`tools/importer/named-refs.ts`) say what older fields say in part. A page has one of them. If they name different things, the package is held.
- Who the settings for gifts name for a progression (`holders`) is shown only besides its person, and called no more than that.
- A field that is absent is not in the release, and the page says so. null means that the release states none.
- The page of a quest has a sentence for each reason why something is not there, and they are never joined: the files were read and name none (`noneInFiles`), or this release does not have the field (`notInRelease`). What stands there and could not be read or confirmed says so in its place.
- The map (`/guide/quests?map=<quest>`) shows one connected group as a drawing and as a list that says the same. `quest-graph.ts` puts a quest into the column that the longest chain of arrows leads to; quests of one column have no order, and quests that lead back to each other share one. Quests without a connection stay in the list of the quests.
- `quest-drawing.ts` works out the drawing on the server, as numbers of an SVG: no script, and no styles that the headers would refuse. Letters, patterns and the ends of the lines tell the kinds apart, never a colour alone.
- No export states where the story goes on. Only invented quests have this kind; the articles of the editors say it, see below.

### The dialogue of a quest

Readers can read the conversations of a quest again at `/dialogue/<quest>`, linked from the quest, from who speaks in it and from the articles that name the quest.

- **Import.** `dialogues` has the course of the conversations and `dialogue_texts/<language>` the texts. An export has both or neither. The keys, the names of objectives and the names of gaps stay in the importer (`tools/importer/dialogue.ts`): the site gets numbers that hold within one quest and release. What only the game can fill in or draw is a piece with a word of a closed list (`PIECES`), never a guess. Styles are left out, and the page says so.
- **Store.** `game.dialogue` has one row for each quest, `game.dialogue_text` one for each quest and language. Only this page reads them: nearly always the dialogue and two languages, the others only for lines that both of these lack. Each line falls back for itself and says its language; if all are in one other language, that is said once.
- **What is not proven is said where it matters:** at the conversation (its place among the objectives of its stage, which variant a player gets), at its beginning, at a part that nothing is known to lead to, and at the line behind which it goes on somewhere. `src/lib/dialogue.ts` lays out the parts. It puts behind a line only what this line alone leads to, and behind a choice what all of its answers lead to and nothing else; numbers of parts only serve to find them. A dialogue of which no line can be shown in any language has no page and no link.
- **Spoilers.** Every conversation is folded until the reader opens it. No line is in a title, a description, a list, the search of the site or the data of another page. The search within the dialogue counts and links matches without quoting them. `data-nosnippet` asks search engines for the same.
- **Original and ours.** Only original words stand behind the coloured edge (`.said`). Who speaks, answers, notes and ways on stand outside of it, and marks in it have square brackets.
- **Withdrawing.** The field `dialogue` of a quest withdraws the whole dialogue and leaves the quest; withdrawing the quest withdraws both. A withdrawn name of a person takes the word that the dialogue has for this person with it.

## Articles

- An article belongs to the website, not to a release (`contracts/articles.ts`). Its structure, with an ID for every section and block, is the same in all languages; the words of each language stand beside it and have a revision and an approval of their own.
- `server/editorial/source.ts` is the only way to the articles, and gives out approved words of the present revision only. Without an approved Japanese original nothing of an article leaves the server. Where approved articles will be stored is not decided, see “Where articles are kept”. Beside a store there are none; the invented ones are only shown with the invented data, and are called samples.
- Things of the game are named by their ID and get their name from the release, in the language of the reader. A block for a fact shows what the release of the page says; for the objectives of a quest that is their kind and the number that the quest log counts to, as on the page of the quest. If the state of the fact is another one than when the article was approved, or its record is gone, the block says that instead.
- A text names in `rests` what it was written from, as it was then: a fact of a record, or a text of the game. Besides the facts that a block can show, these are the prices and all ways to get an item, the shop of a merchant with its goods, and the rewards of a quest or a progression (`SOURCE_FIELDS`). If a fact has changed or its record is gone, the text is not shown. Lists without an order are compared without one, and the items that meet a described condition are left out, because a new item is no other condition.
- What a release says **more** of a fact is no change (`differenceOf`): a field that did not exist, a value where there was a gap, another entry in a list that only has what is proven so far (`things` and `numbers` of an objective). The text stays, and the editors get it as `new_information`. Another value, a value that is gone, and one more or one less in a complete list are changes. So is a value for a fact that had none at all, because then the text was written from the gap. A label that has no name in any language is only compared as such: whether it is another one cannot be seen. A fingerprint names its fields, so it needs no version; for that a field of `sourceFactOf` must not be renamed or left out later: every text that rests on it would be a changed one.
- Labels are compared by their English word, because their numbers change with every release; a fact with a label that has none cannot be compared, and its text is not shown. `blocksToReview` lists such blocks for the editors, see below.
- A text of the game is named by its key and language, with a digest of it, never the text. **The site cannot see that it changed**, because a release has no keys: it goes on showing the block. Only `articles:review` can, so it has to be run on every export before that is published. `seenIn` gives what an article has to say in `seen`.
- Where the story goes on is said by an article, as theirs and as no condition. Nothing else about the order of quests can be said in a block.
- `confirmed` of a text or a connection says whether the editors have a source for it. If not, the page says that it is not confirmed.
- The beginner guide (`/guide/start`) has its places in a decided order. What a reader chooses is in the address and is not saved.
- The questions on `/community/questions` that this site answers itself are articles too: the title asks, the summary answers, and `sources` names at least one record where a reader can look it up. Words of players are never articles. Their part of the page says that it is not open, and has nothing to press.
- An article about the world and the story (`/guide/world`) can have steps, in an order and a number of its own. A section of a step is on the page only if the reader has chosen that step or a later one. What is not chosen is not looked up, so it is in no part of the answer; the articles are in no search. The title and the summary of an article, its sections without a step and the names of its steps are seen by everybody, and their editors have to keep them free of spoilers. IDs are seen too.
- The pages make no chapter and no order of the story out of the data.
- `npm run articles:review -- <package directory> [articles.json | folder]` lists the parts of articles that an export changes, with the reason and which of `rests` it is, from 1: a fact that is another one (`changed`) or whose record is gone (`gone`), a text of the game that is another one (`text_changed`) or is missing or withheld (`text_gone`), a thing without its name (`name_gone`), and new information that hides nothing (`new_information`). Below each part it names the fields. It reads the export only, not what an operator withdrew from a loaded release; the pages know that themselves. It prints IDs and codes only, writes nothing and changes no article.

### Where articles are kept

The place where approved articles are stored for good is a choice of the Owner. What does not depend on it is here: `server/editorial/stored.ts` has the contract of such a place (`ArticleStore`) and the rules for what readers see of it. **The site uses none yet**: `src/hooks.server.ts` still has `noArticles` beside a release.

A store only gives back everything that is in it: for each article its revisions, each with a structure and the words of its languages, and its decisions in the order in which they were made. The rules are the same for every store:

- Two decisions are needed, and neither stands for the other: the **approval** of the words in one language, and the **publication** of the revision. A decision is about one content, which it names by a digest (`contentOf`). If something is changed afterwards, the decision is not one about that.
- The newest revision that was ever published is shown, with the languages that are approved. The published one stays while the next one is written and approved.
- The approval of a translation is one of the structure, the original and the translation together. A corrected original takes the translations with it until they are read again. A translation of an older revision is only called out of date; its words do not leave the store.
- A **withdrawal** is a decision too, and holds whatever the content is. Without the publication or the approval of the original there is nothing of the article, and **no older revision comes back** instead: what it says may be the reason. To go back to it, publish it as a new revision.
- What cannot be read is left out. If a decision cannot be read, the whole article is, because it may be a withdrawal. A place that does not answer is an outage (503), and never “there are no articles”.
- `openArticles(store)` is for **one request**: it reads once, so a page is of one moment. Its `mark` is a digest of everything that readers may see. Kept pages have it in their key, see below.

A new store is added to `PLACES` in `tests/fixtures/article-store.ts`, and has to pass `tests/contract/article-store.test.ts`. There is one for a folder on this machine, `tools/editorial/folder.ts`, for the tools and the tests. The site cannot use it, because it runs where there are no folders. It refuses a folder in any repository.

```
<article>/<revision>/article.json          the structure: view, place or topic and steps, summary, sections
<article>/<revision>/words.<locale>.json   title, titles, texts, steps
<article>/decisions.jsonl                  one in each line, the newest last; `at` and `by` may be added

{"revision":1,"about":"approval","locale":"ja","given":true,"content":"<digest>"}
{"revision":1,"about":"publication","given":true,"content":"<digest of the original>"}
{"revision":1,"about":"publication","given":false}
```

`npm run articles:list -- <folder>` says what readers may see of each article, and prints the digest of everything that can be decided about. It writes no decision: that is done by hand, by who decides.

Not here: a register of what each sentence is based on and of the rights to it, a screen for the editors, and a check of who made a decision.

## Rules of the import

- **Rejected**: wrong size, hash or count, missing or unlisted files, missing datasets, contradictions.
- **Held**: unknown dataset, format, version, language or value; a list of changes without its base or without a full package to compare with; empty datasets; exceeded limits. Nothing is projected.
- Unknown fields are reported and dropped. A field reaches the website only if `project.ts` writes it.
- Nothing is missing in silence. A dataset that the schema does not have yet, a field that no record has, and texts without a record are warnings, because the pages would only have a gap. The commands say what every code means (`explain.ts`; a test asks for a sentence for each) and count what was left out on purpose.
- `VERIFIED_SCHEMA` is the newest schema whose real export was compared with the definitions here, field by field, and looked at on the pages. A newer one is loaded with a warning. Raise it only after that, and say there what the schema changed.
- Only a `resolved` reference has an ID and can become a link. Any other state is shown as not confirmed.
- A missing quantity is not confirmed. It is never 0 or 1.
- `maxStack` is a limit in the game files that do not say of what: the size of one stack or the most a player can hold. `checkedLimit` says it: `confirmed_source` was read from the program of the client (over all bags of a player; storage furniture and the server are not in it), `confirmed_observation` was seen in the game. Without it the page leaves both open. Its day is that of the report, not of the look into the game. One such item says nothing about another.
- `seenInGame` has what somebody saw in the game of a part of a record (`src/lib/contracts/seen.ts`, `tools/importer/seen-source.ts` and `seen.ts`): one question with its answers, each with what the files say to the same and the day of the report. It stands beside what the files say and changes nothing of it. Its place, level, text or other thing says what it is about, and it says nothing about others. In a `conflict` both are shown and neither is called checked. A new question, state, field or word holds the package; an answer that contradicts itself or the record is refused, and so is a package that counts another number of answers. The words of `stated_source` have no language, because the export names none. Every question has a sentence in `messages-seen.ts` and a place on the page: `tests/app/seen.test.ts` looks for each of them.
- What the program of the client does has one wording on every page, `program` in `messages-states.ts` ("read from the game client"): the limit of an item, the menu for gifts, the step of a tool, the side of a placed thing, the limits per day of a role, and the number that the quest log counts to. It was not seen in the game and is no rule of the server.
- `required` of an objective is what the quest log counts to. With `client` the game files state no number and the program takes this one, so the page says both and never shows it like a number of the files.
- Every reference keeps its state up to the page: `not_given`, `unknown`, `not_read`, `several`, `no_text`, `unavailable` and `unresolved` are different things.
- `things` and `numbers` of an objective are only what is proven: an empty list is no statement that there is no further condition. A number whose unit is `unknown` is shown without one. The thing of a minigame has a name in the game files and no ID: the page says that a thing is named that has no page. `players` counts oneself too.
- A hint with gaps is a template, not a text. Only `fillTemplate` completes it, and an incomplete hint is marked.
- A localization key whose English text has an unfinished marker is hidden in every language. Its state and the state of each language's own text are kept apart, without the text. Both are read anew on every import.
- Labels of tags are numbered per release. The number is not an ID.
- Internal names stay in `tools/importer/`. The guard refuses a projection with any text outside the text rows that is not an ID or a word of the contract.

## Game systems

Buildings, placement, footprints, mounts, emotes, houses, resources, places to gather and offerings are facts about an item (`WebItem.systems`), a festival is one about its progression. Only a guild role is an entity of its own. The code is in the files named `systems`, the lists in `src/lib/server/read-model/systems.ts`.

- Every value is a `Claim`: a value with its state, or a state without a value. A page shows a candidate and a conflict in words.
- What the export only infers (footprint, season, look, cost and contribution of an offering) holds the package if it comes as confirmed.
- A reason that the site has no words for is reported and dropped; the state stays.
- The search for items can be narrowed to what takes a dye (`dye=stated`): some setting of the thing has a place for one (`takesDye` in `search.ts`). A thing that only is a dye is not among them. It is offered only if the release has such settings, and nobody has tried the dyes in the game.
- `order=name` puts the results of that search in the order of the names that the reader sees, by code points of the search key: then a store and the memory cannot differ, and no collation of a server has a part in it. Kanji therefore do not stand by their readings, and the page says so. What has no name comes last. The order is no condition, but an address with it is a search like any other.
- The side of a placed thing is `read_in_client` where the program of the game client was read: it says where the client puts the thing, not what the server allows. Older exports only infer it. The search for items can be narrowed by a side (`side`) only where it was read, and offers this only if the release has it. No release from before `PROJECTION_VERSION` 30 has it. A thing without a tag for places can have a side as well. `not_placeable_in_client` is a thing that the program of the client does not let players place: no side, and no `side` finds it.
- What can hold a placed thing (`Placement.support`) is there from the first export that read it in the program of the client. It is what the client lets a player do, so the claim stays a candidate, and a confirmed one holds the package. Without it the page says that it is not confirmed whether a thing for the ground may stand on furniture.
- A footprint is in cells of the placement grid, not the size of the model. Which number is which direction is inferred (`inferred_from_originals`) or `read_in_client`; only the second may come as confirmed, and the page says which it is. Neither was checked in the game. Shape and turns are there together or not at all: where they were read in the client the page says them with that basis, and that some menus or places may not allow turning; elsewhere both are not confirmed.
- An item and the dye that it unlocks often share an ID. The export then names the record itself, and the page says that the item gives its own color (`own_colour`) instead of leading to itself.
- An item that unlocks others names them (`unlocks`), and from `PROJECTION_VERSION` 34 on the page of the unlocked one names it as well.
- A season is a classification, not a period. A tool is a setting of the thing that is harvested, not a need of a resource. Its `steps` say what the client does with a lower step of the tool: `required` refuses, `better_with` only gives a hint, null stops nobody.
- No file states how a single mount moves (`mount[].movement`). The page says so, and that it is not confirmed whether they differ; never read the gap as "all the same". `not_recorded` is a mount or a version that nobody looked at, and is shown as nothing. A value there would be news and holds the package.
- An emote shows how it plays and the lengths of its parts, from the first export that has them (schema 62), as values of the files that nobody checked in the game. It also shows how many take part and that it is set to follow music, where the files state it, and the list can be narrowed by both. Of the other emotes the files state nothing, so the page says nothing: not that one person is enough. Left out on purpose: what a mount says about its files, which does not tell how it looks.
- The number of a reward entry is raw: it is never shown as an amount. The numbers of an offering are never added up.
- A text of a role has gaps. From `PROJECTION_VERSION` 32 on the site fills those for the role's own name and its three limits per day (`ROLE_GAPS`), underlined and in words as filled by the site; the stored text keeps its gaps. Any other gap stays visible, and the page says so. The limits are what the program of the game client shows: the page says that nobody confirmed whether the server keeps to them. A role whose limits were not read says that, and its text keeps those gaps.
- The lists come from the same source as the page around them, so a list of the sample cannot stand beside a real release.

### Dyes, gifts, states and candidates

Facts that later exports add to records (`src/lib/contracts/details.ts`, `tools/importer/details.ts`). They are claims like those above.

- An item without dye settings, or with a tag about dyeing, is never called undyeable: the page gives the reason and says that it is open. An item without the field `dye` gets no sentence at all. What the numbers of the parts mean is not confirmed.
- The experience for gifts is a table of numbers of the files. How they combine and what the server gives is not confirmed, so nothing is calculated from them.
- The texts about the state of a progression are shown by list and level. Which list is used when is not confirmed, and none says how things are now. The raw number beside them is not taken over; one that is not 1 to 4 holds the package, because it was read wrongly.
- That a level lists a quest, a word such as "daily" in a name, and the label of a recipe are candidates of a quest. The condition, the rule and the time stay "not confirmed"; a value there would be news and holds the package.
- The page of a dye lists the items that have it at first, and the page of an item the quests that have its recipe as a reward (`default_dye`, `recipe_unlock` in `references.ts`), the second as candidates.
- The texts about a state and the words for speakers have no public ID. They are rows of `labels`, numbered for one release.

### Marks, conditions, lengths and activities

The facts that exports got last (`src/lib/contracts/recorded.ts`, `tools/importer/recorded-source.ts` and `recorded.ts`). Absent means that the export has no such field, and the page says so. null means that it says nothing about this record, which is never a "no".

- A condition for buying, the time until a resource is there again, the beginning and the end of a festival, the condition for discovering a place, and the state that holds now have no value in any export. A value there would be news and holds the package. The page gives the reason why there is none.
- "Tradable", "not tradable" and "cooperative source" are names of tags. The page calls them that, and shows both if the settings of an item differ. `giftMenu` says whether the client offers the item in its menu for gifts; then only selling and what the server allows stay open. Without it, all of it does.
- The length of a festival comes from texts, and the page names the kind of text. Nothing is calculated from it.
- What a tournament, a tutorial or an announcement says about an activity is shown as the place on its page where it stands. An announcement can also have the text of a sign that belongs to it by its name; then the words of the sign stand there, as a candidate. The reader of the import refuses a text of any other record.
- The states of a guild have to be those of the texts of the same record; otherwise the package is rejected.
- The box in the settings of a landmark is never called the area of discovery, and its sides have no direction. A text about discovering in general leads to the tutorial that has it.
- That an objective is named as a check of a membership is a candidate of the quest, and no condition.
- Whether a character is a person or a spirit is confirmed only by a text of the game; a tag or an internal name gives a candidate. A record with both holds the package, because how to show that is not decided. If the export left it out, the page says nothing.
- A relation of two characters is one reference and never says what they are to each other. The importer keeps it only if the page of the quest shows the same (`shownByQuests` in `lore.ts`); the rest is counted as `relation_not_on_quest_page`. Others with the same name are only counted.
- What the export calls connections is on the pages already, so it is only checked.
- How the game itself has placed furniture in its set pieces is a count and always a candidate. It never reads as a rule or as something that players can do.
- What the game client does with a value (the checks before something is handed in to a tournament, the points of an offering on its screen, the tests of a tutorial) is said as that: no rule of the server. The checks come all together or not at all, and a tutorial is confirmed only when every test was read. null means that nobody has read it.
- What the game says about using an item, and when one looks at it, is shown as words of the game, never as our description. Many items share such a text, so it is stored once, as a word (`label`). A candidate means that only the text states a use. A text that the page has as the description already is not repeated. None of this is in the search.
- An objective can name items beside its target: what it is done with, and what it may hand out. The second comes from a table of rewards, so it is always said to be possible and never promised. The export leaves the field out where there is nothing to say, so the site does not tell that from an older export.
- Quests of one festival with the same name share a line. They stay quests of their own, each with its page, its number and who gives it.
- A quest that the game client treats as a festival quest is said to be treated so, not to be one: the client does it with other activities too. A festival is named only where the export has a likely one, always as a candidate, and never with dates. A quest without the field is not said to be always there.
- Where only a text of the game says for whom an offering is, the page says that. If its level is not the one of the settings, both are shown and nothing is corrected. The level that seems to give an emote is joined to it by names alone: always a candidate, else the package is held.

### Sources, uses and stations

`sources` and `uses` of an item and `stations` of a recipe (`src/lib/contracts/item-links.ts`, `tools/importer/item-links-source.ts` and `item-links.ts`) have only what no other field of the export says, so the page adds them below the lists that it has (`ItemLinkList.svelte`).

- An unknown kind holds the package. So does a confirmed claim of a kind that is only ever inferred, or of a yield that only tags select. A station is always a candidate.
- null means that there is nothing more to say, never "none". A claim without a value has a line only where the page has no other way or use, and only if its reason says more than that nothing is stated.
- `entries` counts entries of the game files, also of things that are not published; there is no list to link. `published` counts the items of the site that meet a condition, of which the item gives one kind.
- Ten of a kind are open, the rest is folded behind its number.

### Buying, selling, exchanging

- `/guide/economy?list=goods` has every thing that merchants offer or take, or that gives something when sold. The choice (`kind=deal:…`) says which of these; without one an entry only says what there is and how many offers, so that a price to pay and what a sale gives never stand side by side.
- "Exchange" is only what the data states: an offer asks for the thing itself, or for something of which the thing is one (a choice of its own). Which things the game calls a currency is not decided here.
- An entry has at most three offers (`PageSource.goods`), the first ones of the data and not the best ones; the page of the item has all.

### Currencies

- `/guide/economy?list=currencies` has every thing that a merchant takes as payment, with the number of these merchants and the ways to get it. A currency without an ID is only in the choice above the merchants.
- The list of one currency (`?list=<id>`) says above its merchants how to get it and what it is for (`read-model/currency.ts`): of each kind the number of all entries, at most six of them, those with different names first, and a way to the whole list on the page of the item. The prices stand with the merchants only. The page says this once, on the first page of the list and before it is narrowed.
- Only the first 50 entries of a kind are looked through. If none of them says what it is about, the page says that of these entries, not of all.

## Narrowing lists

Long lists of the guide have a form (`ListFilter.svelte`): a text, what the text names, and marks such as a kind or a tool. Everything is in the address (`q`, `by`, `kind`), in words that are the same in every language and release. `src/lib/filters.ts` has the lists and ways, `src/lib/server/read-model/narrow.ts` the rules, `outline.ts` and `store-outline.ts` the same facts from memory and from the store.

- What a record names and what only meets a condition of it are two ways (`material`, `material_condition`). Never join them: a possibility is not a stated use.
- Tutorials have no names, so their list has no field for a text. Houses, mounts, guild roles and announcements have no form: they are few, or nothing about them is known that would narrow the list.
- An option says how many entries it would leave. A mark that this release does not have is left out, and the page says so.
- The marks of a list are asked for once in a release and kept (`CategoryCache`).
- A link from a list with conditions carries them as `from`; the page behind it leads back to the list as it was. `src/lib/back.ts` accepts only lists of this site. A quest passes it on to the quests it links to.
- The list and the map of the quests have an address of their own (`quest-address.ts`: `kind`, `giver`, `linked`, `goal`, `unlock`, `q`, `by`, `map`, `only`, `opens`) and lead back in the same way.
- The list of the quests finds what an objective names itself (`by=goal`) apart from what only meets a condition of one (`by=goal_condition`), and leads from one to the other. The levels of a person are found by the name of the person. The kind of an objective (`goal`) and the name can belong to two objectives of a quest, which the page says.
- What a quest unlocks (`unlock`) is never a reward that the files name: `recipe` is a reward that stands for a recipe, a candidate; `completion` means that another quest names it for its completion, which is no condition to accept that one. `by=unlock` finds the item that such a recipe makes.
- `?opens=all` leads from what is unlocked to what unlocks it (`read-model/openings.ts`, `openings.ts` in the contracts and the importer). A feature has no public ID: it is known by the number of its label, also if the game has no name for it, and its key stays in the package. A level states what it unlocks. A quest only lists it, so that is a candidate; an export that states it as confirmed is held. Where nothing says what opens a thing, the page says that and nothing else.
- A gesture whose condition names the same level as the text of that level has it as sure. A level that only the condition names is what the game asks for (`level_unlock`), and never sure.
- The tests named `G07-T: ...` and so on hold the acceptance sentences of the screen specification, on the invented world of `tests/fixtures/guide.ts`.

## The reader's own records

What a reader notes (obtained, owned, unlocked, learned, favourite) is only in the IndexedDB of the browser. The server never gets it, so nothing of it can be in an answer, an address, a log or a kept page.

- `src/lib/records/`: `model.ts` says what can be noted about which type, `store.ts` is the database, `backup.ts` the file and the comparison with it. `src/client/` is the script. `RecordScript.svelte` loads it, as one file of its own.
- The HTML of the server has every control, hidden, and the reason why records are not possible. The script takes the reason away only when the storage works. So a page without JavaScript or storage works as before.
- Nothing noted is a missing field and never `false`. A record belongs to a type and an ID. An ID that a later release does not have stays, and is shown as such. So does an answer to a question that its type no longer has.
- `axesFor` in `model.ts` is the only place that says which questions a thing has. `overview.ts` counts and narrows: nothing noted is counted apart, a share is one of the things that the present data has, and there is none if the whole is not known.
- What was noted as “no” and what nothing is noted about are two lists with headings of their own (`openOf`, `RecordOpen.svelte`), of everything, of a category or of one collection of the game. The second is never called missing, and neither says that a thing can be obtained. A list of everything has pages (`src/client/paged.ts`); only the rows of one page are made.
- Taking back a step for many things leaves every answer that was changed since, and says how many.
- A write counts when its transaction is complete. A change names only its own field, so that two tabs do not overwrite each other.
- I03V asks for the names and categories of all things (`/<language>/names`) when the reader opens the list of records or chooses a file, whatever is noted or in the file. It is the same request and the same answer for every reader. What has no name in any language is in it without one. Of a thing with a withheld name there is only the number, so that a record of it is not called gone; it is in no share and has no link. Never ask for the names of single things: that would tell what a reader has.
- I01V narrows the results of the search by owned and obtained (`narrow.ts`, `RecordNarrow.svelte`). The server searches, as always, and `/<language>/found` gives all results at once, made by the same code and in the same words as the pages (`src/lib/server/found.ts`). It is the largest answer of the site, so its names, facts and labels are each read by one statement for all results (`allNames`, `RESULT_FACTS_OF`); `plans.test.ts` holds that none of them reads a large table as a whole. It is never kept: like every search it says `no-store`, whatever its address has. Its address has the conditions of the page and nothing else, so the site can tell that somebody narrows, but not to what. The script leaves out what does not fit. `fitting` in `overview.ts` is the rule: nothing noted is an answer of its own and never “no”. The choice is in the `sessionStorage` of the tab, the open page of the list in the state of the history entry; neither is ever in an address.
- A backup is read as a whole or not at all. Then the page shows what it would change. Two different answers are chosen one by one; there is no rule for all of them, because that is an open decision of the Owner. If another tab changes something meanwhile, the comparison is made anew.
- To change the format: a new version, and a step from the one before it (`STEPS` in `backup.ts` and `store.ts`). Never change a step that was published.
- `tests/browser/` tries all this in Chrome or Edge, at 320 px. It runs with `TEST_BROWSER=1` after `npm run build`; `TEST_BROWSER_PATH` names another browser. The job `browser` runs it with the Chrome of the runner.

## The boards of a reader

A board (`/items/studio`, I04V) is a plan of the reader: items, dyes and homes put together, in groups and an order of their own, with notes. The rules of the records hold for it too: only in the IndexedDB of the browser, hidden in the HTML until the storage works, a step counts when its transaction is complete.

- `src/lib/boards/`: `model.ts` has the steps, `store.ts` the database, `file.ts` the file. The database and the file are not those of the records, so that a new version of one never touches the other. `database.ts` in `records/` and `file.ts` in `src/client/` are what both share.
- A step is a function from one board to the next, applied to the board as it is inside the transaction. So two tabs do not overwrite each other, and a board that another tab deleted does not come back.
- The same thing can be on a board more than once, for example in two colors. Each entry has a key of its own. What a later release does not have stays, under its number.
- A board is for decoration or for an outfit. The first has groups of the reader, the second is ordered by the part of an outfit that the release names. That two things have the same part is shown and not judged.
- Which dyes are offered comes from the settings of the thing (`readPieces` in `src/lib/server/pieces.ts`): the dyes that have the tags that a condition asks for, for each place that takes one. A condition with a part that is not known offers none. A dye on a board that the release does not have there stays, with that reason. Nobody has tried them out in the game, and the page says so.
- `/<language>/names` and `/<language>/pieces` are the same for every reader and are never asked for single things. The first is loaded with the page, the second when the reader opens the colors of a thing or the ways to get the things. Both are in the count `lists`.
- There is no picture and no address of one. The place for it is a box that says so (`.picture`). What a board says about a thing is found by its number, so a picture can come later without a change of the boards.
- All boards together are never more than one file can hold (`MAX_BYTES`), so that a file can always be read again. No other number is limited. How boards are kept in an account, shared or published is an open decision of the Owner.
- G08 and I04V lead from a theme to its items (`themes.ts`). The themes are the categories of the release, never a list of ours.

## The collections of the game

A card says what kind a collection is, in words of this site, and leads to the group and the category it is in (`CollectionPlace.svelte`). The list has pages, so only on that list `readPage` also gives the page of each collection that is named (`collections` of `PageTexts`). When a reward is given is not known, and the card says so.

## Landmarks, tournaments, tutorials and announcements

Entities of their own, in the files named `guidance`. They are definitions in the game files: not a tournament that is held, and not a message that somebody was shown. Exports need them from schema 58 on.

| Type | View | Said on the page |
| --- | --- | --- |
| tournament | G10 | Entry and rewards are candidates, quantities raw, the kind of a place inferred. Same titles are told apart by number and by what differs |
| landmark | G11 | Location, discovery and facilities were not read |
| tutorial | G13 | Texts by step and input. Description and hint cannot be told apart; there are conditions that have not been interpreted. For whom it is and which function it explains are not stated |
| announcement | G15 | Texts of the client, not the current announcements of the official site. No region; the period is not confirmed |

- `period` of an announcement is `not_read` when there is a number that nobody has interpreted. The page says that, and never that it is a period. The number is not in the export. A value for a region, a start or an end would be news and holds the package. What kinds of things a tutorial names (`features.named_kinds`) is checked and not taken over: it names no function of the game.
- The symbol of a button in a text (any element whose name ends in `icon`) becomes a marker such as `[button]` in the language of the text (`tools/importer/markup.ts`). It never names the button, and its path is dropped. Styles and other pictures leave nothing. A text with a damaged element is withheld, and the guard refuses any element or path.
- Every text with a gap is a template: a description as well as a hint. Its page shows the gap and says once what it is. A text that stays out is unfinished, internal or damaged; if no language can show it, the record has its field in `withheld`, and the page says that it is not confirmed.
- The description of a level is a text of the game: what it says about unlocking becomes no condition. If all levels of a progression have the same one, it is said once. A gift hint is no preference, and no item is linked to it.
- A name with a gap is an ordinary name, in the lists and in the search: the gap is shown as words of this site in the language of the name (`src/lib/contracts/name-gap.ts`), without what the files call it. Of a name with forms for a number (`plural`) the form for one is taken, or `other` (`tools/importer/names.ts`). A name that cannot be read is a missing name, not a withheld one.
- A text part `message` counts the messages of all steps of its tutorial.

## Goals, bounties, controls, settings, signs and phrases

In the files named `listed`, from schema 70 on (`PROJECTION_VERSION` 37). An older export is complete without them, and its pages have no such lists.

| Type | View | Said on the page |
| --- | --- | --- |
| shared_goal, bounty | G10, with a page of their own | What counts is a candidate, quantities are raw. The settings have numbers and mark none as the target, so none is named |
| control | G13 `?list=controls` | Keys at first, by device. Platform, part of the game, and whether a key is held are not stated |
| setting | G13 `?list=settings` | Options by the page of the menu. What is chosen at first is not stated |
| sign | G11 `?list=signs` | Its texts. Where it stands was not read |
| chat_expression | G12 `?list=chat_expressions` | Its texts. Which one is said, and to which emote it belongs, is open |

- `?list=events` of G10 has the announcements that say something about an event. They keep their pages in G15.
- A key has a word of a closed list (`NAMED_KEYS`). One without a word is left out, with the warning `unknown_key`. Options that are written into the settings themselves are the same in every language: they are labels in every language of the export, so nothing is marked as a replacement.
- Texts beside names, titles and descriptions (options, signs, phrases, words about a gift, names of a place) are labels with the key `phrase|…`.
- The words that the game shows with an item (`shown_terms`) are classes of the kind `shown_term`, so the search and its filters have them. An item without one says nothing.
- A relation that can tell what happens in a story (`spoiler`) is folded behind a sentence that says so. If the game files call a character a person and a spirit, the page has both, with what each rests on (a text or only a tag), and takes no side.
- `inferredFromGame` is what somebody saw of another record that works by the same mechanism. It is said as an inference, and what is open about the record stays open.

## Rules of the store

- `loadRelease` in `tools/importer/store.ts` writes an accepted projection as a new release. The database checks counts, references and texts, then the preview pointer moves in one transaction. The caller brings the connection; `tools/importer/cli.ts` is the command.
- Rows are written only by the functions in `supabase/migrations/`. No role can write a table, and a checked release never changes.
- The same fingerprint again writes nothing and switches nothing. A failed load leaves the active release alone and can be repeated.
- A switch names the generation it replaces. If somebody else was faster, it is refused.
- There are two pointers. The importer moves `preview`; only the operator approves a release and moves `public`. Visitors (`anon`) read the release that `public` points to and nothing else.
- Loading makes fresh planner statistics (`ops.promote_release`): without them a search over a full release does not finish in minutes. That function runs with the rights of its owner, the role that runs the migrations. This role must own the tables of `game`, or have `MAINTAIN` on them; otherwise PostgreSQL skips the tables, the load succeeds and searches stay slow until the server analyzes on its own.
- What names a thing on another page is stored once per release in `game.reference`, made by `src/lib/contracts/references.ts` from the same records that visitors get. The database refuses a reference that is not in its record. A new way of naming needs its word there, in the check of the table and in the messages, and a higher `PROJECTION_VERSION`. A release loaded before the table existed stays readable, without these links; one loaded before `PROJECTION_VERSION` 19 has none from a material to the buildings that need it. Migrations go to a store before the site that reads them.
- Going back to a kept release is a separate, explicit act of the operator.
- Nothing is removed by itself. `ops.remove_release` takes the data of one release and keeps its line and its log. It refuses the releases that a channel shows and the one that visitors would get back to (`ops.release_to_return_to`). A new table with rows of a release has to be added to it and to `ops.held_rows`; `tests/integration/retention.test.ts` notices when one is missing.
- Withdrawing is final and works at once: a channel that showed the release shows nothing. Its rows stay, unreadable for every role of the store, until the operator removes them.
- `unavailable` is stored as `unresolved`, because visitors could query it. Texts that are not shown are only counted by state, in `ops`.
- `searchKey` in `src/lib/contracts/` levels width, case and spacing only. Names and queries must both go through it: a name with the language it is written in, a query once in general and once for the names in Turkish.
- `npm test` uses PGlite: a PostgreSQL in the test process, with one connection. It covers interleaved loads, not the locks between parallel connections. `plans.test.ts` loads a release of the size of a whole game and refuses a plan that reads a large table as a whole; it runs here and on the server.
- With `TEST_POSTGRES` set, the tests in `tests/integration/` run on a server instead, each file in databases of its own, and `native.test.ts` is no longer skipped: parallel loads and switches, visitors during a switch or a withdrawal, row security with separate logins, and requests that share one connection in turn. The job `store` of the CI does this with a throwaway server of the official image. The variable takes only a server on the same machine, because the tests make and drop databases and leave their roles behind: never name one that holds anything else.
- `tests/site/` asks the built site over HTTP, in the local Workers runtime: every view, records, both searches, wrong addresses, a withdrawn release and a store that is gone, with their headers and without anything internal, and that no connection stays open. The release is loaded, compared, published and withdrawn with the commands. It runs with `TEST_SITE=1` after `npm run build -- --mode store`, and with `TEST_SITE=kept` after `--mode store-kept`, without a `.dev.vars`. The job `store` does both against its server; here it takes PGlite.
- A server does not have everything of Supabase: the tests make the role `anon` themselves, and nothing checks its extensions, its other roles or its pooler. `tests/fixtures/pooler.ts` only imitates what a pooler in transaction mode does with a connection.

## A release, step by step

`npm run release` works on a store that has the migrations. **There is none, and making one, naming it here and each step marked with “Owner” need the approval of the Owner first.** Nothing here deploys the site.

**The address** is read from `SPACE_RELEASE_DATABASE` and nowhere else. An argument with an address is refused, and no message shows any part of it. Set the variable so that it does not get into the history of the shell (`read -rs SPACE_RELEASE_DATABASE && export SPACE_RELEASE_DATABASE`), and never in a file of this repository.

- A server that is not on this machine is refused unless `SPACE_RELEASE_HOST` has exactly its name, and the address `sslmode=verify-full`. `sslrootcert=<file>` names the certificate of a server that has its own authority.
- The login needs no right but to take a role: `space_importer` for `load` and for `publish --channel preview`, `space_operator` for the decisions, either of them for `list` and `compare`. Use two logins (`create login ... noinherit`, then `grant space_importer to ...`), so that who loads cannot publish. Each statement takes the role for its own transaction only, so a pooler in transaction mode is no problem.

| Step | Command (`npm run release -- …`) | |
| --- | --- | --- |
| 1. Check | `check <package> --manifest-sha256 <hash>` | Says why a package is held or rejected, with counts. What is held is a decision for a person, not an error to work around |
| Articles | `npm run articles:review -- <package> <approved articles>` | Before each release that readers get, because the site cannot see that a text of the game is another one. What it names as `changed`, `gone`, `text_changed` or `text_gone` is read and written anew, or decided, before step 5 |
| 2. Load | `load <package> --manifest-sha256 <hash>` | Writes a new release and shows it in `preview`, which no visitor reads. **Owner**, if the store is not on this machine |
| 3. Look | `list`, `compare <number> --package <package>` | The release has what the package has, and this differs from the public one: per type what was added, changed and removed; `--ids` lists the IDs |
| 4. Approve | `approve <number> --key <release key>` | **Owner** |
| 5. Publish | `publish <number> --channel public`, then again with `--generation <n> --key <release key>` | **Owner**. Visitors of a site with this store see it at once |
| If it was wrong | `rollback <number> --channel public …` | **Owner**. Back to a release that was public before |
| If it must go | `withdraw <number> --reason <words> --key <release key>` | **Owner**. Final. If it was public, the site shows an outage until step 5 or a rollback |
| If one record or text must go | `withdraw-record <type>/<number> --reason <words> --key <type>/<number>`, with `--text <field>` for one text | **Owner**. At once, and in every later release, until `restore-record`. See “One record” |

- Steps 4 and later change nothing without `--key`: they show what would change. The key is the release key of the package, or the fingerprint if it names none; `list` shows it. The generation is the one that was looked at; if the channel was switched since, the command is refused.
- A load that fails or is killed leaves both channels alone. `list` shows it as incomplete or failed; the same command again starts it anew. If only the last step was missing, nothing is written a second time.
- `compare` reads records with their texts and the words of their labels. The references between records are a type of their own, so a release from before they were stored differs in them and not in its records. Rows for the search and the states of hidden texts are not compared; the store checks the first against the texts when it loads.
- The reason of a withdrawal is kept in the log of the store: no private words.
- `--json` gives the result as data. It has IDs and counts, no texts.

### A rehearsal

`npm run rehearse -- <full package that is public now> <full package that is to follow>` does all of the above on this machine, with the same commands, on two throwaway stores in memory. It needs no store and no address, and changes nothing. It takes a few minutes with a real package. With `--list <directory>` the second release is loaded from a list of changes, and with `--articles <file or folder>` the approved articles are compared too.

1. Both packages, and the list, are checked.
2. `articles:review` runs against the new package.
3. The package of today goes into an empty store, is compared, approved and public.
4. Its pages are looked at in Japanese and English: every view, a search, and a record of each type. No page may fail, and none may write a record of a failure.
5. It goes wrong on purpose: a package with one damaged byte is refused, and a load is killed twice, while it writes and while the store checks it. No page changes.
6. The same command completes the load. The release has what the full package has, also if it came from the list.
7. It is approved and public. An outdated generation is refused before. Its pages are looked at, also of records that are new, changed or gone.
8. `rollback` to the release before, where every page is as it was, and forward again.
9. The new package alone, in the second empty store, gives the same pages.

Exit code 0: do it with the real store. 1: a step did not go as it has to, so do not. 2: every step went well, and it names what a person has to read or decide first, such as warnings of the check that the present package does not have, records that are gone, or parts of articles. It prints counts and codes, and no words of the game.

The same rehearsal runs in the CI with invented packages, on PGlite and on a PostgreSQL server (`tests/integration/rehearsal.test.ts`). It makes the pages as the site does, but in Node and not in the Workers runtime; that is what `tests/site` is for.

### What an operator does

**The first load.** Steps 1 to 5 above, with `--generation 0`. Before it `/health` says `no_published_release`, and every page is an outage page; that is as it should be. Afterwards look at `/health` (`fine`, with the number of the release), the start page, one list, one item and one search, in Japanese and in English.

**A new version of the CDB.**

1. `check` the new package. If its schema is newer than the verified one, stop: the importer has to learn it first.
2. `npm run articles:review` with the approved articles, and `npm run rehearse` with the package that is public now.
3. If the site was changed too: migrations go to the store first, then the site, then the release.
4. `load`. Visitors notice nothing.
5. `compare <number> --package <package>` must say that the release has what the package has. Then read the difference to the public one: many removed records, or a type that falls to 0, are a reason to stop and ask.
6. `approve` and `publish`. `/health` shows the new number at once. Somebody who was in the middle of a list begins it again, and the page says so.
7. Look at the pages as after the first load. Leave the old release where it is: it is the one to go back to.

**A list of changes** (an export with `--from`) is a check of the builder's lists more than a way to load: it needs the full package of the new state as well, and that one can be loaded alone.

`load <list> --onto <full package> --control <full package of the new state>`; with several lists, `--onto` once more for each one before the last, in their order.

- The package under it must have been loaded here, and its release approved and not withdrawn. The number of a revision proves nothing: two builds can reach the same number with other records. A list that names its base (`base_release_keys`) is refused on any other.
- The digest of the state in newer exports (`state_sha256`) does not replace the full package.
- The result has to equal the full package, record by record and in the same order. Anything else is refused with a code of its own, and nothing is written.
- With other rules of publication there is no list that is complete: load the full package.
- What is loaded is a whole release of its own. Approval, publication and going back are as above.

**Going back.** `list` shows the generation, `rollback <number> --channel public` shows what would change, and the same with `--generation` and `--key` does it, at once: it does not read both releases again to compare them. No load is needed. The preview does not move with it.

**Withdrawing** is for content that must not be shown any more, not for a mistake: it is final, for this release and for its package. If it is public, publish or go back to another release first, so that there is no outage. Its rows stay in the store until `remove`, and kept pages in their namespace for up to 7 days. No visitor can reach either.

**One record**, or one text of it, can be taken from every reader without a new release, and given back:

- `withdraw-record item/12` shows what it would take away in each release, and how many others name it. With `--reason` and `--key item/12` it does so. `--text description` limits it to one text, in every language; `--part objective:2` to that of one part. `withdrawn` lists all of them with their numbers, when and why (who did it is in the table only, because no command prints a login); `restore-record <number>` gives one back.
- It is kept by type and ID in `ops.withdrawal`, which only `space_operator` can read. Every release that is loaded later has it too. No row, text or ID is deleted or changed: the rows get the mark `withdrawn`, and row security leaves them out for visitors.
- The page of the record says that it is **currently not shown**, with status 404 and `no-store`, and gives no reason. “Name not confirmed” is something else (no language has a name), and so is a name that is not for readers (the thing is in no list, and the list says how many are missing). Lists and searches leave the record out and do not say so; whatever names it says “currently not shown”, without a name, a number or a link. If only the name is withdrawn, the record stays, at the end of its lists. The names for the reader's own records and the results that a script narrows follow the same rules: a note about a withdrawn record stays on the device, under its number.
- Pages that were kept are not used any more after any withdrawal or restoring, and a request that has begun starts again.
- **Not covered:** its name inside other texts, such as a conversation or an article: look for these and withdraw or rewrite them. A shop has no ID, so it can only lose its merchant. The words of labels and kinds of quests belong to many records and cannot be withdrawn. The words that readers have copied or keep in their own browser are out of reach. There are no pictures yet; they need the same when they come.

**When it stops in the middle.**

| What happened | What is true | What to do |
| --- | --- | --- |
| `load` was refused, killed, or lost its connection | Both channels are as before. `list` says incomplete or failed | The same command again. It begins anew, or finishes if only the last step was missing |
| A decision ended without `Done.` | It has happened completely or not at all | `list` before anything else, then repeat it if it is missing |
| `generation_conflict` | Somebody else has switched the channel | `list`, and decide again |
| `/health` says `store_not_reachable` | Every page is an outage page. Nothing old is shown | The records of failures name the class; see “Failures”. Pages come back by themselves with the store |
| `/health` says `no_published_release` | Nothing is public | `list`: withdrawn, or never published. `rollback` or `publish` |

**Room.** `unused` shows for each release what it takes up and whether it is needed. `remove <number>` shows what it would take away, and with `--key` it does. **Owner.**

- Never removed: what a channel shows, and the release that was public before.
- Not needed: older releases, withdrawn ones, and the rows of a load that was interrupted. A failed load has no rows, only its line, which stays.
- A removed release can be loaded again from its package, and has to be approved again. A withdrawn one cannot.
- The rows go at once, the space only when the server cleans up. It is then used for the next load; the files hardly get smaller.

**Not tested anywhere, so do not rely on it:** Supabase with its pooler and its limits, TLS to a server on another machine, Hyperdrive, and Workers KV of Cloudflare as the place for kept pages. The tests use a PostgreSQL server or PGlite on the same machine, an imitated pooler, and the KV of the local runtime. A deployment, a login at a provider and the real-time logs have not been tried either.

### What was checked with a real export

With the two newest exports (schemas 54 and 61) on 27 December 2026, in an in-process PostgreSQL behind the imitated pooler, with the commands above and the built site in the local Workers runtime. Real data is not in the CI: it does the same with invented data on a PostgreSQL 17 server. Nothing was published anywhere.

| Requirement | How | Result |
| --- | --- | --- |
| Check, load, compare | both exports loaded one after the other, the newer one compared with the older one and with its package | accepted, nothing held; equal to its package |
| Approve, publish, roll back, withdraw | each command, and a page after each end of it | as described above; a withdrawn release is an outage page at once, and a rollback brings the site back |
| Again after an interruption | process killed at the 40th part and during the check | shown as incomplete; the same command completes it |
| Live data is protected | digest of the records and texts of the public release before and after the two killed loads and the complete one | unchanged, and the pointer too |
| Open, inferred and unknown values stay so | counted by state in the package, after the projection and in the store; then every page of a record was asked whether it shows the states of its record | equal, but for one intended change: `unavailable` is stored as `unresolved`. Where a record has a candidate, a conflict, an unknown or not observed value, an open reference, a missing text or several possible things, its page says so at least once; that it does so for each single value is held by the tests with invented data only. The look of emotes and mounts has one general sentence instead |
| Nothing internal on a page | every page of a record in Japanese, and the first page of every view, searched for the internal names, keys and tags of the export | none |
| Size | tables and indexes of the store | about 75 MB for each release. A load needs about 100 MB more for its staged rows until the server cleans up |
| Time of a step | on a developer's PC | load, and compare with a package, half a minute; publish and rollback up to 25 seconds, almost all for showing the difference; the others less than a second |
| Time of a page | the same, one request after the other | record: median 0.03 s, at most 0.14 s; first page of a view: at most 0.2 s; search: median 0.13 s, at most 0.4 s |
| Time of a kept page | the build `store-kept`, 400 records and the first page of every view, 8 times each, compared with the usual build. The median of each round | records 16–27 ms instead of 29–33 ms, lists 18–31 ms instead of 29–42 ms, and 16–20 ms if the browser has the page already. The first time a record takes about 10 ms more, because it is written. The rest is the question to the store |
| Room | one of two releases withdrawn and removed | 4 seconds, the other one unchanged. The files stay as large as they were |
| Address, certificate, output | `tests/contract/commands.test.ts`: other hosts, options and arguments; a server with a certificate that nobody vouches for or for another name gets no login. Every test of a command looks for the address in its output | refused, and nothing shown |

Where each acceptance check of the architecture stands: [docs/v0-acceptance.md](docs/v0-acceptance.md).

**Not checked:** Supabase itself with its pooler and its limits, TLS to a server on another machine, Hyperdrive, many visitors at the same time, and times or sizes on hosted hardware.

## Pictures, models and sounds

Made elsewhere from the game, never kept in this repository. The makers give out a folder with `assets.jsonl`, one line a file, and `files/`; `src/lib/contracts/assets.ts` says what a line has, `tools/assets/read.ts` checks every line and file.

- **Names.** A file is named by its content: `/assets/ab/<sha256>.glb`. It never changes and is kept by browsers for ever. There is no list of the files, no button to save one, and nothing for other sites or for a window of its own. Who looks at the traffic of the own browser can still keep a file; nothing on the web prevents that.
- **Where from.** An `AssetSource` has the index and the files. The sample has one invented lamp, made in code (`src/lib/models/make.ts`). A site with a store has none yet: the place there is not decided. The test site gives the files out itself.
- **The 3D view** (`src/viewer`) is on the page of an item that has a model. The page has only a button with the size. The program, with [three.js](https://threejs.org) (MIT, pinned), and the model come when somebody asks. Nothing moves by itself, so there is nothing to reduce for who wants less motion. Without scripts or WebGL there is a sentence, and the rest of the page is as always.
- **Songs** (`src/player`, `src/lib/songs`). There is no recording of a song: the site gets its notes (`score`) and, for each instrument, how it sounds (`instrument`) and one packed file of its sounds (`sounds`). The browser makes the song of them, so a reader can choose the parts and the instrument of each. How the instruments of the game sound is only in those files, not in the code. The page of a song has a button; the notes, the first instrument and the player come when somebody asks, and the sounds of any other instrument when it is chosen. Price and other ways stand beside the player, because hearing a song before buying it is what the player is for. `?songs=all` on the items lists all songs with their prices. The sample has an invented tune, with invented strokes in `sample-sounds.ts`. Some browsers put silence before the first sound of a file, so each file has a short tone at a known place that tells how much. Nobody has compared the player with the game yet, and it was tried in Chrome only.
- **Dyes.** A dye is a strip of colours that takes the place of the one in the material. Offered are the dyes that meet the tags in the game files; nobody has tried them in the game.
- **What is seen is one value** (`Look` in `src/lib/models/scene.ts`): things, their dyes, and the side. It has room for several things at once and can be written into an address. Trying on clothes will use it; skeletons and poses are not there yet.

## The public test site

A test version for everybody, with real data, that is updated often. It is not the first release of the service: it has a name of its own (`crosslanders-space-test`), says on every page and in every language that it is a test version, and asks search engines not to list it.

**How it runs.** Only files are given out: no Worker code, no database, no secret. The server of the site, built from the same code, is packed into a service worker (`src/test-site/worker.ts`) and answers every address in the reader's browser. The first visit gets a small page that starts it. The release is in files that hold what pages may show and nothing else (`src/lib/test-site/files.ts`): whoever wants can read them in full. A search needs three small files and one or two of about 2,500 parts of the names, which the build cuts by pairs of letters (`src/lib/test-site/parts.ts`); the first page asks for them while the worker is still on its way, and everything else comes when nobody waits. A page from these files is the same as one from the full release, which `tests/app/test-site.test.ts` compares in all languages. The dialogues are in files of their own, by language and group of quests, and only the page of a dialogue asks for one. Speed there is that of the reader's device and says nothing about the real server.

```sh
npm run test-site -- build <export> [--articles <file>]   # files in dist/test-site, looked at in a browser here
npm run test-site -- show                                 # give them out on this machine only
npm run test-site -- deploy <export> [--articles <file>]  # build, look, send, look again
npm run test-site -- rollback                             # the last one that passed before this one
npm run test-site -- pause                                # a page that says so; the workers of the readers go away
```

- **It refuses** a package that the import refuses, an article with a statement that is another one in this release, a file in which an internal name of the export is left, and more or larger files than the free plan takes.
- **After sending** it looks at the site on the internet at the width of a phone and of a computer: that every file is the one of this build, status, mark, language, heading, width, and complaints of the browser. If something is wrong after three tries, it goes back to the last version that passed this look, also after several bad ones in a row; as long as none has passed, the site is paused. Which ones passed is in `dist/test-site-passed.json`, only on the PC that deploys.
- **Versions.** The worker has the list of its files, and their names have the digest of their content, so code and data of two versions never mix. A new worker takes over only when it has everything. The old files are then thrown away. What the reader has noted is in another place and is never touched.
- **When something breaks.** A page that the worker cannot make becomes the starting page, which looks for a newer version. After three tries in a minute it says so and offers to load everything again. `/_test/broken` does the same at any time.
- **Without service workers or scripts** there is one sentence that says so. Not tried: Safari, iOS and Firefox, and a real private window; the tests use Chrome or Edge, and refuse the service worker the way that a private window does.
- **The login** is the one of wrangler. The person who has the account gives it in a terminal of their own; the tool neither reads nor prints it.

The mode is `test-site` (`vite build --mode test-site`). Without it nothing of all this is in a build.

## Before a deployment

The service itself is not deployed. `cloudflare.config.ts` controls two things that a deployment has to respect:

- **The store.** A declared secret is a required one: Cloudflare refuses a deployment without it. The usual build therefore declares none and works without a store. A build in the mode `store` declares it, so such a site cannot go out without its store and show the sample instead.
- **What readers search for.** It is in the address and must not get into logs. Workers Logs, invocation logs, traces, Issues and Logpush are off, and the query is redacted if somebody turns logs or traces on. The server itself writes only the records of failed requests, see “Failures”.

Still to be decided, because no setting in this repository controls it:

- the numbers of the limit for each caller, see below;
- who may open real-time logs (`wrangler tail` and the dashboard): they can show addresses while somebody watches, and their documentation names no redaction;
- logs, analytics and Logpush of the zone in front of the Worker, and any web analytics;
- the statement and parameter logs of the database, which receives the text as a parameter;
- where the records of failures go. While the logs are off, somebody sees them only with a real-time log. Workers Logs would keep them, but whether they can be kept without the address of the request was not looked into; the health answer needs no log.

### The limits of Cloudflare Workers

The numbers of Cloudflare are from its documentation ([limits](https://developers.cloudflare.com/workers/platform/limits/), read on 2026-12-28). Beside them is what the build for a store does in the local Workers runtime, with a real export in a local store. The local runtime enforces none of them.

| Limit | Free plan | Paid plan | Here |
| --- | --- | --- | --- |
| CPU time of a request | **10 ms** | 30 s, can be set | the start page 5 to 9 ms, most pages 10 to 75 ms, all names or all results 90 to 160 ms. Without the encryption of a hosted store, which comes on top |
| Size of the Worker | 64 MiB | 64 MiB | 4 MB with source maps; the code is 1.4 MB |
| Start of the code | 1 s | 1 s | the first module takes 20 ms in Node. The first page after a start took 1.1 to 1.7 s on a busy computer, with the start of the local tools in it |
| Connections that wait at once | 6 | 6 | 1 for each page |
| Requests to elsewhere, for one page | 50 | 10,000 | 1 connection; with kept pages one reading and one writing more |
| Memory of an instance | 128 MB | 128 MB | measured with the same code in Node: 17 MB after 600 pages and no more than after 200; 51 MB at most while ten callers got all results |
| Writings to Workers KV | 1,000 a day | paid by number | one for each page that is kept for the first time |

- **The free plan is not enough**: nearly every page with game data needs more than its CPU time. A paid plan is a decision of the Owner.
- A store that refuses connections is said at once; one that is silent, after 5 seconds. When it is back, so are the pages, without a restart. Connections that are cut in the middle end as an outage page, never as half a page.
- With one connection to the store, 60 pages at once were all answered. Of 20 calls for all results at once half got 503 after 5 seconds: that is what the limit below is for, and more connections.

### A limit for each caller

Some answers are a lot of work, and anybody can ask for them. `src/lib/limits.ts` says how often one caller may, and `cloudflare.config.ts` declares it as two rate limiting bindings in the modes `store` and `store-kept`. Every other build has no limit. **The numbers are a proposed default, not a decision:** CTRL has to settle them before a deployment.

| Count | For | Proposed |
| --- | --- | --- |
| `lists` | `/<language>/names`, `/<language>/found` and `/<language>/pieces`, which only the scripts ask for. A page asks for one of them once, and only when the reader opens a list, chooses a file or narrows the results. The page of the boards asks for the names at once, and for the pieces when a part is opened | 3 in 10 seconds |
| `searches` | `/<language>/search` and `/<language>/items` with something to search for, every page of the results | 8 in 10 seconds |

- **Why these.** Measured on a development computer with a release of 4,187 items and one connection to the store. Alone, all names take 0.55 s, all results 0.35 to 0.45 s, a search 0.2 s. A page that is asked for meanwhile waits for its turn, and gets 503 after 5 s: with 12 calls for all names at once, with 12 for the results of a search, with 40 searches. So what one caller may ask for in one period has to be clearly less than 5 s of work, for both counts together. With these numbers and 48 mixed calls of one caller at once, 11 were answered, 37 refused, and the page came after 3.2 to 3.7 s, three times out of three. With 4 and 10 it got 503 in two of three runs.
- **It does not replace more connections.** Many callers at once reach the same point, each within the limit. Two periods can also meet.
- **Only what is made is counted.** A kept page, the answer 304, and every page without a search cost nothing, also for a program that follows links: no view and no record is counted. It can come to a search through a link with a category, and `429` with `Retry-After` is what tells it to slow down.
- **Who a caller is.** There are no accounts and no cookies, so only the address of the connection (`CF-Connecting-IP`, which Cloudflare sets) tells two callers apart. Of an IPv6 address it is the first half, because one device can have all addresses of the other half. The site stores and logs neither; the count gets a SHA-256 digest. This does not make it anonymous: who has the digest can try all addresses. Cloudflare's documentation advises against addresses, because many people can share one. That is why the limit is far above what one reader does, why it is over soon, and why the page says that others count too. As soon as there are accounts, a reader with one should be counted by it.
- **Pages with articles have no limit.** They search for nothing: such a page reads the store of the articles once and the records that its articles name, about as much as the page of a record. They go through the same `answer` as every page, so a refusal, an outage of the articles and a page that is not kept all say `no-store`. If the store that is chosen for the articles takes much longer to read than a record, this has to be measured again.
- **What a refused caller gets.** 429, `Retry-After` and `no-store`, without a question to the store and without a record of a failure. A page says so in each of the 13 languages (`src/lib/messages-refused.ts`; no native speaker has read them yet). A script gets a short answer and leaves what the page shows as it is.
- **A count that fails refuses nobody.** Without `CF-Connecting-IP` all callers share one count: a zone must not have the setting “Remove visitor IP headers” on.
- **Documented by Cloudflare** ([Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), read on 2026-12-27): the period is 10 or 60 seconds; each location counts for itself; the count is approximate and more calls can get through; a refused call is not counted; bindings with the same `namespace_id` in one account share a count, so 1001 and 1002 must be used for nothing else.
- **Assumed:** that a window ends at the latest after its period, which is what `Retry-After` says. The local runtime counts exactly and by the clock, and the tests rest on that; the real one was never used. No price is named on that page, and none was looked up in an account.

## Failures

**Records.** A request that fails writes one line of JSON (`src/lib/server/failures.ts`). A page that was sent and an address that leads nowhere write none.

| Field | |
| --- | --- |
| `event` | `request_failed` |
| `at`, `milliseconds` | when it began, and how long it took |
| `view` | the ID of the view, or `start`, `home`, `search`, `health`, `unknown`. Never the address |
| `release` | the number of the release, if one was seen |
| `status` | of the answer. The home page is 200 during an outage too, without data |
| `failure` | see below |
| `code` | of PostgreSQL or the network, only if it is a known one |
| `place` | file and line in the built code, only for `page` |

| `failure` | What to look at |
| --- | --- |
| `no_release`, `withdrawn` | nothing is published, or it was withdrawn: `npm run release -- list` |
| `release_changed` | it changed twice during one request. Alone it means nothing |
| `store_unreachable`, `store_timeout` | the server, its pooler, its limit of connections, or a query that takes too long |
| `store_login` | the login or the certificate |
| `store_refused` | a question was refused: a migration that is missing, or a right |
| `store_failed` | anything else of the store |
| `articles` | the place of the articles does not answer. No page uses one yet |
| `page` | an error in the code, at `place` |
| `cache` | the kept pages cannot be read or written. The page was sent |

The message of an error is never written, because it can have a value, an address or words of the reader; `code` and `place` are what is left of it. `handleError` in `src/hooks.server.ts` takes the place of the one of SvelteKit, which writes the whole error.

How somebody could be told of a failure on a deployed site is a proposal for the Owner: `docs/failure-notice.md`.

**Health.** `/health` asks the store which release is public and says `state` and `release`, nothing else:

| `state` | Status |
| --- | --- |
| `fine` | 200, with the number of the release |
| `no_published_release` | 503. None yet, or it was withdrawn |
| `store_not_reachable` | 503. Any failure of the store; the record says which |
| `sample` | 200. This site has no store and shows the invented sample. A site that is meant to have one must not say this |

It does not make a page, so it does not notice an error in one. It is open to everybody and costs the store one connection, like a page.

## Rules of reading from the store

- `SPACE_DATABASE` (see `src/env.ts`) is the connection string. Never commit it. For a local run put it into `.dev.vars` (ignored) and build with `npm run build -- --mode store`: `cloudflare.config.ts` declares the name only in that mode, and what is not declared is silently dropped by the local runtime. The login must be allowed to take the role `anon`; every request reads with that role, in a read-only transaction.
- A request leaves nothing on its connection, because a pooler in transaction mode gives it to somebody else next: role and settings are set for the transaction only, statements have no names, and closing ends the transaction first. The answer to the reader does not wait for that (`waitUntil`).
- A request opens one connection, and a second one only if the release changes while it reads. It asks 3 to 10 questions one after the other (up to 12 in a search of the quest list for what objectives name), 3 of them to begin, and one more to close (`tests/integration/busy.test.ts`). A page without data of its own asks the first three too, for the frame. Nothing here limits how many requests there are at once: the site opens as many connections as it answers requests, so the limit of the pooler must be higher than that.
- A request does not wait for the store without end (`LIMITS` in `src/lib/server/connect.ts`): 5 seconds for a connection and its first answer, 15 for everything it reads. A pooler with no connection left takes the reader and says nothing, so the first answer is what counts. After that the reader gets the page that says that the data cannot be reached, never an empty list or "nothing found": the same test takes the answer away at each question of each view. Measured with invented data, everything on one PC and a pooler with a single connection: 100 requests at once all got their page within 3.5 seconds; of 200, 155 got it and 45 the page about the outage, the last after 6.4 seconds. This says nothing about a hosted store.
- A request keeps the release it began with. Each statement also returns the release that is published at that moment; if it is another one, the answer is dropped and the page is read again from the new release, once.
- `src/lib/server/headers.ts` sets the headers of every page: no script, no frame, no referrer, and `no-store` unless it is a kept page. The pages with the reader's own records have a policy that also allows the one script; I01V and I03V may also ask this site for something. `_headers` is for the files.
- No published release, a withdrawn release and a failed connection are three different error pages (503) and also shown in the frame. None of them is an empty list, old data or the sample.
- The categories of the items are remembered per release. They are used only after the store has confirmed that release, and forgotten when it is found withdrawn.
- A change of the release during a request is handled here and not seen by the reader. A change between two pages of a search starts the list again and says so.
- Both sources give equal pages: `tests/integration/pages.test.ts` compares every view, list and page. Extend it together with `PageSource`.

### Kept pages

All pages of one release are the same for everyone, so a finished page can be kept and sent again. This is **off** in every build but the one of the mode `store-kept`, which declares the binding `SPACE_PAGES` (Workers KV) in `cloudflare.config.ts`. Without the binding nothing is kept and every answer says `no-store`. `src/lib/server/answer.ts` and `page-address.ts` follow these rules; `tests/integration/kept.test.ts` has a test for each:

- **The store is always asked first** which release is public. A kept page saves the reading and the making, never this question: it is what makes a withdrawn or replaced release disappear at once. After a kept page was fetched the store is asked once more. While the store is down there is no page, kept or not.
- **The key has the build, the release, the path with the language, and the query.** The release is in it as `game.release_mark()`, a digest of its number and content, because another store counts its releases from 1 again. The key is a digest too, so it can be read by nobody.
- **Only complete answers of one release**: status 200, no change of the release and no failure of the store on the way. Not error pages, the frame of a page during an outage, the sample, or the health answer.
- **No searches.** An address with `q`, `category`, `method`, `side`, `dye`, `order` or `type` is outside of all this and says `no-store`: the keys would be a record of the searches, and there is no limit to them.
- **Only known addresses.** The key is made from the values that were read. An address with anything else in it, or written in another way, has nothing to do with kept pages: it says `no-store`. What is not known may be a choice that a page got later, and the kept page is one without it. `page-address.ts` has to learn a choice before it is kept, and only learns those where a wrong value is a page that is not there: the list, the part of the guide, and the article with its step, so that a page with more of the story is never the answer to a reader who did not ask for it. The way back (`from`, which can have a search in it) and the conditions of the lists are not among them.
- **Browsers ask again**: `no-cache` with an `ETag`, which is the key. The answer 304 comes only after the question to the store.
- **Nothing else that changes.** An article is part of the build (`inBuild` in `src/lib/server/editorial/source.ts`), so a new one is a new key. Articles from anywhere else have a `mark`, which is part of the key: it is asked for before the kept page is looked for and once more after it was fetched, so a withdrawn approval is gone with the next request. A page with articles that have no mark, or of a view that is not known to show articles (`WITH_ARTICLES` in `page-address.ts`), is not kept.
- **Nothing depends on the reader.** A page that sets a cookie, `cache-control` or any header not known here is not kept. As soon as a page shows something of an account, it must say `private`.
- A place for pages that fails, is damaged or takes longer than a second is treated as empty, and recorded. The page is sent.

Pages of an old build or release are never asked for again and go by themselves after 7 days. Until then the content of a withdrawn release is still in the namespace, where no address of the site leads to it. If it has to be gone there too, the namespace must be emptied by hand.

**Not to be turned on yet.** In one measurement with real data one of about 1,200 requests to this build ended as an outage page after 5 seconds, the limit for a connection to the store. It did not come back in 3,792 requests of the same kind, nor in 6,000 with invented data, and never happened with the usual build. The cause is not known; it may have been the measurement, which then had the store, its pooler and the requests in one process.
