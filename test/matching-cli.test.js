const {test} = require('node:test')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {join} = require('node:path')
const {mkdtempSync, writeFileSync, unlinkSync, rmdirSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {matchInbox} = require('../matching')
const sample = require('../client-inbox.json')
const cli = join(__dirname, '..', 'matching.js')

test('invalid JSON, missing arrays and unreadable ticket keys fail without printing input', t => {
  const folder = mkdtempSync(join(tmpdir(), 'matching-'))
  const file = join(folder, 'test.json')
  t.after(() => { unlinkSync(file); rmdirSync(folder) })
  for (const input of [
    'private-fragment',
    '{"inbox":["private-fragment"]}',
    JSON.stringify({...sample, open_tickets_export: {tickets: [{ticket: 'private-fragment'}]}})
  ]) {
    writeFileSync(file, input)
    const result = spawnSync(process.execPath, [cli, file], {encoding: 'utf8'})
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /Matching failed/)
    assert.doesNotMatch(result.stderr, /private-fragment/)
  }
})

test('never select a partial number or resolve conflicts by preferring one field', () => {
  const inbox = [
    {id: 'a', body: 'SR-40112/2'},
    {id: 'b', body: 'SR-40112.3'},
    {id: 'c', body: 'SR-40112', subject: 'SR-4011'},
    {id: 'd', body: 'SR-40112', ticket_id: 'SR-40133'},
    {id: 'e', subject: 'SR-', body: '40112'}
  ]
  const rows = matchInbox({...sample, inbox})
  assert.deepEqual(rows.map(row => row.matchState), ['invalid','invalid','ambiguous','ambiguous','invalid'])
  for (const row of rows) assert.equal(row.reference, null)
})
