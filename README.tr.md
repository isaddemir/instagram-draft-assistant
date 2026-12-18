# Instagram DM taslak asistanı

Asistan, Instagram’dan gelen Türkçe mesajları konuşma içinde grupluyor, ilgili ürün veya mağaza bilgisini buluyor ve mağaza yetkilisinin incelemesi için taslak hazırlıyordu.

~~~mermaid
flowchart LR
    A["Gelen konuşma"] --> B["Mesaj kuyruğu ve konuşma bağlamı"]
    B --> C["Soru ve kaynak eşleştirmesi"]
    C --> D["Taslak ve kullanılan kaynaklar"]
    D --> E["Masaüstü panelinde yetkili incelemesi"]
~~~

## Mağazada kullanım akışı

1. Yetkili yerel panelde konuşmayı açıyordu.
2. Önerilen cevabı, dayandığı kaynakları ve varsa eksik kalan konuyu inceliyordu.
3. Taslağı düzenleyip kopyalayabiliyor veya konuşmayı devralıp Instagram üzerinden cevap verebiliyordu.

Özgün sistemde bulut tarafı bilgisayar kapalıyken de gelen mesajı alabiliyordu. Yapay zekâ soru türünü belirlemeye yardımcı olurken ürün, fiyat ve stok bilgisi güncelliği kontrol edilen katalog kayıtlarına dayanıyordu.

## İncelenebilecek kaynak dosyaları

- [Mesaj kuyruğu](src/message-queue.mjs) parçalı mesajları toplar ve konuşmanın devralınmasını izler.
- [Taslak motoru](src/draft-core.mjs) soruyu ürün ve onaylı mağaza bilgileriyle eşleştirir.
- [Kaynak doğrulama](src/product-facts.mjs) ürün kaydının hangi bilgileri desteklediğini kontrol eder.
- [Cevap kapsamı](src/reply-coverage.mjs) sorunun hangi bölümlerinin karşılandığını belirler.
- [Taslak durumu](src/draft-state.mjs) hazır, kısmi ve güncelliğini yitirmiş taslakları ayırır.

Birden fazla ürün bağlantısı içeren geliş tarihi sorularında motor geliş tarihi yerine stok ve fiyat döndürebiliyor. Bu durum, kod incelemesinde tespit edilen bir iyileştirme alanı.
