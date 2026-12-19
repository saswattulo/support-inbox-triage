'use strict'

// These are the only customer-facing strings. No input fields are interpolated.
const phrases = {
  English: {
    neutral: [
      'Thanks for getting in touch about your service request.',
      'Thank you for asking for an update.'
    ],
    waiting: [
      'I’m sorry you’ve had to wait for an update.',
      'Thank you for your patience while you wait for news.'
    ],
    status: [
      'Before we share any details, we need to verify your identity and check the latest service record.',
      'For your privacy, we need to verify your identity before discussing the request.'
    ],
    visit: [
      'We need to verify your identity and check with the service team before confirming a visit time.',
      'Before we can give you a visit date, we need to verify your identity and check the current schedule.'
    ]
  },
  Hinglish: {
    neutral: [
      'Apni service request ke baare mein likhne ke liye dhanyavaad.',
      'Update ke liye humse sampark karne ka shukriya.'
    ],
    waiting: [
      'Maaf kijiye, aapko update ke liye intezaar karna pada.',
      'Aapko itna intezaar karna pada, iske liye humein khed hai.'
    ],
    status: [
      'Update dene se pehle humein aapki pehchaan verify karke service record check karna hoga.',
      'Aapki privacy ke liye, details share karne se pehle aapki pehchaan verify karna zaroori hai.'
    ],
    visit: [
      'Visit ka time batane se pehle humein aapki pehchaan verify karke schedule check karna hoga.',
      'Technician kab aa sakte hain, yeh batane se pehle humein aapki pehchaan aur schedule verify karna hoga.'
    ]
  }
}

function makeBrief(message) {
  const text = [message.subject, message.body].join(' ').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
  const language = /\b(?:kab|batao|aayega|hoga|bhaiya)\b/.test(text) ? 'Hinglish' : 'English'
  const topic = /\b(?:visit|date|technician|tomorrow|when|scheduled|kab)\b/.test(text) ? 'visit' : 'status'
  const tone = /\b(?:wait|waiting|still|delay|intezaar)\b/.test(text) ? 'waiting' : 'neutral'
  return Object.freeze({
    language, topic, tone,
    openings: Object.freeze(phrases[language][tone]),
    closings: Object.freeze(phrases[language][topic])
  })
}

// Recheck the full text outside the provider, including punctuation and whitespace.
// Never try to recover a safe substring from an unsafe generation.
function validDraft(text, brief) {
  return brief.openings.some(opening => brief.closings.some(closing => text === opening + ' ' + closing))
}

module.exports = {makeBrief, validDraft}
