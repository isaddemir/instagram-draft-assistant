export const normalize=value=>String(value??'').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const aliasMap={skz:'stray kids',enha:'enhypen',enhyphen:'enhypen',bp:'blackpink',lsf:'le sserafim',nj:'newjeans',tubatu:'txt',standart:'standard',vers:'version',ver:'version'};
export function expand(s){return normalize(s).replace(/\bnew jeans\b/g,'newjeans').split(' ').map(w=>aliasMap[w]||w).join(' ')}
const stop=new Set(('merhaba merhabalar selam selamlar iyi gunler aksamlar abla abi acaba suan suanda tekrar yeniden tahmini tahminen stok stokta stogu stoklari stoklarin stoklarinin mevcut bulunur var yok mi mii mu miyim misiniz misin sizde sizin siz bize biz ben bana bundan bunu bunun bununla bunlar bu su o onu onun ne nedir nasil nerde nerede neden kadar kac kacinci fiyat fiyati fiyatlar fiyatlari fiyatlarini ucret ucreti para tl lira ile icin ve ya da de bir iki en cok biraz daha hem lutfen lutfe lutf almak alabilir musunuz satiliyor satiyor istiyorum istiyordum istiyom gordum gosterdim donus yaparsaniz sevinirim yazdim yazmistim yazdiginiz yazmistiniz donusunuz bilgisi bilgi gelebilir gelecek gelecekmi gelicek gelirmi gelir yenilenir yenilenecek yenilenecekmi yenilenicek gelmedi gelmisti gelmisse geldimi geldi elime elimize ulasir ulasacak zaman gunde gun kargo kargoya kargu odeme on siparis talep ozel rahatsiz ediyorum uzgunum fakat lutfenn sansiniz sansi ihtimali ihtimal getirtme getirtebiliyor getirtebilir getirebilir getirebilme getirmeyi getireceginiz kastediyorum hala oradan orda orada trendyol trendyoldan gardrops gardropstan gardropsdan hesabiniz hesabinizda hesabinda sitede sitenizde site sitemizde websitenizde satis satista olucak olacak oluyor olun olursa olur olmuyor olamaz ki in nin nun u album albumu albumun albumleri albumlerin albm urun urunu urunun urunler urunleri version versiyonu versiyon versiyonunu edition albunlerin sayfa link atar atabilir misin misiniz dilerim tesekkur tesekkurler ederim ederimm tesekurlerr tamam tamamdir tamamdirr tamamdırr tam kesin bugun yarin icinde gec yazdigim kusura bakmayin gecen bilmiyorum goremedim yoksa son atabilirmisiniz hatirlamiyorum').split(' '));
export const artistGroups=['stray kids','enhypen','blackpink','newjeans','illit','p1harmony','ethel cain','ateez','nct wish','bts','txt','seventeen','le sserafim','lngshot','rose','jimin','jennie','jisoo','lisa','olivia','billie'];
const identityTokens=new Set('haerin hanni hyein danielle minji yunho wonhee minju beomgyu silver bluebook skzoo photobook digipack lightstick kaset vinyl lp cd with between gllit weverse standard'.split(' '));
export function productTerms(s){return [...new Set(expand(s).split(' ').filter(t=>t.length>=2&&!stop.has(t)&&!['albumler','albumunun','orijinal','orjinal','orjinallik','orijinaldir','jelatin','jelatinli','jelatini','jelatinsiz','serisi','kadara','getirebilirsiniz','durum','durumu'].includes(t)))].slice(0,24)}
function distance(a,b){let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const cur=[i];for(let j=1;j<=b.length;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur}return prev[b.length]}
function hit(t,words){if(words.includes(t))return 1;if(t.length>=3&&words.some(w=>w.startsWith(t)&&w.length>=t.length+2))return .9;return t.length>=5&&words.some(w=>w.length>=5&&Math.abs(w.length-t.length)<=1&&distance(t,w)<=1)?0.8:0}
export function searchProducts(products,query,{includeInactive=false,constraintText=query}={}){
 const tokens=productTerms(query);if(!tokens.length)return [];
 const constraints=productTerms(constraintText).filter(t=>identityTokens.has(t)),artists=artistGroups.filter(a=>new RegExp('\\b'+a+'\\b').test(expand(constraintText))),numbers=[...expand(constraintText).matchAll(/\b(part|vol|volume)\s+(\d+)\b/g)].map(m=>m[1]+' '+m[2]);
 return products.filter(p=>includeInactive||(p.status==='active'&&p.published!==false)).map(p=>{
  const identity=expand([p.title,p.aliases,...(p.variants||[]).filter(v=>!/^standart$|^standard$/i.test(v.name)).map(v=>v.name)].join(' ')),words=identity.split(' ');
  if(artists.some(a=>!new RegExp('\\b'+a+'\\b').test(identity)))return null;
  if(numbers.some(n=>!identity.includes(n)))return null;
  if(constraints.some(t=>t==='standard'?!/\bstandard\b|\bwith\b/.test(identity):!words.includes(t)))return null;
  const total=tokens.reduce((sum,t)=>sum+hit(t,words),0),score=total/tokens.length;
  if(score<.48||total<.8)return null;
  return {...p,score,matchedTokens:total};
 }).filter(Boolean).sort((a,b)=>b.score-a.score||a.title.length-b.title.length);
}
export function deduplicateProducts(products){
 const groups=new Map();for(const p of products){const key=expand(p.title)+'|'+JSON.stringify((p.variants||[]).map(v=>[normalize(v.name),v.price]))+'|'+normalize(p.description||'');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
 return [...groups.values()].map(ps=>{const sorted=[...ps].sort((a,b)=>(b.variants?.some(v=>v.quantity>0)?1:0)-(a.variants?.some(v=>v.quantity>0)?1:0));return {...sorted[0],equivalentIds:ps.map(p=>p.id)}});
}
