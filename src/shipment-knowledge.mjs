// Shared by the local application and Worker. Raw documents never enter this module.
import {expand,normalize,productTerms,searchProducts} from './catalog-search.mjs';
import {safeKnowledgeContent} from './reply-safety.mjs';
const incoming=/gelecek|gelir|gelicek|yenilen|tedarik|restock|stok.*gir|ne zaman/;
const arrivalStages=new Set(['ordered','in_transit','customs','partial']);
export function shipmentRecords(shipment,products,{clock=Date.now()}={}){
 if(shipment.status!=='approved'||!arrivalStages.has(shipment.stage)||Date.parse(shipment.expiresAt)<=clock||Date.parse(shipment.expectedTo+'T23:59:59+03:00')<clock)return [];
 return shipment.rows.filter(r=>r.reviewed&&!r.excluded&&r.availableForSale&&r.quantity-r.receivedQty-r.cancelledQty-r.reservedQty>0).map(r=>{
  const product=products.find(p=>p.id===r.productId&&p.status==='active'&&p.published!==false);
  if(r.mode==='catalog'&&!product)return null;
  const title=r.mode==='catalog'?product.title:r.incomingTitle;
  const expiresAt=new Date(Math.min(Date.parse(shipment.expiresAt),Date.parse(shipment.expectedTo+'T23:59:59+03:00'))).toISOString();
  return {id:'shipment-'+shipment.id+'-'+r.id,shipmentId:shipment.id,section:'shipments',kind:'policy',topic:'arrival',status:'approved',title:('Beklenen ürün: '+title).slice(0,160),productTitle:title,productId:product?.id||'',versionText:r.versionText||'',aliases:r.aliases||'',expectedFrom:shipment.expectedFrom,expectedTo:shipment.expectedTo,expiresAt,updatedAt:shipment.updatedAt,version:shipment.version,source:'Mağazanın onayladığı güncel sevkiyat bilgisi',tags:'arrival',content:`${title}${r.versionText?' · '+r.versionText:''} için tahmini stoğa giriş aralığı ${date(shipment.expectedFrom)}–${date(shipment.expectedTo)}. Bu aralık tahminidir; kesin tarih değildir.`};
 }).filter(Boolean);
}
function date(v){return v.split('-').reverse().join('.')}
export function shipmentReply({text,history=[],knowledge=[],clock=Date.now()}){
 const n=normalize(text);if(!incoming.test(n)||/fiyat|kac tl|ne kadar|pob|uye sec|odeme|siparisim|kargom|dekont|ayir/.test(n))return null;
 const records=knowledge.filter(k=>k.section==='shipments'&&k.status==='approved'&&safeKnowledgeContent(k.content)&&Date.parse(k.expiresAt)>clock&&Date.parse(k.expectedTo+'T23:59:59+03:00')>=clock);
 if(!records.length)return null;
 let query=text;
 if(productTerms(text).length<2&&/\b(bu|bunun|peki|onun)\b/.test(n)){const prior=[...history].reverse().find(m=>m.role==='customer'&&productTerms(m.text).length>=2);if(prior)query=prior.text+' '+text;}
 const items=records.map(k=>({id:k.id,title:k.productTitle+' '+k.versionText,aliases:k.aliases,status:'active',published:true,variants:[]}));
 let matches=searchProducts(items,query).filter(p=>p.score>=.95);
 // Never resolve only an artist name, nor ignore an explicit member/retailer/format.
 const terms=productTerms(query);if(terms.length<2)return null;
 const identities='beomgyu yeonjun taehyun soobin hueningkai asa chiquita ahyeon ruka rami rora pharita hanni haerin minji hyein danielle withmuu soundwave aladin weverse standard vinyl lightstick set'.split(' ');
 matches=matches.filter(p=>identities.filter(w=>expand(query).split(' ').includes(w)).every(w=>expand(p.title+' '+p.aliases).split(' ').includes(w)));
 if(!matches.length)return null;
 const selected=records.filter(k=>matches.some(p=>p.id===k.id)),identitiesFound=new Set(selected.map(k=>normalize(k.productTitle+' '+k.versionText)));
 if(identitiesFound.size!==1)return {decision:'clarify',reply:'Hangi versiyonu veya üye seçeneğini sorduğunuzu belirtebilir misiniz?',records:[],reason:'Birden fazla onaylı sevkiyat versiyonu eşleşti; tek bir versiyon varsayılmadı.'};
 if(new Set(selected.map(k=>k.expectedFrom+'|'+k.expectedTo)).size!==1)return {decision:'human',reply:'',records:[],reason:'Aynı ürün için farklı sevkiyat tarihleri var; yetkilinin kontrolü gerekiyor.'};
 return {decision:'draft',reply:selected[0].content,records:selected,reason:'Ürün/versiyon ve süre eşleşen, mağaza tarafından onaylı sevkiyat kaydı. Sipariş adedi stok sayılmadı.'};
}
