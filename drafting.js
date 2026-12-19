'use strict'

const {processInbox} = require('./assessment')
const {makeBrief, validDraft} = require('./reply-phrases')

function hold(row, replyReason, disposition = 'human_review') {
  return {...row, disposition, replyReason, draft: null, draftSource: null, requiresApproval: true}
}

// Only a single low-risk status request may get a generic acknowledgment.
// Missing both contacts is the supplied export format. One-sided data is held.
function gate(row) {
  if (row.reviewTogether) return hold(row, 'Check related messages and prior replies together.')
  if (row.intents.length !== 1) return hold(row, 'A person must review the combined requests.')
  if (['sales', 'vendor_invoice'].includes(row.category)
      && ['low', 'medium'].includes(row.risk) && row.matchState === 'missing'
      && !row.issues.length && !row.flags.length) {
    return hold(row, 'Non-support correspondence. Check the suggested business queue.', 'suppress_support_reply')
  }
  if (row.category !== 'service_status') return hold(row, row.reason)
  if (row.matchState !== 'exact') return hold(row, 'No unambiguous service ticket match.')
  if (row.risk !== 'low' || row.flags.length) return hold(row, 'Review the risk flags before responding.')
  const missingBoth = row.issues.includes('missing_sender') && row.issues.includes('missing_customer_contact')
  if (row.issues.length && !(missingBoth && row.issues.length === 2)) {
    return hold(row, 'Incomplete message or inconsistent contact information.')
  }
  return null
}

async function compose(brief, generate) {
  const template = brief.openings[0] + ' ' + brief.closings[0]
  if (!generate) return {draft: template, draftSource: 'template'}
  try {
    const text = await generate(brief)
    if (validDraft(text, brief)) return {draft: text, draftSource: 'llm'}
  } catch {
    // Never include provider errors or a rejected draft in the report.
  }
  return {draft: template, draftSource: 'template_fallback'}
}

async function draftInbox(data, {generate} = {}) {
  const rows = processInbox(data)
  const results = []
  // At most eight distinct combinations per batch. Cache only generic text.
  const cache = new Map()
  for (const row of rows) {
    const withheld = gate(row)
    if (withheld) {
      results.push(withheld)
      continue
    }
    const brief = makeBrief(data.inbox[row.row - 1])
    const key = [brief.language, brief.topic, brief.tone].join('/')
    if (!cache.has(key)) cache.set(key, await compose(brief, generate))
    const response = cache.get(key)
    results.push({
      ...row, ...response,
      disposition: 'draft_for_review',
      requiresApproval: true,
      replyReason: 'Acknowledgment only. Verify the requester and live record before sharing details.'
    })
  }
  return results
}

module.exports = {draftInbox}
