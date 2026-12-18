import {normalize,searchProducts,deduplicateProducts} from './catalog-search.mjs';
import {safeKnowledgeContent} from './reply-safety.mjs';
export const OPERATION_TYPES=['payment_channels','bank_details','product_terms','arrival','listing'];
const titles={payment_channels:'Ön ödeme ve kalan ödeme kanalları',bank_details:'İşletme IBAN ve alıcı bilgisi',product_terms:'Ürüne özel ön sipariş, POB ve üye seçimi',arrival:'Getirilecek ürün ve tahmini geliş',listing:'Gardrops ilanı ve teklif koşulları'};
export const operationTitle=type=>titles[type]||'Operasyon bilgisi';
export const listingUrlsForDraft=(draft,knowledge,clock=Date.now())=>knowledge.filter(k=>k.section==='operations'&&k.operationType==='listing'&&k.status==='approved'&&Date.parse(k.expiresAt)>clock&&draft.sources?.some(s=>s.id===k.id)).map(k=>k.fields?.url).filter(Boolean);
const allowed={payment_channels:['depositChannel','balanceChannel','conditions'],bank_details:['iban','accountName','bankName'],product_terms:['version','preorder','pob','memberChoice','note'],arrival:['version','expectedFrom','expectedTo','stage','note'],listing:['version','url','conditions']};
const enums={preorder:['unknown','available','unavailable'],pob:['unknown','included','not_included','optional'],memberChoice:['unknown','selectable','random'],stage:['ordered','in_transit','customs','arrived','cancelled']};
export function blankOperation(type){return {title:operationTitle(type),operationType:type,section:'operations',status:'draft',source:'Mağaza sahibinin bilgisi',expiresAt:'',productId:'',fields:Object.fromEntries((allowed[type]||[]).map(k=>[k,enums[k]?.[0]||'']))};}
export function validIban(value){const v=value.replace(/\s/g,'').toUpperCase();if(!/^TR\d{24}$/.test(v))return false;let mod=0;for(const c of v.slice(4)+v.slice(0,4)){for(const d of /[A-Z]/.test(c)?String(c.charCodeAt(0)-55):c)mod=(mod*10+Number(d))%97;}return mod===1;}
const scoped=type=>['product_terms','arrival','listing'].includes(type);
export function operationContent(type,f,product){
 if(type==='payment_channels')return [f.depositChannel&&'Ön ödeme: '+f.depositChannel+'.',f.balanceChannel&&'Kalan ödeme: '+f.balanceChannel+'.',f.conditions].filter(Boolean).join(' ');
 if(type==='bank_details')return [f.accountName&&'Alıcı: '+f.accountName,f.iban&&'IBAN: '+f.iban.replace(/\s/g,'').toUpperCase(),f.bankName&&'Banka: '+f.bankName].filter(Boolean).join('\n');
 if(!product)return '';
 const prefix=product?.title+(f.version?' / '+f.version:'')+': ';
 if(type==='product_terms')return prefix+[{available:'Ön sipariş alınabilir.',unavailable:'Şu an ön sipariş alınmıyor.'}[f.preorder],{included:'POB dahildir.',not_included:'POB dahil değildir.',optional:'POB ayrı bir seçenektir.'}[f.pob],{selectable:'Üye seçimi yapılabilir.',random:'Üye seçimi random olarak yapılır.'}[f.memberChoice],f.note].filter(Boolean).join(' ');
 if(type==='arrival'){if(!['arrived','cancelled'].includes(f.stage)&&(!f.expectedFrom||!f.expectedTo))return '';const fmt=v=>new Date(v+'T12:00:00+03:00').toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'});return prefix+(f.stage==='cancelled'?'Bu tedarik iptal edildi.':f.stage==='arrived'?'Tedarik mağazaya ulaştı. Satılabilir güncel stok ayrıca kontrol edilmelidir.':'Son teyide göre tahmini stoğa giriş aralığı '+fmt(f.expectedFrom)+' - '+fmt(f.expectedTo)+'. Bu bir tahmindir; kesin teslimat tarihi değildir.')+(f.note?' '+f.note:'');}
 if(type==='listing')return prefix+'Gardrops ilanı: '+f.url+(f.conditions?'\n'+f.conditions:'');
 return '';
}
export function validateOperation(input,products,{clock=Date.now()}={}){
 if(!input||!OPERATION_TYPES.includes(input.operationType)||!['draft','approved','disabled'].includes(input.status))throw Error('Operasyon türünü ve durumunu seçin.');
 const type=input.operationType,fields=input.fields||{};
 if(Object.keys(fields).some(k=>!allowed[type].includes(k)))throw Error('Beklenmeyen operasyon alanı.');
 const f=Object.fromEntries(allowed[type].map(k=>[k,String(fields[k]||enums[k]?.[0]||'').trim()]));
 if(Object.values(f).some(v=>v.length>2000||!safeKnowledgeContent(v)))throw Error('Alan içeriğini kontrol edin.');
 for(const [k,values] of Object.entries(enums))if(k in f&&!values.includes(f[k]))throw Error('Geçersiz seçenek.');
 const title=String(input.title||titles[type]).trim(),source=String(input.source||'').trim(),expiresAt=input.expiresAt||'',productId=String(input.productId||''),product=products.find(p=>p.id===productId&&p.status==='active'&&p.published!==false);
 if(!title||title.length>160||source.length>500||expiresAt&&!Number.isFinite(Date.parse(expiresAt)))throw Error('Başlık, kaynak veya geçerlilik tarihini kontrol edin.');
 if(input.status==='approved'){
  if(!source||!expiresAt||Date.parse(expiresAt)<=clock)throw Error('Onay için kaynak ve gelecekte bir geçerlilik sonu gerekli.');
  if(scoped(type)&&!product)throw Error('Katalogdan ilgili ürünü seçin.');
  if(scoped(type)&&product.variants?.length>1&&!f.version)throw Error('Bu ürünün ilgili versiyonunu yazın.');
  if(type==='bank_details'&&(!validIban(f.iban)||!f.accountName))throw Error('Geçerli Türkiye IBAN’ı ve alıcı adı gerekli.');
  if(type==='payment_channels'&&(!f.depositChannel||!f.balanceChannel))throw Error('Ön ödeme ve kalan ödeme kanallarını doldurun.');
  if(type==='product_terms'&&[f.preorder,f.pob,f.memberChoice].every(v=>v==='unknown'))throw Error('En az bir ürün koşulunu doğrulayın.');
  if(type==='arrival'&&!['arrived','cancelled'].includes(f.stage)){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(f.expectedFrom)||!/^\d{4}-\d{2}-\d{2}$/.test(f.expectedTo)||!Number.isFinite(Date.parse(f.expectedFrom))||!Number.isFinite(Date.parse(f.expectedTo))||f.expectedFrom>f.expectedTo||Date.parse(f.expectedTo+'T23:59:59+03:00')<clock)throw Error('Gelecekte, başlangıcı sonundan önce olan bir geliş aralığı girin.');
  }
  if(type==='listing'){let u;try{u=new URL(f.url)}catch{}if(!u||u.protocol!=='https:'||!['gardrops.com','www.gardrops.com'].includes(u.hostname)||u.username||u.password||u.port)throw Error('Doğru https://gardrops.com ilan bağlantısını girin.');}
 }
 return {section:'operations',operationType:type,fields:f,title,source,expiresAt,productId:scoped(type)?productId:undefined,status:input.status,kind:'policy',tags:type,topic:({payment_channels:'preorder_payment',bank_details:'bank_details',product_terms:'contents',arrival:'arrival',listing:'listing'})[type],content:operationContent(type,f,product)||'Henüz doldurulmadı; cevaplarda kullanılmaz.',productTitle:product?.title||'',requiresHuman:false};
}
// Structured records never participate in generic/semantic knowledge retrieval.
// Only this exact, current and product-bound path can use them.
export function operationalReply({text,history=[],products=[],knowledge=[],clock=Date.now(),paymentScope=false}){
 const n=normalize(text),valid=knowledge.filter(k=>k.section==='operations'&&k.status==='approved'&&!k.deletedAt&&Date.parse(k.expiresAt)>clock&&safeKnowledgeContent(k.content));
 if(/siparisim|kargom|dekont|hesabiniza|odeme yaptim|para (?:attim|gonderdim)|iptal|iade|sikayet|avukat|\bayir|ilan.*(?:ac|olustur)/.test(n))return null;
 let type,question;
 if(/\biban\b.*(?:atar|atabil|ilet|paylas|gonder|verir)|hesap (?:bilgi|numara)|banka bilgin/.test(n)){type='bank_details';question='bank';}
 else if(paymentScope){type='payment_channels';question='payment';}
 else if(/gardrops/.test(n)&&/ilan|link|baglanti/.test(n)){type='listing';question='listing';}
 else if(/gelecek|gelir|gelicek|ne zaman|stok.*gire|yenilen/.test(n)){type='arrival';question='arrival';}
 else if(/pob|uye sec|random|on siparis/.test(n)){type='product_terms';question=/pob/.test(n)?'pob':/uye|random/.test(n)?'memberChoice':'preorder';}
 if(!type)return null;
 let product=null,candidates=valid.filter(k=>k.operationType===type);
 if(scoped(type)){
  const handles=[...text.matchAll(/https?:\/\/(?:www\.)?demo-store\.example\/products\/([^\s?#]+)/gi)].map(m=>m[1].replace(/[.,;!)+]+$/,''));
  if(handles.length>1)return null;
  const productQuery=n.replace(/\b(pob|dahil|uye|secimi|seciliyor|secebiliyor|random|rastgele|gardrops|ilan|ilani|baglanti|baglantisi|linki|paylasir|verir|misiniz|aliyor|aliyormusunuz)\b/g,' ');
  let matches=handles.length?products.filter(p=>p.status==='active'&&p.published!==false&&p.handle===handles[0]).map(p=>({...p,score:1})):deduplicateProducts(searchProducts(products,productQuery,{constraintText:text}));
  if(!matches.length&&/\b(bu|bunun|peki|onun)\b/.test(n))for(const m of [...history].reverse()){matches=deduplicateProducts(searchProducts(products,m.text));if(matches.length)break;}
  if(!matches.length||matches[0].score<.95||matches.some(m=>m.id!==matches[0].id&&m.score>=matches[0].score-.06))return null;
  product=matches[0];candidates=candidates.filter(k=>(k.productId===product.id||product.equivalentIds?.includes(k.productId))&&(!k.fields.version||normalize(text+' '+history.map(m=>m.text).join(' ')).includes(normalize(k.fields.version))));
 }
 if(candidates.length!==1)return null;const k=candidates[0];
 if(type==='arrival'&&!['arrived','cancelled'].includes(k.fields.stage)&&Date.parse(k.fields.expectedTo+'T23:59:59+03:00')<clock)return null;
 if(type==='product_terms'&&k.fields[question]==='unknown')return null;
 return {record:k,reply:k.content,product,reason:'Güncel, onaylı operasyon kaydı yalnız ilgili soruya ve ürün/versiyona uygulandı.'};
}
