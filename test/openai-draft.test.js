const {test} = require('node:test')
const assert = require('node:assert/strict')
const {createOpenAIDrafter, MODEL} = require('../openai-draft')

const apiKey = 'dummy-key-for-tests'
const labels = {language: 'English', topic: 'visit', tone: 'waiting'}
const openings = ['Thanks for writing.', 'Sorry for the wait.']
const closings = ['We understand your concern.', 'Thank you for your patience.']
const brief = {...labels, openings, closings, sender: 'private@example.com', body: 'PrivateMarker', ticket: 'SR-40087'}
const choice = {opening: openings[1], closing: closings[0]}
const part = {type: 'output_text', text: JSON.stringify(choice)}
const message = {type: 'message', role: 'assistant', status: 'completed', content: [part]}
const completed = {status: 'completed', output: [message]}
const response = payload => ({ok: true, json: async () => payload})

async function unavailable(fetchImpl, input = brief, key = apiKey) {
  const draft = createOpenAIDrafter({apiKey: key, fetchImpl})
  await assert.rejects(draft(input), error => {
    assert.equal(error.message, 'Draft unavailable')
    assert.equal(error.cause, undefined)
    assert.doesNotMatch(error.stack + JSON.stringify(error), /PrivateMarker|dummy-key|40087|private@example/)
    return true
  })
}

test('sends labels and approved phrases only, then joins the two validated choices', async () => {
  const calls = []
  const draft = createOpenAIDrafter({apiKey, fetchImpl: async (url, request) => {
    calls.push({url, request})
    return response(completed)
  }})
  assert.equal(await draft(brief), 'Sorry for the wait. We understand your concern.')
  assert.equal(calls.length, 1)
  const [{url, request}] = calls
  assert.equal(url, 'https://api.openai.com/v1/responses')
  assert.equal(request.method, 'POST')
  assert.equal(request.redirect, 'error')
  assert.equal(request.headers.Authorization, 'Bearer ' + apiKey)
  assert.ok(request.signal instanceof AbortSignal)
  assert.doesNotMatch(request.body, /dummy-key|private@example|PrivateMarker|40087/)
  const body = JSON.parse(request.body)
  assert.equal(body.store, false)
  assert.equal(body.model, MODEL)
  assert.deepEqual(JSON.parse(body.input), labels)
  assert.equal(body.text.format.type, 'json_schema')
  assert.equal(body.text.format.strict, true)
  assert.deepEqual(body.text.format.schema, {
    type: 'object', additionalProperties: false, required: ['opening', 'closing'],
    properties: {opening: {type: 'string', enum: openings}, closing: {type: 'string', enum: closings}}
  })
})

test('invalid labels, choices or credentials fail before making a request', async () => {
  let calls = 0
  const fetchImpl = async () => { calls++ }
  for (const patch of [{language: 'PrivateMarker'}, {topic: 'PrivateMarker'}, {tone: 'PrivateMarker'},
    {openings: []}, {closings: ['ok', ' ']}, {openings: [null, 'ok']}]) {
    await unavailable(fetchImpl, {...brief, ...patch})
  }
  await unavailable(fetchImpl, brief, ' ')
  assert.equal(calls, 0)
})

test('rejects malformed JSON, unapproved phrases, extra fields and ambiguous or unfinished output', async () => {
  const withParts = (...content) => ({...completed, output: [{...message, content}]})
  const changed = patch => withParts({...part, text: JSON.stringify({...choice, ...patch})})
  for (const payload of [
    withParts({...part, text: 'PrivateMarker'}), changed({opening: 'PrivateMarker'}),
    changed({closing: 'PrivateMarker'}), changed({extra: 'PrivateMarker'}),
    withParts({type: 'refusal', refusal: 'PrivateMarker'}), withParts(part, part),
    {...completed, status: 'incomplete'}, {...completed, incomplete_details: {reason: 'PrivateMarker'}},
    {...completed, error: {message: 'PrivateMarker'}}, {...completed, output: [message, message]},
    {...completed, output: [{...message, status: 'incomplete'}]}
  ]) await unavailable(async () => response(payload))
})

test('HTTP rejection, transport errors and unreadable responses expose no provider details', async () => {
  const fail = async () => { throw new Error('PrivateMarker ' + apiKey) }
  await unavailable(async () => ({...response(completed), ok: false, status: 429}))
  await unavailable(fail)
  await unavailable(async () => ({ok: true, json: fail}))
})
