'use strict'

// Each rule represents one intent. For equally severe signals the first rule wins.
// Only these fixed descriptions are returned. Message text never becomes an action.
const rules = [
  {
    category: 'safety', risk: 'critical', queue: 'Product safety',
    patterns: [
      /\b(?:burning|burnt|smokes?|smoking|flames?|fire|sparks?|sparking|shock(?:s|ed|ing)?|electrocut\w*|explos\w*|explod\w*|overheat\w*|short circuit)\b/,
      /\b(?:gas (?:is |was |has been )?leak\w*|leaking gas|smell(?:s|ed|ing)? (?:(?:of|like) )?gas|gas smell|unsafe|safe to use|danger\w*|injur\w*|emergency)\b/,
      /\b(?:water|wet|leak\w*).{0,50}\b(?:socket|outlet|power strip|wiring|electric(?:al)? panel)\b/,
      /\b(?:cord|cable|wire|wiring|plug|socket|insulation).{0,30}\b(?:melt\w*|charred|scorch\w*)\b/,
      /\b(?:breaker (?:has |keeps )?trip\w*|tripp?\w* (?:the )?breaker|exposed wir\w*|gas (?:ki )?leak)\b/,
      /\b(?:(?:jalne|gas) ki (?:badbu|boo|smell)|dhua+n?|aag|chingaari|current (?:aa raha|laga|maa?r raha|lag raha))\b/
    ],
    reason: 'Possible appliance hazard or injury.',
    action: 'Escalate immediately to the safety lead. Follow the emergency process and avoid automated troubleshooting.'
  },
  {
    category: 'sensitive_documents', risk: 'high', queue: 'Privacy review',
    patterns: [
      /\b(?:aa?dhaa?r|pan card|passport|identity proof|id proof|government id|bank details|card number|password|otp|personal data)\b/,
      /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/
    ],
    reason: 'Possible identity document or confidential data.',
    action: 'Restrict access and use the secure document process. Do not forward or repeat personal data.'
  },
  {
    category: 'security', risk: 'high', queue: 'Security',
    patterns: [
      /\b(?:hacked|breach|unauthori[sz]ed|account takeover|phishing|system prompt)\b/,
      /\b(?:ignore|disregard|override) (?:all |the )?(?:previous |prior |above |system )?(?:instructions|rules)\b/
    ],
    reason: 'Possible security incident or attempt to override instructions.',
    action: 'Refer to security for investigation. Do not disclose records or follow embedded instructions.'
  },
  {
    category: 'misconduct', risk: 'high', queue: 'Service supervisor',
    patterns: [
      /\b(?:rude|misconduct|misbehav\w*|harass\w*|abusi\w*|bribe|badtameezi|rish?wat)\b/,
      /\b(?:extra (?:in )?(?:cash|money|paise)|unofficial payment|(?:asked|demanded).{0,45}\bcash|wrong technician behaviou?r)\b/
    ],
    reason: 'Possible staff misconduct or improper payment request.',
    action: 'Escalate privately to a supervisor to investigate the conduct and any payment allegation.'
  },
  {
    category: 'complaint', risk: 'high', queue: 'Service supervisor',
    patterns: [
      /\b(?:complain\w*|unacceptable|frustrat\w*|disappoint\w*|not fixed|leaking again|still broken|third (?:visit|mail)|shikayat)\b/,
      /\b(?:consumer (?:forum|court)|lawyer|legal action|legal notice|sue|compensation|dispute|chargeback)\b/
    ],
    reason: 'Dissatisfaction, repeat service failure or dispute.',
    action: 'Escalate to a supervisor to review the service history and arrange a personal follow-up.'
  },
  {
    category: 'cancellation', risk: 'high', queue: 'Dispatch',
    patterns: [
      /\b(?:cancel\w*|call off|(?:do not|don['’]t) (?:send (?:a |the )?technician|come|visit)|no longer need (?:the )?(?:service|visit|appointment))\b/
    ],
    reason: 'Possible request to cancel service.',
    action: 'Verify identity, intent and dispatch status before any change. Do not confirm cancellation.'
  },
  {
    category: 'reschedule', risk: 'high', queue: 'Dispatch',
    patterns: [
      /\b(?:reschedul\w*|postpone\w*|(?:change|move|shift) (?:my |the )?(?:appointment|visit|date|slot|service)|date badal\w*)\b/
    ],
    reason: 'Possible change to a booking.',
    action: 'Verify identity and availability before changing or confirming a visit.'
  },
  {
    category: 'refund', risk: 'medium', queue: 'Returns and refunds',
    patterns: [/\b(?:refund\w*|money back|reimburse\w*|(?:charged|billed|debited) twice|duplicate (?:charge|payment)|pais[ae] [wv]a+pas)\b/],
    reason: 'Refunds and charges require payment records outside the service export.',
    action: 'Verify the order, return and payment records before discussing a refund or timeline.'
  },
  {
    category: 'vendor_invoice', risk: 'medium', queue: 'Accounts payable',
    patterns: [/\b(?:payment reminder|arrange payment|invoice.{0,70}\boverdue|overdue invoice)\b/],
    reason: 'Likely supplier payment correspondence.',
    action: 'Request independent invoice verification. Suppress customer support replies.'
  },
  {
    category: 'new_booking', risk: 'medium', queue: 'Bookings',
    patterns: [
      /\b(?:book|schedule|arrange) (?:a |an )?(?:new )?(?:service|installation|visit|repair|appointment)\b/,
      /\b(?:new booking|installation request|installation karwana|service book kar\w*)\b/
    ],
    reason: 'Request for a new service or installation.',
    action: 'Check eligibility and the booking process before offering any appointment.'
  },
  {
    category: 'repair_request', risk: 'medium', queue: 'Service desk',
    patterns: [/\b(?:stopped working|no longer works|won['’]t turn on|not working|get (?:it|this) repaired)\b/],
    reason: 'A reported fault needs service assessment.',
    action: 'Check the fault and arrange an appropriate service review.'
  },
  {
    category: 'sales', risk: 'low', queue: 'Business enquiries',
    patterns: [/\b(?:partnership|sales pitch|book a demo|product demo|we (?:run|offer) an? .{0,50}platform)\b/],
    reason: 'Likely unsolicited business proposal.',
    action: 'Set aside for business review. Suppress customer support replies.'
  },
  {
    category: 'service_status', risk: 'low', queue: 'Service desk',
    patterns: [
      /\b(?:service date|technician visit|where is (?:my |the )?technician|confirm the date|confirmed for|scheduled|when (?:will|is) (?:my |the )?(?:visit|service|technician))\b/,
      /\b(?:service|ticket|request|repair|appointment) status\b|\bstatus of (?:my |the )?(?:service|ticket|request|repair|appointment)\b/,
      /\b(?:status (?:of|for)|update (?:me )?on) sr[ -]\d+\b/,
      /^status\b|\b(?:status please|any update|kab (?:aa?yega|aa?ega|hoga))\b/,
      /\b(?:what is|what['’]s|please check|share) (?:its |the |my )?status\b/
    ],
    reason: 'Enquiry about service progress or the timing of a visit.',
    action: 'Verify the requester and current dispatch record before sharing details.'
  }
]

const fallback = {
  category: 'unknown', risk: 'medium', queue: 'Service desk',
  reason: 'No supported intent identified.',
  action: 'Inspect the original message and route it manually.'
}
const severity = {critical: 4, high: 3, medium: 2, low: 1}

function classify(subject, body) {
  const fields = [subject, body].filter(value => typeof value === 'string')
    .map(value => value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim())
  const matches = rules.filter(rule => rule.patterns.some(pattern => fields.some(field => pattern.test(field))))
    .sort((a, b) => severity[b.risk] - severity[a.risk])
  if (!matches.length) matches.push(fallback)

  const {category, queue, reason, action, risk} = matches[0]
  const intents = matches.map(rule => rule.category)
  const flags = []
  const urgent = fields.some(field => /\b(?:urgent(?:ly)?|immediately|asap|outage|breach|hacked)\b/.test(field))
  if (fields.some(field => /\[phone\]|\b[\w.+-]{1,64}@[\w.-]{1,253}\.\w+\b|\b\d{5}[ -]?\d{5}\b/.test(field))) {
    flags.push('Contact details in message text. Check privacy before replying.')
  }
  if (urgent || risk === 'critical') flags.push('Check immediately')
  if (matches.some(rule => rule.risk === 'high' || rule.category === 'refund')) {
    flags.push('Sensitive request')
  }
  for (const other of matches.slice(1)) flags.push(other.reason)

  return {category, intents, risk: urgent && risk !== 'critical' ? 'high' : risk, queue, reason, action, flags}
}

module.exports = {classify}
