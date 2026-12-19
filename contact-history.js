'use strict'

// Accept an ISO calendar date and time with Z or an explicit numeric offset.
// Keep fractional seconds so distinct instants do not tie after rounding.
function instant(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4}-\d{2}-\d{2})T((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,9}))?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value)
  if (!match) return null
  const [, date, clock, seconds = '00', fraction = '', offset] = match

  // Date.parse alone can silently roll an impossible date into the next month.
  const day = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null

  const millis = Date.parse(date + 'T' + clock + ':' + seconds + offset)
  return BigInt(millis) * 1_000_000n + BigInt(fraction.padEnd(9, '0'))
}

function elapsedMinutes(start, end) {
  return Number((end - start) / 60_000_000_000n)
}

// Related references are evidence of repeat contact, not proof of a single sender.
function contactHistory(matches, inbox) {
  const history = Array(matches.length).fill(null)
  const groups = new Map()
  for (const [index, match] of matches.entries()) {
    if (match.matchState !== 'exact') continue
    if (!groups.has(match.reference)) groups.set(match.reference, [])
    const unstableId = match.issues.includes('duplicate_id') || match.issues.includes('missing_or_invalid_id')
    groups.get(match.reference).push({index, time: unstableId ? null : instant(inbox[index]?.received)})
  }

  for (const group of groups.values()) {
    const count = group.length
    if (count < 2) continue

    const times = new Set(group.map(entry => entry.time))
    if (times.has(null) || times.size !== count) {
      for (const {index} of group) {
        history[index] = {
          count, position: null, previousRow: null,
          minutesSincePrevious: null, minutesSinceFirst: null, ordering: 'uncertain'
        }
      }
      continue
    }

    // Only the scratch group is sorted. Each result stays at its original row.
    group.sort((a, b) => Number(a.time - b.time))
    for (const [i, {index, time}] of group.entries()) {
      const previous = group[i - 1]
      history[index] = {
        count, position: i + 1, previousRow: previous ? previous.index + 1 : null,
        minutesSincePrevious: previous ? elapsedMinutes(previous.time, time) : null,
        minutesSinceFirst: elapsedMinutes(group[0].time, time),
        ordering: 'chronological'
      }
    }
  }
  return history
}

module.exports = {contactHistory}
