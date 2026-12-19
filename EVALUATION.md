# Kelvin inbox evaluation

**Recommendation** — Pilot with agents reviewing every row. For the 24 invented messages, prepare six acknowledgments, send 16 cases to individual review and keep two business messages out of the customer reply workflow. No email was sent. The burning microwave in m11 needs immediate safety review.

## What changed after review

A separate Codex agent read the masked sample and the proposed decision rules without seeing implementation files or results. It recorded [one rationale per message](evaluation-labels.json). These are independent judgments under the same rubric. They are neither customer-approved labels nor evidence of accuracy on new mail. The development team had already seen the sample.

| Agreement with reviewer | Before fixes, bfef4d4 | After fixes |
| --- | ---: | ---: |
| Primary intent | 24/24 | 24/24 |
| Review priority | 22/24 | 23/24 |
| Reply decision | 23/24 | 24/24 |

**m04 changed.** A customer asked in Hinglish when a technician would arrive after waiting since yesterday. The export showed no assignment. The initial draft would have acknowledged the wait without getting dispatch involved. Status enquiries on unassigned tickets now require a dispatch check. The customer receives no automatic promise or status disclosure.

**m23 remains a judgment call.** The reviewer considered a new installation enquiry low risk. I kept medium because eligibility for a third-party purchase is unknown. Both routes require the bookings team to check before replying. Ask the client which priority fits their policy.

The [full report](results.json) preserves all 24 rows in input order. The original and masked exports produced identical decisions. The two possible repeat groups contain five messages. No group establishes a common sender or proves an agent has already responded.

## What broke outside the sample

[Thirty deliberately difficult cases](test/challenge.test.js) passed 14/30 on the previous version and 30/30 after fixes. These cases were chosen to find defects and reused for regression testing. They do not support a production accuracy estimate.

| Failure | Change |
| --- | --- |
| An invoice subject hid a gas leak. Five of six hazard cases missed critical priority. | Recognize additional English and Hinglish hazard descriptions, including water near sockets, melted cords and electric shocks. All six now require immediate human review. |
| A second reference with unusual punctuation, a number in quoted mail or contradictory sender fields could still permit a draft. | Withhold ambiguous matches, ignore common quote blocks when linking tickets and reject conflicting contact fields. |
| A phone-like ID reached the report. | Reject long digit runs even with separators and flag contact details detected in the text. This is a limited heuristic. Treat reports as internal data. |
| Billing and cancellation language got routine replies. A repair request in a sales email could be suppressed. | Catch additional phrases and require human review for mixed requests. |
| A provider could refuse, time out or propose unsupported wording. | The existing validator and template fallback passed every simulated provider-failure case. |

Three local Qwen requests produced six acknowledgments because identical briefs share a result within the batch. The [recorded wording](llm-drafts.json) matched the offline templates in every case. Use the offline path for this pilot. The OpenAI adapter was mock-tested only.

## A week at 1,800 messages

The [benchmark](benchmark.js) makes 75 copies of the sample with distinct message, order and service identifiers across copies. Each copy retains its internal repeats and incomplete references. On Node v24.22.3, the 1,800-message, 975-ticket batch took **85 ms median and 149 ms at the 95th percentile** across 21 runs after three warmups. Timing includes JSON parsing, local assessment, template drafting and JSON serialization. It excludes startup, disk, mailbox delivery, model inference and agent time. A separate mock run checked the decision fields against the original sample and counted three distinct drafting requests.

If the same mix held for a week, the three agents would each see about 120 emails per five-day working day. The following estimates cover initial handling only.

| Work | Messages | Assumed time each | Team hours per week |
| --- | ---: | ---: | ---: |
| Individual review | 1,200 | 3 min | 60.0 |
| Check acknowledgment | 450 | 30 sec | 3.75 |
| Check business routing | 150 | 10 sec | 0.42 |
| Total | 1,800 | | 64.17 |

That is about 21.4 hours per agent per week before follow-up. At an illustrative $30/hour the team cost is about $1,925/week. The client has provided no handling-time baseline, so savings are unknown. An acknowledgment still leaves a service question to resolve.

Templates incur $0 in model fees. Local inference uses machine time. For scale only, [GPT-4.1 mini pricing](https://developers.openai.com/api/docs/models/gpt-4.1-mini) at $0.40 per million input tokens and $1.60 per million output tokens gives $0.00036 per call assuming 500 input and 100 output tokens. That is about $0.16/week for 450 calls, or $0.0054 for 15 calls if five daily batches each reuse three briefs. These are scenarios, not a bill. Batching changes which repeats are visible. Do not delay safety alerts to save model fees. The [deprecation schedule](https://developers.openai.com/api/docs/deprecations) lists January 14, 2027 for that model. Recheck availability and price before using the optional hosted path. Mailbox integration, access controls, storage, monitoring and hosting are excluded.

## Pilot checks and limits

Keep the normal inbox process running. A lead should compare every urgent and withheld decision against real handling, sample routine cases daily and record corrections, elapsed time and duplicate responses. Review missed hazards and any disclosure immediately. Test additional days and languages before broadening the pilot. Quoted text, indirect danger, attachments and changing ticket states still need human judgment. Separate runs cannot see earlier replies. Live use needs authenticated contacts, current service data, persistent reply history and controls to stop sending.

## Reproduce locally

```sh
node --test
node evaluate.js
node benchmark.js
node triage.js client-inbox.json > my-results.json
node evaluate.js my-results.json
```

The evaluation prints differences without forcing the engine to match subjective labels. For the previous local checkpoint, when its Git history is available, run `git show bfef4d4:results.json > previous.json` and then `node evaluate.js previous.json`.
