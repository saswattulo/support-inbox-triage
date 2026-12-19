# Support inbox triage

[Open the interactive preview](https://raw.githack.com/saswattulo/support-inbox-triage/main/index.html) · [Client note](CLIENT.md) · [Implementation plan](PLAN.md) · [Test runs](https://github.com/saswattulo/support-inbox-triage/actions)

## Phase 1 · Validate the inbox and find service tickets

Run with Node.js 20 or newer. All processing is local. No dependencies, model calls or email sending.

```sh
node matching.js client-inbox.json
node --test
```

[See all 24 results](matches.json) or run `node matching.js path/to/client-inbox.json > my-matches.json` on the original file. The [sample](client-inbox.json) contains the invented inbox and export. We replaced the phone and Aadhaar numbers with placeholders and omitted the client brief. Both files produce identical matches.

| Result | Rows | Meaning |
| --- | ---: | --- |
| exact | 16 | One complete reference found in exactly one export record. Verify the requester and check the live ticket before sharing details. |
| missing | 6 | No service reference. An order, model or invoice number cannot identify a service ticket. |
| invalid | 1 | m14 has only four digits. Ask for the complete number. |
| unknown | 1 | m21 cites SR-40160, which is absent from this snapshot. Check the live system. |
| ambiguous | 0 | Multiple candidates, competing references or duplicate export records. No ticket selected. |
| mismatch | 0 | Invalid or conflicting contact information. No ticket selected. |

**What a match proves.** The export contains 13 unique tickets, including two marked closed. No message has a sender address and no ticket has a customer address. An exact match only connects a number to the snapshot. Every result has `identityVerified: false` and `autoSend: false`. The report omits message text, contact details, products, dates and ticket status. Treat message IDs and ticket numbers as internal identifiers.

**Input contract.** The command expects `inbox` and `open_tickets_export.tickets` arrays. It checks subject, body and optional ticket fields for SR followed by a hyphen or spaces and exactly five digits, as observed in this export. The matching is case insensitive. It makes no guesses about shorter numbers. It can pick up quoted text and cannot tell whether two people quoting the same number are related.

The report keeps one row per inbox position. Missing content, repeated IDs and unusable rows produce issues. Invalid JSON, missing arrays and invalid ticket keys fail the batch with a nonzero exit code. The matcher does not validate visit schedules or assess the urgency of a message. A missing reference can still be an emergency.

## Separate five-message dashboard demo

The prototype uses [demo.json](demo.json) and the earlier [demo results](demo-results.json). It does not yet use the 24-message matching pipeline.

### Try it

1. Open the preview or run `python3 -m http.server 9000 --bind 127.0.0.1` in this folder and visit http://127.0.0.1:9000.
2. Check the outage first. Compare the two messages referencing SR-401. Only the matching contact sees a linked record in the agent view.
3. Choose a decision, add a correction, then **Save review & next**. Export results before refreshing. The export includes every row and keeps the original suggestion alongside any reviewer decision. Unsaved edits are lost when switching rows.

The public preview uses a third-party development host and may be cached or rate limited. Use invented examples only. For private data work locally, keep files outside Git, and protect exported results. The app reads imports in the browser. It has no account system or shared storage.

### Run the demo rules from the terminal

Use Node.js 20 or newer.

```sh
node --test triage.test.js
node triage.js demo.json
```

The browser looks for `client-inbox.json` at the root and labels its fallback if loading fails. **Open JSON** replaces the queue with a local file. See demo.json for the expected structure. The adapter expects arrays of emails (id, from, subject, body) and tickets (id, customer_email, status). It treats email content as untrusted text. Each input position gets its own output even when IDs repeat.

### How to interpret demo decisions

Urgent keywords move a row to immediate review. Sensitive topics and incomplete messages get a specialist flag. The matcher looks for explicit references like SR-401 or ticket #401, checks for a unique record, then compares trimmed, case-insensitive email addresses. Missing, ambiguous or mismatched evidence hides the ticket. A match is a lead for the agent, never proof of identity.

Keyword rules can miss indirect warnings and other languages, or trigger on quoted history and negation. Ticket formats outside the supported patterns can be missed. The queue makes no freshness guarantee and does not deduplicate threads. Review every row.
