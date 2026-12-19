'use strict'

// Kelvin uses five decimal digits. Never complete a prefix from the export.
function canonical(value) {
  if (typeof value !== 'string') return null
  const match = /^sr(?:[ \t]*-[ \t]*|[ \t]+)([0-9]{5})$/i.exec(value.trim())
  return match ? 'SR-' + match[1] : null
}

function referencesIn(message) {
  const references = new Set()
  let malformed = false
  function add(value) {
    const reference = canonical(value)
    if (reference) references.add(reference)
    else malformed = true
  }

  // Keep a whole token, including suffixes, so SR-12345X cannot match SR-12345.
  // Scan fields separately to avoid joining a subject ending in SR to a numeric body.
  for (const field of [message.subject, message.body]) {
    if (typeof field !== 'string') continue
    // Do not link a requester using a number that appears only in quoted mail.
    const current = field.split(/^(?:[ \t]*>|[ \t]*On .{1,250} wrote:|[ \t]*-+\s*Original Message\s*-+)/im, 1)[0]
    const pattern = /(?<![\p{L}\p{N}_])sr(?:[ \t]*[\p{Pd}#−][ \t]*|[ \t]+(?=\d)|(?=\d))[\p{L}\p{N}_-]*/giu
    for (const match of current.matchAll(pattern)) {
      const suffix = current.slice(match.index + match[0].length)
      // Reject compound numbers such as SR-12345/6 and SR-12345.6.
      if (/^[ \t]*[./][ \t]*\d/.test(suffix)) malformed = true
      else add(match[0])
    }
  }
  for (const value of [message.ticket, message.ticket_id, message.ticketId]) {
    if (value != null) add(value)
  }
  return {references, malformed}
}

function indexTickets(tickets) {
  const index = new Map()
  for (const [i, ticket] of tickets.entries()) {
    const key = canonical(ticket?.ticket)
    if (!key) throw new TypeError('Invalid service ticket at export row ' + (i + 1))
    // null marks a duplicate, even if the records have identical contents.
    index.set(key, index.has(key) ? null : ticket)
  }
  return index
}

function contact(value) {
  if (value == null || value === '') return null
  const raw = typeof value === 'string' ? value : value.email
  if (typeof raw !== 'string') return false
  const address = raw.trim().replace(/^[^<>@]*<([^<>]+)>$/, '$1')
  return /^[^\s<>@,;]+@[^\s<>@,;]+$/.test(address) ? address.toLowerCase() : false
}

function consistentContact(...values) {
  const contacts = new Set(values.map(contact).filter(value => value !== null))
  if (contacts.size > 1) return false
  return contacts.values().next().value ?? null
}

function resolve(message, index, issues) {
  const {references, malformed} = referencesIn(message)
  if (references.size > 1 || (malformed && references.size)) {
    issues.push('conflicting_references')
    return {matchState: 'ambiguous'}
  }
  if (malformed) return {matchState: 'invalid'}
  if (!references.size) return {matchState: 'missing'}

  const [reference] = references
  if (!index.has(reference)) return {matchState: 'unknown', reference}
  const record = index.get(reference)
  if (!record) {
    issues.push('duplicate_ticket')
    return {matchState: 'ambiguous'}
  }

  const sender = consistentContact(message.from, message.sender)
  const owner = consistentContact(record.customer_email, record.contact)
  if (sender === false || owner === false) {
    issues.push('invalid_contact')
    return {matchState: 'mismatch'}
  }
  if (sender && owner && sender !== owner) return {matchState: 'mismatch'}
  if (!sender) issues.push('missing_sender')
  if (!owner) issues.push('missing_customer_contact')
  return {matchState: 'exact', reference}
}

// Message IDs are the only source metadata copied into the review file.
// Fall back to row numbers for unsafe values such as pasted email addresses.
function safeId(value) {
  return typeof value === 'string' && /^[a-z][a-z0-9_.-]{0,63}$/i.test(value)
    && !/\d{9}/.test(value.replace(/[_.-]/g, '')) ? value : null
}

function matchInbox(data) {
  if (!Array.isArray(data?.inbox) || !Array.isArray(data?.open_tickets_export?.tickets)) {
    throw new TypeError('Expected inbox and open_tickets_export.tickets arrays')
  }
  const index = indexTickets(data.open_tickets_export.tickets)
  const counts = new Map()
  for (const message of data.inbox) {
    const id = safeId(message?.id)
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
  }

  return Array.from(data.inbox, (message, i) => {
    const id = safeId(message?.id)
    const issues = []
    if (!id) issues.push('missing_or_invalid_id')
    else if (counts.get(id) > 1) issues.push('duplicate_id')
    const row = {row: i + 1, id, reference: null, identityVerified: false, autoSend: false, issues}

    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      issues.push('invalid_message')
      return {...row, matchState: 'invalid'}
    }
    if (typeof message.body !== 'string' || !message.body.trim()) issues.push('missing_body')
    if (typeof message.subject !== 'string' || !message.subject.trim()) issues.push('missing_subject')
    return {...row, ...resolve(message, index, issues)}
  })
}

module.exports = {matchInbox, canonical}

if (require.main === module) require('./run-cli').runCli(matchInbox, 'Matching')
