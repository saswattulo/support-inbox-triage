'use strict'

// Optional llama.cpp server on loopback only. No API credentials are used.
function createLocalDrafter({fetchImpl = globalThis.fetch} = {}) {
  return async ({language, topic, tone, openings, closings}) => {
    const response = await fetchImpl('http://127.0.0.1:11435/v1/chat/completions', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        model: 'support-drafter',
        temperature: 0,
        max_tokens: 180,
        messages: [
          {role: 'system', content: 'Draft a polite customer support acknowledgement. Pick one opening and one closing exactly as given. Match the topic and tone. Return only JSON with keys opening and closing.'},
          {role: 'user', content: JSON.stringify({language, topic, tone, openings, closings})}
        ],
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'acknowledgement', strict: true,
            schema: {
              type: 'object', additionalProperties: false,
              properties: {
                opening: {type: 'string', enum: openings},
                closing: {type: 'string', enum: closings}
              },
              required: ['opening', 'closing']
            }
          }
        }
      })
    })
    if (!response.ok) throw new Error('Draft unavailable')
    const {choices} = await response.json()
    if (!Array.isArray(choices) || choices.length !== 1 || choices[0].finish_reason !== 'stop'
        || choices[0].message?.refusal) throw new Error('Draft unavailable')
    const draft = JSON.parse(choices[0].message.content)
    if (Object.keys(draft).length !== 2 || !openings.includes(draft.opening)
        || !closings.includes(draft.closing)) throw new Error('Draft unavailable')
    return draft.opening + ' ' + draft.closing
  }
}

module.exports = {createLocalDrafter}
