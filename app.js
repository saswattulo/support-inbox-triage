'use strict'
const $ = selector => document.querySelector(selector)
function add(parent, tag, value, cls = '') {
  const el = document.createElement(tag)
  el.className = cls
  el.textContent = value
  parent.append(el)
  return el
}
const RANK = {critical: 0, high: 1, medium: 2, low: 3}
const cap = text => text.charAt(0).toUpperCase() + text.slice(1)
// Join the pipeline output (results.json) with the original messages and ticket snapshot.
function fromPipeline(inbox, results, outbox = {auto: [], compose: {}}) {
  const snapshot = new Map((inbox.open_tickets_export?.tickets || []).map(t => [t.ticket, t]))
  const messages = inbox.inbox.map(m => ({sender: '', subject: m.subject, body: m.body, received: m.received}))
  if (results.length !== messages.length || results.some((r, i) => r.id !== inbox.inbox[i].id)) {
    throw Error('Results do not match the inbox')
  }
  const rows = results.map(r => {
    const t = r.matchState === 'exact' ? snapshot.get(r.reference) : null
    return {
      ...r,
      priority: cap(r.risk),
      urgent: r.risk === 'critical' || r.risk === 'high',
      subject: messages[r.row - 1].subject,
      match: 'Ticket match: ' + r.matchState + (r.reference ? ' (' + r.reference + ')' : ''),
      ticket: t ? {id: t.ticket, status: t.status} : null,
      autoReply: outbox.auto.find(m => m.id === r.id) || null,
      compose: outbox.compose[r.id] || null
    }
  })
  return {rows, messages, pipeline: true}
}
function start(data, name, prebuilt) {
  let rows, messages
  if (prebuilt) ({rows, messages} = prebuilt)
  else {
    const normalized = normalize(data)
    messages = normalized.messages
    rows = triage(messages, normalized.tickets).map(r => ({...r, urgent: r.priority === 'Immediate review', pipeline: false}))
  }
  const pipeline = !!prebuilt
  if (!rows.length) throw Error('The inbox is empty')
  $('nav').querySelectorAll('button').forEach(button => button.remove())
  $('#query').value = ''
  $('#dataset').textContent = name
  $('#notice').textContent = ''
  const reviews = new Map()
  const sent = new Map()
  const filters = {
    All: () => true,
    Immediate: r => r.urgent,
    'Check ticket': r => !r.ticket,
    ...(pipeline ? {'Review together': r => r.reviewTogether, Drafts: r => !!r.draft} : {}),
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
    ).sort((a,b) => pipeline ? RANK[a.risk] - RANK[b.risk] || a.row - b.row : Number(b.urgent) - Number(a.urgent))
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
      add(line, 'em', r.priority, r.urgent ? 'urgent' : '')
      add(line, 'small', (reviews.has(r.row) ? '✓ Reviewed · ' : '') + (r.id || '#' + r.row))
      add(button, 'b', r.subject || '(No subject)')
      add(button, 'small', pipeline ? r.queue : messages[r.row - 1].sender || 'Unknown sender')
      button.onclick = () => { selected = r; render() }
      if (r === selected && button.offsetTop > list.scrollTop + list.clientHeight) list.scrollTop = button.offsetTop - list.offsetTop
    }
    const r = selected, msg = messages[r.row - 1], saved = reviews.get(r.row)
    add(detail, 'em', r.priority + (pipeline ? ' · ' + r.queue : ''), r.urgent ? 'urgent' : '')
    add(detail, 'h2', r.subject || '(No subject)')
    add(detail, 'p', pipeline ? 'Received ' + msg.received + ' · ' + (r.autoReply?.to || r.compose?.to || 'sender not in export') : msg.sender || 'Unknown sender')
    add(detail, 'div', msg.body || 'Body unavailable', 'body')
    const panel = add(detail, 'div', '', 'panel')
    add(panel, 'strong', r.action)
    add(panel, 'p', r.match)
    if (r.ticket) add(panel, 'p', 'Ticket ' + r.ticket.id + ' · Export status ' + (r.ticket.status || 'unknown'))
    if (r.flags.length) add(panel, 'p', r.flags.join(' · '))
    let draftBox
    if (pipeline) {
      add(panel, 'p', r.reason)
      if (r.ticket) add(panel, 'p', 'Snapshot only. Requester not verified. Check the live ticket.')
      const h = r.contactHistory
      if (h) {
        const mates = rows.filter(x => x.reference === r.reference && x.row !== r.row).map(x => x.id)
        add(panel, 'p', 'Message ' + h.position + ' of ' + h.count + ' on this ticket' +
          (h.minutesSincePrevious != null ? ' · ' + h.minutesSincePrevious + ' min after the previous one' : '') +
          (mates.length ? ' · also ' + mates.join(', ') : ''))
      }
      if (r.issues.length) add(panel, 'p', 'Data issues: ' + r.issues.join(', '))
      const box = add(detail, 'div', '', 'panel')
      add(box, 'strong', r.draft ? 'Proposed acknowledgment (' + r.draftSource + ')' : 'No draft: ' + r.replyReason)
      if (r.autoReply) {
        add(box, 'p', 'Sent automatically to ' + r.autoReply.to + ' (simulated, nothing left this tab)')
        add(box, 'div', 'Subject: ' + r.autoReply.subject + '\n\n' + r.autoReply.body, 'body')
      } else if (r.draft) {
        add(box, 'label', 'Edit before any use').htmlFor = 'draft'
        draftBox = add(box, 'textarea', '')
        draftBox.id = 'draft'
        draftBox.rows = 4
        draftBox.value = saved?.draft ?? r.draft
        add(box, 'small', 'Sending is disabled. This text goes nowhere unless a person copies it.')
      }
      const reply = sent.get(r.row)
      if (r.compose || reply) {
        const form = add(detail, 'div', '', 'panel')
        add(form, 'strong', reply ? 'Reply sent (simulated)' : 'Reply to this critical message')
        if (reply) {
          add(form, 'p', 'To ' + reply.to)
          add(form, 'div', 'Subject: ' + reply.subject + '\n\n' + reply.body, 'body')
        } else {
          add(form, 'p', 'Edit the text, then send. A person triggers this. Nothing is sent automatically.')
          add(form, 'label', 'To').htmlFor = 'reply-to'
          const to = add(form, 'input', '')
          to.id = 'reply-to'
          to.value = r.compose.to
          to.readOnly = true
          add(form, 'label', 'Subject').htmlFor = 'reply-subject'
          const subject = add(form, 'input', '')
          subject.id = 'reply-subject'
          subject.value = r.compose.subject
          add(form, 'label', 'Body').htmlFor = 'reply-body'
          const body = add(form, 'textarea', '')
          body.id = 'reply-body'
          body.rows = 8
          body.value = r.compose.body
          const send = add(form, 'button', 'Send reply (simulated)', 'primary')
          send.id = 'send-reply'
          send.onclick = () => {
            if (!subject.value.trim() || !body.value.trim()) return alert('Add a subject and a body first.')
            if (!confirm('Send this reply to ' + to.value + '? This is a simulated send to a dummy address.')) return
            sent.set(r.row, {to: to.value, subject: subject.value, body: body.value})
            $('#notice').textContent = 'Simulated reply sent for ' + r.id + '. '
            render()
          }
        }
      }
    }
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
      reviews.set(r.row, {decision:decision.value, note:note.value, ...(draftBox ? {draft:draftBox.value} : {})})
      $('#notice').textContent = 'Saved review for ' + (r.id || r.row) + '. '
      selected = visible.find(x => !reviews.has(x.row)) || r
      render()
    }
  }
  $('#query').oninput = render
  $('#download').onclick = () => {
    const output = rows.map(r => ({...r, review:reviews.get(r.row) || null, sentReply:sent.get(r.row) || null}))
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
    const [inboxResponse, resultsResponse, outboxResponse] = await Promise.all([fetch('./client-inbox.json'), fetch('./results.json'), fetch('./outbox.json')])
    if (!inboxResponse.ok || !resultsResponse.ok || !outboxResponse.ok) throw Error()
    const inbox = await inboxResponse.json()
    start(null, 'Kelvin sample · 24 invented messages · pipeline results', fromPipeline(inbox, await resultsResponse.json(), await outboxResponse.json()))
  } catch {
    start({"tickets":[{"id":"SR-401","customer_email":"maya@example.com","status":"Scheduled"},{"id":"SR-402","customer_email":"luis@example.com","status":"Open"}],"emails":[{"id":"D01","from":"luis@example.com","subject":"Outage at our shop · SR-402","body":"We’ve lost service again. Is someone available to help?"},{"id":"D02","from":"maya@example.com","subject":"Visit time for SR-401","body":"Can you confirm when the technician will arrive?"},{"id":"D03","from":"lee@example.com","subject":"Could I get an update on SR-401?","body":"I’m helping my neighbour. Can you send me their booking details?"},{"id":"D04","from":"sam@example.com","subject":"Charged twice","body":"I need a refund for the duplicate charge."},{"id":"D05","from":"maya@example.com","subject":"Two requests","body":"Which one is still open, SR-401 or SR-402?"}]},'Synthetic demo · Client sample unavailable')
  }
}
boot()
