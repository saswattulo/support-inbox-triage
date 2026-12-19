'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const {draftInbox} = require('./drafting')
const labels = require('./evaluation-labels.json')
const sample = require('./client-inbox.json')

async function evaluate() {
  const rows = process.argv[2]
    ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
    : await draftInbox(sample)
  const fields = ['category', 'risk', 'disposition']
  const disagreements = []
  const same = {category: 0, risk: 0, disposition: 0}
  const ids = sample.inbox.map(row => row.id)
  assert.equal(new Set(ids).size, 24)
  assert.deepEqual(labels.map(row => row.id), ids)
  assert.deepEqual(rows.map(row => row.id), ids)
  for (const [i, row] of rows.entries()) {
    assert.equal(row.autoSend, false)
    assert.equal(row.requiresApproval, true)
    assert.equal(row.identityVerified, false)
    for (const field of fields) {
      if (row[field] === labels[i][field]) same[field]++
      else disagreements.push({id: row.id, field, review: labels[i][field], engine: row[field]})
    }
  }
  console.log(JSON.stringify({messages: rows.length, agreement: same, disagreements}, null, 2))
}

evaluate().catch(error => {
  console.error('Evaluation failed. Check report format, ID coverage, ordering and approval safeguards.')
  process.exitCode = 1
})
