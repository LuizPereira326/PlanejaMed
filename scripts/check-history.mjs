import assert from 'node:assert/strict'
import { HISTORY_KEY, restorePlannerHistory, removeConversation } from '../lib/mentor-history.ts'
assert.equal(localStorage.length,0)
const messages=[{role:'user',content:'Qual a aula?'},{role:'assistant',content:'História'}]
localStorage.setItem('planejamed.mentorChat',JSON.stringify({messages}))
localStorage.setItem('planejamed.mentorThreads',JSON.stringify({threads:[{title:'Aula',messages},null]}))
const history=restorePlannerHistory(localStorage)
assert.equal(history.conversations.length,2)
assert.equal(history.conversations[0].messages[1].parts[0].text,'História')
localStorage.setItem(HISTORY_KEY,JSON.stringify(removeConversation(history,history.activeId,'nova')))
assert.equal(restorePlannerHistory(localStorage).conversations.length,1)
assert.ok(localStorage.getItem('planejamed.mentorChat'))
localStorage.setItem(HISTORY_KEY,'{')
assert.throws(()=>restorePlannerHistory(localStorage))
console.log('Históricos importados uma vez e exclusão preservada')
