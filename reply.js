'use strict'
// node reply.js client-inbox.json > outbox.json
// Sends the approved low-risk acknowledgments through the simulated transport
// and prepares an editable template for each critical message.
const {runCli} = require('./run-cli')
const {draftInbox} = require('./drafting')
const {planOutbox} = require('./mailer')

if (require.main === module) {
  runCli(async input => {
    if (!Array.isArray(input?.inbox)) throw new TypeError('Replies require the Kelvin inbox format.')
    const rows = await draftInbox(input)
    return planOutbox(rows, input.inbox, require('./dummy-senders.json'))
  }, 'Reply')
}
