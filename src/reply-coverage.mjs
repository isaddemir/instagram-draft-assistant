import {normalize,searchProducts,productTerms} from './catalog-search.mjs';
import {topicsForQuestion} from './knowledge-routing.mjs';

export const COVERAGE_VERSION=1;
const labels={balance:'Kişiye özel kalan ödeme tutarı',dispatch:'Siparişe özel kargo / gönderim teyidi',shipping_fee:'Kargo ücreti',shipping_time:'Hazırlama / teslim süresi',shipping_area:'Gönderim bölgesi',shipping_carrier:'Kargo şirketi',payment:'Ödeme yöntemi',preorder_payment:'Ön sipariş ödeme koşulları',bank_details:'İşletme hesap bilgisi',arrival:'Ürünün geliş / tedarik zamanı',stock:'Güncel stok',price:'Güncel ürün fiyatı',contents:'Ürün / paket içeriği',originality:'Ürün orijinalliği',origin:'Temin kaynağı',discount:'İndirim koşulları',order_general:'Yeni sipariş oluşturma yöntemi',catalog:'Mağaza / ürün bağlantısı',support:'İletişim / destek',returns_general:'Genel iade koşulları',channel_pricing:'Satış kanalı fiyat farkı',announcements:'Stok duyuruları',other:'Diğer müşteri sorusu'};
const questionLike=s=>/\?|\b(?:ne|nasil|neden|kac|hangi|nereden|nerde|nerede|nerden|mi|mu|misiniz|musunuz|acaba|miyim|miyiz)\b/.test(normalize(s))||/[?？]/.test(s);
export function outstandingQuestionText(text,history=[]){
 const last=history.findLastIndex(m=>m.role==='assistant');
 return [...history.slice(last+1).filter(m=>m.role==='customer').map(m=>m.text),text].filter(Boolean).join('\n');
}
function clauses(text){
 return String(text||'').split(/\n+|(?<=[?？])\s*|,\s+(?=(?:bir de|kalan|geriye|borcum|bakiyem|siparisim|siparişim|kargom|yarin|yarın)\b)|\s+(?:bir\s*de|bide|ayrıca|ayrica|son olarak)\s+/i).flatMap(s=>{
  const parts=s.split(/\s+ve\s+/i);
  return parts.length>1&&parts.slice(1).some(questionLike)?parts:[s];
 }).map(s=>s.trim()).filter(Boolean);
}
export function questionRequests(text,history=[]){
 const result=[],seen=new Set();
 const add=(kind,question)=>{const key=kind+':'+normalize(question);if(seen.has(key))return;seen.add(key);result.push({kind,label:labels[kind]||labels.other,question:question.slice(0,320)});};
 for(const clause of clauses(outstandingQuestionText(text,history))){
  const n=normalize(clause);if(!n)continue;
  const remaining=/\b(?:geriye|geri|kalan|kalmis|borcum|bakiyem)\b/.test(n);
  const balance=remaining&&/ucretim|borcum|bakiyem|tutarim|ne kadar|nekadar|ne kdr|kac (?:tl|lira|para)|kalan (?:ucret|tutar)|(?:odeyecegim|odicem|odiycem)/.test(n)&&!/(?:nasil|nereden|nerden|hangi kanal|nereye).{0,35}(?:ode|odeme)|(?:kalan odeme|kalan kismi).{0,30}(?:nasil|nereden|nerden|nereye|ne zaman)/.test(n);
  if(balance)add('balance',clause);
  const shipping=/kargo|kargu|gonder|yolla|teslim|takip numara/.test(n);
  const personal=/\b(?:siparisim|siparisimi|siparisimin|kargom|kargomu|paketim|urunumu|siparis verdim|siparis vermistim)\b/.test(n);
  const dated=/\b(?:bugun|yarin|pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar)\b/.test(n)&&/veriliyor|verilecek|verilcek|gonderilecek|yollanacak|kargolaniyor|kargolanacak|cikacak|verildi|degil mi/.test(n)&&!/siparis versem|siparis verirsem|alsam|alirsam/.test(n);
  if(shipping&&(personal||dated))add('dispatch',clause);
  const topics=topicsForQuestion(clause).filter(t=>!(balance&&t==='payment')&&!(shipping&&(personal||dated)&&t.startsWith('shipping_')));
  if(!personal&&/kac gunde|kac gun/.test(n)&&!topics.includes('shipping_time'))topics.push('shipping_time');
  for(const topic of topics)add(topic,clause);
  if(!balance&&!personal){
   if(/\b(?:stok|mevcut|var mi|varmi|bulunur|satiliyor)\b/.test(n)&&!topics.some(t=>t.startsWith('shipping_')||['payment','order_general','discount','support','returns_general','channel_pricing','contents','originality'].includes(t)))add('stock',clause);
   if(/\b(?:fiyat|fiyati|kac tl|kac para)\b/.test(n)&&!topics.some(t=>['shipping_fee','channel_pricing','discount'].includes(t)))add('price',clause);
   if(/(?:tekrar|yeniden|restock|tedarik).*(?:gel|ne zaman)|ne zaman (?:gelir|gelecek)|gelicek mi|gelecek mi/.test(n)&&!topics.some(t=>t.startsWith('shipping_')))add('arrival',clause);
  }
  if(!topics.length&&!balance&&!(shipping&&(personal||dated))&&!result.some(r=>r.question===clause.slice(0,320))&&questionLike(clause))add('other',clause);
 }
 return result;
}
const missingReason=kind=>kind==='balance'?'Kalan tutarı belirlemek için kişiye ait sipariş, ön ödeme ve bakiye teyidi yok. Genel ödeme veya katalog fiyatı bu tutarı doğrulamaz.':kind==='dispatch'?'Bu siparişin hangi gün ve hangi kargoyla gönderileceğine dair yetkili teyidi yok. Genel kargo politikası kişisel gönderimi doğrulamaz.':kind==='other'?'Bu ayrı sorunun cevaplandığını doğrulayan bir kaynak belirlenemedi.':'Bu soru için kullanılan, güncel ve kapsamı uygun bir cevap kaynağı yok.';
export function assessReplyCoverage(draft,{text='',history=[],knowledge=[],products=[],clock=Date.now()}={}){
 if(!draft)return null;
 const requests=questionRequests(text,history);if(!requests.length)return null;
 const valid=knowledge.filter(k=>k.status==='approved'&&(!k.expiresAt||Date.parse(k.expiresAt)>clock));
 const sources=draft.sources||[],used=valid.filter(k=>sources.some(s=>s.kind==='knowledge'&&s.id===k.id));
 const ps=products.filter(p=>sources.some(s=>s.kind==='product'&&s.id===p.id));
 const hasText=!!String(draft.reply||'').trim()&&['draft','clarify'].includes(draft.decision)&&!draft.suppressed;
 const supports=req=>{
  if(!hasText||['balance','dispatch'].includes(req.kind))return false;
  const exact=used.some(k=>k.topic===req.kind&&!k.requiresHuman);
  if(exact)return true;
  if(req.kind==='bank_details')return used.some(k=>k.section==='operations'&&k.operationType==='bank_details');
  if(req.kind==='payment'||req.kind==='preorder_payment')return used.some(k=>k.topic==='preorder_payment'||k.section==='operations'&&k.operationType==='payment_channels');
  if(req.kind==='arrival')return used.some(k=>k.section==='shipments'||k.section==='operations'&&k.operationType==='arrival')||sources.some(s=>s.kind==='supply');
  if(req.kind==='stock'||req.kind==='price'){
   const terms=productTerms(req.question),matches=terms.length?searchProducts(products,req.question):[];
   if(terms.length&&(!matches.length||matches[0].score<.72||!ps.some(p=>p.id===matches[0].id)))return false;
   return ps.length>0&&ps.every(p=>p.sourceMode==='live'&&Date.parse(p.sourceAt)<=clock&&clock-Date.parse(p.sourceAt)<=300000&&p.variants?.length&&p.variants.every(v=>req.kind==='price'?Number.isFinite(v.price):v.tracked&&Number.isFinite(v.quantity)&&v.inventoryPolicy!=='continue'))&&draft.decision!=='clarify';
  }
  if(req.kind==='contents')return ps.some(p=>p.sourceMode==='live'&&clock-Date.parse(p.sourceAt)<=300000)&&draft.reasons?.some(r=>/ürün açıklamasındaki açık içerik/.test(r));
  // Untyped legacy records require an explicit approved example. A broad tag
  // or an LLM's confidence never proves that a second question was answered.
  return used.some(k=>!k.requiresHuman&&(k.questions||[]).some(q=>normalize(q)===normalize(req.question)));
 };
 const items=requests.map(r=>{const answered=supports(r);return {...r,status:answered?'answered':'missing',reason:answered?'Soruyla eşleşen onaylı kaynak kullanıldı.':missingReason(r.kind)};});
 const missing=items.filter(r=>r.status==='missing'),personal=missing.some(r=>['balance','dispatch'].includes(r.kind));
 // A single ordinary clarification retains the existing clarification flow.
 // Mixed or multiple questions with an uncovered part require human review.
 const requiresReview=missing.length>0&&(personal||items.length>1)&&!['paused','no_reply'].includes(draft.decision);
 return {version:COVERAGE_VERSION,complete:missing.length===0,requiresReview,autoSendAllowed:hasText&&!requiresReview&&draft.decision!=='human',items};
}
export function applyReplyCoverage(draft,context){
 const coverage=assessReplyCoverage(draft,context);if(!coverage)return draft;
 const missing=coverage.items.filter(i=>i.status==='missing'),reasons=(draft.reasons||[]).filter(r=>!r.startsWith('Eksik soru kapsamı:'));
 if(coverage.requiresReview)reasons.push('Eksik soru kapsamı: '+missing.map(i=>i.label).join('; ')+'. Otomatik gönderim engellendi.');
 const anyAnswered=coverage.items.some(i=>i.status==='answered');
 const hideIrrelevant=coverage.requiresReview&&!anyAnswered&&missing.some(i=>['balance','dispatch'].includes(i.kind));
 return {...draft,coverage,requiresReview:coverage.requiresReview,autoSendAllowed:coverage.autoSendAllowed,reasons,...(hideIrrelevant?{decision:'human',reply:'',suppressed:true}:{})};
}
export function conversationCoverageContext(c,extra={}){
 const messages=c.messages||[],last=messages.findLastIndex(m=>m.role==='customer');
 return {text:last<0?'':messages[last].text,history:messages.slice(0,Math.max(0,last)),...extra};
}
