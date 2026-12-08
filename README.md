# Sala Mare · Vezi locul tău (demo)

Vizualizare 3D a Sălii Mari a Teatrului Național „Lucian Blaga” Cluj-Napoca, sala folosită și de Opera Națională Română Cluj-Napoca. Alegi o zonă, apoi un loc, și vezi scena exact din locul acela.

> **Demo – vizualizare orientativă, neafiliată oficial.** Geometria, numerotarea și prețurile sunt estimate ([ASSUMPTIONS.md](ASSUMPTIONS.md)), iar disponibilitatea este simulată.

![Telefon: ansamblu, zonă, loc](screenshots/phone-3-seat.jpg)

## Ce face

1. **Vedere de ansamblu**: scenă, parter, loje pe două ranguri, balcon și galerii, colorate pe categorii de preț. Se poate roti și apropia.
2. **Zone**: atingi o zonă din sală sau o alegi din listă, iar camera zboară lin spre ea.
3. **Locuri**: fiecare loc are rând și număr. Cele disponibile sunt colorate, cele indisponibile gri.
4. **Priveliștea din loc**: camera stă la ochiul spectatorului și privește centrul scenei, cu obstrucțiile din geometrie (parapete, pilaștri, pereții lojelor, unghi, distanță, spectatorii din față). Poți trage pentru a privi în jur.
5. **Cardul locului**: zonă, rând, loc, preț și „Adaugă în coș” (simulat).

## Locuri (895, în 37 de zone)

| Zonă | Locuri |
|---|---|
| Parter stânga / dreapta | 184 + 184 |
| Loje Rang I (centrală 10 + 14 × 6) | 94 |
| Loje Rang II (centrală 10 + 14 × 6) | 94 |
| Balcon central | 151 |
| Balcoane laterale stânga / dreapta | 69 + 69 |
| Galerii stânga / dreapta | 25 + 25 |

Capacitatea oficială este de 928 de locuri; diferența e explicată în [ASSUMPTIONS.md](ASSUMPTIONS.md).

## Date

- `public/data/sala-mare.json`: toate locurile, separat de cod. Fiecare loc are cod unic (`PARTER-S-R05-L12`, `LOJA-R1-D-03-L2`, `BALCON-C-R04-L08`), zonă, rând, număr, categorie, preț, stare (`available` / `unavailable`), poziție 3D și orientare.
- Fișierul este generat de `scripts/generate-seats.ts` din dimensiunile din `src/hall/spec.ts`, cu `npm run data`. Poate fi înlocuit cu un export real în același format, fără schimbări de cod. Aplicația îl validează la încărcare.
- `src/data/availabilityProvider.ts`: adaptorul de disponibilitate.
  - Acum: `demoJsonProvider`, cu stările simulate din JSON, stabile la reîncărcare.
  - Pentru un sistem real: `createHttpProvider({ url, parse })`, apelat printr-un proxy pe server; nu se pun chei în browser.

## Comenzi

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

```bash
npm test
```

```bash
npm run smoke
```

- `npm run build`: verifică tipurile și construiește `dist/`. JSON-ul se regenerează separat, cu `npm run data`; un test verifică că fișierul din repo corespunde generatorului.
- `npm test`: generatorul, validarea, disponibilitatea, matematica camerei.
- `npm run smoke`: după build, parcurge cap-coadă pe 375×812 și 1440×900 (zonă → loc → coș) și salvează capturi în `screenshots/`. Are nevoie de Playwright instalat.

Parametri utili în URL: `?quality=low|medium|high`, `?dpr=1`.

## Structură

```
src/hall/      dimensiuni (spec.ts), curba potcoavei, generatorul de locuri
src/data/      tipuri, încărcare + validare JSON, availabilityProvider, indexul sălii
src/scene/     arhitectura procedurală, materiale/texturi, locuri, cortină, candelabru, lumini, efecte
src/camera/    poze (ansamblu, zonă, loc), zboruri Bézier, rig-ul camerei
src/ui/        interfața în română (antet, legendă, listă zone, card loc, coș)
src/state/     store + sincronizarea cu butonul Back
```

Vezi și [NOTES.md](NOTES.md) (ce s-a preluat din demo-ul Cluj Arena) și [CREDITS.md](CREDITS.md) (surse; nicio fotografie inclusă).
