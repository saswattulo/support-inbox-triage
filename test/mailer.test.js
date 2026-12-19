const {test} = require('node:test')
const assert = require('node:assert/strict')
const {draftInbox} = require('../drafting')
const {isDummyAddress, replySubject, createDummyTransport, planOutbox} = require('../mailer')
const sample = require('../client-inbox.json')
const senders = require('../dummy-senders.json')

const plan = async () => planOutbox(await draftInbox(sample), sample.inbox, senders)

test('only the six approved low-risk acknowledgments are sent automatically', async () => {
  const {auto, skipped, compose} = await plan()
  assert.deepEqual(auto.map(m => m.id), ['m05', 'm09', 'm10', 'm17', 'm19', 'm24'])
  assert.deepEqual(skipped, [])
  for (const m of auto) {
    assert.equal(m.simulated, true)
    assert.ok(isDummyAddress(m.to))
    assert.match(m.subject, /^Re: /)
    assert.match(m.body, /verify your identity|pehchaan/)
  }
  assert.deepEqual(Object.keys(compose), ['m11'])
})

test('critical, high and held messages are never sent automatically', async () => {
  const rows = await draftInbox(sample)
  const {auto} = planOutbox(rows, sample.inbox, senders)
  const sent = new Set(auto.map(m => m.id))
  for (const row of rows) {
    if (row.risk !== 'low' || row.disposition !== 'draft_for_review') assert.ok(!sent.has(row.id), row.id)
  }
})

test('the transport refuses real addresses, blank replies and duplicates', () => {
  const transport = createDummyTransport()
  const ok = {id: 'x', kind: 'manual', to: 'a@customers.kelvin-sample.test', subject: 'Re: hi', body: 'text'}
  assert.throws(() => transport.send({...ok, to: 'someone@gmail.com'}), /dummy/)
  assert.throws(() => transport.send({...ok, to: 'a@example.com'}), /dummy/)
  assert.throws(() => transport.send({...ok, subject: '  '}), /subject/)
  assert.throws(() => transport.send({...ok, body: ''}), /body/)
  transport.send(ok)
  assert.throws(() => transport.send(ok), /already sent/)
  assert.equal(transport.log.length, 1)
})

test('a message without a dummy sender is skipped, not sent', async () => {
  const rows = await draftInbox(sample)
  const {auto, skipped} = planOutbox(rows, sample.inbox, {...senders, m05: 'real@customer.com'})
  assert.ok(!auto.some(m => m.id === 'm05'))
  assert.equal(skipped[0].id, 'm05')
})

test('reply subjects do not stack Re:', () => {
  assert.equal(replySubject('Re: hello'), 'Re: hello')
  assert.equal(replySubject(''), 'Re: your message')
})

test('outbox.json is current', async () => {
  const fresh = JSON.parse(JSON.stringify(await plan()))
  assert.deepEqual(require('../outbox.json'), fresh)
})
