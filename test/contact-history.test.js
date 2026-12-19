const {test} = require('node:test')
const assert = require('node:assert/strict')
const {processInbox} = require('../assessment')
const sample = require('../client-inbox.json')

function message(id, received, body = 'SR-40087 status please') {
  return {id, received, subject: 'Service request status', body}
}

function assess(inbox) {
  return processInbox({...sample, inbox})
}

function history(count, position, previousRow, minutesSincePrevious, minutesSinceFirst) {
  return {count, position, previousRow, minutesSincePrevious, minutesSinceFirst, ordering: 'chronological'}
}

test('the sample retains 24 decisions and identifies exactly two sets for joint review', () => {
  const rows = processInbox(sample)
  const expected = {
    m01: history(3, 1, null, null, 0),
    m07: history(3, 2, 1, 99, 99),
    m15: history(3, 3, 7, 161, 260),
    m12: history(2, 1, null, null, 0),
    m22: history(2, 2, 12, 256, 256)
  }
  assert.equal(rows.length, 24)
  for (const row of rows) {
    assert.equal(row.reviewTogether, Object.hasOwn(expected, row.id), row.id)
    assert.deepEqual(row.contactHistory, expected[row.id] ?? null, row.id)
  }
  const grouped = rows.filter(row => row.reviewTogether)
  assert.deepEqual(grouped.map(row => row.risk), ['low', 'medium', 'low', 'high', 'medium'])
  assert.equal(grouped.find(row => row.id === 'm15').category, 'complaint')
})

test('use absolute instants for escalation while preserving input rows and canonicalizing references', () => {
  const inbox = [
    message('c', '2026-12-11T03:15:00Z'),
    message('b', '2026-12-11T08:30:00+05:30', 'sr 40087 kab hoga?'),
    message('d', '2026-12-11T03:45:00Z'),
    message('a', '2026-12-11T02:45:00Z')
  ]
  const rows = assess(inbox)
  assert.deepEqual(rows.map(row => row.id), ['c', 'b', 'd', 'a'])
  assert.deepEqual(rows.map(row => row.contactHistory), [
    history(4, 3, 2, 15, 30),
    history(4, 2, 4, 15, 15),
    history(4, 4, 1, 30, 60),
    history(4, 1, null, null, 0)
  ])
  assert.deepEqual(rows.map(row => row.risk), ['high', 'medium', 'high', 'low'])
})

test('a missing, invalid or tied instant or unreliable ID prevents ordering the entire group', () => {
  const uncertain = {
    count: 3, ordering: 'uncertain', position: null, previousRow: null,
    minutesSincePrevious: null, minutesSinceFirst: null
  }
  const first = message('a', '2026-12-11T03:00:00Z')
  const last = message('c', '2026-12-11T05:00:00Z')
  for (const patch of [
    {received: undefined},
    {received: 'not a date'},
    {received: '2026-02-30T04:00:00Z'},
    {received: '2026-12-11T08:30:00+05:30'},
    {id: undefined},
    {id: 'a'}
  ]) {
    const middle = {...message('b', '2026-12-11T04:00:00Z'), ...patch}
    const rows = assess([first, middle, last])
    assert.equal(rows.length, 3)
    for (const row of rows) {
      assert.equal(row.reviewTogether, true)
      assert.deepEqual(row.contactHistory, uncertain, JSON.stringify(patch))
    }
  }
})

test('repeated text, ambiguous references, unknown tickets and contact conflicts cannot create groups', () => {
  const inbox = [
    message('a', '2026-12-11T01:00:00Z', 'SR-40087, checking SR-40087 again'),
    message('b', '2026-12-11T02:00:00Z', 'SR-40087 or SR-40112?'),
    message('c', '2026-12-11T03:00:00Z', 'SR-99999'),
    message('d', '2026-12-11T04:00:00Z', 'SR-99999 again'),
    {...message('e', '2026-12-11T05:00:00Z'), from: 'other@example.com'}
  ]
  const tickets = [{ticket: 'SR-40087', customer_email: 'owner@example.com'}]
  const rows = processInbox({inbox, open_tickets_export: {tickets}})
  assert.deepEqual(rows.map(row => row.matchState), ['exact', 'ambiguous', 'unknown', 'unknown', 'mismatch'])
  for (const row of rows) {
    assert.equal(row.reviewTogether, false)
    assert.equal(row.contactHistory, null)
  }
})

test('joint review never overwrites safety or privacy decisions or exposes contact details', () => {
  const inbox = [
    message('a', '2026-12-11T10:00:00Z'),
    message('b', '2026-12-11T10:10:00Z', 'SR-40087 Aadhaar 7312 4516 8902. Contact private@example.com.'),
    message('c', '2026-12-11T10:20:00Z', 'SR-40087 Burning smell from the AC. Call +91 98765 43210.')
  ]
  const rows = assess(inbox)
  assert.deepEqual(rows.map(row => row.risk), ['low', 'high', 'critical'])
  assert.deepEqual(rows.map(row => row.category), ['service_status', 'sensitive_documents', 'safety'])
  for (const row of rows) {
    assert.equal(row.reviewTogether, true)
    assert.equal(row.autoSend, false)
    assert.equal(row.identityVerified, false)
  }
  assert.doesNotMatch(JSON.stringify(rows), /7312|4516|8902|private@example|98765|43210/)
})
