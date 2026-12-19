# Kelvin inbox architecture

The Node.js core prepares a review queue from a single inbox and ticket snapshot. It cannot send email, update a ticket or dispatch a technician. Keeping policy decisions in local code lets reviewers reproduce a recommendation and inspect its reasons even when a model is unavailable.

```mermaid
flowchart TD
    I["client-inbox.json<br/>Untrusted mail and ticket snapshot"]
    subgraph Core["Node.js batch"]
        M["Validate input and match references"]
        A["Classify intent and assess risk<br/>Check related messages"]
        G{"Eligible for a draft?"}
        T["Offline template or validated phrase selection"]
        R["results.json<br/>One assessment per message"]
        M --> A --> G
        G -->|Yes| T --> R
        G -->|No draft| R
    end
    I --> M
    G -.->|Eligible only, optional brief| L["Local model or OpenAI"]
    L -.->|Phrase choices| T
    subgraph UI["Separate dashboard phase"]
        B["Browser inbox and evaluation views"]
        V["Human review"]
        B --> V
        V --> S["Browser storage"]
        V --> D["reviews.json download"]
    end
    R --> B
    I --> B
    E["Evaluation labels and recorded model drafts"] --> B
```

## Batch interface and decisions

Run with Node.js 20 or newer.

```sh
node triage.js client-inbox.json > results.json
```

[`triage.js`](triage.js) reads `inbox` and `open_tickets_export.tickets` through [`run-cli.js`](run-cli.js). Standard output contains a JSON array in input order. Each row records the match, detected intents, risk, suggested queue and action, reasons, disposition and optional draft. Every row has `identityVerified: false`, `requiresApproval: true` and `autoSend: false`.

1. [Matching](matching.js) normalizes complete five-digit SR references. Duplicate tickets, conflicting references and contact mismatches prevent an exact match. A reference alone cannot establish ownership.
2. [Classification](classifier.js) checks English and selected Hinglish phrases. [Assessment](assessment.js) combines the signals with ticket checks and [contact history](contact-history.js). A later exact match blocks a standalone acknowledgment for the first message. Agents review the group together and verify each requester separately.
3. [Drafting](drafting.js) limits acknowledgments to isolated, low-risk status enquiries with one intent and an exact match. This sample lacks both contact fields, so drafts disclose no ticket details. One-sided contact data blocks drafting. Clear business mail can receive a recommendation to skip a support reply. All messages remain visible.

## Model boundary

Templates work offline. With `--local` or `--openai`, only language, topic, tone and [allowed phrases](reply-phrases.js) describe the request to the model. Raw mail, identifiers and ticket data stay outside the prompt. The model selects an opening and closing. Invalid output or an unavailable provider triggers a marked template fallback.

## Browser review phase

The separate dashboard change uses native modules. `app.js` fetches `results.json`, `client-inbox.json`, `evaluation-labels.json` and `llm-drafts.json`. `inbox.mjs` displays source context and related messages. `evaluation.mjs` compares decisions and drafts. `review.mjs` validates edits, saves them in browser storage and exports assessment fields with a review or `null`. The download excludes embedded mail and tickets. Free-text edits can still contain private information. Use fictional data only.

## Verification and production limits

Run `node --test` for matching, priority, history and drafting checks. `node evaluate.js` verifies coverage and approval safeguards and reports [label disagreements](EVALUATION.md). The 24 examples cannot establish accuracy on future mail. Rules can miss indirect hazards and cannot inspect attachments.

**Proposed production path.** Replace public fixtures with authenticated, access-controlled services. Verify the requester and live ticket, check prior replies across batches and record reviewer decisions in a shared audit log. Validate escalation rules with support leads and measure missed hazards on fresh cases before considering any sending integration.
