'use strict'
function normalize(data) {
  const inbox = data?.emails ?? data?.messages ?? data?.inbox
  const records = data?.tickets ?? data?.service_tickets ?? data?.serviceTickets
  if (!Array.isArray(inbox) || !Array.isArray(records)) throw Error('Expected emails and tickets arrays')
  const address = value => {
    const raw = String(value?.email ?? value ?? '').trim()
    const email = raw.match(/<([^<>]+)>$/)?.[1] || raw
    return /^[^\s@<>]+@[^\s@<>]+$/.test(email) ? email : ''
  }
  const tickets = records.map(t => ({
    id:t?.ticket_id ?? t?.ticketId ?? t?.id,
    contact:address(t?.customer_email ?? t?.customerEmail ?? t?.email ?? t?.contact ?? t?.customer),
    status:t?.status
  }))
  const messages = inbox.map(m => {
    const subject = String(m?.subject ?? '')
    const body = String(m?.body ?? m?.text ?? '')
    const explicit = m?.ticket_id ?? m?.ticketId ?? m?.references ?? []
    const text = subject + '\n' + body
    const references = [
      ...[explicit].flat(),
      ...text.match(/\b[A-Z]{1,10}-\d+\b/gi) || [],
      ...Array.from(text.matchAll(/\b(?:ticket|case)\s*#?\s*(\d+)\b/gi), x => x[1])
    ]
    return {id:m?.message_id ?? m?.email_id ?? m?.id, sender:address(m?.from ?? m?.sender ?? m?.email), subject,body,references}
  })
  return {messages,tickets}
}

function triage(messages,tickets){
 const key=v=>String(v??'').trim().toLowerCase()
 const index=new Map()
 for(const ticket of tickets){
   const id=key(ticket.id)
   if(id)index.set(id,[...(index.get(id)||[]),ticket])
 }
 return messages.map((message,i)=>{
   const {id,sender,subject,body,references=[]}=message||{}
   const refs=[...new Set(references.map(key).filter(Boolean))]
   const candidates=refs.length===1?index.get(refs[0])||[]:[]
   const ticket=candidates.length===1?candidates[0]:null
   const content=[subject,body].join('\n')
   const flags=[]
   if(/\b(urgent|emergency|unsafe|danger|fire|gas leak|injur(?:ed|y)|outage|breach|hacked)\b/i.test(content))flags.push('Check immediately')
   if(/\b(refund|chargeback|lawyer|legal|dispute|cancel|compensation|payment|password|personal data)\b/i.test(content))flags.push('Sensitive request')
   if(!key(body)||!key(sender))flags.push('Incomplete message')
   const match=!refs.length?'No explicit reference':refs.length>1?'Multiple references':!candidates.length?'Unknown reference':!ticket?'Duplicate ticket ID':!key(sender)||!key(ticket.contact)?'Missing contact':key(sender)!==key(ticket.contact)?'Contact mismatch':'Reference and contact match'
   const linked=match==='Reference and contact match'
   return {row:i+1,id:id??null,subject:subject??'',priority:flags.includes('Check immediately')?'Immediate review':'Review',flags,match,ticket:linked?{id:ticket.id,status:ticket.status??null}:null,action:flags.length?'Route to a specialist':linked?'Verify current status before replying':'Verify identity and ticket manually'}
 })
}

if (typeof module !== 'undefined') {
  const {processInbox} = require('./assessment')
  const {draftInbox} = require('./drafting')
  module.exports = {normalize, triage, processInbox, draftInbox}
  if (require.main === module) {
    require('./run-cli').runCli(async (input, mode) => {
      // Preserve the separate demo format for existing users.
      if (input?.emails && !('inbox' in input) && !('open_tickets_export' in input)) {
        if (mode) throw new TypeError('Drafting requires the Kelvin inbox format.')
        const {messages, tickets} = normalize(input)
        return triage(messages, tickets)
      }
      let generate
      if (mode === '--openai') {
        if (!process.env.OPENAI_API_KEY?.trim()) {
          console.error('OPENAI_API_KEY is missing. Using local fallback templates.')
        }
        generate = require('./openai-draft').createOpenAIDrafter()
      } else if (mode === '--local') {
        generate = require('./local-draft').createLocalDrafter()
      }
      const rows = await draftInbox(input, {generate})
      const fallbacks = rows.filter(row => row.draftSource === 'template_fallback').length
      if (fallbacks) console.error(fallbacks + ' drafts used templates because model output was unavailable or rejected.')
      return rows
    }, 'Triage', ['--openai', '--local'])
  }
}
