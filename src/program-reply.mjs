// Human Instagram history, saved drafts and retries never count as a program send.
// Sending is locked in this release. A future sender must persist verified delivery.
export function firstProgramReply(messages=[],{simulated=false}={}){
 return !messages.some(m=>m.role==='assistant'&&(simulated&&!['draft','playground-draft'].includes(m.source)||m.source==='program-sent'&&m.deliveryStatus==='sent'&&m.id&&Number.isFinite(Date.parse(m.at))));
}
export function greetingForReply(reply,first=true){
 const clean=String(reply||'').trim().replace(/^(?:(?:merhaba(?:lar)?(?: tekrardan)?|selam(?:lar)?)[!,.:\s]*)+/i,'').trim();
 return clean?(first?'Merhaba, ':'')+clean:first&&/^merhaba(?:lar)?[!,.:\s]*$/i.test(String(reply||'').trim())?'Merhaba,':'';
}
