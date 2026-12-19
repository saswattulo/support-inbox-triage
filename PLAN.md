# Kelvin support inbox · Delivery plan

## Scope and current progress

Prepare safe acknowledgments for routine questions and show agents where to investigate. A support lead should review the routing policy and approve wording before any live trial. There is no mailbox connection or sending capability.

| Stage | Deliverable | Check |
| --- | --- | --- |
| 1. Input and evidence | [Ticket matcher](matching.js) and [matches](matches.json) | 24 records retained. Sixteen references match the snapshot. None verifies identity. |
| 2. Intent and priority | [Rules](classifier.js) and [assessment](assessment.js) | Safety outranks routine questions. English and selected Hinglish phrases are covered. |
| 3. Follow-ups | [Contact history](contact-history.js) | Two possible groups across five messages. No rows merged. |
| 4. Assisted replies | [Drafting policy](drafting.js) and [results](results.json) | Six acknowledgments, 16 manual reviews and two business messages. Optional local Qwen and hosted OpenAI adapters. |
| 5. Verification | [Evaluation](EVALUATION.md) and [benchmark](benchmark.js) | Reproduce with `node --test`, `node evaluate.js` and `node benchmark.js`. Review the remaining judgment call with the team. |
| 6. Review dashboard (done) | Browser queue, original message, ticket evidence, suggested action, editable draft, correction and export | Test all 24 rows, mobile and desktop navigation, persistence, export and evaluation figures before release. |
| 7. Public demo | Static hosting and a verified link in the README | Publish only the fictional sample after approval. Open the link signed out, verify its data and repeat the review and download flow. |

[Architecture and data boundaries](ARCHITECTURE.md) · [Client note](CLIENT.md)

## First-hour priorities

Give agents one queue that highlights messages to check first and surfaces a ticket only when there is supporting evidence. Keep a human responsible for every reply. One day of emails cannot establish how often a rare but costly error occurs.

| Minutes | Work | Exit check |
| --- | --- | --- |
| 0–10 | Inspect the client brief, every email and ticket schema. Separate business context from untrusted message content. Count missing fields, repeated IDs, ambiguous contacts and ticket states. | Document actual counts and examples. Confirm permission before publishing any data. |
| 10–20 | Hand-label likely urgent messages and expected ticket links independently. Agree which evidence supports a match. | Each email has a source position, ID and expected handling. |
| 20–35 | Parse the actual inbox and ticket export. Keep the matcher deterministic, prefer explicit references and withhold uncertain records. | One command produces results.json in input order. No email side effects. |
| 35–45 | Review in the browser, test urgent and conflicting evidence, export corrections. | All 24 rows accounted for, including malformed and duplicate messages. No incorrect status exposed on reviewed cases. |
| 45–55 | Compare every row with the independent labels. Fix systematic issues and add tests for regressions. | Report actual errors, missed escalations and unresolved rows. Avoid accuracy claims beyond the sample. |
| 55–60 | Update the client note with concrete findings, rerun from a clean checkout, check the public link while signed out and review staged files. | README includes run command, tests, input, output, demo, limitations and client note. |

This timebox is a proposed sequence for the take-home. For a shorter session, preserve complete row coverage, evidence and tests.

## What can fail

| Failure | Response |
| --- | --- |
| An email quotes a ticket belonging to someone else, or a shared mailbox hides the real customer | Withhold conflicting matches. Have an agent verify authorization in the source system even for an apparent match. |
| A stale status conflicts with a complaint | Show the export as historical evidence. Check the live record before making a promise. |
| Quoted history, forwarded text, multiple issues, language variation or sarcasm confuse keywords | Keep all rows visible. Include missed cases in a reviewed regression set. Never treat absence of a flag as safety. |
| Duplicate webhooks, bounced mail or out-of-office responses cause loops | Before sending anything, use stable delivery IDs, thread checks, automated sender suppression and a durable send ledger. |
| Input schema changes or exports are truncated | Compare source counts, validate required fields and alert on abnormal missing data. Route failures to the existing inbox. |
| A malicious message asks the system to disclose records or execute instructions | Render as plain text. No tools or sending privileges for message content. Only fixed labels and allowed sentences reach the model. Validate its output independently. |
| A review is lost or private data is exposed | Export before refresh. For production, add access controls, audit history, limited retention and a private deployment. Never publish real support records. |

## Weekly operation

1,800 emails per week averages 360 per five-day working day. See the [measured benchmark and cost scenarios](EVALUATION.md). The local rules incur $0 in model fees. At an assumed 30 seconds of triage per message, review takes 15 hours per week, or $450 at $30/hour before resolution work. Each 10 seconds saved per email is 5 hours per week. Measure handling time against the current process before claiming savings. Hosting, integration, monitoring and maintenance need separate quotes.

For production, ingest through a read-only mailbox connector and fetch current tickets using least privilege. Queue bursts, retry transient failures with limits, and reconcile counts each day. Log reviewer decisions, rule version and reasons with minimal personal data. Assign a shift lead to handle urgent cases and review disagreements daily.

Run in parallel with the existing process. Track missed urgent cases, false links, time to first human action, corrections and unresolved volume. Stop the pilot for any unauthorized disclosure or missed critical incident and investigate. Before enabling even a receipt, require approved templates, sender and loop checks, a small monitored rollout, a named owner and an immediate disable switch.
