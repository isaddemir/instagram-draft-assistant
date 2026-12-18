import {normalize} from './catalog-search.mjs';
export function announcementQuestion(text){const n=normalize(text);return /hikaye|duyur/.test(n)&&/belirt|paylas|duyur|takip|haber/.test(n)&&!/bana|bize|beni|ozel|dm|mesaj at|yazacak|yazar mis|ne zaman|hangi gun|kac gun|siparisim|kargom|odeme yaptim/.test(n);}
export function preorderInformationFollowup(text,history=[]){
 const n=normalize(text),last=history.filter(m=>m.role==='assistant').at(-1);if(!last)return false;
 return /on odemeli|on odeme/.test(normalize(last.text))&&/detay|bilgi/.test(normalize(last.text))&&/bilgi|bilgilendir|detay/.test(n)&&!/iban|odeme yaptim|dekont|kargom|siparisim|iade|iptal|sikayet|ne zaman|gelecek|fiyat|ucret|kac tl/.test(n);
}
export function purchaseWithoutProduct(text,history=[],products=[]){
 const n=normalize(text);if(!/satin almak istiyorum|almak istiyorum|alabilir miyim/.test(n)||/siparisim|verdim|odeme yaptim/.test(n))return false;
 return /^((merhaba|merhabalar) )?(?:bunu |bundan |bu urunu )?(?:satin )?almak istiyorum$/.test(n)&&!history.some(m=>/https:\/\/(?:www\.)?demo-store.example\/products\//.test(m.text));
}
