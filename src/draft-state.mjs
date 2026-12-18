// Shared by the API and UI: completing evaluation is not the same as a reply.
export function conversationDraftState(c={}){
 const d=c.draft,q=c.queue;
 if(q?.state==='held')return 'held';
 if(q?.state==='processing')return 'processing';
 if(q?.state==='waiting')return 'waiting';
 if(c.draftUnavailable)return 'human';
 if(!d)return 'missing';
 if(d.decision==='human'||d.suppressed)return 'human';
 if(['paused','no_reply'].includes(d.decision))return d.decision;
 if(!['draft','clarify'].includes(d.decision)||!String(d.reply||'').trim())return 'missing';
 const created=Date.parse(d.createdAt),last=Date.parse((c.messages||[]).findLast(m=>m.role==='customer')?.at);
 if(!Number.isFinite(created)||Number.isFinite(last)&&created<last)return 'stale';
 if(d.requiresReview||d.coverage?.requiresReview)return 'partial';
 return 'ready';
}
export function canAutoSendDraft(draft){return !!draft&&['draft','clarify'].includes(draft.decision)&&!!String(draft.reply||'').trim()&&!draft.suppressed&&!draft.requiresReview&&draft.autoSendAllowed===true&&draft.coverage?.version===1&&draft.coverage.complete===true&&draft.coverage.autoSendAllowed===true&&Array.isArray(draft.coverage.items)&&draft.coverage.items.every(i=>i.status==='answered');}
export function draftResultNotice(c){
 const state=conversationDraftState(c);
 return state==='partial'?'Kısmi taslak; eksik sorular var. Otomatik gönderim engelli.':state==='ready'?'Taslak hazır; müşteriye gönderilmedi.':state==='human'||state==='held'?'Cevap metni oluşturulmadı; inceleme gerekiyor.':state==='no_reply'?'Mesaj değerlendirildi; cevap gerekmiyor.':state==='paused'?'Asistan duraklatıldı; taslak oluşturulmadı.':state==='stale'?'Yeni mesaj var; eski taslak güncel değil.':state==='waiting'||state==='processing'?'Mesaj grubu henüz değerlendiriliyor; taslak hazır değil.':'Kullanılabilir taslak oluşturulmadı; karar ve kaynakları inceleyin.';
}
export function queuePresentation(c){
 const state=conversationDraftState(c),reason=c.draftUnavailable||c.draft?.reasons?.filter(Boolean).join(' ');
 if(state==='partial')return {title:'Kısmi taslak · İnceleme gerekiyor',detail:'Tüm sorular cevaplanmadı. Metni inceleyebilirsiniz; otomatik gönderim engelli.'};
 if(state==='ready')return {title:'Cevap taslağı hazır',detail:'Metin aşağıda. Müşteriye gönderilmedi.'};
 if(state==='human')return {title:'Cevap metni oluşturulmadı',detail:reason||'Yeterli doğrulanmış bilgi bulunamadı; yetkili incelemesine ayrıldı.'};
 if(state==='no_reply')return {title:'Cevap gerekmiyor',detail:reason||'Mesaj değerlendirildi; yeni cevap hazırlanmadı.'};
 if(state==='paused')return {title:'Taslak oluşturulmadı',detail:'Asistan duraklatıldı; devam ettikten sonra yeniden deneyebilirsiniz.'};
 if(state==='stale')return {title:'Önceki taslak güncel değil',detail:'Taslak hazırlandıktan sonra yeni müşteri mesajı geldi. Yeniden değerlendirme gerekiyor.'};
 return {title:'Cevap taslağı yok',detail:reason||'Henüz kullanılabilir bir cevap metni hazırlanmadı.'};
}
