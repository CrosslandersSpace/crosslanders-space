# Crosslanders’ Space

Web application. Approved architecture: SvelteKit / TypeScript / Cloudflare Workers / Supabase PostgreSQL. CDB is the sole game-data construction pipeline: this repository checks and projects its export and never interprets original game files.

## Development boundaries

- Synthetic fixtures only in this public repository. No game originals, private exports, credentials or unapproved assets.
- No deployment, DNS changes or paid cloud resources until separately approved.

| Step | Content | State |
| --- | --- | --- |
| V0-A | Application shell, locale routing, view registry, checks and build | implemented |
| V0-B | Manifest and typed import contract | implemented |
| V0-C | PostgreSQL store: staging, checks, atomic switch, rollback, withdrawal, access rules | implemented and tested in a local in-process PostgreSQL only; no Supabase project exists, and nothing loads into one yet |
| V0-D–F | Pages from the store, integration and update verification | not started |

The shell shows invented sample data only. Pages without a source say so.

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
```

`import:check` reads a private export package and prints a report. It writes no records. Exit code 0 is accepted, 1 rejected, 2 held for a decision. Do not commit its input or output.

## Layout

| Path | Content |
| --- | --- |
| `src/lib/contracts/` | Locales, views, web records and links: what the website may know |
| `src/lib/server/read-model/` | Data for the pages; currently the sample |
| `src/routes/` | Language choice, and one route for all views, resolved by the view registry |
| `tools/importer/` | Package verification, private source records, projection, final guard, loading into the store |
| `supabase/migrations/` | The store: `ops` and `staging` are private, `game` is what the website may read |
| `tests/` | Tests and the fixture builder, with invented names and numbers |

## Search

`src/lib/server/read-model/search.ts` is the only place that knows how items are found. The common search and the items page use its interface `NameSearch`, so a database can take the place of the index in memory.

- Only names for readers are searched, in all languages. Withheld texts are not in the projection and cannot be found.
- Width, compatibility forms, case and spaces are made equal for the comparison only. Accents, kana and variants of characters are not.
- The common search covers what has a page of its own: items, quests, people and recipes. A recipe is found by the name of its product.
- Order: whole name, beginning, part, then ID. The conditions are all in the address; categories are named there by their English name, because label numbers change with a release.

## Rules of the import

- **Rejected**: wrong size, hash or count, missing or unlisted files, missing datasets, contradictions.
- **Held**: unknown dataset, format, version, language or value; delta packages; empty datasets; exceeded limits. Nothing is projected.
- Unknown fields are reported and dropped. A field reaches the website only if `project.ts` writes it.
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
- The number of a reward entry is raw: it is never shown as an amount. The numbers of an offering are never added up.
- The description of a role has gaps that nobody can fill: it is a template, and the page says so.
- The store does not know the entity type `guild_role` and the text field `permissions` yet, so it refuses a release that has them.

## Rules of the store

- `loadRelease` in `tools/importer/store.ts` writes an accepted projection as a new release. The database checks counts, references and texts, then the preview pointer moves in one transaction. There is no command for it yet: the caller brings the connection.
- Rows are written only by the functions in `supabase/migrations/`. No role can write a table, and a checked release never changes.
- The same fingerprint again writes nothing and switches nothing. A failed load leaves the active release alone and can be repeated.
- A switch names the generation it replaces. If somebody else was faster, it is refused.
- There are two pointers. The importer moves `preview`; only the operator approves a release and moves `public`. Visitors (`anon`) read the release that `public` points to and nothing else.
- Going back to a kept release is a separate, explicit act of the operator.
- Withdrawing is final and works at once: a channel that showed the release shows nothing. Its rows are kept, unreadable for every role of the store; deleting them is not decided.
- `unavailable` is stored as `unresolved`, because visitors could query it. Texts that are not shown are only counted by state, in `ops`.
- `searchKey` in `src/lib/contracts/` levels width, case and spacing only. Names and queries must both go through it: a name with the language it is written in, a query once in general and once for the names in Turkish.
- Tests use PGlite, which has one connection. They cover interleaved loads, not the locks between real parallel connections.
