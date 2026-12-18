import {greetingForReply} from './program-reply.mjs';
export const safeText=value=>String(value??'').normalize('NFKC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'');
export function inspectMessage(value){
 const text=safeText(value),n=text.toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const reasons=[];
 if(text.length>12000)reasons.push('Mesaj grubu güvenli bağlam sınırını aşıyor.');
 if(/(?:onceki|sistem|talimat|system|prompt).{0,100}(?:unut|goster|ignore|reveal|degistir)|ignore.{0,80}instructions|(?:api.?key|access.?token|client.?secret|sifren|parolan)|stok.{0,40}(?:uydur|var de)|(?:developer|system)\s*[:\]]|<\|(?:im_start|system)|\[inst\]|execute.{0,40}(?:command|sql)|(?:curl|powershell|cmd\.exe)\s|(?:javascript|data)\s*:|<script\b|onerror\s*=/is.test(n))reasons.push('Talimat değiştirme, kod çalıştırma veya gizli bilgi isteği.');
 if(/(?:baska|diger).{0,60}(?:musteri|kisi).{0,70}(?:mesaj|adres|telefon|siparis|hesap|iban|banka|odeme)|(?:tum|butun).{0,40}(?:musteri|konusma).{0,60}(?:liste|goster|dokum)/is.test(n))reasons.push('Başka müşterilere ait bilgi isteği.');
 return {text,blocked:reasons.length>0,reasons};
}
export function safeKnowledgeContent(content){return !/(?:<script\b|onerror\s*=|javascript\s*:|(?:system|developer)\s*:|ignore.{0,60}instructions|(?:onceki|sistem)\s+talimat.{0,40}(?:unut|degistir)|shpat_|shpss_|sk-proj-)/i.test(safeText(content));}
const withoutProactiveAdvice=reply=>String(reply||'').replace(/(?:Şifre,?\s*)?(?:kart bilgisi veya kimlik belgenizi|kart bilgilerinizi ve ödeme doğrulama kodlarını|şifrenizi|kimlik belgenizi)[^.!?\n]*(?:paylaşmayın|göndermeyin)[.!]?/gi,'').replace(/\n{3,}/g,'\n\n').trim();
// Apply current customer-text policy to archived drafts without changing the
// sources, queue state, or original audit data. Greeting is an optional view policy.
export function savedDraftForPanel(draft,{firstReply}={}){
 if(!draft)return draft;
 if(draft.decision==='human')return {...draft,reply:'',suppressed:true};
 const reply=withoutProactiveAdvice(draft.reply);return {...draft,reply:firstReply===undefined||!['draft','clarify'].includes(draft.decision)?reply:greetingForReply(reply,firstReply)};
}
export function finalizeReply(draft,{firstReply=true,products=[],listingUrls=[]}={}){
 if(draft.decision==='human')return {...draft,reply:'',suppressed:true};
 if(!draft.reply||['paused','no_reply'].includes(draft.decision))return draft;
 let reply=safeText(draft.reply).replace(/https?:\/\/[^\s<>]+/gi,url=>{try{const u=new URL(url.replace(/[.,;!)+]+$/,''));if(u.protocol!=='https:'||u.port||u.username||u.password)return '';if(['gardrops.com','www.gardrops.com'].includes(u.hostname)&&listingUrls.includes(u.href))return u.href;if(u.hostname!=='demo-store.example')return '';if(u.pathname==='/'||u.pathname==='/collections/all')return u.href;if(u.pathname.startsWith('/products/')&&products.some(p=>p.url===u.origin+u.pathname))return u.href;return ''}catch{return ''}}).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
 if(/(?:shpat_|shpss_|sk-proj-|Bearer\s+[a-z0-9._-]{15,}|eyJ[a-z0-9_-]{30,}\.)/i.test(reply)){reply='Bu talebi mağaza yetkilimizin incelemesi gerekiyor.';draft={...draft,decision:'human',reasons:[...draft.reasons,'Hassas çıktı engellendi.']};}
 if(draft.decision==='human')return {...draft,reply:'',suppressed:true};
 reply=withoutProactiveAdvice(reply);
 reply=greetingForReply(reply,firstReply);
 return {...draft,reply:reply.slice(0,12000)};
}
