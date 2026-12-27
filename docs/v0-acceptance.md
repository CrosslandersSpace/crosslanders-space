# The acceptance checks of Web V0

Where each of the 18 checks of the architecture (WAC01 to WAC18) stands, and which test or run says so. **A pass here is no approval to publish and no formal acceptance.** Both are decisions of the Owner.

- **Invented data**: the tests of this repository. They run in the CI too, those of the store also on a PostgreSQL server.
- **Real export**: the newest formal export, loaded into a throwaway database on a developer's PC. Its counts are not in this public repository.
- **Built site**: the build for a store in the local Workers runtime, with invented and with real data. There is no hosted preview: it needs a deployment, which the Owner has not approved. For a hosted preview every check is `blocked`.

`pass`: a named test or a measured run shows it. `part`: what is shown passes, and the last column names the rest. `blocked`: something outside this work is missing. `not_run`: nothing was run. `–`: does not apply there.

| Check | Invented data | Real export | Built site | Shown by | Open, and what it holds up |
| --- | --- | --- | --- | --- | --- |
| WAC01 Scope | pass | part | pass | `contracts.test.ts`: “have one responsible view each: 128 in 31 areas…”, “has the 23 approved views once each”; `site.test.ts`: “sends every view, and a record of each type” | The data has one attribute more than the specification, without a view (`WITHOUT_VIEW` in `attributes.ts`). Which view: a decision. Many attributes are not in an export yet. Publication |
| WAC02 Manifest | pass | pass | – | `package.test.ts`: “is accepted under the former format name”, “a format version”, “contradicting format keys”, “a manifest other than the approved one” | The former format only with invented data |
| WAC03 Files | pass | pass | – | `package.test.ts`: “a wrong package is rejected”, “a package over a limit” | – |
| WAC04 Numbers and IDs | pass | pass | pass | `package.test.ts`: “an ID beyond exact numbers”, “a quantity beyond exact numbers”, “a quantity with a fraction”; `pages.test.ts`: “has the largest exact number as it is”; `search.test.ts`: “marks items that share the name the reader sees” | – |
| WAC05 References | pass | pass | pass | `project.test.ts`: “references”; `store.test.ts`: “a broken load” | – |
| WAC06 Public projection | pass | pass | pass | `project.test.ts`: “internal names”; `store.test.ts`: “of visitors ends at the published release and has no internal name”; `search.test.ts`: “withheld texts”; `failures.test.ts`; every answer in `site.test.ts` | No asset can be shown yet, so nothing tests its approval. Publication of pictures |
| WAC07 States | part | part | pass | `references.test.ts`: “keep what is unknown, not read, not given and none apart”; `systems.test.ts`: “keep both sides of a conflict”, “a state”; `pages.test.ts`: “of a record that a release no longer has is not there…” | No export states “historical”: such a package is held. No record has been retired between two real exports so far. Nothing inside |
| WAC08 Languages | part | part | pass | `contracts.test.ts`: “are matched exactly”; `store.test.ts`: “has an entry in every language, and says when the name is in another one”; `unfinished.test.ts` | Empty, missing and untranslated texts and the order of fallbacks: waits for `feat/text-fallback`. Publication |
| WAC09 Search | pass | pass | pass | `tests/app/search.test.ts`: “the search key”, “gives every hit once over all pages”, “withheld texts”; `tests/integration/search.test.ts`: “has pages without repeats or gaps” | Finding by a fallback name follows WAC08 |
| WAC10 Totals | pass | pass | – | `package.test.ts`: “counts that differ from the source validation”, “an empty dataset”, “a missing required dataset”; `commands.test.ts`: “show a dataset that nobody knows, and what of an accepted package is left out” | – |
| WAC11 Repeatable | pass | pass | – | `package.test.ts`: “has the same fingerprint every time and another one for another release”; `store.test.ts`: “writes nothing when the same release comes again”, “does not bring a replaced release back” | The fingerprint has empty places for the rules on rights and for the assets, which do not exist yet. Publication |
| WAC12 Switch | pass | pass | pass | `store.test.ts`: “a broken load”, “two loads at once”; `commands.test.ts`: a load whose process is killed; `native.test.ts`: “two loads”, “two switches” | Loads at the same time only with invented data |
| WAC13 Delta | pass | part | not_run | `tests/contract/delta.test.ts`: “a list of changes ends as the full package”, “…is refused”, “…is held”; `tests/integration/delta.test.ts`: loaded, approved, published, refused and killed. On the PC with real exports: five cases over none to four revisions, record by record equal to the full export of the same state | Loads only together with that full export. Real exports so far have no removed record, none that came back and no other set of languages. A real list was not loaded into a store. Publication |
| WAC14 Unchanging reads | pass | part | part | `pages.test.ts`: “comes from one release, wherever another one is published during the request”, “start again with a notice when the release changed between two pages…”; `kept.test.ts`; `native.test.ts`: “a visitor” | A switch in the middle of a request only with invented data. Rights are withdrawn for a whole release, not for one record. Publication |
| WAC15 Access | part | – | part | `store.test.ts`: “access”; `native.test.ts`: “is held by row security to the published release…” | Visitor, importer and operator are shown. The owner of a record and another reader: waits for `feat/personal-records`. V2 |
| WAC16 Independent data | part | not_run | not_run | `pages.test.ts`: “of a record that a release no longer has is not there…” (the article stays); `articles.test.ts`: “the facts in an article” | Personal records: waits for `feat/personal-records`. Posts are V4 |
| WAC17 Meaning of quests | pass | part | pass | `quest-guidance.test.ts`: “keep every stage of a guidance…”, “say whose text speaks of days…”; `project.test.ts`: “of completion say nothing where the export says nothing”; `quests.test.ts`: “says its connections in both directions, and that they are no conditions to accept it”, “never promises an order or a number of days” | The real export does not have the steps of a guidance, the words about days and the levels yet: `blocked` by the supply. Publication of those parts |
| WAC18 Real data | – | pass | pass | A run on the PC: load, compare, publish, every page of a record, copy and restore of the database, a new site on the copy | A hosted database and a hosted preview: `blocked`. Limits for times and sizes are to be agreed with the Owner. Publication |

Nothing in the last column holds up internal work. The gaps for a publication are named there.

## What a delta still needs (WAC13)

A list of changes can be loaded on the package that it begins with, if the result equals the full export of the new state. What is not certain is refused, and the way back is that full export. It is no replacement for it: the specification asks for the comparison, and the export itself gives no other proof. For that the builder would have to write into the manifest of a list

- the release key or a digest of the state that it begins with. The number of a revision is not enough: two real exports with the same number have different quests;
- a digest of the whole state that it leads to, so that the result can be checked without the full export.

A withdrawal of single records is not part of this yet: `feat/withdraw-record`.
