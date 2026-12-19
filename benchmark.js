'use strict'

const assert = require('node:assert/strict')
const {performance} = require('node:perf_hooks')
const {draftInbox} = require('./drafting')
const sample = require('./client-inbox.json')

const copies = 75
const warmups = 3
const runs = 21

function makeBatch() {
  const inbox = []
  const tickets = []
  for (let copy = 0; copy < copies; copy++) {
    // Kelvin's sample spans SR-39877 to SR-40160. Separate copies by 300,
    // shifting the four-digit prefix by 30 so it stays a malformed prefix.
    const remap = text => text.replace(/\b(sr[ -]|kh-)(\d{4,5})\b/gi, (_, prefix, digits) => {
      const step = /^kh/i.test(prefix) ? 200 : digits.length === 4 ? 30 : 300
      return prefix + (Number(digits) + step * copy)
    })
    for (const email of sample.inbox) {
      inbox.push({...email, id: email.id + '-' + copy, subject: remap(email.subject), body: remap(email.body)})
    }
    for (const record of sample.open_tickets_export.tickets) {
      tickets.push({...record, ticket: remap(record.ticket)})
    }
  }
  assert.equal(new Set(inbox.map(email => email.id)).size, 1800)
  assert.equal(new Set(tickets.map(record => record.ticket)).size, tickets.length)
  return {inbox, open_tickets_export: {...sample.open_tickets_export, tickets}}
}

function counts(rows, field) {
  const totals = {}
  for (const row of rows) totals[row[field]] = (totals[row[field]] ?? 0) + 1
  return totals
}

// Verify the draft cache separately. This mock never contacts a provider.
async function mockRun(data) {
  const calls = []
  const rows = await draftInbox(data, {
    generate: async brief => {
      calls.push([brief.language, brief.topic, brief.tone].join('/'))
      return brief.openings[0] + ' ' + brief.closings[0]
    }
  })
  assert.equal(rows.length, data.inbox.length)
  assert.equal(calls.length, new Set(calls).size)
  assert.ok(rows.every(row => !row.draft || row.draftSource === 'llm'))
  return {rows, calls}
}

async function main() {
  const batch = makeBatch()
  const input = JSON.stringify(batch)
  const timings = []
  for (let i = 0; i < warmups + runs; i++) {
    const start = performance.now()
    const rows = await draftInbox(JSON.parse(input))
    JSON.stringify(rows, null, 2)
    const elapsed = performance.now() - start
    assert.equal(rows.length, 1800)
    if (i >= warmups) timings.push(elapsed)
  }
  timings.sort((a, b) => a - b)
  const percentile = p => Number(timings[Math.ceil(p * runs) - 1].toFixed(2))

  // Each copy should yield the same decisions as processing the sample alone.
  const baseline = await mockRun(sample)
  const {rows, calls} = await mockRun(batch)
  assert.deepEqual(calls, baseline.calls)
  for (const [index, row] of rows.entries()) {
    const expected = baseline.rows[index % baseline.rows.length]
    for (const field of ['matchState', 'reviewTogether', 'risk', 'disposition', 'draftSource']) {
      assert.equal(row[field], expected[field], 'Unexpected ' + field + ' at row ' + row.row)
    }
  }
  assert.ok(rows.every(row => row.autoSend === false && row.requiresApproval === true))

  console.log(JSON.stringify({
    node: process.version, copies, messages: rows.length, tickets: batch.open_tickets_export.tickets.length,
    offline: {warmups, runs, medianMs: percentile(0.5), p95Ms: percentile(0.95)},
    dispositions: counts(rows, 'disposition'), risk: counts(rows, 'risk'),
    mockCallsPerBatch: calls.length
  }, null, 2))
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
