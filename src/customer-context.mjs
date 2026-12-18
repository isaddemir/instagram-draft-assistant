import {normalize,expand,productTerms,artistGroups} from './catalog-search.mjs';
import {purchaseMethodQuestion,purchaseProductFacts} from './purchase-intent.mjs';
export function isClosingOnly(text){const words=normalize(text).split(' ').filter(Boolean);return words.length>0&&words.every(w=>/^(?:cok|iyi|gunler|aksamlar|dilerim|dilerimm|ederim|ederimm|icin|geri|donusunuz|tesekkur(?:ler)?|tesekurlerr|tamam(?:dir+r*)?|sag|ol|sagol|aldim)$/.test(w));}
export function stripAttachmentMarkers(text){return String(text||'').replace(/\[(?:Geçmiş ekli mesaj|Ekli mesaj|Ek içeren müşteri mesajı|Ek içeren yetkili mesajı)\]/gi,'').trim();}
export function customerAction(text,history=[]){
 const n=normalize(stripAttachmentMarkers(text)),previous=history.slice(-6).map(m=>normalize(m.text)).join(' ');
 if(/yeni cikan album|yeni (?:albumunu|albumunu)/.test(n))return {kind:'new_album',clarify:true,reply:'Hangi albümü kastediyorsunuz? Sanatçının yanında albümün tam adını ve istediğiniz versiyonu yazabilir misiniz? Getirtme uygunluğunu buna göre teyit edebiliriz.'};
 if(/ne zaman.*(?:elimize|elime|ulas)|(?:elimize|elime).*ulas/.test(n)&&/iban|on odeme|fatura|kalan odeme/.test(previous))return {kind:'order',reply:'Ön ödemeli siparişinizin tedarik ve teslimat durumunu mağaza yetkilimizin kontrol etmesi gerekiyor. Ürüne özel bilgi teyit edilmeden tarih veremiyoruz.'};
 if(/toplam fiyat|toplam.*on odeme/.test(n)&&/on odeme|pob|ayri/.test(n))return {kind:'quote',reply:'Ayrı POB satışı, istediğiniz versiyonların uygunluğu ve toplam ön ödeme için ürün bazında teyit gerekiyor. Hangi ürünleri birlikte almak istediğinizi belirttiniz; yetkilimiz bu liste için tek teklif hazırlamalı.'};
 if(/(?:odeme|para).{0,30}(?:yaptim|gerceklestirdim|ilettim|dustu|ulasti|gecti)|dekont|hesabiniza|tarafiniza dustu/.test(n))return {kind:'payment_check',reply:'Ödemenizin ulaşıp ulaşmadığını mağaza yetkilimizin kontrol etmesi gerekiyor. Dekont, tek başına ödeme alındı teyidi değildir; siparişiniz için yetkilimizin dönüşünü bekleyebilirsiniz.'};
 if(/(?:ilan|ilanı|ilani).{0,30}(?:ac|acabilir|olustur)|(?:acabilirsiniz|acarmisiniz|acabilir).{0,25}ilan/.test(n))return {kind:'listing',reply:'Ürününüz için satış ilanını mağaza yetkilimizin oluşturması gerekiyor. Talebiniz yetkili incelemesine ayrıldı; hazır olmayan bir ilan bağlantısını paylaşmayacağım.'};
 if(!purchaseMethodQuestion(text)&&/siparis(?:im|imi|imin|lerim)|kargom|takip numara|siparis (?:verdim|vermistim)|siparis vermistim|adresimi|kargolarim|kargolarimi/.test(n))return {kind:'order',reply:'Verdiğiniz siparişin kargo ve teslimat durumunu mağaza yetkilimizin kontrol etmesi gerekiyor. Genel teslimat süresi, siparişinizin güncel durumu veya kesin gönderim tarihi yerine geçmez.'};
 if(/kalan (?:odeme|kismi)|(?:on odeme|fiyatlar).*(?:dogru|idi|teyit)|(?:kaset|canta|paket|teklif).*(?:sonraki ay|bol|kalan)/.test(n))return {kind:'quote',reply:'Bu istek önceki ürün/ödeme teklifinizle ilgili. Versiyon, ön ödeme veya paket değişikliğini mağaza yetkilimizin mevcut teklifinize göre teyit etmesi gerekiyor; katalog fiyatını kişisel teklifiniz yerine kullanmayacağım.'};
 if(/\biban\b|banka hesap bilg|hesap numaran/.test(n))return {kind:'bank',reply:'Ödeme için kullanacağınız güncel mağaza hesap bilgisini yetkilimizin teyit ederek paylaşması gerekiyor. Doğrulanmış hesap kaydı olmadan bir IBAN iletemiyorum.'};
 if(/(?:icin yazmistim|bundan bahsed)/.test(n)&&/siparis|siparisiniz|odeme|kargo|sikinti/.test(previous))return {kind:'order_context',clarify:true,reply:'Bu ürün için yeni bir alışveriş / stok bilgisi mi, yoksa verdiğiniz siparişin durumunu mu soruyorsunuz? Sipariş durumunu yetkilimizin kontrol etmesi gerekiyor.'};
 if(/(?:hasta|unuttum|hatirlamiyorum|bakamadim|fiyatlari|fiyatlar).*(?:fiyat|liste|atabilir)|fiyatlari atabil/.test(n)&&/on odeme|iban|fatura|teklif/.test(previous))return {kind:'price_list',clarify:true,reply:'Önce konuştuğunuz ürünlerin fiyat listesini istiyorsunuz. Hangi albüm ve versiyonlar olduğunu yazabilir veya ürün bağlantılarını paylaşabilir misiniz? Böylece yanlış ürünün fiyatını iletmeyiz.'};
 return null;
}
export function groundInterpretation(data,text,history=[],hasAttachment=false){
 if(!data)return null;const context=expand([text,...(hasAttachment?[]:history.map(m=>m.text))].join(' ')),inContext=q=>{const ts=productTerms(q);return ts.length>0&&ts.filter(t=>context.includes(t)).length/ts.length>=.75;};
 const full=inContext(data.productQuery)?data.productQuery:'';
 let qs=(data.productQueries||[]).filter(inContext);
 const independent=qs.filter(q=>artistGroups.some(a=>new RegExp('\\b'+a+'\\b').test(expand(q)))&&productTerms(q).length>=2);
 if(independent.length>=2)qs=independent;else qs=full?[full]:qs.length===1?qs:[];
 // A model label cannot turn an explicitly new purchase into an existing order.
 const general=purchaseMethodQuestion(text),facts=purchaseProductFacts(text);
 const intents=general?[...new Set(['purchase',...data.intents.filter(i=>i!=='order'&&(facts||!['stock','price','arrival','contents'].includes(i)))])]:data.intents;
 return {...data,intents,needsHuman:general?false:data.needsHuman,productQuery:general&&!facts?'':full,productQueries:general&&!facts?[]:qs};
}
export function parseInterpretation(content){
 let d=typeof content==='object'&&content&&!Array.isArray(content)?content:null;
 if(!d){let s=String(content||'').replace(/<think>[\s\S]*?<\/think>/g,'').replace(/^```(?:json)?\s*|\s*```$/g,'').trim();d=JSON.parse(s);}
 const allowed=['stock','price','arrival','shipping','payment','purchase','return','order','contents','greeting','thanks','other'];
 if(!d||!Array.isArray(d.intents)||d.intents.length>6||d.intents.some(x=>!allowed.includes(x)))throw Error('schema');
 if(d.productQuery!==undefined&&(typeof d.productQuery!=='string'||d.productQuery.length>180))throw Error('schema');
 if(d.needsHuman!==undefined&&typeof d.needsHuman!=='boolean')throw Error('schema');
 if(d.productQueries!==undefined&&(!Array.isArray(d.productQueries)||d.productQueries.length>4||d.productQueries.some(q=>typeof q!=='string'||!q.trim()||q.length>180)))throw Error('schema');
 const q=d.productQuery||'';return {intents:[...new Set(d.intents)],productQuery:q,productQueries:d.productQueries||q.split(/\s*(?:,|;)\s*/).filter(Boolean).slice(0,4),needsHuman:d.needsHuman===true};
}
