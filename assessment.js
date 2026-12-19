'use strict'

const {matchInbox, canonical} = require('./matching')
const {classify} = require('./classifier')
const {contactHistory} = require('./contact-history')

const serviceChecks = {
  missing: 'Request a complete service reference through the approved channel.',
  invalid: 'Ask for the complete service reference. Do not guess the missing digits.',
  unknown: 'Check the live service system before drawing conclusions from the export.',
  ambiguous: 'Resolve the conflicting references or duplicate records before selecting a ticket.',
  mismatch: 'Verify the requester independently before disclosing any service details.'
}

// Context can raise the risk assigned from the message. It cannot clear a warning
// or replace the primary action for a safety, privacy or conduct report.
function assess(match, message, unassigned) {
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

  if (decision.category === 'service_status' && match.matchState === 'exact' && unassigned.has(match.reference)) {
    flags.push('Ask dispatch to check the current assignment before replying.')
    if (risk === 'low') risk = 'medium'
    queue = 'Dispatch'
    action = 'Verify the requester and check the live assignment with dispatch. Do not promise an arrival time.'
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

// The ticket links messages for review, but cannot identify the requester.
// Only routine status enquiries get a new action. Specialist instructions stand.
function withHistory(decision, history) {
  const row = {...decision, contactHistory: history, reviewTogether: history !== null}
  if (!history) return row

  row.flags = [...decision.flags,
    'Possible related messages. Check prior replies and verify each requester separately.']
  if (history.ordering === 'uncertain') {
    row.flags.push('Message times or IDs do not establish a reliable sequence. Check manually.')
    if (row.risk === 'low') row.risk = 'medium'
    return row
  }

  if (history.position === 1) return row
  row.flags.push(
    `Message ${history.position} for this ticket, ${history.minutesSinceFirst} min since the first in this batch.`
  )
  if (row.category !== 'service_status') return row

  if (history.position >= 3) {
    row.risk = 'high'
    row.queue = 'Service supervisor'
    row.action = 'Ask a supervisor to check prior responses and live dispatch details before coordinating any follow-up.'
  } else {
    if (row.risk === 'low') row.risk = 'medium'
    row.action = 'Check whether an agent already replied. Verify identity and the live service record before responding.'
  }
  return row
}

function processInbox(data) {
  // Align by position even if a message ID is absent or repeated.
  const matches = matchInbox(data)
  // Use the historical state only to require a live check. Keep it out of drafts.
  const unassigned = new Set(data.open_tickets_export.tickets
    .filter(record => typeof record.status === 'string' && record.status.trim().toLowerCase() === 'unassigned')
    .map(record => canonical(record.ticket)))
  const histories = contactHistory(matches, data.inbox)
  return matches.map((match, index) => withHistory(assess(match, data.inbox[index], unassigned), histories[index]))
}

module.exports = {processInbox}
