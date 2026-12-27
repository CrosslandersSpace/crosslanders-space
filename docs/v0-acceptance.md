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
| WAC08 Languages | pass | part | pass | `unfinished.test.ts`: “tells an empty text, a missing one and one that is the same as in English apart”, “is hidden in every language and not found by falling back”; `missing-names.test.ts`: “is said to be in another language if it has a name there”; `pages.test.ts`: “of texts that are there in some languages only, or in none”; a run with the real export: names and descriptions from another language, and names that no language has | The real export has no empty text, and English wherever another language is missing: both only with invented data. A text that is the same as in English is shown as it is, not judged. Nothing inside |
| WAC09 Search | pass | pass | pass | `tests/app/search.test.ts`: “the search key”, “finds the same item from every language and says which name it was”, “gives every hit once over all pages”, “withheld texts”; `tests/integration/search.test.ts`: “has pages without repeats or gaps”; a run with the real export: by the own name in 13 languages, by a name from another language, by number without a name, and by withheld names, which find nothing | – |
| WAC10 Totals | pass | pass | – | `package.test.ts`: “counts that differ from the source validation”, “an empty dataset”, “a missing required dataset”; `commands.test.ts`: “show a dataset that nobody knows, and what of an accepted package is left out” | – |
| WAC11 Repeatable | pass | pass | – | `package.test.ts`: “has the same fingerprint every time and another one for another release”; `store.test.ts`: “writes nothing when the same release comes again”, “does not bring a replaced release back” | The fingerprint has empty places for the rules on rights and for the assets, which do not exist yet. Publication |
| WAC12 Switch | pass | pass | pass | `store.test.ts`: “a broken load”, “two loads at once”; `commands.test.ts`: a load whose process is killed; `native.test.ts`: “two loads”, “two switches” | Loads at the same time only with invented data |
| WAC13 Delta | not_run | not_run | not_run | `package.test.ts`: “a delta” is held | Not built. V0 works with full exports. See below |
| WAC14 Unchanging reads | pass | part | pass | `pages.test.ts`: “comes from one release, wherever another one is published during the request”, “start again with a notice when the release changed between two pages…”, and the comparisons of all pages with what is withdrawn; `withdrawn.test.ts`: “are of one moment, wherever in a request something is withdrawn”, “that were kept are not given out any more, not even to a browser that has one”; `kept.test.ts`; `native.test.ts`: “a visitor”; `site.test.ts`: “gives no kept page with a record that was withdrawn since…” | A release, a record or one text can be withdrawn. With the real export a release was withdrawn on the site, and records only in the store, where the time of the pages was measured. A switch in the middle of a request only with invented data. Workers KV itself was never used. Publication |
| WAC15 Access | part | – | part | `store.test.ts`: “access”; `native.test.ts`: “is held by row security to the published release…”; `withdrawn.test.ts`: “keeps who, when and why for the operator, and nobody else can ask for the list”, “of the own records of a reader”; `tests/browser/records.test.ts`: “are the same pages for everybody: what is noted is in no answer of the site” | Visitor, importer and operator are shown, also for what is withdrawn. What a reader notes stays on the device, so the site has nothing yet that belongs to one reader. The owner of a record and another reader come with accounts. V2 |
| WAC16 Independent data | part | not_run | not_run | `pages.test.ts`: “of a record that a release no longer has is not there…” (the article stays); `articles.test.ts`: “the facts in an article” | Personal records: waits for `feat/personal-records`. Posts are V4 |
| WAC17 Meaning of quests | pass | part | pass | `quest-guidance.test.ts`: “keep every stage of a guidance…”, “say whose text speaks of days…”; `project.test.ts`: “of completion say nothing where the export says nothing”; `quests.test.ts`: “says its connections in both directions, and that they are no conditions to accept it”, “never promises an order or a number of days” | The real export does not have the steps of a guidance, the words about days and the levels yet: `blocked` by the supply. Publication of those parts |
| WAC18 Real data | – | pass | pass | A run on the PC: load, compare, publish, every page of a record, copy and restore of the database, a new site on the copy | A hosted database and a hosted preview: `blocked`. Limits for times and sizes are to be agreed with the Owner. Publication |

Nothing in the last column holds up internal work. The gaps for a publication are named there.

## What a delta would need (WAC13)

A delta is held today, whatever is in it, and nothing of it is read. Missing are:

- the release it is based on, identified exactly, and a refusal if that is not the one in the store or the scope is another one;
- records that replace the old one as a whole; a record that is not in the delta stays;
- texts that are replaced by record and field in all languages at once, and what happens when a language comes or goes;
- records that are retired, and ones that come back;
- a change of the rules alone, without new data, and several revisions in one step;
- the proof that the result equals the full export: the counts and a digest of what the pages read;
- a way back to a full import whenever one of these is not certain.
