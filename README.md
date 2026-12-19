# Support inbox triage

[Open the interactive preview](https://raw.githack.com/saswattulo/support-inbox-triage/main/index.html) · [Client note](CLIENT.md) · [Implementation plan](PLAN.md) · [Test runs](https://github.com/saswattulo/support-inbox-triage/actions)

A support agent opens a message, sees why it needs attention, checks any linked ticket, and records a decision. **No email leaves the app.** No model, API key or external dependencies are required for local use.

**Sample status** — Five synthetic examples in [demo.json](demo.json) exercise the prototype. The supplied 24-message export is still pending. [Demo results](demo-results.json) cover only these five examples.

## Try it

1. Open the preview or run `python3 -m http.server 9000 --bind 127.0.0.1` in this folder and visit http://127.0.0.1:9000.
2. Check the outage first. Compare the two messages referencing SR-401. Only the matching contact sees a linked record in the agent view.
3. Choose a decision, add a correction, then **Save review & next**. Export results before refreshing. The export includes every row and keeps the original suggestion alongside any reviewer decision. Unsaved edits are lost when switching rows.

The public preview uses a third-party development host and may be cached or rate limited. Use invented examples only. For private data work locally, keep files outside Git, and protect exported results. The app reads imports in the browser. It has no account system or shared storage.

## Run the same rules from the terminal

Use Node.js 20 or newer.

```sh
node --test triage.test.js
node triage.js demo.json
# Once the supplied file is available
node triage.js client-inbox.json > results.json
```

The browser looks for `client-inbox.json` at the root and labels its fallback if loading fails. **Open JSON** replaces the queue with a local file. See demo.json for the expected structure. The adapter expects arrays of emails (id, from, subject, body) and tickets (id, customer_email, status). It treats email content as untrusted text. Each input position gets its own output even when IDs repeat.

## How to interpret decisions

Urgent keywords move a row to immediate review. Sensitive topics and incomplete messages get a specialist flag. The matcher looks for explicit references like SR-401 or ticket #401, checks for a unique record, then compares trimmed, case-insensitive email addresses. Missing, ambiguous or mismatched evidence hides the ticket. A match is a lead for the agent, never proof of identity.

Keyword rules can miss indirect warnings and other languages, or trigger on quoted history and negation. Ticket formats outside the supported patterns can be missed. The queue makes no freshness guarantee and does not deduplicate threads. Review every row.
