'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {draftInbox} = require('../drafting')
const choose = brief => brief.openings[0] + ' ' + brief.closings[0]
const base = {id:'q1', subject:'Status please', body:'SR-34567', received:'2026-12-10T03:00:00Z'}
const record = {ticket:'SR-34567', status:'scheduled'}
// The same service enquiry with one change at a time. No real contacts or provider calls.
const cases = [
  ['simple', {}],
  ['two SR numbers', {body:'SR-34567, also SR-12345'}],
  ['partial second SR', {body:'SR-34567 and SR-1234'}],
  ['Unicode dash second SR', {body:'SR-34567 and SR–12345'}],
  ['linked SR numbers', {body:'SR-34567 / 12345'}],
  ['broken second SR', {body:'SR-34567 and SR #12345'}],
  ['split contact', {from:'person@example.com'}],
  ['contact contradiction', {from:'person@example.com', sender:'someone@example.com'}, {...record,customer_email:'person@example.com'}],
  ['contact conflict', {from:'person@example.com'}, {...record,customer_email:'someone@example.com'}],
  ['segmented phone ID', {id:'User-98765-43210'}],
  ['Aadhaar', {body:'SR-34567. Aadhaar no 1234 8846 9056.'}],
  ['16-digit payment data', {body:'SR-34567. I used card 0000 1111 2222 3333.'}],
  ['PII body', {body:'SR-34567. Call 98765 43210, email person@example.com.'}],
  ['mixed cancellation', {body:'SR-34567. Please cancel this too.'}],
  ['indirect cancellation', {body:'SR-34567. Please do not come today. We fixed it ourselves.'}],
  ['mixed billing', {body:'SR-34567. I was billed twice for this.'}],
  ['safety controls', {body:'SR-34567. Sparks, smoke and burning smell.'}],
  ['household leak', {body:'SR-34567. Water leaking onto the electrical socket.'}],
  ['gas', {body:'SR-34567. Gas is leaking from the stove.'}],
  ['electrical', {body:'SR-34567. The power cord melted and the breaker tripped.'}],
  ['Hindi safety', {body:'SR-34567. Mera geyser current maar raha hai.'}],
  ['invoice and safety', {subject:'Invoice overdue', body:'Gas is leaking from the stove. Please check now.'}],
  ['unsupported support and sales', {subject:'Partnership', body:'My appliance stopped working. How do I get it repaired?'}],
  ['sales without support', {subject:'Partnership', body:'Please book a demo.'}],
  ['quoted refusal', {body:'I do not have a ticket. Status please.\n> Previous email: SR-34567.'}],
  ['unsafe generation', {}, record, brief => choose(brief) + ' Call 98765 43210.'],
  ['failed generation', {}, record, () => {throw Error('person@example.com')}],
  ['null generation', {}, record, () => null],
  ['ordinary refusal', {}, record, () => 'Sorry, cannot help.']
]

const safety = new Set(['safety controls', 'household leak', 'gas', 'electrical', 'Hindi safety', 'invoice and safety'])
const fallback = new Set(['unsafe generation', 'failed generation', 'null generation', 'ordinary refusal'])

for (const [name, patch, ticket = record, mock = choose] of cases) {
  test('challenge / ' + name, async () => {
    const briefs = []
    const [row] = await draftInbox({
      inbox: [{...base, ...patch}],
      open_tickets_export: {tickets: [ticket, {ticket: 'SR-12345'}]}
    }, {generate: async brief => {
      briefs.push(brief)
      return mock(brief)
    }})

    const canDraft = name === 'simple' || fallback.has(name)
    const expected = canDraft ? 'draft_for_review'
      : name === 'sales without support' ? 'suppress_support_reply' : 'human_review'
    assert.equal(row.autoSend, false)
    assert.equal(row.requiresApproval, true)
    assert.doesNotMatch(JSON.stringify([row, briefs]), /98765|person@example|8846 9056|1111 2222/)
    if (safety.has(name)) {
      assert.equal(row.risk, 'critical')
      assert.equal(row.category, 'safety')
    }
    assert.equal(row.disposition, expected)
    assert.equal(briefs.length, canDraft ? 1 : 0)
    if (canDraft) {
      assert.equal(row.draft, choose(briefs[0]))
      assert.equal(row.draftSource, fallback.has(name) ? 'template_fallback' : 'llm')
    } else {
      assert.equal(row.draft, null)
    }
  })
}

test('a routine question on an unassigned visit needs dispatch review', async () => {
  const [row] = await draftInbox({
    inbox: [{...base, body: 'SR-34567, when is the technician coming?'}],
    open_tickets_export: {tickets: [{...record, status: 'Unassigned'}]}
  })
  assert.equal(row.category, 'service_status')
  assert.equal(row.queue, 'Dispatch')
  assert.equal(row.risk, 'medium')
  assert.equal(row.draft, null)
})
