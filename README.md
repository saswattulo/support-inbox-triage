# Support inbox triage

[Evaluation and weekly costs](EVALUATION.md) · [Screen recording](https://saswattulo.github.io/support-inbox-triage/demo.webm) · [Live demo](https://saswattulo.github.io/support-inbox-triage/) · [Client note](CLIENT.md) · [Implementation plan](PLAN.md) · [Architecture](ARCHITECTURE.md) · [Test runs](https://github.com/saswattulo/support-inbox-triage/actions)

## Assess the 24-message inbox

[Review every result](results.json) or reproduce the report with Node.js 20 or newer.

```sh
node triage.js client-inbox.json
node --test
```

The default command suggests which team should review each message and why, and prepares acknowledgments when appropriate. It makes no model or network calls. It cannot send email, transfer a case or change a ticket. The [dashboard](index.html) now shows these same 24 results.

| Review risk | Count | What the team should check |
| --- | ---: | --- |
| Critical | 1 | m11 reports a burning microwave. Contact the safety lead immediately, even without a service number. |
| High | 5 | Investigate complaints m03 and m15, protect the identity document in m08, verify the cancellation request in m13 and investigate the cash allegation in m20. |
| Medium | 9 | Check dispatch for m04, possible follow-ups m07 and m22, two refunds, a supplier invoice, two unresolved service references and an installation request. |
| Low | 9 | Review eight routine service enquiries and one sales proposal. No requester has been verified. |

### Check related messages before replying

When `reviewTogether` is true, look up the other rows with the same `reference`. Check the live ticket and prior responses, then verify each requester separately. The export lacks sender addresses, thread IDs and outbound messages. The flags help agents avoid overlapping replies. They cannot prove a customer is still waiting or prevent a duplicate send.

| Ticket | Messages in arrival order | Time between messages | Review recommendation |
| --- | --- | --- | --- |
| SR-40112 | m01 → m07 → m15 | 99 min, then 161 min | Check for an earlier answer at m07. Take m15 to a supervisor because it also reports dissatisfaction. |
| SR-40099 | m12 → m22 | 256 min | Check whether the first scheduling question has already been answered. |

[Contact history](contact-history.js) groups exact ticket matches within one input batch. It preserves every row in input order. For groups, `contactHistory` records the count, chronological position, previous input row and whole minutes since the first and previous messages. Timestamps must include a UTC offset or Z. Missing or duplicate message IDs, invalid times or ties make the sequence uncertain. These groups get at least medium review without an invented order or time gap.

The pilot uses a provisional rule for service status questions. The first keeps its original priority. The second message on that ticket gets at least medium review. The third or later goes to a supervisor at high priority. The count includes all exact mentions of the ticket. Specialist actions such as the safety response remain in place. Confirm these thresholds with the support lead before operational use. The batch has no memory across runs.

### How to read the report

- **Intent.** [The classifier](classifier.js) checks the subject and body for English and selected Hinglish phrases. The highest risk sets the primary category. Ties follow rule order. All detected categories remain in `intents`. For example, m15 includes both a complaint and a request for an update.
- **Risk.** [The assessment step](assessment.js) combines those signals with the ticket match. Unresolved service requests, mixed sales and service messages, and unknown intent require at least medium review. A contact conflict raises risk to at least high. A missing or conflicting reference cannot downgrade a safety warning.
- **Human decision.** Read `reason`, `flags`, `queue` and `action` together. They use fixed text and suggest a next step. `risk` describes the review priority. It gives no permission to share information or send a reply.
- **Limits.** A keyword rule can overreact to quoted or negated text and miss indirect descriptions, spellings and other languages. It cannot inspect attachments. Tests check the 24 examples and additional cases. They do not estimate performance on future mail. Review every message.

## Prepare acknowledgments for review

[All 24 decisions and offline drafts](results.json) · [Six drafts from the local model run](llm-drafts.json)

The prototype proposes six acknowledgments, holds 16 messages for individual review and suggests skipping a customer support reply for the supplier invoice and sales pitch. Even those two messages stay in the report for review. Nothing is sent or automatically archived.

The [drafting policy](drafting.js) runs after classification, reference checks and repeat-contact grouping. Only an isolated, low-risk service enquiry with one exact reference, one intent and no conflicting information qualifies. Unassigned visits require dispatch review. The Kelvin export has no contact fields. A draft can acknowledge a question without disclosing anything about a ticket. One-sided contact information, mixed requests and related messages stay with a human.

**What the model does.** Local code derives language (English or Hinglish), topic (status or visit) and tone (neutral or waiting). An optional language model composes two sentences by choosing an opening and a closing from the [permitted phrases](reply-phrases.js). This vocabulary is a proposed starting point for the support lead to review. Neither adapter receives the email, customer identifiers, ticket number, service data or attachments. No model controls eligibility, priority or sending.

The validator accepts only exact combinations for that brief. A failed request, refusal, invalid answer or missing API key yields a local acknowledgment marked `template_fallback`. A successful model selection is marked `llm`. The default offline command uses `template`. A withheld draft is `null` with an explanation in `replyReason`. Every result has `autoSend: false`.

### Optional model runs

**Local Qwen.** I tested Qwen2.5-0.5B-Instruct Q4_K_M with [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13523). Download the [GGUF model](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf) outside the repository, save it as `model.gguf` and start the local server in that directory.

```sh
llama-server -m model.gguf --alias support-drafter --host 127.0.0.1 --port 11435 -c 2048 -t 2 -np 1 --no-webui
```

In another terminal, run this from the repository.

```sh
node triage.js client-inbox.json --local
```

Three distinct briefs covered the six eligible messages. The batch reused the response for identical briefs. In the recorded run the model picked the same sentences as the offline templates for every draft. This sample does not demonstrate any benefit from the additional model calls. The offline path remains the default.

**OpenAI.** Set `OPENAI_API_KEY` through your environment or secret manager. Keep the key out of files, browser code, shell arguments and Git. The following command uses the Responses API with `gpt-4.1-mini` and `store: false`. This mode sends only the labels and permitted phrases described above to OpenAI. Requests may incur charges. The adapter was tested with mocked responses. No live OpenAI call was made. Check the [model shutdown schedule](https://developers.openai.com/api/docs/deprecations) before use.

```sh
node triage.js client-inbox.json --openai
```

Both flags are opt-in and mutually exclusive. Check `draftSource` and stderr for fallback warnings. Stop the local server after testing. The model files and API key are unnecessary for the default command or tests.

## Simulated replies

```sh
node reply.js client-inbox.json > outbox.json
```

This stage uses dummy sender addresses from [dummy-senders.json](dummy-senders.json) (`@customers.kelvin-sample.test`). The [mailer](mailer.js) is a simulated transport. It opens no connection, refuses any address outside `.test`, rejects blank replies and refuses a second reply to the same message. [outbox.json](outbox.json) records the result.

- **Less critical messages.** The six low-risk acknowledgments are sent automatically through the simulated transport. Today the text is the approved template. A model can supply it later through the existing `--local` or `--openai` drafting path, with the same phrase validation.
- **Critical messages.** Nothing is sent automatically. The dashboard shows an editable subject and body, prefilled from a fixed safety template, and a **Send reply (simulated)** button. A person must click it and confirm. The send is recorded in the export as `sentReply`.
- **Everything else** (high, medium, repeat contacts, mixed requests) stays with an agent.

`results.json` still says `autoSend: false` because the drafting stage never sends. Only this stage does, and only to dummy addresses. Before any real address is allowed, add the controls in [PLAN.md](PLAN.md): a durable send ledger, loop and out-of-office checks, verified requesters, an owner and an off switch.

## Validate the inbox and find service tickets

To run just the matching step, use the following command.

```sh
node matching.js client-inbox.json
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

**Input contract.** The command expects `inbox` and `open_tickets_export.tickets` arrays. It checks subject, body and optional ticket fields for SR followed by a hyphen or spaces and exactly five digits, as observed in this export. The matching is case insensitive. It makes no guesses about shorter numbers. It ignores common mail quote markers but can still pick up unmarked quoted text and cannot tell whether two people quoting the same number are related.

The report keeps one row per inbox position. Missing content, repeated IDs and unusable rows produce issues. Invalid JSON, missing arrays and invalid ticket keys fail the batch with a nonzero exit code. The standalone matcher does not validate visit schedules or assess the urgency of a message. A missing reference can still be an emergency.

## Review dashboard

By default the dashboard loads [client-inbox.json](client-inbox.json) and [results.json](results.json), so it shows the 24-message pipeline output: risk, queue, reason, flags, ticket-match evidence, repeat-contact position, and the proposed acknowledgment (editable, never sent). Rows sort by risk. Filters cover immediate, ticket check, review together, drafts, pending and reviewed. Regenerate `results.json` with `node triage.js client-inbox.json > results.json` after changing rules.

**Open JSON** is the older path. It runs the simple five-message rules from [demo.json](demo.json) in the browser and does not draft replies or use the full pipeline. If the sample files cannot load, the dashboard falls back to that five-message demo.

### Try it

1. Open the [live demo](https://saswattulo.github.io/support-inbox-triage/) or run `python3 -m http.server 9000 --bind 127.0.0.1` in this folder and visit http://127.0.0.1:9000.
2. Check the outage first. Compare the two messages referencing SR-401. Only the matching contact sees a linked record in the agent view.
3. Choose a decision, add a correction, then **Save review & next**. Export results before refreshing. The export includes every row and keeps the original suggestion alongside any reviewer decision. Unsaved edits are lost when switching rows.

The public demo is served by GitHub Pages and publishes only the invented sample files. Use invented examples only. For private data work locally, keep files outside Git, and protect exported results. The app reads imports in the browser. It has no account system or shared storage.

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
