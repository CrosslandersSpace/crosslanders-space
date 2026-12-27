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
| V0-D | Pages from the store | all pages and both searches can read a published release; tested like V0-C, with real parallel connections and logins. Not tested: Supabase and its pooler, the connection from Cloudflare Workers (Hyperdrive). Open: shared caching |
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
```

`import:check` reads a private export package and prints a report as JSON. It writes no records. Exit code 0 is accepted, 1 rejected, 2 held for a decision. Do not commit its input or output. `npm run release` is described under “A release, step by step”.

## Layout

| Path | Content |
| --- | --- |
| `src/lib/contracts/` | Locales, views, web records and links: what the website may know |
| `src/lib/server/read-model/` | Data for the pages: `read.ts` makes a page from a `PageSource`, which is the sample in memory (`memory.ts`) or the store (`postgres.ts`) |
| `src/lib/server/editorial/` | The articles of the editors, and what a release says about the things in them |
| `src/routes/` | Language choice, and one route for all views, resolved by the view registry |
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
- `game.search_entry` has the names as this order gives them. A release that was loaded before `PROJECTION_VERSION` 17 knows only English and Japanese there: load it again.

## Search

`src/lib/server/read-model/search.ts` is the only place that knows how items are found. The common search and the items page use its interface `NameSearch`, so a database can take the place of the index in memory.

- Only names for readers are searched, in all languages. If the name that was found is not the one on the page, the result says it with its language. What has no name in any language is found by its number, and is at the end if nothing is typed. Withheld texts are not in the projection and cannot be found.
- Width, compatibility forms, case and spaces are made equal for the comparison only. Accents, kana and variants of characters are not.
- The common search covers what has a page of its own and can have a name: items, quests, people, recipes, landmarks and tournaments. A recipe is found by the name of its product. Tutorials and announcements have no name and are not found.
- `store-search.ts` answers the same interface from `game.search_entry` with the rights of a visitor. The items page and the common search use it when a store is configured, over the same connection and in the same release as the rest of the page. It compares by plain text functions, never by patterns, and reads all names of the release for each question: under row security PostgreSQL uses no trigram index for this role, so none is made. The index `search_entry_by_entity` has the names in the order of the entities, so that a letter that most names have needs no sorting.
- Every answer names its release, and links to later pages carry it. If the release has changed in between, the list starts again at its first page and says so.
- Order: whole name, beginning, part, then ID. The conditions are all in the address; categories are named there by their English name, because label numbers change with a release.

## Rules of the pages

The aim is WCAG 2.2 AA. `tests/app/accessibility.test.ts` renders whole pages and holds the rules that a test can hold. Add every new kind of page to its list of addresses.

- Pages load no script (`src/routes/+layout.ts`). Forms, links and `details` do the work. A page that needs a script sets `csr = true` for itself and says why.
- Every text of the game is shown through `GameText`, `TargetLink`, `HintText` or `WordText`, because these state its language. Words of the interface never stand inside an element with the language of the game, and a text made of parts gives each part its own.
- Light and dark follow the setting of the device, by `src/app.css` alone. Every colour has a name and a value in both schemes; the test holds the contrast (4.5:1 for text, 3:1 for the edge of a control and the focus).
- What holds for many entries is said once, above them. Each entry keeps a short mark for its state: a filled-in hint, for example, says so itself.
- Large numbers go through `Digits`: they are shown in groups, and a screen reader gets the number of the data. IDs never do.
- One `h1`, no level left out, and no heading inside a list entry: the title of a part of an entry is a `p` with the class `part`. A heading says something in words, not only a number.
- Each `nav` and `form` of a page has its own name. An address with `#…` leads to an ID that is there. The order of the page is the order of the focus; nothing has a positive `tabindex`.
- What is chosen or open now has `aria-current`. What went wrong or changed is said in words, in the page and not only by a colour or a line.
- A link that stands alone gets the class `links`, or is in a list that has it: its target is at least 44 px high. So is that of a `summary`.
- Lists without markers use `list-style-type: ''`, not `none`, with which Safari no longer calls them lists.

## Quests and their connections

- A connection has a kind and a direction, both said in words: needed for completion, step of a guidance, the story goes on, listed at a level. One of a kind that the site does not know is shown as such. None of them is a condition to accept a quest.
- The page of a quest shows its connections in both directions. Each is stated once, by one of the two; the other end is found like every link back, in `game.reference`.
- A guidance joins its quest with each of its steps, never the steps with each other. A stage that names no quest stays in view. Words about days (`calendarGuidance`) are wording only: they join no quests and are no number of days.
- A field that is absent is not in the release, and the page says so. null means that the release states none.
- The map (`/guide/quests?map=<quest>`) shows one connected group as a drawing and as a list that says the same. `quest-graph.ts` puts a quest into the column that the longest chain of arrows leads to; quests of one column have no order, and quests that lead back to each other share one. Quests without a connection stay in the list of the quests.
- `quest-drawing.ts` works out the drawing on the server, as numbers of an SVG: no script, and no styles that the headers would refuse. Letters and patterns tell the kinds apart, never a colour alone.
- No export states where the story goes on. Only invented quests have this kind; the articles of the editors say it, see below.

## Articles

- An article belongs to the website, not to a release (`contracts/articles.ts`). Its structure, with an ID for every section and block, is the same in all languages; the words of each language stand beside it and have a revision and an approval of their own.
- `server/editorial/source.ts` is the only way to the articles, and gives out approved words of the present revision only. Without an approved Japanese original nothing of an article leaves the server. Where approved articles will be stored is not decided. Beside a store there are none; the invented ones are only shown with the invented data, and are called samples.
- Things of the game are named by their ID and get their name from the release, in the language of the reader. A block for a fact shows what the release of the page says. If the state of the fact is another one than when the article was approved, or its record is gone, the block says that instead.
- A text that was written from a fact names it in `rests`, with the fact as it was then. If it has changed, the text is not shown. Labels are compared by their English word, because their numbers change with every release; a fact with a label that has none cannot be compared, and its text is not shown. `blocksToReview` lists such blocks for the editors, see below.
- Where the story goes on is said by an article, as theirs and as no condition. Nothing else about the order of quests can be said in a block.
- `confirmed` of a text or a connection says whether the editors have a source for it. If not, the page says that it is not confirmed.
- The beginner guide (`/guide/start`) has its places in a decided order. What a reader chooses is in the address and is not saved.
- An article about the world and the story (`/guide/world`) can have steps, in an order and a number of its own. A section of a step is on the page only if the reader has chosen that step or a later one. What is not chosen is not looked up, so it is in no part of the answer; the articles are in no search. The title and the summary of an article, its sections without a step and the names of its steps are seen by everybody, and their editors have to keep them free of spoilers. IDs are seen too.
- The pages make no chapter and no order of the story out of the data.
- `npm run articles:review -- <package directory> [articles.json]` lists the parts of articles that an export changes. It prints IDs and codes only, and writes nothing.

## Rules of the import

- **Rejected**: wrong size, hash or count, missing or unlisted files, missing datasets, contradictions.
- **Held**: unknown dataset, format, version, language or value; delta packages; empty datasets; exceeded limits. Nothing is projected.
- Unknown fields are reported and dropped. A field reaches the website only if `project.ts` writes it.
- Nothing is missing in silence. A dataset that the schema does not have yet, a field that no record has, and texts without a record are warnings, because the pages would only have a gap. The commands say what every code means (`explain.ts`; a test asks for a sentence for each) and count what was left out on purpose.
- `VERIFIED_SCHEMA` is the newest schema whose real export was compared with the definitions here, field by field, and looked at on the pages. A newer one is loaded with a warning. Raise it only after that, and say there what the schema changed.
- Only a `resolved` reference has an ID and can become a link. Any other state is shown as not confirmed.
- A missing quantity is not confirmed. It is never 0 or 1.
- Every reference keeps its state up to the page: `not_given`, `unknown`, `not_read`, `several`, `no_text`, `unavailable` and `unresolved` are different things.
- `things` and `numbers` of an objective are only what is proven: an empty list is no statement that there is no further condition. A number whose unit is `unknown` is shown without one.
- A hint with gaps is a template, not a text. Only `fillTemplate` completes it, and an incomplete hint is marked.
- A localization key whose English text has an unfinished marker is hidden in every language. Its state and the state of each language's own text are kept apart, without the text. Both are read anew on every import.
- Labels of tags are numbered per release. The number is not an ID.
- Internal names stay in `tools/importer/`. The guard refuses a projection with any text outside the text rows that is not an ID or a word of the contract.

## Game systems

Buildings, placement, footprints, mounts, emotes, houses, resources, places to gather and offerings are facts about an item (`WebItem.systems`), a festival is one about its progression. Only a guild role is an entity of its own. The code is in the files named `systems`, the lists in `src/lib/server/read-model/systems.ts`.

- Every value is a `Claim`: a value with its state, or a state without a value. A page shows a candidate and a conflict in words.
- What the export only infers (footprint, season, look, cost and contribution of an offering) holds the package if it comes as confirmed.
- A reason that the site has no words for is reported and dropped; the state stays.
- A footprint is in cells of the placement grid, not the size of the model. Which number is which direction is not verified in the game.
- A season is a classification, not a period. A tool is a setting of the thing that is harvested, not a need of a resource.
- No file states how a single mount moves (`mount[].movement`). The page says so, and that it is not confirmed whether they differ; never read the gap as "all the same". `not_recorded` is a mount or a version that nobody looked at, and is shown as nothing. A value there would be news and holds the package.
- An emote shows how it plays and the lengths of its parts, from the first export that has them (schema 62, not verified yet), as values of the files that nobody checked in the game. Left out on purpose: whether it follows the music, the number of persons, and what a mount says about its files. None of it tells how something looks.
- The number of a reward entry is raw: it is never shown as an amount. The numbers of an offering are never added up.
- The description of a role has gaps that nobody can fill: it is a template, and the page says so.
- The lists come from the same source as the page around them, so a list of the sample cannot stand beside a real release.

## Narrowing lists

Long lists of the guide have a form (`ListFilter.svelte`): a text, what the text names, and marks such as a kind or a tool. Everything is in the address (`q`, `by`, `kind`), in words that are the same in every language and release. `src/lib/filters.ts` has the lists and ways, `src/lib/server/read-model/narrow.ts` the rules, `outline.ts` and `store-outline.ts` the same facts from memory and from the store.

- What a record names and what only meets a condition of it are two ways (`material`, `material_condition`). Never join them: a possibility is not a stated use.
- An option says how many entries it would leave. A mark that this release does not have is left out, and the page says so.
- The marks of a list are asked for once in a release and kept (`CategoryCache`).
- A link from a list with conditions carries them as `from`; the page behind it leads back to the list as it was. `src/lib/back.ts` accepts only lists of this site. A quest passes it on to the quests it links to.
- The list and the map of the quests have an address of their own (`quest-address.ts`: `kind`, `giver`, `linked`, `map`, `only`) and lead back in the same way.
- The tests named `G07-T: ...` and so on hold the acceptance sentences of the screen specification, on the invented world of `tests/fixtures/guide.ts`.

## Landmarks, tournaments, tutorials and announcements

Entities of their own, in the files named `guidance`. They are definitions in the game files: not a tournament that is held, and not a message that somebody was shown. Exports need them from schema 58 on.

| Type | View | Said on the page |
| --- | --- | --- |
| tournament | G10 | Entry and rewards are candidates, quantities raw, the kind of a place inferred. Same titles are told apart by number and by what differs |
| landmark | G11 | Location, discovery and facilities were not read |
| tutorial | G13 | Texts by step and input. Description and hint cannot be told apart; there are conditions that nobody understands |
| announcement | G15 | Texts of the client, not the current announcements of the official site. No region and no period |

- The symbol of a button in a text (any element whose name ends in `icon`) becomes a marker such as `[button]` in the language of the text (`tools/importer/markup.ts`). It never names the button, and its path is dropped. Styles and other pictures leave nothing. A text with a damaged element is withheld, and the guard refuses any element or path.
- A text with a gap is a template. A name with a gap is withheld.
- A text part `message` counts the messages of all steps of its tutorial.

## Rules of the store

- `loadRelease` in `tools/importer/store.ts` writes an accepted projection as a new release. The database checks counts, references and texts, then the preview pointer moves in one transaction. The caller brings the connection; `tools/importer/cli.ts` is the command.
- Rows are written only by the functions in `supabase/migrations/`. No role can write a table, and a checked release never changes.
- The same fingerprint again writes nothing and switches nothing. A failed load leaves the active release alone and can be repeated.
- A switch names the generation it replaces. If somebody else was faster, it is refused.
- There are two pointers. The importer moves `preview`; only the operator approves a release and moves `public`. Visitors (`anon`) read the release that `public` points to and nothing else.
- Loading makes fresh planner statistics (`ops.promote_release`): without them a search over a full release does not finish in minutes. That function runs with the rights of its owner, the role that runs the migrations. This role must own the tables of `game`, or have `MAINTAIN` on them; otherwise PostgreSQL skips the tables, the load succeeds and searches stay slow until the server analyzes on its own.
- What names a thing on another page is stored once per release in `game.reference`, made by `src/lib/contracts/references.ts` from the same records that visitors get. The database refuses a reference that is not in its record. A new way of naming needs its word there, in the check of the table and in the messages, and a higher `PROJECTION_VERSION`. A release loaded before the table existed stays readable, without these links. Migrations go to a store before the site that reads them.
- Going back to a kept release is a separate, explicit act of the operator.
- Withdrawing is final and works at once: a channel that showed the release shows nothing. Its rows are kept, unreadable for every role of the store; deleting them is not decided.
- `unavailable` is stored as `unresolved`, because visitors could query it. Texts that are not shown are only counted by state, in `ops`.
- `searchKey` in `src/lib/contracts/` levels width, case and spacing only. Names and queries must both go through it: a name with the language it is written in, a query once in general and once for the names in Turkish.
- `npm test` uses PGlite: a PostgreSQL in the test process, with one connection. It covers interleaved loads, not the locks between parallel connections.
- With `TEST_POSTGRES` set, the tests in `tests/integration/` run on a server instead, each file in databases of its own, and `native.test.ts` is no longer skipped: parallel loads and switches, visitors during a switch or a withdrawal, row security with separate logins, statistics and query plans of a large release, and requests that share one connection in turn. The job `store` of the CI does this with a throwaway server of the official image. The variable takes only a server on the same machine, because the tests make and drop databases and leave their roles behind: never name one that holds anything else.
- `tests/site/` asks the built site over HTTP, in the local Workers runtime: every view, records, both searches, wrong addresses, a withdrawn release and a store that is gone, with their headers and without anything internal, and that no connection stays open. The release is loaded, compared, published and withdrawn with the commands. It runs with `TEST_SITE=1` after `npm run build -- --mode store`, without a `.dev.vars`. The job `store` does it against its server; here it takes PGlite.
- A server does not have everything of Supabase: the tests make the role `anon` themselves, and nothing checks its extensions, its other roles or its pooler. `tests/fixtures/pooler.ts` only imitates what a pooler in transaction mode does with a connection.

## A release, step by step

`npm run release` works on a store that has the migrations. **There is none, and making one, naming it here and each step marked with “Owner” need the approval of the Owner first.** Nothing here deploys the site.

**The address** is read from `SPACE_RELEASE_DATABASE` and nowhere else. An argument with an address is refused, and no message shows any part of it. Set the variable so that it does not get into the history of the shell (`read -rs SPACE_RELEASE_DATABASE && export SPACE_RELEASE_DATABASE`), and never in a file of this repository.

- A server that is not on this machine is refused unless `SPACE_RELEASE_HOST` has exactly its name, and the address `sslmode=verify-full`. `sslrootcert=<file>` names the certificate of a server that has its own authority.
- The login needs no right but to take a role: `space_importer` for `load` and for `publish --channel preview`, `space_operator` for the decisions, either of them for `list` and `compare`. Use two logins (`create login ... noinherit`, then `grant space_importer to ...`), so that who loads cannot publish. Each statement takes the role for its own transaction only, so a pooler in transaction mode is no problem.

| Step | Command (`npm run release -- …`) | |
| --- | --- | --- |
| 1. Check | `check <package> --manifest-sha256 <hash>` | Says why a package is held or rejected, with counts. What is held is a decision for a person, not an error to work around |
| 2. Load | `load <package> --manifest-sha256 <hash>` | Writes a new release and shows it in `preview`, which no visitor reads. **Owner**, if the store is not on this machine |
| 3. Look | `list`, `compare <number> --package <package>` | The release has what the package has, and this differs from the public one: per type what was added, changed and removed; `--ids` lists the IDs |
| 4. Approve | `approve <number> --key <release key>` | **Owner** |
| 5. Publish | `publish <number> --channel public`, then again with `--generation <n> --key <release key>` | **Owner**. Visitors of a site with this store see it at once |
| If it was wrong | `rollback <number> --channel public …` | **Owner**. Back to a release that was public before |
| If it must go | `withdraw <number> --reason <words> --key <release key>` | **Owner**. Final. If it was public, the site shows an outage until step 5 or a rollback |

- Steps 4 and later change nothing without `--key`: they show what would change. The key is the release key of the package, or the fingerprint if it names none; `list` shows it. The generation is the one that was looked at; if the channel was switched since, the command is refused.
- A load that fails or is killed leaves both channels alone. `list` shows it as incomplete or failed; the same command again starts it anew. If only the last step was missing, nothing is written a second time.
- `compare` reads records with their texts and the words of their labels. The references between records are a type of their own, so a release from before they were stored differs in them and not in its records. Rows for the search and the states of hidden texts are not compared; the store checks the first against the texts when it loads.
- The reason of a withdrawal is kept in the log of the store: no private words.
- `--json` gives the result as data. It has IDs and counts, no texts.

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
| Address, certificate, output | `tests/contract/commands.test.ts`: other hosts, options and arguments; a server with a certificate that nobody vouches for or for another name gets no login. Every test of a command looks for the address in its output | refused, and nothing shown |

**Not checked:** Supabase itself with its pooler and its limits, TLS to a server on another machine, Hyperdrive, many visitors at the same time, and times or sizes on hosted hardware.

## Before a deployment

Nothing is deployed. `cloudflare.config.ts` controls two things that a deployment has to respect:

- **The store.** A declared secret is a required one: Cloudflare refuses a deployment without it. The usual build therefore declares none and works without a store. A build in the mode `store` declares it, so such a site cannot go out without its store and show the sample instead.
- **What readers search for.** It is in the address and must not get into logs. Workers Logs, invocation logs, traces, Issues and Logpush are off, and the query is redacted if somebody turns logs or traces on. The server itself logs only the error code of the store.

Still to be decided, because no setting in this repository controls it:

- who may open real-time logs (`wrangler tail` and the dashboard): they can show addresses while somebody watches, and their documentation names no redaction;
- logs, analytics and Logpush of the zone in front of the Worker, and any web analytics;
- the statement and parameter logs of the database, which receives the text as a parameter;
- how errors are noticed at all while the logs are off.

## Rules of reading from the store

- `SPACE_DATABASE` (see `src/env.ts`) is the connection string. Never commit it. For a local run put it into `.dev.vars` (ignored) and build with `npm run build -- --mode store`: `cloudflare.config.ts` declares the name only in that mode, and what is not declared is silently dropped by the local runtime. The login must be allowed to take the role `anon`; every request reads with that role, in a read-only transaction.
- A request leaves nothing on its connection, because a pooler in transaction mode gives it to somebody else next: role and settings are set for the transaction only, statements have no names, and closing ends the transaction first. The answer to the reader does not wait for that (`waitUntil`).
- A request keeps the release it began with. Each statement also returns the release that is published at that moment; if it is another one, the answer is dropped and the page is read again from the new release, once.
- `src/lib/server/headers.ts` sets the headers of every page: no script, no frame, no referrer, `no-store`. A page that needs a script one day needs a policy of its own there. `_headers` is for the files.
- No published release, a withdrawn release and a failed connection are three different error pages (503) and also shown in the frame. None of them is an empty list, old data or the sample.
- The categories of the items are remembered per release. They are used only after the store has confirmed that release, and forgotten when it is found withdrawn.
- A change of the release during a request is handled here and not seen by the reader. A change between two pages of a search starts the list again and says so.
- Both sources give equal pages: `tests/integration/pages.test.ts` compares every view, list and page. Extend it together with `PageSource`.

### Before pages are cached

No page is cached between requests yet. All pages of one release are the same for everyone, so they could be, but only when all of this is true:

- **The release is in the key**, together with the build, the whole path with the language, and the query. `PageSource` knows the release only after it has asked the store. That question has to remain: it is what makes a withdrawn or replaced release disappear at once, and a cache that answers before it would go on showing the old one.
- **The answer is complete and from one release.** Store it only after the page was made without `ReleaseChanged`, and only with status 200. Error pages, the pages of an outage and the invented sample are never stored; their answers say `no-store`.
- **What readers search for is not stored.** Pages with `q` stay out of the cache, because its keys would be a record of the searches, and their number has no limit.
- **Only known addresses are stored.** Unknown parameters are ignored by the pages, so they must not make new entries: build the key from the values that were read, not from the raw address.
- **Browsers ask again.** The address does not name the release, so a browser or another cache in between may keep a page only if it checks it each time (`no-cache` with an `ETag` of the release and the build).
- **Nothing depends on the reader.** As soon as a page shows something of an account, it is `private` and leaves the cache.
- **Withdrawing is tested**: a stored page of a withdrawn release must not be reachable, also not while the store is down.
