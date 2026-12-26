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
- `store-search.ts` answers the same interface from `game.search_entry` with the rights of a visitor. The pages do not use it yet. It compares by plain text functions, never by patterns, and reads all names of the release for each question: under row security PostgreSQL uses no trigram index for this role, so none is made.
- Every answer names its release, and links to later pages carry it. If the release has changed in between, the list starts again at its first page and says so.
- Order: whole name, beginning, part, then ID. The conditions are all in the address; categories are named there by their English name, because label numbers change with a release.

## Rules of the import

- **Rejected**: wrong size, hash or count, missing or unlisted files, missing datasets, contradictions.
- **Held**: unknown dataset, format, version, language or value; delta packages; empty datasets; exceeded limits. Nothing is projected.
- Unknown fields are reported and dropped. A field reaches the website only if `project.ts` writes it.
- Only a `resolved` reference has an ID and can become a link. Any other state is shown as not confirmed.
- A missing quantity is not confirmed. It is never 0 or 1.
- Every reference keeps its state up to the page: `not_given`, `unknown`, `not_read`, `several`, `no_text`, `unavailable` and `unresolved` are different things.
- A hint with gaps is a template, not a text. Only `fillTemplate` completes it, and an incomplete hint is marked.
- A localization key whose English text has an unfinished marker is hidden in every language. Its state and the state of each language's own text are kept apart, without the text. Both are read anew on every import.
- Labels of tags are numbered per release. The number is not an ID.
- Internal names stay in `tools/importer/`. The guard refuses a projection with any text outside the text rows that is not an ID or a word of the contract.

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
