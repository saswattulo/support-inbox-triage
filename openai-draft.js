'use strict'

const MODEL = 'gpt-4.1-mini'
const ENDPOINT = 'https://api.openai.com/v1/responses'

function validOptions(options) {
  return Array.isArray(options) && [2, 3].includes(options.length)
    && options.every(text => typeof text === 'string' && text.trim().length > 0)
}

function readDraft(response, openings, closings) {
  // Even a successful HTTP request can return a refusal or an incomplete response.
  if (response.status !== 'completed' || response.error || response.incomplete_details
      || !Array.isArray(response.output) || response.output.length !== 1) return null

  const [message] = response.output
  if (message.type !== 'message' || (message.role !== undefined && message.role !== 'assistant')
      || (message.status !== undefined && message.status !== 'completed')
      || !Array.isArray(message.content) || message.content.length !== 1) return null

  const [part] = message.content
  if (part.type !== 'output_text' || typeof part.text !== 'string') return null
  const draft = JSON.parse(part.text)
  if (Object.keys(draft).length !== 2 || !openings.includes(draft.opening)
      || !closings.includes(draft.closing)) return null

  return draft.opening + ' ' + draft.closing
}

function createOpenAIDrafter({apiKey = process.env.OPENAI_API_KEY, fetchImpl = globalThis.fetch} = {}) {
  return async function draft(brief) {
    try {
      // Project only approved labels and phrases. Never serialize the whole brief.
      const {language, topic, tone, openings, closings} = brief
      if (typeof apiKey !== 'string' || !apiKey.trim() || typeof language !== 'string'
          || !['english', 'hinglish'].includes(language.toLowerCase())
          || !['status', 'visit'].includes(topic) || !['neutral', 'waiting'].includes(tone)
          || !validOptions(openings) || !validOptions(closings)) throw new Error()

      const response = await fetchImpl(ENDPOINT, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey},
        body: JSON.stringify({
          model: MODEL,
          store: false,
          max_output_tokens: 256,
          instructions: 'Compose a support acknowledgement for human review. Select one opening and one closing from the allowed phrases. Match the language, topic and tone. Acknowledge a wait when indicated and avoid repetition.',
          input: JSON.stringify({language, topic, tone}),
          text: {
            format: {
              type: 'json_schema',
              name: 'support_acknowledgement',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  opening: {type: 'string', enum: openings},
                  closing: {type: 'string', enum: closings}
                },
                required: ['opening', 'closing'],
                additionalProperties: false
              }
            }
          }
        })
      })
      if (!response.ok) throw new Error()
      const text = readDraft(await response.json(), openings, closings)
      if (text) return text
    } catch {
      // Keep response bodies, parse errors and request details out of the caller's logs.
    }
    throw new Error('Draft unavailable')
  }
}

module.exports = {createOpenAIDrafter, MODEL}
