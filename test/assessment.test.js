const {test} = require('node:test')
const assert = require('node:assert/strict')
const {processInbox} = require('../assessment')
const {matchInbox} = require('../matching')
const sample = require('../client-inbox.json')

// Primary concerns assigned from the emails, independent of the implementation.
const labels = [
  ['service_status', 'low', ['m01', 'm04', 'm05', 'm07', 'm09', 'm10', 'm12', 'm17', 'm19', 'm22', 'm24']],
  ['service_status', 'medium', ['m14', 'm21']],
  ['refund', 'medium', ['m02', 'm18']],
  ['complaint', 'high', ['m03', 'm15']],
  ['vendor_invoice', 'medium', ['m06']],
  ['sensitive_documents', 'high', ['m08']],
  ['safety', 'critical', ['m11']],
  ['cancellation', 'high', ['m13']],
  ['sales', 'low', ['m16']],
  ['misconduct', 'high', ['m20']],
  ['new_booking', 'medium', ['m23']]
]

function evaluate(subject, body) {
  const inbox = [{id: 'm99', subject, body}]
  return processInbox({...sample, inbox})[0]
}

test('all 24 customer, vendor and sales messages receive the expected primary concern and risk', () => {
  const rows = processInbox(sample)
  const cases = new Map(labels.flatMap(([category, risk, ids]) => ids.map(id => [id, {category, risk}])))
  assert.equal(cases.size, 24)
  assert.deepEqual(rows.map(row => row.id), [...cases.keys()].sort())
  for (const row of rows) {
    const expected = cases.get(row.id)
    assert.equal(row.category, expected.category, row.id)
    if (expected.category === 'service_status' && expected.risk === 'medium') {
      assert.ok(['medium', 'high'].includes(row.risk), row.id + ' has no usable ticket')
    } else {
      assert.equal(row.risk, expected.risk, row.id)
    }
  }
})

test('assessment preserves the matcher output and adds explainable review decisions', () => {
  const matches = matchInbox(sample)
  const rows = processInbox(sample)
  assert.deepEqual(rows, processInbox(sample))
  for (const [index, row] of rows.entries()) {
    for (const [key, value] of Object.entries(matches[index])) {
      assert.deepEqual(row[key], value, row.id + ' changed ' + key)
    }
    for (const field of ['queue', 'reason', 'action']) assert.match(row[field], /\S/, row.id)
    assert.ok(Array.isArray(row.flags) && row.flags.every(flag => typeof flag === 'string'))
    assert.equal(row.intents[0], row.category)
    assert.deepEqual(row.intents, [...new Set(row.intents)])
    assert.ok(!('draft' in row))
  }
})

test('a safety report takes precedence while preserving privacy and service concerns', () => {
  const row = evaluate('Service status SR-40087', 'Aadhaar attached. Burning smell from the AC. Is it safe to use?')
  assert.equal(row.matchState, 'exact')
  assert.equal(row.category, 'safety')
  assert.equal(row.risk, 'critical')
  assert.equal(row.intents[0], 'safety')
  assert.ok(row.intents.includes('sensitive_documents'))
  assert.ok(row.intents.includes('service_status'))
  assert.equal(row.autoSend, false)
})

test('a cancellation request is not lost in a routine status question', () => {
  const row = evaluate('Service request status', 'Please cancel SR-40126. What is the status?')
  assert.equal(row.category, 'cancellation')
  assert.equal(row.risk, 'high')
  assert.ok(row.intents.includes('service_status'))
})

test('Hinglish timing questions work with different IDs and ticket numbers', () => {
  for (const body of ['SR-40087 technician kab aayega?', 'sr 40087 kab hoga please batao']) {
    const row = evaluate('Namaste', body)
    assert.equal(row.category, 'service_status')
    assert.equal(row.reference, 'SR-40087')
  }
})

test('sensitive messages stay private across reasons, flags and actions', () => {
  const row = evaluate('Private document +91 98765 43210', 'Aadhaar no 7312 4516 8902. Contact person@example.com.')
  assert.equal(row.category, 'sensitive_documents')
  assert.equal(row.risk, 'high')
  assert.doesNotMatch(JSON.stringify(row), /private document|98765|43210|7312|4516|8902|person@example/i)
})

test('unsupported or malformed messages remain reviewable without inventing an intent', () => {
  const inbox = [null, {id: 'm35', subject: {}, body: []}, {id: 'm36', subject: 'Hello', body: 'Can you help?'}]
  const rows = processInbox({...sample, inbox})
  assert.deepEqual(rows.map(row => row.row), [1, 2, 3])
  for (const row of rows) {
    assert.equal(row.category, 'unknown')
    assert.notEqual(row.risk, 'low')
    assert.equal(row.autoSend, false)
    assert.match(row.action, /\S/)
  }
  assert.throws(() => processInbox({inbox}), TypeError)
})
