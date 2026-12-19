const {test} = require('node:test')
const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {join} = require('node:path')
const {createLocalDrafter} = require('../local-draft')
const {draftInbox} = require('../drafting')
const sample = require('../client-inbox.json')

function run(...args) {
  return spawnSync(process.execPath, [join(__dirname, '..', 'triage.js'), ...args],
    {encoding: 'utf8', env: {OPENAI_API_KEY: ''}})
}

test('the CLI accepts the explicit OpenAI mode and reports fallback without credentials', () => {
  const output = run('--openai')
  assert.equal(output.status, 0)
  assert.match(output.stderr, /missing/)
  const rows = JSON.parse(output.stdout)
  assert.equal(rows.length, 24)
  assert.equal(rows.filter(r => r.draftSource === 'template_fallback').length, 6)
  assert.ok(rows.every(r => !r.autoSend))
  assert.equal(run('--openai', '--local').status, 1)
  assert.equal(run('--unknown').status, 1)
})

test('loopback drafting reuses three generic briefs without sending original data', async () => {
  let requests = 0
  const generate = createLocalDrafter({fetchImpl: async (url, options) => {
    requests++
    assert.equal(url, 'http://127.0.0.1:11435/v1/chat/completions')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, undefined)
    assert.doesNotMatch(options.body, /SR[- ]\d|Aadhaar|2026-|@|\bfridge\b|\bm04\b/i)
    const {messages} = JSON.parse(options.body)
    const {openings, closings} = JSON.parse(messages[1].content)
    const content = JSON.stringify({opening: openings[1], closing: closings[1]})
    return {ok: true, json: async () => ({choices: [{finish_reason: 'stop', message: {content}}]})}
  }})
  const rows = await draftInbox(sample, {generate})
  assert.equal(requests, 3)
  assert.equal(rows.filter(row => row.draftSource === 'llm').length, 6)
})

test('partial contact information, missing subjects and inconsistent records block drafting', async () => {
  const source = sample.inbox.find(row => row.id === 'm05')
  const ticket = sample.open_tickets_export.tickets.find(row => row.ticket === 'SR-40087')
  let calls = 0
  for (const [message, record] of [
    [{...source, from: 'owner@example.com'}, ticket],
    [source, {...ticket, customer_email: 'owner@example.com'}],
    [{...source, from: 'other@example.com'}, {...ticket, customer_email: 'owner@example.com'}],
    [{...source, subject: ''}, ticket]
  ]) {
    const [row] = await draftInbox({inbox: [message], open_tickets_export: {tickets: [record]}},
      {generate: async () => { calls++ }})
    assert.equal(row.draft, null)
    assert.equal(row.disposition, 'human_review')
  }
  assert.equal(calls, 0)
})
