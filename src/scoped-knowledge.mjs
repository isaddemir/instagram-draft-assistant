import {normalize} from './catalog-search.mjs';
import {topicsForQuestion} from './knowledge-routing.mjs';
import {preorderInformationFollowup} from './informational-context.mjs';
export function genericOriginQuestion(text){
 const n=normalize(text);
 return topicsForQuestion(text).includes('origin')&&!/siparisim|kargom|siparis verdim|siparis vermistim|dekont|iban|sikayet|avukat|iptal|fiyat|kac tl|stok|mevcut|\bvar mi\b/.test(n);
}
export function preorderPaymentQuestion(text,history=[]){
 const n=normalize(text),context=normalize(history.slice(-6).map(m=>m.text).join(' '));
 const preorder=/on ?odeme|on ?siparis/.test(n)||/on ?odeme|on ?siparis/.test(context);
 const payment=/odem|havale|iban|taksit|kapora|bakiye|kalan (?:tutar|kisim)|ek masraf|(?:vergi|gumruk|masraf).*(?:dahil|ek|fiyat)|fiyat.*(?:dahil|vergi|masraf)/.test(n);
 // A payment confirmation, account-number request or individual quote must stay with the owner.
 const personal=/dekont|hesabiniza|(?:odeme|para).*(?:yaptim|attim|gonderdim|dustu|ulasti|gecti)|iban.*(?:atar|atabil|ilet|paylas|gonder|verir)|hesap (?:bilgi|numara)|on odeme.*(?:kac|ne kadar|dogru)|(?:toplam|fiyati|fiyat).*on odeme|on odeme.*(?:toplam|fiyati)|(?:iptal|iade|hasar|kayip|sikayet|magdur|dolandir|avukat|insanla|temsilci)|\bayir|ilan.*ac/.test(n);
 const flow=/nasil|ne (?:sekilde|oluyor)|hangi (?:yontem|sekil)|(?:iban|havale).*(?:mi|mu|oluyo|oluyor)|(?:geri kalan|kalan (?:tutar|kisim|odeme))|ne zaman.*ode|ode.*ne zaman|odeme.*(?:bilgi|detay|var mi|zorunlu)/.test(n);
 const cost=/vergi|gumruk|ek masraf|kargo.*dahil|dahil.*kargo/.test(n);
 return preorder&&payment&&!personal&&(flow||cost);
}
export function scopedKnowledge(knowledge,text,history=[]){
 const payment=preorderPaymentQuestion(text,history)||preorderInformationFollowup(text,history);
 return knowledge.filter(k=>k.topic!=='preorder_payment'||payment);
}
