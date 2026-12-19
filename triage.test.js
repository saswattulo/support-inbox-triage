const {test} = require('node:test')
const assert = require('node:assert/strict')
const {normalize,triage} = require('./triage.js')
const ticket = {id:'SR-17', customer_email:'alex@example.com', status:'Scheduled'}
const email = {id:'M1', from:'Alex <alex@example.com>', subject:'SR-17', body:'When is the visit?'}
function run(emails, records=[ticket]) {
  const {messages,tickets} = normalize({emails,tickets:records})
  return triage(messages,tickets)
}

test('withhold status when identity or ticket is uncertain', () => {
  assert.equal(run([email])[0].ticket.status, 'Scheduled')
  const cases = [{from:'someone@example.com'},{from:''},{subject:'SR-170'},{body:'Also SR-18'},{subject:''}]
  for (const patch of cases) {
    const result = run([{...email,...patch}])[0]
    assert.equal(result.ticket, null)
    assert.ok(!JSON.stringify(result).includes('Scheduled'))
  }
  assert.equal(run([email],[ticket,ticket])[0].ticket,null)
})

test('urgent requests remain visible even for a matching ticket and repeated IDs', () => {
  const rows = run([email, {...email,body:'Urgent! Refund needed.'}, null])
  assert.deepEqual(rows.map(r => r.row), [1,2,3])
  assert.equal(rows[1].priority, 'Immediate review')
  assert.ok(rows[1].flags.includes('Sensitive request'))
  assert.equal(rows[2].ticket,null)
})
