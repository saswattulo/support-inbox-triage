'use strict'

const {matchInbox} = require('./matching')
const {classify} = require('./classifier')

const serviceChecks = {
  missing: 'Request a complete service reference through the approved channel.',
  invalid: 'Ask for the complete service reference. Do not guess the missing digits.',
  unknown: 'Check the live service system before drawing conclusions from the export.',
  ambiguous: 'Resolve the conflicting references or duplicate records before selecting a ticket.',
  mismatch: 'Verify the requester independently before disclosing any service details.'
}

// Context can raise the risk assigned from the message. It cannot clear a warning
// or replace the primary action for a safety, privacy or conduct report.
function assess(match, message) {
  const decision = classify(message?.subject, message?.body)
  const flags = [...decision.flags]
  let {risk, action, queue} = decision

  if (match.matchState === 'mismatch') {
    flags.push('Contact conflict. Withhold ticket details.')
    if (risk !== 'critical') risk = 'high'
  }

  if (decision.category === 'service_status' && match.matchState !== 'exact') {
    flags.push('Service reference needs verification.')
    action = serviceChecks[match.matchState]
    if (risk === 'low') risk = 'medium'
  }

  // A sales pitch or invoice can share a message with a service question.
  // Never recommend suppressing a customer request on a mixed signal.
  if (['sales', 'vendor_invoice'].includes(decision.category) && decision.intents.length > 1) {
    flags.push('Mixed business and support signals.')
    queue = 'Service desk'
    action = 'Review each request manually before setting aside any business correspondence.'
    if (risk === 'low') risk = 'medium'
  }

  if (match.issues.some(issue => ['missing_body', 'invalid_message', 'duplicate_id', 'missing_or_invalid_id'].includes(issue))) {
    flags.push('Inspect the original record before acting.')
    if (risk === 'low') risk = 'medium'
  }

  return {...match, ...decision, risk, queue, action, flags}
}

function processInbox(data) {
  // Align by position even if a message ID is absent or repeated.
  return matchInbox(data).map((match, index) => assess(match, data.inbox[index]))
}

module.exports = {processInbox}
