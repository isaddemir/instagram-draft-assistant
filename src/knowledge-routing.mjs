import {normalize} from './catalog-search.mjs';
import {purchaseMethodQuestion,checkoutNavigationQuestion} from './purchase-intent.mjs';
export const KNOWLEDGE_TOPICS=['shipping_fee','shipping_time','shipping_area','shipping_carrier','preorder','preorder_payment','payment','order_general','support','returns_general','catalog','discount','contents','originality','origin','bank_details','channel_pricing','announcements','arrival','listing'];
export function topicsForQuestion(text){const n=normalize(text),out=[];
 if(purchaseMethodQuestion(text))out.push('order_general');
 const shipping=/kargo|kargu|teslim|gonderim|gonderiyor|ulas|hazirla/.test(n);
 if(shipping&&/(?:kargo|kargu).{0,30}(?:ucret|fiyat|kac (?:tl|lira)|bedel|ucretsiz|ne kadar|ne kdr)|(?:ucretsiz|3000|3 000|esik).{0,30}kargo/.test(n))out.push('shipping_fee');
 if(shipping&&/kac gun|kac gunde|ne zaman|sure|hazirlan|hazirlama|kargoya|gelir|gelicek|gelir|ulas|hizli/.test(n))out.push('shipping_time');
 const origin=/(?:yurt disindan|yurtdisindan|nereden|nerden|hangi ulkeden).{0,40}(?:gel|temin|ithal|getir|aliy)|(?:mense|ithal|distributor)/.test(n);
 if(origin)out.push('origin');
 if(!origin&&/hangi (?:il|sehir|ulke)ye|turkiye|yurt disina|yurtdisina|(?:ankara|istanbul|izmir|erzurum|almanya).*(?:gonder|kargo)|her yere/.test(n))out.push('shipping_area');
 if(shipping&&/firma|sirket|hangi kargo|ptt|yurtici|aras|mng/.test(n)||/\b(ptt|aras|mng)\b/.test(n))out.push('shipping_carrier');
 if(shipping&&out.length===0)out.push('shipping_time');
 if(/on siparis.*(?:nasil|aliyor|yap|ver|oluyor)|(?:urun|album).*(?:talep|getirt|getiriyor musunuz)|istedigim urun|getirte|getirebilir|getirebilme|getirmeyi|ozel talep/.test(n))out.push('preorder');
 if(!checkoutNavigationQuestion(text)&&/odeme|taksit|kapida|havale|banka kart|kredi kart/.test(n))out.push('payment');
 if(/\biban\b|banka hesap bilg|hesap numaran/.test(n)){out.push('bank_details');if(!out.includes('payment'))out.push('payment');}
 if(/(?:destek|calisma|acilis).*(?:saat|zaman)|saat.*(?:destek|acik|kadar)|telefon(?:unuz| numara)|iletisim|mail adres|e posta|size (?:nasil|nereden) ulas/.test(n))out.push('support');
 if(/iade (?:kosul|politika)|cayma hakk/.test(n))out.push('returns_general');
 if(/indirim|kampanya|kupon/.test(n))out.push('discount');
 if(/(?:trendyol|gardrops|platform|kanal).*(?:fiyat|ucuz|komisyon)|fiyat.*(?:fark|trendyol)|siteniz.*ucuz/.test(n))out.push('channel_pricing');
 if(/orijinal|orjinal|orjinallik|sahte|lisansli/.test(n))out.push('originality');
 else if(/pob.*(?:dahil|icinde|ayri|sat)|(?:ayri|icinde).*(?:pob|photocard|fotokart)|paket icer|icerig|random ne|rastgele ne|uye sec|random.*uye/.test(n))out.push('contents');
 if(/site(?:niz)?(?:nin)? (?:link|adres)|web ?site|neler sati|hangi urun|urun cesit|tum urun|kategoriler|urunleri.*(?:nereden|nasil).*(?:incele|gor|bak)/.test(n))out.push('catalog');
 return [...new Set(out)];}
export function routedKnowledge(knowledge,topics){return topics.flatMap(topic=>knowledge.filter(k=>k.topic===topic));}
