const {test} = require('node:test')
const assert = require('node:assert/strict')
const {matchInbox} = require('../matching.js')
const sample = require('../client-inbox.json')

const ticket = {ticket: 'SR-52341', product: 'Quiet Kettle', status: 'awaiting_part'}
const message = {id: 'm99', received: '2026-12-11T12:00:00+05:30', subject: 'Status', body: 'SR-52341?'}

function batch(inbox, tickets = [ticket]) {
  return {inbox, open_tickets_export: {exported_at: '2026-12-11T07:00:00+05:30', tickets}}
}

function match(patch, tickets) {
  const rows = matchInbox(batch([{...message, ...patch}], tickets))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].identityVerified, false)
  assert.equal(rows[0].autoSend, false)
  return rows[0]
}

test('reject malformed exports, but distinguish an empty array from a missing one', () => {
  for (const data of [null, {}, batch(null), batch({}), {inbox: []}, batch([], null), batch([], {})]) {
    assert.throws(() => matchInbox(data))
  }
  assert.deepEqual(matchInbox(batch([], [])), [])
  assert.equal(match({}, []).matchState, 'unknown')
})

test('retain broken rows and repeated message IDs without shifting later decisions', () => {
  const rows = matchInbox(batch([null, 'broken', {}, message, {...message, body: 'SR-99999'}]))
  assert.deepEqual(rows.map(row => row.row), [1, 2, 3, 4, 5])
  for (const row of rows.slice(0, 3)) {
    assert.ok(row.issues.length > 0)
    assert.equal(row.reference, null)
    assert.equal(row.autoSend, false)
  }
  assert.deepEqual(rows.slice(3).map(row => row.matchState), ['exact', 'unknown'])
})

test('hand-checked matches for all 24 messages, including repeated tickets and Hinglish', () => {
  // Digits denote exact matches. Other entries denote the expected failure state.
  const expected = [
    40112, 'missing', 39877, 40130, 40087, 'missing',
    40112, 40141, 40155, 40102, 'missing', 40099,
    40126, 'invalid', 40112, 'missing', 40144, 'missing',
    40118, 40093, 'unknown', 40099, 'missing', 40133
  ]
  const rows = matchInbox(sample)
  assert.equal(rows.length, 24)
  assert.deepEqual(rows, matchInbox(sample))
  for (const [i, row] of rows.entries()) {
    const value = expected[i]
    assert.equal(row.row, i + 1)
    assert.equal(row.id, sample.inbox[i].id)
    assert.equal(row.identityVerified, false)
    assert.equal(row.autoSend, false)
    assert.ok(Array.isArray(row.issues))
    if (typeof value === 'number') {
      assert.equal(row.matchState, 'exact', row.id)
      assert.equal(row.reference, 'SR-' + value, row.id)
    } else {
      assert.equal(row.matchState, value, row.id)
      assert.equal(row.reference, value === 'unknown' ? 'SR-40160' : null, row.id)
    }
  }
})

test('only complete SR references count, and repeating one reference is unambiguous', () => {
  const row = match({subject: 'sr 52341', body: 'Checking SR-52341 again.'})
  assert.equal(row.matchState, 'exact')
  assert.equal(row.reference, ticket.ticket)
  assert.equal(match({subject: 'SR-52341', body: 'Any news?'}).matchState, 'exact')
  assert.equal(match({body: 'KH-52341, invoice 52341, model KMW-25'}).matchState, 'missing')
  for (const body of ['SR-5234', 'SR-523410', 'SR-52341A', 'ABC_SR-52341']) {
    const result = match({body})
    assert.notEqual(result.matchState, 'exact', body)
    assert.equal(result.reference, null, body)
  }
})

test('a competing reference or duplicate ticket record leaves no selected reference', () => {
  const other = {...ticket, ticket: 'SR-52342'}
  for (const row of [
    match({subject: 'SR-52342'}, [ticket, other]),
    match({}, [ticket, {...ticket, status: 'closed'}])
  ]) {
    assert.equal(row.matchState, 'ambiguous')
    assert.equal(row.reference, null)
  }
})

test('an email conflict blocks the match and even equal addresses never verify identity', () => {
  const records = [{...ticket, customer_email: 'owner@example.com'}]
  assert.equal(match({from: 'stranger@example.com'}, records).matchState, 'mismatch')
  assert.equal(match({from: 'owner@example.com'}, records).matchState, 'exact')
  assert.equal(match({}).matchState, 'exact')
})

test('keep sensitive text, contact details and ticket state out of every result field', () => {
  const input = {
    subject: 'Private subject +91 98765 43210',
    body: 'SR-52341. Private body. Aadhaar 7312 4516 8902.',
    from: 'owner@example.com'
  }
  for (const customer_email of ['owner@example.com', 'other@example.com']) {
    const row = match(input, [{...ticket, customer_email}])
    for (const name of ['subject', 'body', 'from', 'contact', 'customer_email', 'status']) {
      assert.ok(!Object.hasOwn(row, name), name)
    }
    assert.doesNotMatch(JSON.stringify(row), /private|98765|43210|7312|4516|8902|@example|quiet kettle|awaiting[ _]part/i)
  }
})
