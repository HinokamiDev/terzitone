# Terzitone

**Marka rengini yapıştır. Rengin aynen kalır, okunmadığı yere tek ton eklenir.** Açık ve koyu sayfa için CSS değişkenleri, Tailwind teması, tasarım değişkenleri ve yapay zekâ aracın için bir `DESIGN.md` alırsın.

**[Rengini dene](https://terzitone.designedbyburak.com/tr/)** | [English](README.md)

Fikri beğendiysen bir yıldız, başkalarının da bulmasına yardım eder.

![Siteye sırayla dört renk yazılıyor. Sayfa her rengi giyiyor, okunmayan bağlantı, ikon ve düğmeler düzeliyor](.github/demo.gif)

## Dene

```sh
npx terzitone "#ffd400" --lang tr
```

`colors/` klasörüne altı dosya yazar: `colors.css`, `tailwind.css`, `tokens.json`, `DESIGN.md`, matbaaya verilecek `card.html` ve Adobe programları için `swatches.ase`. Rengi değil, yerini yaz:

```css
@import './colors/colors.css';

a {
  color: var(--color-link);
}
button {
  background: var(--color-button);
  color: var(--color-button-text);
}
```

## Farkı ne

- **Rengin hiç değişmez.** Girdiği gibi çıkar.
- **Az yeni renk ekler.** [Simple Icons](https://simpleicons.org)'taki 2.792 marka renginde, beyaz ve siyaha yakın sayfada, %95'ine tek yeni marka tonu yetti. Kalanına iki ton gerekti. Her yer kontrast sınırını geçti.
- **Yeni ton, okunanların en yakınıdır.** Hazır bir listeden koyu basamak seçmez; rengin çevresini arar, farkı gözün gördüğü gibi ölçer (CIEDE2000).
- **Nedenini söyler.** Eklenen her marka tonunun yanında onu gerekli kılan sayı yazar.
- **Ayrılması gereken ayrılır.** Basılı düğme düğmeye benzemez; hata, tamam, uyarı ve bilgi renk körü gözde de karışmaz.

## Kâğıtta

Baskı, ekrandaki her rengi veremez. Terzitone her renk için kuşe kâğıda uygun CMYK değerini verir ve rengin kâğıtta ne kadar değişeceğini söyler. Hesap formülle değil, serbest FOGRA39 profiliyle yapılır. Matbaandan aldığın değerler varsa `brand.json` içine yaz, aynen kalır:

```json
"print": { "brand": { "cmyk": [0, 78, 78, 0], "spot": "spot renginin adı" } }
```

Bu bir hesaptır, basılı prova değildir. Kuşe olmayan kâğıdı kapsamaz. Spot renk numarası uydurmaz.

## Markayı bozan yeri bul

```sh
npx terzitone check https://example.com --lang tr
```

Sayfayı bilgisayarındaki Chrome'da açık ve koyu, geniş ve dar açar; zor okunan her yazıyı, ikonu ve düğmeyi, yerine kullanılacak tonla birlikte yazar. Yanında `brand.json` varsa sana ait olmayan renkleri de bulur. Resim ve geçiş üstündeki yazıyı ölçmez, sayısını söyler; onlara kendin bak.

Marka dosyası, kodla kullanım ve sınırları [İngilizce sayfada](README.md) ayrıntılı.

## Lisans

[MIT](LICENSE). Bununla yaptığın renkler senindir.
