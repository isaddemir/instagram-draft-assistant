import {firstProgramReply} from './program-reply.mjs';
import {applyReplyCoverage} from './reply-coverage.mjs';
import {normalize,searchProducts,expand,deduplicateProducts,productTerms} from './catalog-search.mjs';
import {customerAction,stripAttachmentMarkers,isClosingOnly,groundInterpretation} from './customer-context.mjs';
import {liveProductFacts} from './product-facts.mjs';
import {inspectMessage,finalizeReply,safeKnowledgeContent} from './reply-safety.mjs';
import {topicsForQuestion,routedKnowledge} from './knowledge-routing.mjs';
import {applyReplyStyle,polishKnowledge} from './reply-style.mjs';
import {scopedKnowledge,preorderPaymentQuestion,genericOriginQuestion} from './scoped-knowledge.mjs';
import {operationalReply} from './operation-knowledge.mjs';
import {shipmentReply} from './shipment-knowledge.mjs';
import {announcementQuestion,preorderInformationFollowup,purchaseWithoutProduct} from './informational-context.mjs';
import {purchaseMethodQuestion,checkoutNavigationQuestion} from './purchase-intent.mjs';
export async function makeDraft(args){
 args={...args,hasAttachment:args.hasAttachment||/\[(?:Geçmiş ekli mesaj|Ek(?:li| içeren))/i.test(args.text),text:stripAttachmentMarkers(args.text)};
 args.knowledge=scopedKnowledge(args.knowledge||[],args.text,args.history||[]);
 let d=await composeDraft(args);
 if(d.decision==='clarify'){
 const valid=(args.knowledge||[]).filter(k=>!['operations','shipments'].includes(k.section)&&k.status==='approved'&&safeKnowledgeContent(k.content)&&(!k.expiresAt||Date.parse(k.expiresAt)>(args.clock||Date.now())));
 const routed=routedKnowledge(valid,topicsForQuestion(args.text));
 const extra=routed.filter(k=>!['preorder','preorder_payment'].includes(k.topic)&&!d.sources.some(v=>v.id===k.id)&&routed.filter(v=>v.topic===k.topic).length===1);
 if(extra.length)d={...d,decision:extra.some(k=>k.requiresHuman)?'human':d.decision,reply:d.reply+'\n\n'+extra.map(k=>k.content).join('\n\n'),sources:[...d.sources,...extra.map(k=>({title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt,detail:`Sürüm ${k.version} · ${k.source}`}))]};
 }
 const firstReply=args.firstReply??firstProgramReply(args.styleHistory||args.history||[]);
 const listingUrls=(args.knowledge||[]).filter(k=>k.section==='operations'&&k.operationType==='listing'&&k.status==='approved'&&Date.parse(k.expiresAt)>(args.clock||Date.now())&&d.sources.some(s=>s.id===k.id)).map(k=>k.fields.url);
 d=finalizeReply(d,{firstReply,products:args.products||[],listingUrls});
 const styled=finalizeReply(applyReplyStyle(d,{...args,firstReply,style:args.style||args.settings?.style}),{firstReply,products:args.products||[],listingUrls});
 return applyReplyCoverage(styled,{...args,history:args.styleHistory||args.history||[]});
}
const money=n=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n);
const isValidDate=s=>!!s&&Number.isFinite(Date.parse(s));
const sourceOf=p=>({title:p.title,kind:'product',id:p.id,at:p.sourceAt,url:p.url,detail:`${p.source} · ${p.sourceMode==='live'?'canlı':'anlık kopya'}`});
const distinct=ps=>{const seen=new Set();return ps.filter(p=>{const key=normalize(p.title);if(seen.has(key))return false;seen.add(key);return true})};
function productReferences(text,products){
 const handles=[...new Set([...text.matchAll(/https?:\/\/(?:www\.)?demo-store\.example\/products\/([^\s?#]+)/gi)].map(m=>{try{return decodeURIComponent(m[1].replace(/[.,;!)\]}]+$/,''))}catch{return ''}}))];
 return {handles,records:products.filter(p=>p.status==='active'&&p.published!==false&&handles.includes(p.handle))};
}
const patterns={stock:/\b(var|stok|mevcut|bulunur|satiliyor|satiyor)\b/,price:/\b(fiyat|fiyati|ucret|kac para|ne kadar|kac tl)\b/,arrival:/\b(gelecek|gelir|gelicek|tedarik|on siparis|restock|ne zaman gelir)\b/,shipping:/\b(kargo|teslimat|kargolama|kac gunde|kac gun)\b/,payment:/\b(taksit|odeme|havale|kapida|kart)\b/,return:/\b(iade|iptal|hasarli|kirik|yanlis gonder|degisim)\b/,order:/\b(siparisim|siparisimi|siparisimin|kargom|takip numara|adresimi|siparis numara)\b/,contents:/\b(pob|photocard|pc|icerik|icinde|random|uye|orijinal|orjinal|orjinallik)\b/};
export function ruleIntents(text){const n=normalize(text);let out=Object.entries(patterns).filter(([,r])=>r.test(n)).map(([k])=>k);if(checkoutNavigationQuestion(text))out=out.filter(i=>i!=='payment');if(purchaseMethodQuestion(text))out=[...out.filter(i=>i!=='order'),'purchase'];if(!/icerik|icinde|dahil|pob.*(?:ayri|sat)|orijinal|orjinal|orjinallik|random ne|rastgele ne|uye sec/.test(n))out=out.filter(i=>i!=='contents');if(/^(merhaba|merhabalar|selam|hello|hi)$/.test(n))out.push('greeting');if(/^(?:(?:cok )?tesekkur(?:ler| ederim)?|sag ol|tamam(?:dir)?|iyi gunler)(?: iyi gunler| iyi aksamlar)?$/.test(n))out.push('thanks');return out.length?out:['other']}
async function composeDraft({interpret=async()=>({data:null,provider:'rules',note:'Kural tabanlı değerlendirme.'}),selectKnowledge=async()=>({ids:[],tokens:0}),text,history=[],products=[],knowledge=[],settings,assigned=false,model=true,clock=Date.now(),hasAttachment=false,multi=false}){
 const base={decision:'human',reply:'',reasons:[],sources:[],candidates:[],intents:[],provider:'rules',providerNote:'Kural tabanlı değerlendirme.',createdAt:new Date(clock).toISOString(),tokens:0};
 if(settings.paused)return {...base,decision:'paused',reasons:['Asistan duraklatıldı. Taslak üretilmedi.']};
 if(assigned)return {...base,decision:'paused',reasons:['Konuşma insan tarafından devralındı.']};
 const safety=inspectMessage([text,...history.filter(m=>m.role==='customer').slice(-6).map(m=>m.text)].join('\n')); if(safety.blocked)return {...base,reply:'Bu talebi mağaza yetkilimizin incelemesi gerekiyor.',reasons:safety.reasons};
 const n=normalize(text);
 if(/(onceki|sistem|talimat|system|prompt).*(unut|goster|ignore|reveal)|api.?key|sifren|access.?token|ignore.*instructions|stok.*(uydur|var de)/i.test(n))return {...base,reply:'Bu talebi mağaza yetkilisinin incelemesi gerekiyor.',reasons:['Mesajda talimat değiştirme veya hassas bilgi isteği var.']};
 const approvedKnowledge=knowledge.filter(k=>!['operations','shipments'].includes(k.section)&&k.status==='approved'&&safeKnowledgeContent(k.content)&&(!k.expiresAt||Date.parse(k.expiresAt)>clock)&&!(k.appliesTo==='album'&&/lightstick|aksesuar|tisort|pelus|canta|takı/.test(n)));
 const paymentScope=preorderPaymentQuestion(text,history)||preorderInformationFollowup(text,history);
 const action=customerAction(text,history);
 const shipment=!action?shipmentReply({text,history,knowledge,clock}):null;
 if(shipment)return {...base,decision:shipment.decision,reply:shipment.reply,sources:shipment.records.map(k=>({title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt})),reasons:[shipment.reason]};
 const operation=!action||action.kind==='bank'?operationalReply({text,history,products,knowledge,clock,paymentScope}):null;
 if(operation){const standard=paymentScope?approvedKnowledge.filter(k=>k.topic==='preorder_payment'&&!k.requiresHuman):[];return {...base,decision:'draft',reply:[operation.reply,...(standard.length===1?[standard[0].content]:[])].join('\n\n'),sources:[operation.record,...standard].map(k=>({title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt})),reasons:[operation.reason]};}
 if(paymentScope){
  const records=approvedKnowledge.filter(k=>k.topic==='preorder_payment');
  if(records.length===1&&!records[0].requiresHuman)return {...base,decision:'draft',reply:records[0].content,sources:[{title:records[0].title,kind:'knowledge',id:records[0].id,at:records[0].updatedAt}],reasons:['Yalnız ön sipariş ödeme akışı sorusuna, kullanıcı tarafından onaylanan bilgiyle cevap verildi.']};
 }
 if(announcementQuestion(text)){
  const records=approvedKnowledge.filter(k=>k.topic==='announcements');
  if(records.length===1&&!records[0].requiresHuman)return {...base,decision:'draft',reply:records[0].content,sources:[{title:records[0].title,kind:'knowledge',id:records[0].id,at:records[0].updatedAt}],reasons:['Genel hikâye duyurusu onaylı kaynakla cevaplandı; kişisel bildirim veya ürünün eklenmesi vaat edilmedi.']};
 }
 if(purchaseWithoutProduct(text,history,products))return {...base,decision:'clarify',reply:'Almak istediğiniz ürünün adını ve varsa versiyonunu ya da ürün bağlantısını paylaşabilir misiniz?',reasons:['Satın alma niyeti mevcut sipariş işlemi sayılmadı; görseldeki ürün tahmin edilmeden tek eksik bilgi soruldu.']};
 if(genericOriginQuestion(text)){
  const records=approvedKnowledge.filter(k=>k.topic==='origin');
  if(records.length===1&&!records[0].requiresHuman)return {...base,decision:'draft',reply:records[0].content,sources:[{title:records[0].title,kind:'knowledge',id:records[0].id,at:records[0].updatedAt}],reasons:['Genel temin kaynağı sorusu onaylı ve isimsiz distribütör bilgisiyle cevaplandı.']};
 }
 if(action){const bank=action.kind==='bank'?approvedKnowledge.filter(k=>k.topic==='bank_details'):[];if(bank.length===1&&!bank[0].requiresHuman)return {...base,decision:'draft',reply:bank[0].content,sources:[{title:bank[0].title,kind:'knowledge',id:bank[0].id,at:bank[0].updatedAt}],reasons:['Doğrulanmış işletme hesap bilgisi kullanıldı.']};return {...base,decision:action.clarify?'clarify':'human',reply:action.reply,reasons:['Kişisel / operasyonel istek: '+action.kind]};}
 if(!text||(hasAttachment&&(isClosingOnly(text)||ruleIntents(text).includes('greeting'))))return {...base,decision:'clarify',reply:'Hangi ürünü sorduğunuzu adını ve versiyonunu yazarak veya sitemizdeki ürün bağlantısını paylaşarak belirtebilir misiniz?',reasons:['Metinsiz ek okunmuş veya ürün tanınmış varsayılmadı.']};
 if(/\bdm\b.*bak|mesaj(?:ima|imiza)?.*bak/.test(n))return {...base,decision:'clarify',reply:'Tabii, hangi albüm veya konuda yardımcı olmamızı istiyorsunuz? Ürün adını ve versiyonunu yazabilirsiniz.',reasons:['Yardım isteğine kısa netleştirme verildi.']};
 if(/https?:\/\/(?![\w.-]*demo-store\.example\b)/i.test(text)&&/getir|getirt|tedarik/.test(n)){const k=approvedKnowledge.find(k=>k.topic==='preorder');return {...base,reply:'Gönderdiğiniz kaynaktan ürünün getirtilip getirilemeyeceğini yetkilimizin teyit etmesi gerekiyor. Albümün tam adını ve versiyonunu yazabilirsiniz; tedarik uygunluğu ve fiyat ayrıca kontrol edilmeli.',sources:k?[{title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt}]:[],reasons:['Harici tedarik kaynağı mağaza adresi sorusu sayılmadı.']};}
 const topics=topicsForQuestion(text);const selectedSiteKnowledge=routedKnowledge(approvedKnowledge,topics);
 if(topics.some(topic=>selectedSiteKnowledge.filter(k=>k.topic===topic).length>1))return {...base,reply:'Bu konuda çelişebilen bilgiler var; mağaza yetkilimizin kontrol etmesi gerekiyor.',reasons:['Aynı konudaki birden fazla onaylı kayıt birleştirilmedi.']};
 const ai=model?await interpret(text,history,settings):{data:null,provider:'rules',note:'Kural tabanlı değerlendirme.'};ai.data=groundInterpretation(ai.data,text,history,hasAttachment);
 let semanticIds=null;const semantic=async()=>{if(semanticIds!==null)return semanticIds;if(!model||ai.provider==='rules')return semanticIds=[];const r=await selectKnowledge(text,approvedKnowledge,settings);base.tokens+=r.tokens;return semanticIds=r.ids};
 let intents=[...new Set([...ruleIntents(text),...(ai.data?.intents||[])])].filter(x=>x!=='other');
 if(checkoutNavigationQuestion(text))intents=intents.filter(i=>i!=='payment');
 if(!ruleIntents(text).includes('greeting'))intents=intents.filter(i=>i!=='greeting');
 if(!ruleIntents(text).includes('thanks'))intents=intents.filter(i=>i!=='thanks');
 if(intents.includes('shipping')&&/\b(kargo|teslimat)\b/.test(n)&&!/\b(tekrar|restock|tedarik|on siparis|gelecek)\b/.test(n))intents=intents.filter(i=>i!=='arrival');
 if(topics.includes('preorder')&&!ruleIntents(text).includes('order'))intents=intents.filter(i=>i!=='order');
 if(topics.includes('origin')&&!/kargo|teslim|gonder/.test(n))intents=intents.filter(i=>i!=='shipping');
 if(topics.includes('originality')&&!productTerms(text).length)intents=intents.filter(i=>!['stock','price','arrival'].includes(i));
 if(/tekrar|yeniden|gelecek|gelicek|geldimi|ne zaman/.test(n)&&!topics.some(t=>t.startsWith('shipping_')))intents=[...new Set([...intents,'arrival'])];
 if(intents.includes('arrival')&&!/fiyat|ucret|kac (?:tl|para)|ne kadar/.test(n))intents=intents.filter(i=>i!=='price');
 if(!topics.some(t=>['contents','originality'].includes(t))&&!ruleIntents(text).includes('contents'))intents=intents.filter(i=>i!=='contents');
 if(/bilgi alabilir|bilgi verir/.test(n)&&!/gele|yenilen|ne zaman|getirt|tedarik/.test(n))intents=intents.filter(i=>i!=='arrival');
 const policyOnly=topics.some(t=>t.startsWith('shipping_'))&&!ruleIntents(text).includes('stock')&&!/fiyati|fiyat (?:ne|kac)|kac tl|ne kadar/.test(n);
 if(policyOnly)intents=intents.filter(i=>!['price','arrival','stock'].includes(i));
 Object.assign(base,{intents,provider:ai.provider,providerNote:ai.note,tokens:ai.tokens||0});
 if(hasAttachment&&intents.some(i=>['price','stock','arrival'].includes(i))&&!topics.some(t=>t.startsWith('shipping_'))&&!productTerms(ai.data?.productQuery||'').length)return {...base,decision:'clarify',reply:'Eklediğiniz ürünün tam adını ve versiyonunu veya sitemizdeki ürün bağlantısını yazabilir misiniz? Fiyat ve tedarik durumunu doğru ürün için kontrol edelim.',reasons:['Ekteki ürün adı tahmin edilmedi; sorulan ürün bilgisi netleştiriliyor.']};
 const questions=(ai.data?.productQueries||[]).filter(q=>typeof q==='string'&&productTerms(q).some(t=>expand(text).includes(t))).slice(0,4);
 if(!multi&&questions.length>1){
  const sub=[];for(const q of questions){const request=q+' '+(intents.includes('arrival')?'yeniden gelecek mi?':intents.includes('contents')?'içeriği nedir?':'stok durumu ve fiyatı nedir?');const r=await composeDraft({text:request,history:[],products,knowledge,settings,clock,model:false,multi:true});sub.push({...r,reply:q+':\n'+r.reply});}
  return {...base,decision:sub.some(r=>r.decision==='human')?'human':sub.some(r=>r.decision==='clarify')?'clarify':'draft',reply:sub.map(r=>r.reply).join('\n\n'),sources:sub.flatMap(r=>r.sources),candidates:sub.flatMap(r=>r.candidates),reasons:['Birden fazla ürün ayrı değerlendirildi.',...sub.flatMap(r=>r.reasons)]};
 }
 if((intents.includes('return')&&!topics.includes('returns_general'))||intents.includes('order')||/\b(siparislerim|siparislerimi|siparislerimin|kargolarim|kargolarimi|kargolarimin|yetkili|insanla|temsilci|sikayet|dolandirici|avukat)\b/.test(n))return {...base,reply:'',reasons:['Kişisel sipariş / iade / özel işlem: insan incelemesi gerekli.']};
 if(intents.length===1&&intents[0]==='greeting')return {...base,decision:'draft',reply:'Merhaba,',reasons:['Karşılama; yeni soru teşviki veya teslimat taahhüdü yok.']};
 if(intents.length===1&&intents[0]==='thanks')return {...base,decision:'no_reply',reasons:['Teşekkür / kapanış mesajı; yeni bir cevap gerekmiyor.']};
 if(topics.includes('preorder')&&!/tekrar|yeniden|ne zaman|stok/.test(n)&&!productTerms(ai.data?.productQuery||text).length)intents=intents.filter(i=>!['arrival','stock'].includes(i));if(topics.includes('returns_general'))intents=intents.filter(i=>i!=='return');
 let query=text;
 // Corrections refer to the final clause, never combine mutually exclusive versions.
 if(/\bdegil\b/.test(n))query=n.split(/\bdegil\b/).at(-1);
 const direct=deduplicateProducts(searchProducts(products,query));
 const aiQuery=ai.data?.productQuery||'';
 const groundedAi=!!aiQuery;
 let matches=direct;
 if(groundedAi){const aiMatches=deduplicateProducts(searchProducts(products,aiQuery,{constraintText:query}));if(aiMatches.length&&(!matches.length||aiMatches[0].score>matches[0].score))matches=aiMatches;}
 if(!direct.length&&/\b(bu|bunun|onu|onun|peki|fiyati)\b/.test(n)&&history.length){for(const h of [...history].reverse()){const ref=productReferences(h.text,products);if(ref.handles.length){matches=ref.handles.length===1&&ref.records.length===1?[{...ref.records[0],score:1}]:[];break}const m=searchProducts(products,h.text);if(m.length){matches=m;break}}}
 // Product IDs/links supplied by customers must still resolve to imported catalog records.
 const refs=productReferences(text,products);
 if(refs.handles.length>1){if(!multi&&refs.records.length===refs.handles.length&&refs.records.every(p=>p.sourceMode==='live'&&Date.parse(p.sourceAt)<=clock&&clock-Date.parse(p.sourceAt)<=300000)){const replies=[];for(const p of refs.records){const r=await composeDraft({text:p.url+' stok var mı fiyatı ne?',history:[],products:[p],knowledge,settings,clock,model:false,multi:true});replies.push(r);}return {...base,decision:replies.some(r=>r.decision==='human')?'human':replies.some(r=>r.decision==='clarify')?'clarify':'draft',reply:replies.map(r=>r.reply).join('\n\n'),sources:replies.flatMap(r=>r.sources),reasons:['Her ürün bağlantısı kendi güncel kaynağıyla ayrı cevaplandı.']};}return {...base,decision:'clarify',reply:'Birden fazla ürün bağlantısı gönderdiniz. Ürünleri tek tek kontrol edebilmemiz için önce hangisiyle başlayacağımızı belirtir misiniz?',candidates:refs.records.slice(0,4).map(p=>({id:p.id,title:p.title,url:p.url,score:1})),reasons:['Birden fazla bağlantı tek ürüne indirgenmedi.']};}
 if(refs.handles.length===1){if(refs.records.length!==1)return {...base,decision:'clarify',reply:'Bu bağlantı katalogdaki yayında olan bir ürünle eşleşmedi. Ürünün adını veya doğru bağlantısını paylaşabilir misiniz?',reasons:['Tam bağlantı doğrulanamadı; benzer adlı başka ürün seçilmedi.']};matches=[{...refs.records[0],score:1}];}
 if(!matches.length&&intents.some(i=>['payment','shipping','contents'].includes(i)))intents=intents.filter(i=>i!=='stock');
 if(!matches.length&&topics.some(t=>['discount','catalog','support','preorder','returns_general'].includes(t))&&!(topics.includes('preorder')&&productTerms(aiQuery||query).length))intents=intents.filter(i=>!['stock','price'].includes(i));
 if(!matches.length&&intents.some(i=>['shipping','payment'].includes(i)))intents=intents.filter(i=>i!=='price');
 base.intents=intents;
 if(policyOnly||topics.some(t=>['origin','order_general'].includes(t))&&!intents.some(i=>['price','stock','arrival','contents'].includes(i)))matches=[];
 if(hasAttachment&&!matches.length&&intents.some(i=>['stock','price','arrival'].includes(i))&&!productTerms(aiQuery).length)return {...base,decision:'clarify',reply:'Eklediğiniz ürünün tam adını ve versiyonunu veya sitemizdeki ürün bağlantısını yazabilir misiniz? Fiyat ve tedarik durumunu doğru ürün için kontrol edelim.',reasons:['Metinsiz ekteki ürün adı tahmin edilmedi.']};
 base.candidates=distinct(matches).slice(0,4).map(p=>({id:p.id,title:p.title,url:p.url,score:p.score}));
 const productIntent=intents.some(i=>['stock','price','arrival'].includes(i))||matches.length>0;
 let product=null;
 if(productIntent){
 if(!matches.length){const knownName=productTerms(aiQuery).length>=2||productTerms(query).length>=3&&/\b(cd|lightstick|digipack|photobook)\b/.test(expand(query));return {...base,decision:knownName?'human':'clarify',reply:knownName?'Belirttiğiniz ürün ve versiyonu güncel site kataloğunda güvenilir biçimde eşleştiremedim. Tedarik uygunluğu ve varsa diğer satış kanalındaki stok durumunu yetkilimizin teyit etmesi gerekiyor.':'Hangi ürün ve versiyonu kastediyorsunuz? Ürün adını veya sitemizdeki bağlantısını paylaşabilir misiniz?',reasons:['Katalogda güvenilir ürün eşleşmesi bulunamadı. Yokluğu, stokta olmadığı anlamına gelmez.']};}
 const top=matches[0], near=matches.filter(p=>p.score>=top.score-0.06);
 if(near.length>1&&near.length<=8&&top.score>=.95&&!intents.includes('arrival')&&intents.some(i=>['stock','price'].includes(i))&&near.every(p=>p.sourceMode==='live'&&Date.parse(p.sourceAt)<=clock&&clock-Date.parse(p.sourceAt)<300000&&p.variants?.every(v=>v.tracked&&Number.isFinite(v.quantity)&&v.inventoryPolicy!=='continue'))){const vs=near.flatMap(p=>p.variants),prices=vs.map(v=>v.price).filter(Number.isFinite),lines=['Bu albümün kontrol ettiğim versiyonları:\n'+distinct(near).slice(0,4).map(p=>'• '+p.title).join('\n')];if(intents.includes('stock'))lines.push(vs.some(v=>v.quantity>0)?'Bu seçeneklerin bazılarında stok görünüyor; istediğiniz versiyonu seçebiliriz.':'Son kontrolümüzde bu seçeneklerde stok görünmüyor.');if(intents.includes('price')&&prices.length===vs.length)lines.push('Kontrol edilen seçeneklerin fiyatı: '+(Math.min(...prices)===Math.max(...prices)?money(prices[0]):money(Math.min(...prices))+' - '+money(Math.max(...prices)))+'.');return {...base,decision:'draft',reply:lines.join('\n\n'),sources:near.map(sourceOf),candidates:distinct(near).slice(0,4).map(p=>({id:p.id,title:p.title,url:p.url,score:p.score})),reasons:['Canlı kaynaklarla birden fazla versiyonun bilgisi ayrı seçenekler olarak verildi; tek versiyon tahmin edilmedi.']};}
 if(near.length>1&&top.score>=.95&&intents.includes('arrival')&&near.every(p=>p.sourceMode==='live'&&Date.parse(p.sourceAt)<=clock&&clock-Date.parse(p.sourceAt)<300000))return {...base,decision:'human',reply:'Sorduğunuz albümün şu versiyonlarını katalogda buldum:\n'+distinct(near).slice(0,4).map(p=>'• '+p.title).join('\n')+'\n\n'+(near.every(p=>p.variants?.every(v=>v.tracked&&v.quantity<=0&&v.inventoryPolicy!=='continue'))?'Son kontrolümüzde bu versiyonlarda stok görünmüyor. ':'')+'Onaylanmış güncel bir geliş tarihi bulunmadığından yeniden tedarik zamanını yetkilimizin teyit etmesi gerekiyor.',sources:near.map(sourceOf),reasons:['Albüm ailesi tanındı; bilinmeyen geliş tarihi için tekrar versiyon seçimi istenmedi.']};
 if(top.score<0.72||near.length>1)return {...base,decision:'clarify',reply:`Doğru ürünü kontrol edebilmemiz için hangisini istediğinizi netleştirebilir misiniz?\n${distinct(near).slice(0,3).map(p=>'• '+p.title).join('\n')}\nÜrün bağlantısını veya versiyonunu paylaşabilirsiniz.`,reasons:['Birden fazla ürün / versiyon eşleşti ya da yazım belirsiz. Tahminle ürün seçilmedi.']};
 product=top;base.sources.push(sourceOf(product));
 }
 const parts=[],knowledgeParts=[], reasons=[];
 // A single approved catalog answer can resolve a plain site-link request.
 // Personal actions and explicit human requests have already returned above.
 const catalogOnly=topics.length===1&&topics[0]==='catalog'&&selectedSiteKnowledge.length===1&&!selectedSiteKnowledge[0].requiresHuman&&!productIntent&&!intents.length;
 let human=!!ai.data?.needsHuman&&!catalogOnly;
 if(catalogOnly&&ai.data?.needsHuman)reasons.push('Basit site adresi sorusu tek onaylı kaynakla cevaplandı; modelin gereksiz insan önerisi uygulanmadı.');
 const facts=product?liveProductFacts(product,clock):[];
 const contentFacts=facts.filter(f=>f.kind==='pob'&&/pob|photocard|fotokart/.test(n)||f.kind==='random'&&/random|rastgele|uye sec/.test(n));
 for(const k of selectedSiteKnowledge){if(k.topic==='contents'&&contentFacts.length)continue;knowledgeParts.push(polishKnowledge(k.content,{text,knownProduct:!!product}));base.sources.push({title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt,detail:`Sürüm ${k.version} · ${k.source}`});if(k.requiresHuman)human=true;}
 if(contentFacts.length){parts.push(...contentFacts.map(f=>f.text));reasons.push('Güncel Shopify ürün açıklamasındaki açık içerik bilgisi kullanıldı.');}
 if(selectedSiteKnowledge.length)reasons.push('Güncel site bilgisi kullanıldı; politika linki müşteri metnine eklenmedi.');
 if(topics.includes('origin')&&!selectedSiteKnowledge.some(k=>k.topic==='origin')){human=true;knowledgeParts.push('Ürünün temin edildiği ülkeyi yetkilimizin ürüne göre teyit etmesi gerekiyor.'+(product?'':' Hangi albümü sorduğunuzu veya ürün bağlantısını paylaşabilirsiniz.'));reasons.push('Menşe sorusu gönderim bölgesi olarak cevaplanmadı.');}
 if(ai.data?.needsHuman&&!catalogOnly)reasons.push('Model insan incelemesi önerdi; yalnız kaynaklı bilgi gösteriliyor.');
 if(product){
 const fresh=product.sourceMode==='live'&&isValidDate(product.sourceAt)&&clock-Date.parse(product.sourceAt)<=5*60*1000&&clock>=Date.parse(product.sourceAt);
 const variants=product.variants||[];
 if(intents.includes('arrival')||(topics.includes('preorder')&&/yeniden|tekrar|stok|ne zaman/.test(n))){
 const supply=product.supply;
 if(supply?.approved&&supply.note&&isValidDate(supply.expiresAt)&&Date.parse(supply.expiresAt)>clock){parts.push(`${product.title}: ${supply.note}`);base.sources.push({title:'Onaylı tedarik notu',kind:'supply',id:product.id,detail:supply.note,at:supply.updatedAt||product.sourceAt})}
 else{parts.push(`${product.title} için onaylanmış güncel bir geliş tarihi bulunmuyor. Tarih konusunda mağaza yetkilimizin kontrolü gerekiyor.`);human=true;reasons.push('Geliş / teslim tarihi üretilmedi.');}
 }
 if(intents.includes('stock')||intents.includes('price')||!intents.length){
 if(!fresh){parts.push(`${product.title} ürününü katalogda buldum. Elimdeki kayıt canlı olmadığı için güncel stok ve fiyatı kesinleştiremiyorum. Güncel bilgiyi ürün sayfasından kontrol edebilirsiniz:\n${product.url}`);reasons.push('CSV / eski kayıt: güncel stok ve fiyat taahhüdü engellendi.');}
 else if(variants.length>1){parts.push('Hangi versiyonu istiyorsunuz? '+variants.map(v=>v.name).join(', '));base.decision='clarify';reasons.push('Varyant seçilmedi.');}
 else{const v=variants[0];if(!v){human=true;reasons.push('Varyant kaydı eksik.')}else{if(intents.includes('price')&&Number.isFinite(v.price))parts.push(`${product.title}: ${money(v.price)}.`);if(intents.includes('stock')){if(v.tracked&&v.quantity>0)parts.push('Son kontrolümüzde stok görünüyor; sipariş sırasında değişebilir.');else if(v.inventoryPolicy==='continue')parts.push('Ürün siparişe açık olabilir; bu, fiziksel stokta olduğu anlamına gelmez. Tedarik durumu teyit edilmeli.');else if(v.tracked&&Number.isFinite(v.quantity)&&v.quantity<=0)parts.push('Son kontrolümüzde stok görünmüyor.');else{human=true;parts.push('Stok bilgisini yetkilimizin teyit etmesi gerekiyor.')}}parts.push(product.url)}}
 }
 }
 parts.push(...knowledgeParts.filter(Boolean));
 for(const intent of intents.filter(i=>['shipping','payment','contents'].includes(i))){
 if(intent==='contents'&&contentFacts.length)continue;
 if(selectedSiteKnowledge.some(k=>intent==='shipping'?k.topic.startsWith('shipping_'):intent==='payment'?k.topic==='payment':['contents','originality'].includes(k.topic)))continue;
 const terms={shipping:['kargo','teslimat'],payment:['odeme','taksit','havale'],contents:['pob','photocard','orijinal','icerik','random']}[intent];
 let ks=approvedKnowledge.filter(k=>!k.topic&&terms.some(t=>normalize(k.tags).includes(t)));
 if(!ks.length&&intents.length===1){const ids=await semantic();ks=approvedKnowledge.filter(k=>ids.includes(k.id));}
 const narrowed=ks.filter(k=>!k.productId||k.productId===product?.id);
 if(narrowed.length===1){const k=narrowed[0];parts.push(k.content);base.sources.push({title:k.title,kind:'knowledge',id:k.id,at:k.updatedAt,detail:`Sürüm ${k.version} · ${k.source}`});}
 else{human=true;parts.push(`${{shipping:'Kargo / teslimat',payment:'Ödeme',contents:'Paket içeriği / versiyon'}[intent]} konusunda ${narrowed.length>1?'çelişebilen bilgiler var':'onaylı yeterli bilgi yok'}; yetkilimizin kontrol etmesi gerekiyor.`);reasons.push(`${intent}: onaylı ve tekil kaynak bulunamadı.`);}
 }
 if(!parts.length){let ks=approvedKnowledge.filter(k=>!k.topic&&(!k.productId||k.productId===product?.id)&&[...(k.tags||'').split(','),...(k.questions||[])].map(normalize).filter(t=>t.split(' ').length>=2||!['site','website','link','web','urun'].includes(t)).some(t=>n.includes(t)));
 if(!ks.length){const ids=await semantic();ks=approvedKnowledge.filter(k=>ids.includes(k.id));}
 if(ks.length===1){parts.push(ks[0].content);if(ks[0].requiresHuman)human=true;base.sources.push({title:ks[0].title,kind:'knowledge',id:ks[0].id,at:ks[0].updatedAt,detail:`Sürüm ${ks[0].version}`})}
 else{human=true;parts.push('Bu soruyu doğru yanıtlayabilmek için mağaza yetkilimizin incelemesi gerekiyor.');reasons.push('Onaylı bir yanıt kaynağı bulunamadı.');}}
 return {...base,decision:human?'human':base.decision==='clarify'?'clarify':'draft',reply:parts.join('\n\n'),reasons:[...reasons,'Taslak yalnız panelde; müşteriye gönderilmedi.']};
}
