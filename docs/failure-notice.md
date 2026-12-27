# How the operator learns of a failure

A proposal. Nothing of it is turned on, built or tested on an account. All facts about Cloudflare are from its documentation, read on 2026-12-27; prices are in US dollars as given there.

The site writes one line for each request that fails, with nothing of the reader in it (README, "Failures"). Today that line goes nowhere, because all logs are off in `cloudflare.config.ts`. Two things are missing: a place that keeps the line **without adding the address, the search words, the IP or the browser of the reader**, and somebody who tells the operator.

## Recommendation

1. **Keep the records in Workers Analytics Engine.** The site hands over the fields of the record and nothing else. According to the documentation a row has only the dataset, the time, a sampling number and the values that were handed over. Workers Logs stay off.
2. **Ask `/health` every five minutes** from a second, very small Worker with a Cron Trigger, over the public address. If the answer is not 200, says `sample`, or does not come, it writes a row of its own. So a failure at night without any reader is noticed too.
3. **Let a Cloudflare Monitor count the rows** and send an email if there are any. While the failure lasts it repeats the email, by default every hour.

The second Worker sends no email itself, so no mail domain, no DNS record and no memory of the last state is needed. About 60 lines of code; not written yet, because it depends on this decision.

**Cost: probably nothing.** On the Workers Free plan 100,000 rows and 10,000 queries a day are included, and Cloudflare does not bill Analytics Engine yet. On the Paid plan (at least $5 a month for the account) 10 million rows and 1 million queries a month are included, then $0.25 and $1.00 per million. The second Worker makes 288 requests a day, and `/health` as many again, out of 100,000 on the Free plan. Rows are kept for three months.

## What the Owner has to approve

- [ ] The dataset for failure records, in the site's configuration. Cloudflare creates it with the first row.
- [ ] The second Worker with its Cron Trigger (the Free plan allows 5 for an account).
- [ ] The Monitor, and **the email address** it writes to.
- [ ] That failure records are kept at Cloudflare for three months. They have the time, the view (such as "item"), the number of the release, the status, the kind of failure and how long it took.

No paid plan is part of this. If one turns out to be necessary for the Monitor, that is a new question. The Worker must be deployed first, which is a decision of its own.

## The ways that were compared

| Way | Is the reader in it? | Plan and price |
| --- | --- | --- |
| **Analytics Engine** | No. Only what the site hands over | Free and Paid, see above |
| Workers Logs, usual setting | **Yes**: address, headers and some of what Cloudflare knows about the request. Redaction works by rules of thumb, and the documentation itself warns that IPs and search words can remain | Free: 0.5 GB a day, 7 days. Paid: 50 GB a month, then $0.25 per GB; storage 10 GB-month, then $0.10 |
| Workers Logs with `invocationLogs: false` and `redactQueryString: true` | The log of the request itself is gone. Whether our line still gets the address attached is **not confirmed**. It does share an ID with its request, and the documentation lists a Ray ID, which can be looked up in other Cloudflare logs | as above |
| Workers Issues | **Yes**: "invocation and request details". It would react to every answer 5xx | Every plan; free during the open beta |
| Real-time logs (`wrangler tail`) | **Yes**: address and headers, on the screen of whoever looks. Nothing is stored | No price given |
| Tail Worker | It **receives** address, headers and location, and our code would have to drop them | Paid only; CPU time ($0.02 per million ms after 30 million) |
| Workers Logpush | It has an "Event" field with details of the request. Whether the field can be left out was not checked | Paid only; 10 million requests a month, then $0.05 per million |

| Way to be told | What it notices | Plan and price |
| --- | --- | --- |
| **Monitor on the dataset** | Any failure that wrote a row. By email or webhook on every plan | No price given; "the datasets available depend on your plan" |
| Cloudflare Health Check on `/health` | The answer of `/health`, on every change, by email. No code | Domain on the Pro plan or higher ($25 a month as shown on the page of the plan); 10 checks |
| Second Worker sends the email itself | The same as recommended, but it needs a memory of the last state and a mail domain with **DNS records** | Free to verified addresses, on every plan |
| Workers Issues with an automation | Any answer 5xx, to a webhook or chat. The reader is in it | see above |

If the Monitor cannot be used on our plan, the Health Check is the next best: nothing to maintain, but $25 a month, and `/health` does not notice an error in a page.

## Not confirmed

- Whether a Monitor can read Analytics Engine on the **Free** plan. The two pages together suggest it: "Monitors evaluate a SQL API query", and that API has these datasets. No page says so for a plan, and no page gives a price for Monitors.
- How soon a row can be counted, and so how long after a failure the email comes.
- What happens to rows above the daily limit of the Free plan. Rows can also be sampled at a high volume; for "are there any" that should not matter.
- When Cloudflare will begin to bill Analytics Engine ("in the coming months").
- Nothing here notices a failure of Cloudflare itself or of its Cron Triggers. Only a service elsewhere could; none was compared.
- What Cloudflare records about requests to every site by itself (its traffic statistics) was not examined. It does not depend on this choice.

## Sources

All under `developers.cloudflare.com`: `/workers/observability/logs/` (`workers-logs`, `real-time-logs`, `tail-workers`, `logpush`), `/workers/observability/issues/`, `/observability/pricing/`, `/analytics/analytics-engine/` (`pricing`, `limits`, `sql-api`), `/analytics/sql-api/datasets/`, `/notifications/monitors/`, `/health-checks/`, `/email-service/platform/limits/`, `/workers/platform/` (`pricing`, `limits`), `/logs/logpush/logpush-job/datasets/account/workers_trace_events/`. The price of the Pro plan: `www.cloudflare.com/plans/pro/`.
