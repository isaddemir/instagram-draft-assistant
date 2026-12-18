import {safeText,inspectMessage} from './message-safety.mjs';
export const QUIET_MS=120000;
export const localDay=clock=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(clock));
const stamp=clock=>new Date(clock).toISOString();
export function pendingMessages(c){const messages=c.messages||[];const index=c.queue?.processedThrough?messages.findIndex(m=>m.id===c.queue.processedThrough):-1;return messages.slice(index+1).filter(m=>m.role==='customer');}
export function createMessageQueue(s,{clock=Date.now}={}){
 const hold=(c,reason,minutes=15)=>({...c,status:'human',draft:null,queue:{...(c.queue||{}),state:'held',reason,blockedUntil:stamp(clock()+minutes*60000)},updatedAt:stamp(clock())});
 function gate(c){const time=clock(),recent=c.messages.filter(m=>m.role==='customer'&&Date.parse(m.at)>time-300000),pending=pendingMessages(c);const same=new Map();for(const m of recent){const k=safeText(m.text).toLocaleLowerCase('tr').replace(/\s+/g,' ').trim();same.set(k,(same.get(k)||0)+1);}
 if(recent.length>20)return 'Beş dakikada 20 mesaj sınırı aşıldı.';
 if([...same.values()].some(v=>v>=5))return 'Aynı soru kısa sürede beş kez tekrarlandı.';
 if(pending.map(m=>m.text).join('\n').length>12000)return 'Parçalı mesajlar güvenli bağlam sınırını aşıyor; sorular insan incelemesine ayrıldı.';
 if(pending.length&&time-Date.parse(pending[0].at)>600000&&Date.parse(pending.at(-1).at)-Date.parse(pending[0].at)>600000)return 'Sürekli mesaj akışı on dakikayı aştı.';
 const runs=s.list('runs').filter(r=>r.conversationId===c.id);if(runs.filter(r=>Date.parse(r.at)>time-600000).length>=5)return 'On dakikada beş taslak sınırına ulaşıldı.';
 if(runs.filter(r=>localDay(Date.parse(r.at))===localDay(time)).length>=20)return 'Bu konuşmanın günlük 20 taslak sınırına ulaşıldı.';
 return null;}
 function scheduled(c){const pending=pendingMessages(c);return {...c,queue:{...(c.queue||{}),state:'waiting',version:(c.queue?.version||0)+1,dueAt:stamp(clock()+QUIET_MS),processedThrough:c.queue?.processedThrough||null,reason:null,blockedUntil:null,pendingCount:pending.length},status:c.assigned?'human':'waiting',draft:null,updatedAt:stamp(clock())};}
 return {gate,pending:pendingMessages,
 schedule(c){let next=scheduled(c);const reason=gate(next);if(reason)next=hold(next,reason);return s.put('conversations',next)},
 append(c,{id,text}){if(c.messages.some(m=>m.id===id))return c;if(c.messages.length>=1000)throw Error('Konuşma kayıt sınırına ulaşıldı; yeni mesaj insan tarafından ele alınmalı.');const next={...c,messages:[...c.messages,{id,text:safeText(text),role:'customer',at:stamp(clock())}]};if(c.queue?.state==='held'){next.queue={...c.queue,pendingCount:pendingMessages(next).length};next.updatedAt=stamp(clock());return s.put('conversations',next)}return this.schedule(next)},
 recordOutgoing(c,{id,text}){if(c.messages.some(m=>m.id===id))return c;const next={...c,assigned:true,status:'human',draft:null,messages:[...c.messages,{id,text:safeText(text),role:'assistant',at:stamp(clock()),source:'verified-outgoing'}],queue:{...(c.queue||{}),version:(c.queue?.version||0)+1,state:'held',processedThrough:id,pendingCount:0,reason:'Yetkili Instagram’dan cevap verdi; otomatik işlem durduruldu.'},updatedAt:stamp(clock())};return s.put('conversations',next)},
 due(){return s.list('conversations').filter(c=>c.queue?.state==='waiting'&&!c.assigned&&c.status!=='resolved'&&Date.parse(c.queue.dueAt)<=clock()).sort((a,b)=>a.queue.dueAt.localeCompare(b.queue.dueAt))},
 claim(c,{manual=false}={}){let result=null;s.transaction(()=>{const latest=s.get('conversations',c.id);if(latest?.queue?.state!=='waiting'||latest.assigned||latest.status==='resolved'||!manual&&Date.parse(latest.queue.dueAt)>clock())return;const reason=gate(latest);if(reason){s.put('conversations',hold(latest,reason));return;}result=s.put('conversations',{...latest,queue:{...latest.queue,state:'processing',startedAt:stamp(clock()),activeVersion:latest.queue.version}})});return result},
 ready(c){return !c.queue||c.queue.state==='done'||(c.queue.state==='waiting'&&Date.parse(c.queue.dueAt)<=clock())},
 complete(id,version,draft){const c=s.get('conversations',id);if(!c||c.queue?.version!==version||c.queue?.state!=='processing')return null;const batch=pendingMessages(c);if(draft.decision==='paused'){return s.put('conversations',{...c,queue:{...c.queue,state:'waiting',dueAt:stamp(clock()+QUIET_MS)},draft:null});}return s.put('conversations',{...c,draft,status:draft.decision==='human'||draft.requiresReview?'human':'draft',queue:{...c.queue,state:'done',processedThrough:batch.at(-1)?.id||c.queue.processedThrough,lastBatchIds:batch.map(m=>m.id),pendingCount:0},updatedAt:stamp(clock())})},
 fail(id,version,reason){const c=s.get('conversations',id);if(c?.queue?.version!==version||c.queue?.state!=='processing')return;s.put('conversations',hold(c,reason));},
 release(c){if(c.assigned)throw Error('Önce konuşmayı asistana bırakın.');if(c.queue?.blockedUntil&&Date.parse(c.queue.blockedUntil)>clock())throw Error('Geçici bekletme süresi henüz dolmadı. Konuşmayı elle yanıtlayabilirsiniz.');const reason=gate(c);if(reason)throw Error(reason);return this.schedule(c)},
 recover(){for(const c of s.list('conversations'))if(c.queue?.state==='processing')s.put('conversations',{...c,draft:null,queue:{...c.queue,state:'waiting',dueAt:stamp(clock()+QUIET_MS)},updatedAt:stamp(clock())});},
 inspect(c){return inspectMessage(pendingMessages(c).map(m=>m.text).join('\n'))}
 };
}
