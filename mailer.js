'use strict'

// Simulated outbound mail. Nothing here opens a network connection.
// Replies may only go to reserved ".test" addresses, so a real customer
// address can never be reached by mistake while the pilot uses dummy data.
const DUMMY_ADDRESS = /^[^\s@<>]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.test$/i
const isDummyAddress = value => DUMMY_ADDRESS.test(String(value ?? '').trim())

const replySubject = subject => {
  const text = String(subject ?? '').trim()
  return /^re:/i.test(text) ? text : 'Re: ' + (text || 'your message')
}

// Fixed starting text for a critical message. A person edits and sends it.
// No customer details are interpolated into the body.
const CRITICAL_BODY = [
  'Hello,',
  '',
  'Thank you for reporting this. For your safety, please stop using the appliance and keep it unplugged until our team has looked at it.',
  'A member of our safety team will contact you as soon as possible.',
  '',
  'Kelvin Support'
].join('\n')

const AUTO_FOOTER = '\n\nKelvin Support (automated acknowledgment)'

function createDummyTransport(log = []) {
  return {
    log,
    send(message) {
      if (!isDummyAddress(message?.to)) throw new TypeError('Only dummy .test addresses are allowed.')
      if (!String(message.subject ?? '').trim() || !String(message.body ?? '').trim()) {
        throw new TypeError('A reply needs a subject and a body.')
      }
      if (log.some(sent => sent.id === message.id)) throw new TypeError('A reply to ' + message.id + ' was already sent.')
      const sent = {...message, simulated: true}
      log.push(sent)
      return sent
    }
  }
}

// Only a single low-risk acknowledgment that drafting already approved is sent automatically.
// Everything else stays with a person. Critical messages get a compose template instead.
function planOutbox(rows, inbox, senders, transport = createDummyTransport()) {
  const subjectOf = new Map(inbox.map(m => [m.id, m.subject]))
  const auto = [], skipped = [], compose = {}
  for (const row of rows) {
    const to = senders[row.id]
    if (row.risk === 'critical') {
      if (isDummyAddress(to)) compose[row.id] = {to, subject: replySubject(subjectOf.get(row.id)), body: CRITICAL_BODY}
      continue
    }
    const eligible = row.disposition === 'draft_for_review' && row.risk === 'low' && row.draft && !row.reviewTogether
    if (!eligible) continue
    try {
      auto.push(transport.send({
        id: row.id, kind: 'auto', to,
        subject: replySubject(subjectOf.get(row.id)),
        body: row.draft + AUTO_FOOTER,
        draftSource: row.draftSource
      }))
    } catch (error) {
      skipped.push({id: row.id, reason: error.message})
    }
  }
  return {auto, skipped, compose}
}

module.exports = {isDummyAddress, replySubject, createDummyTransport, planOutbox, CRITICAL_BODY}
