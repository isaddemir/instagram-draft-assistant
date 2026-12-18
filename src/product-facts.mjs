import {normalize,expand} from './catalog-search.mjs';import {safeKnowledgeContent} from './reply-safety.mjs';
export function liveProductFacts(product,clock){
 if(product.sourceMode!=='live'||!Number.isFinite(Date.parse(product.sourceAt))||Date.parse(product.sourceAt)>clock||clock-Date.parse(product.sourceAt)>300000)return [];
 const body=String(product.description||'').replace(/<[^>]+>/g,' ');if(!safeKnowledgeContent(body))return [];
 const n=normalize(body),facts=[];
 const pob=n.match(/(?:fazladan|ek olarak|dahil|icermektedir|icerir)?\s*(\d{1,2})\s*(?:adet )?pob(?: pc| photocard| fotokart)?/);
 if(pob&&Number(pob[1])>0&&Number(pob[1])<=50)facts.push({kind:'pob',text:'Ürün açıklamasında '+Number(pob[1])+' adet POB / fotokart bulunduğu belirtiliyor.'});
 if(/\brandom\b|rastgele/.test(expand(product.title)+' '+n))facts.push({kind:'random',text:'Bu ürün RANDOM / rastgele versiyon olarak listeleniyor; bu ilan için belirli üye seçimi doğrulanmış değil.'});
 return facts;
}
