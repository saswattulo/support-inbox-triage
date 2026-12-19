'use strict'
const $ = selector => document.querySelector(selector)
function add(parent, tag, value, cls = '') {
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = value
  parent.append(el)
  return el
}
function start(data, name) {
  const {messages, tickets} = normalize(data)
  const rows = triage(messages, tickets)
  if (!rows.length) throw Error('The inbox is empty')
  $('nav').querySelectorAll('button').forEach(button => button.remove())
  $('#query').value = ''
  $('#dataset').textContent = name
  $('#notice').textContent = ''
  const reviews = new Map()
  const filters = {
    All: () => true,
    Immediate: r => r.priority === 'Immediate review',
    'Check ticket': r => !r.ticket,
    Pending: r => !reviews.has(r.row),
    Reviewed: r => reviews.has(r.row)
  }
  let filter = 'All', selected
  const list = $('aside'), detail = $('article')
  const tabs = Object.keys(filters).map(name => {
    const button = document.createElement('button')
    $('nav').insertBefore(button, $('#query'))
    button.onclick = () => { filter = name; selected = null; render() }
    return {name, button}
  })
  function render() {
    $('#summary').textContent = rows.length + ' messages · ' + reviews.size + ' reviewed · ' + (rows.length - reviews.size) + ' pending'
    for (const {name, button} of tabs) {
      button.textContent = name + '  ' + rows.filter(filters[name]).length
      button.setAttribute('aria-pressed', name === filter)
    }
    const query = $('#query').value.trim().toLowerCase()
    const visible = rows.filter(filters[filter]).filter(r =>
      JSON.stringify(messages[r.row - 1]).toLowerCase().includes(query)
    ).sort((a,b) => Number(b.priority === 'Immediate review') - Number(a.priority === 'Immediate review'))
    if (!visible.includes(selected)) selected = visible[0]
    list.replaceChildren()
    detail.replaceChildren()
    if (!selected) {
      add(detail, 'h2', 'No messages in this view')
      add(detail, 'p', 'Try All or clear the search field.')
      return
    }
    for (const r of visible) {
      const button = add(list, 'button', '')
      button.setAttribute('aria-current', r === selected)
      const line = add(button, 'div', '', 'line')
      add(line, 'em', r.priority, r.priority === 'Immediate review' ? 'urgent' : '')
      add(line, 'small', (reviews.has(r.row) ? '✓ Reviewed · ' : '') + (r.id || '#' + r.row))
      add(button, 'b', r.subject || '(No subject)')
      add(button, 'small', messages[r.row - 1].sender || 'Unknown sender')
      button.onclick = () => { selected = r; render() }
      if (r === selected && button.offsetTop > list.scrollTop + list.clientHeight) list.scrollTop = button.offsetTop - list.offsetTop
    }
    const r = selected, msg = messages[r.row - 1], saved = reviews.get(r.row)
    add(detail, 'em', r.priority, r.priority === 'Immediate review' ? 'urgent' : '')
    add(detail, 'h2', r.subject || '(No subject)')
    add(detail, 'p', msg.sender || 'Unknown sender')
    add(detail, 'div', msg.body || 'Body unavailable', 'body')
    const panel = add(detail, 'div', '', 'panel')
    add(panel, 'strong', r.action)
    add(panel, 'p', r.match)
    if (r.ticket) add(panel, 'p', 'Ticket ' + r.ticket.id + ' · Export status ' + (r.ticket.status || 'unknown'))
    if (r.flags.length) add(panel, 'p', r.flags.join(' · '))
    add(detail, 'label', 'Reviewer decision').htmlFor = 'decision'
    const decision = add(detail, 'select', '')
    decision.id = 'decision'
    for (const option of ['Agree with suggestion','Escalate','Verify ticket','Handle manually','No response needed']) add(decision,'option',option)
    if (saved) decision.value = saved.decision
    add(detail,'label','Correction or note').htmlFor = 'note'
    const note = add(detail, 'textarea', '')
    note.id = 'note'
    note.value = saved?.note || ''
    note.placeholder = 'Record any change and why'
    add(detail,'button',saved ? 'Update review' : 'Save review & next','primary').onclick = () => {
      reviews.set(r.row, {decision:decision.value, note:note.value})
      $('#notice').textContent = 'Saved review for ' + (r.id || r.row) + '. '
      selected = visible.find(x => !reviews.has(x.row)) || r
      render()
    }
  }
  $('#query').oninput = render
  $('#download').onclick = () => {
    const output = rows.map(r => ({...r, review:reviews.get(r.row) || null}))
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}))
    link.download = 'reviews.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href),1000)
  }
  render()
}

const file = $('#file')
$('#import').onclick = () => file.click()
file.onchange = async () => {
  const input = file.files[0]
  if (!input) return
  file.value = ''
  if (!confirm('Replace this queue? Export any reviews you want to keep first.')) return
  try {
    start(JSON.parse(await input.text()),input.name)
  } catch {
    alert('Unable to open this JSON. Check the email and ticket arrays described in the README.')
  }
}
async function boot() {
  try {
    const response = await fetch('./client-inbox.json')
    if (!response.ok) throw Error()
    start(await response.json(),'Client sample')
  } catch {
    start({"tickets":[{"id":"SR-401","customer_email":"maya@example.com","status":"Scheduled"},{"id":"SR-402","customer_email":"luis@example.com","status":"Open"}],"emails":[{"id":"D01","from":"luis@example.com","subject":"Outage at our shop · SR-402","body":"We’ve lost service again. Is someone available to help?"},{"id":"D02","from":"maya@example.com","subject":"Visit time for SR-401","body":"Can you confirm when the technician will arrive?"},{"id":"D03","from":"lee@example.com","subject":"Could I get an update on SR-401?","body":"I’m helping my neighbour. Can you send me their booking details?"},{"id":"D04","from":"sam@example.com","subject":"Charged twice","body":"I need a refund for the duplicate charge."},{"id":"D05","from":"maya@example.com","subject":"Two requests","body":"Which one is still open, SR-401 or SR-402?"}]},'Synthetic demo · Client sample unavailable')
  }
}
boot()
