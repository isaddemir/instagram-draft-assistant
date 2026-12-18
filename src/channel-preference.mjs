import {normalize} from './catalog-search.mjs';
export function customerAskedTrendyol(text,history=[]){
 return [text,...history.filter(m=>m.role==='customer').slice(-6).map(m=>m.text)].some(s=>/\btrendyol\w*/.test(normalize(s)));
}
export function preferredChannelReply(content,{text='',history=[]}={}){
 if(customerAskedTrendyol(text,history))return String(content||'');
 const dm=/\bdm\b|instagram/.test(normalize(text));
 let reply=String(content||'');
 if(dm)reply=reply.replace(/Trendyol\s+(?:veya|ve|ya da)\s+DM/gi,'DM').replace(/DM\s+(?:veya|ve|ya da)\s+Trendyol/gi,'DM');
 // Omit external-channel facts, never relabel them as website facts.
 return reply.split(/(?<=[.!?])\s+(?!\d)|\n/).filter(s=>!/trendyol/i.test(s)).join('\n').trim();
}
