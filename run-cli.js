'use strict'

const fs = require('node:fs')
const path = require('node:path')

// Keep parsing separate from processing. JSON errors may contain private text.
function runCli(processData, operation = 'Triage') {
  const filename = process.argv[2] ?? path.join(__dirname, 'client-inbox.json')
  function fail(reason) {
    console.error(operation + ' failed. ' + reason)
    process.exitCode = 1
  }
  let data
  try {
    data = JSON.parse(fs.readFileSync(filename, 'utf8'))
  } catch (error) {
    return fail(error instanceof SyntaxError ? 'Invalid JSON' : 'Cannot read input file')
  }

  try {
    const rows = processData(data)
    console.log(JSON.stringify(rows, null, 2))
  } catch (error) {
    fail(error instanceof TypeError ? error.message : 'Could not process inbox')
  }
}

module.exports = {runCli}
