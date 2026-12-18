import {greetingForReply} from './program-reply.mjs';
import {normalize} from './catalog-search.mjs';
import {preferredChannelReply} from './channel-preference.mjs';
import {purchaseMethodQuestion} from './purchase-intent.mjs';
export const DEFAULT_STYLE=Object.freeze({enabled:true,emojiEnabled:true,emojiPool:['🌸','💕','💖'],emojiMaxPerDay:3,emojiGapReplies:2,emojiGapMinutes:10});
export function normalizeStyle(value={}){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Üslup ayarı geçersiz.');
 const allowed=Object.keys(DEFAULT_STYLE);if(Object.keys(value).some(k=>!allowed.includes(k)))throw Error('Bilinmeyen üslup ayarı.');
 const v={...DEFAULT_STYLE,...value};
 if(typeof v.enabled!=='boolean'||typeof v.emojiEnabled!=='boolean'||!Array.isArray(v.emojiPool)||!v.emojiPool.length||v.emojiPool.length>3||v.emojiPool.some(e=>!DEFAULT_STYLE.emojiPool.includes(e))||new Set(v.emojiPool).size!==v.emojiPool.length)throw Error('Emoji ayarı geçersiz.');
 for(const [key,min,max]of [['emojiMaxPerDay',1,3],['emojiGapReplies',2,20],['emojiGapMinutes',10,1440]])if(!Number.isInteger(v[key])||v[key]<min||v[key]>max)throw Error('Emoji sıklığı geçersiz.');
 return {...v,emojiPool:[...v.emojiPool]};
}
const emojiPattern=/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
const hasEmoji=s=>/\p{Extended_Pictographic}/u.test(s||'');
const closing=/^(?:başka (?:bir )?sorunuz (?:var mı|olursa)|başka sorularınız|keyifli alışverişler|iyi alışverişler|sorularınız varsa çekinmeden|yardımcı olabileceğimiz başka|başka nasıl yardımcı)/i;
const promise=/(?:kontrol ediyorum|kontrol ettim|size.{0,30}haber verece(?:ğiz|gim)|sizi.{0,30}haberdar edece(?:ğiz|gim)|ayırdık|ayırtıldı|rezerve ettik|yetkili(?:ye|mize).{0,20}ilettim|talebinizi.{0,30}ilettik)/i;
export function polishKnowledge(content,{text='',knownProduct=false}={}){
 let s=String(content||'');
 if(knownProduct)s=s.replace(/İstediğiniz ürünün tam adını, versiyonunu veya bağlantısını paylaşabilirsiniz\.?/gi,'').replace(/Belirli bir ürün için hangi versiyonu istediğinizi paylaşın; içeriği ayrıca teyit edelim\.?/gi,'');
 const n=normalize(text);
 if(/kargo/.test(n)&&/ucret|kac tl|ne kadar|ucretsiz/.test(n))s=s.replace(/Ödenecek toplam tutar sipariş onayından önce gösterilir\.?/gi,'');
 return s.trim();
}
export function applyReplyStyle(draft,{style=DEFAULT_STYLE,firstReply=true,text='',history=[],styleHistory=history,historyComplete=false,clock=Date.now()}={}){
 if(draft.decision==='human')return {...draft,reply:'',suppressed:true};
 if(!draft.reply||['paused','no_reply'].includes(draft.decision))return draft;
 const v=normalizeStyle(style),raw=String(draft.reply);let reply=preferredChannelReply(raw,{text,history});
 if(!reply)return {...draft,decision:'human',reply:'',suppressed:true,reasons:[...(draft.reasons||[]),'Müşteri istemediği satış kanalının bilgisi önerilmedi; uygun site cevabı için kaynak gerekiyor.']};
 // Operational promises are never allowed merely because they occur in a source.
 if(promise.test(reply))return {...draft,decision:'human',reply:'',suppressed:true,reasons:[...(draft.reasons||[]),'Gerçekte yapılmayan işlem veya bildirim vaadi engellendi.']};
 reply=reply.split(/(?<=[.!?])\s+(?!\d)|\n/).filter(s=>!closing.test(s.trim())).join('\n').replace(emojiPattern,'').replace(/[ \t]+$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
 reply=greetingForReply(reply,firstReply);
 if(!v.enabled||!v.emojiEnabled||!historyComplete)return {...draft,reply};
 const n=normalize(text),serious=/(?:karttan.{0,20}(?:cek|kes)|para.{0,20}cek|sikayet|hasar|kirik|kayip|magdur|dolandir|odeme.{0,25}(?:dustu|ulas|sorun|uyusmaz)|dekont|kargom|siparisim|iade|iptal|gecik|hala gelmedi|hesap bilgi|iban)/.test(n)&&!purchaseMethodQuestion(text)||draft.decision==='human';
 if(serious)return {...draft,reply};
 const sent=styleHistory.filter(m=>m.role==='assistant'&&m.source!=='draft'&&m.source!=='playground'&&Number.isFinite(Date.parse(m.at))&&Date.parse(m.at)<=clock).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const recent=sent.filter(m=>Date.parse(m.at)>clock-86400000),withEmoji=recent.filter(m=>hasEmoji(m.text)),last=sent.findLastIndex(m=>hasEmoji(m.text));
 if(withEmoji.length>=v.emojiMaxPerDay||last>=0&&(sent.length-last-1<v.emojiGapReplies||clock-Date.parse(sent[last].at)<v.emojiGapMinutes*60000))return {...draft,reply};
 // Stable choice: regenerating a draft never increments or randomizes the count.
 const previous=last>=0?[...sent[last].text.matchAll(emojiPattern)].map(m=>m[0]).at(-1):null;
 const order=['🌸','💕','🌸','💖'].filter(e=>v.emojiPool.includes(e));let chosen=order[sent.length%order.length];if(chosen===previous&&v.emojiPool.length>1)chosen=v.emojiPool.find(e=>e!==previous);
 // Append outside the sentence: an amount stays intact. Never append to a URL,
 // account/IBAN line, a bare number or a product heading.
 const lines=reply.split('\n'),index=lines.findLastIndex(l=>l.trim()&&!/https?:\/\/|\bTR\d{2}|iban|hesap (?:no|numara|bilgi)/i.test(l)&&/[\p{L}]/u.test(l)&&!l.trim().endsWith(':'));
 if(index>=0)lines[index]=lines[index].trimEnd()+' '+chosen;
 return {...draft,reply:lines.join('\n')};
}
