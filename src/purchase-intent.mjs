import {normalize} from './catalog-search.mjs';

// Limited repairs of service words; never autocorrect a product or an order ID.
export function purchaseText(text){return normalize(text).replace(/\bsiprais/g,'siparis').replace(/\bsipars(?=[i ]|$)/g,'siparis').replace(/\bneredn\b/g,'nereden').replace(/\bnasl\b/g,'nasil');}
export function purchaseMethodQuestion(text){
 const n=purchaseText(text);
 const method=/\b(?:nasil|nereden|nerden|nereye|hangi (?:site|kanal|uygulama)\w*|nerde|nerede)\b/.test(n);
 const order=/\bsiparis(?:i|imi|imizi|ler|leri)?\b/.test(n)&&/olustur|ver|yap|tamamla|nereden|nerden|hangi/.test(n);
 const buy=/(?:satin al|alisveris|alis veris)|(?:urun|album|sizden|sitenizden|bundan|bunu).{0,50}\b(?:alabil|alir|alacag|alicaz|aliyoruz|almak)/.test(n);
 const checkout=/\b(?:sepet\w*|odeme adim\w*|odeme sayfa\w*)\b/.test(n)&&/ekle|gec|ilerle|tamamla/.test(n);
 const personalRemainder=n.replace(/\bsiparis(?:imi|imizi)\s+(?:(?:nasil|nereden|nerden)\s+)?olustur\w*\b/g,'siparis olustur');
 const personal=/\bsiparis(?:im|imi|imin|lerim|imizi)\b|adresim|numaram|kargomu|paketim|hesabim/.test(personalRemainder);
 const restricted=/\b(?:takip|kargom|kargolarim|dekont|iban|bakiyem|borcum|kalan|iade|iptal|hasar|sikayet|avukat|yetkili\w*|temsilci\w*)\b|on ?siparis|on ?odeme|(?:siparis\w*|odeme|alisveris).{0,30}(?:verdim|vermistim|yaptim|olusturdum|gerceklestirdim|gelmedi|gecikti)|(?:param|kartim|karttan|ucret).{0,25}(?:cekil|kesil|dustu)|(?:bulamiyorum|kaybol|kaybett|gelmedi|gonderdiniz|yolladiniz|odendi|hata|sorun|olmuyor|acilmiyor|yapamiyorum|veremiyorum|olusturamiyorum|gecemiyorum|tamamlayamiyorum)/.test(n);
 return method&&(order||buy||checkout)&&!restricted&&!personal;
}
export function purchaseProductFacts(text){return /\b(?:stok|stokta|var mi|varmi|mevcut|fiyat|fiyati|kac tl|kac lira|ne kadar|ne zaman|gelecek|icerik|icinde|pob|orijinal|orjinal)\b/.test(purchaseText(text));}

export function checkoutNavigationQuestion(text){return purchaseMethodQuestion(text)&&/sepet|odeme (?:adim|sayfa)/.test(purchaseText(text))&&!/taksit|kapida|havale|kart|nakit|odeme (?:yontem|sekil)|nasil ode/.test(purchaseText(text));}
