'use strict'

const fs = require('node:fs')
const path = require('node:path')

// Keep parsing separate from processing. JSON errors may contain private text.
async function runCli(processData, operation = 'Triage', modes = []) {
  const args = process.argv.slice(2)
  const files = args.filter(arg => !arg.startsWith('--'))
  const options = args.filter(arg => arg.startsWith('--'))
  if (files.length > 1 || options.length > 1 || (options.length && !modes.includes(options[0]))) {
    return fail('Expected one JSON file and at most one supported mode.')
  }
  const filename = files[0] ?? path.join(__dirname, 'client-inbox.json')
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
    const rows = await processData(data, options[0])
    console.log(JSON.stringify(rows, null, 2))
  } catch (error) {
    fail(error instanceof TypeError ? error.message : 'Could not process inbox')
  }
}

module.exports = {runCli}
