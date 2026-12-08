# Presupuneri și estimări

Nu există public un plan cu cote al Sălii Mari și nici lista oficială a locurilor. Tot ce urmează este **estimat**, cu metoda notată lângă. Numerele de geometrie sunt toate în [`src/hall/spec.ts`](src/hall/spec.ts), iar datele generate în [`public/data/sala-mare.json`](public/data/sala-mare.json).

Convenție: **Stânga/Dreapta sunt din perspectiva spectatorului cu fața spre scenă**, ca pe harta oficială. În model, +x = Dreapta, −x = Stânga.

## Ce este sigur (din surse)

| Fapt | Sursă |
|---|---|
| Sala are parter, două ranguri de loje și un al treilea nivel (balcon + galerii), în formă de potcoavă | harta oficială a Operei (`images.operacluj.ro/2016/07/sala-bilete.jpg`), turul virtual al teatrului |
| Parterul are **17 rânduri** | numărate pe harta oficială; lista de prețuri a Operei menționează „rows 15–17” |
| Lojele sunt numerotate **1–7 stânga, 1–7 dreapta + loja centrală**, pe Rangul I și pe Rangul II | lista de prețuri a Operei (operacluj.ro/en/tickets) |
| Balconul central are **cel puțin 10 rânduri**; balcoanele laterale au rândurile 1–2 la o categorie mai bună | aceeași listă („central balcony, rows 4–10”, „left balcony, rows 1–2”) |
| Categoriile și prețurile de bază ale Operei (I 120, II 90, III 75, IV 60, V 40 lei; loje: locurile din spate mai ieftine) | aceeași listă, stagiunea 2024–2025 |
| Capacitate oficială: **928 de locuri** (Wikipedia EN și pagina Operei de pe Wikipedia RO); pagina RO a teatrului spune „1000 de locuri” | Wikipedia |
| Arhitecți Fellner & Helmer, inaugurat în 1906 | Wikipedia |

## Capacitatea modelului: 895 față de 928

Modelul are **895 de locuri** (parter 368, Rang I 94, Rang II 94, balcon și galerii 339), adică cu 33 mai puține decât cifra oficială. Diferența vine probabil din locuri pe care nu le-am putut verifica:
- lojele de avanscenă (desenate pe hartă, dar absente din lista de prețuri), modelate doar ca arhitectură, fără locuri;
- strapontine sau locuri suplimentare;
- un număr real de locuri pe rând diferit de estimare.

Numărul de locuri pe rând rezultă din geometrie: pasul locului împărțit în lungimea rândului, oprit la culoarele laterale. **Nu e numărat loc cu loc de pe hartă.**

## Geometrie (toate estimate)

| Element | Valoare | Cum am estimat |
|---|---|---|
| Potcoava (linia parapetelor) | semicerc R = 8,2 m, centru la 12,4 m de portal, laturi ușor convergente (5°) | forma potrivită pe conturul lojelor de pe harta oficială; scara fixată din numărul de locuri pe rând × pasul de 0,6 m |
| Portal | 10 m lățime, 8,4 m înălțime, scena la +1,1 m | proporții din turul virtual și din fotografii (consultate, nu incluse) |
| Groapa orchestrei | între avanscenă și rândul 1, fundul la −2,1 m | estimare uzuală pentru o sală de operă de această mărime |
| Parter | rândul 1 la 23 m de centrul arcelor, pas între rânduri 0,9 m, pantă 7 cm/rând, loc 0,6 m, culoar central și laterale de 1,2 m | valori tipice; culoarul central apare pe hartă |
| Rândurile 1–2 | maximum 7, respectiv 8 locuri pe jumătate | pe hartă primele rânduri sunt vizibil mai scurte |
| Înălțimea nivelurilor (podea) | Rang I 3,6 m, Rang II 6,7 m, nivelul 3 la 9,8 m; plafon 17 m | proporții din turul virtual; distanța tipică între niveluri ~3,1 m |
| Loje | 2,6 m lățime, 2,3 m adâncime, 3 + 3 locuri (centrala 5 + 5) | lățimea rezultă din cele 7 loje pe latură; numărul de locuri e estimat |
| Pereții dintre loje | înălțime completă în spate; în primii 0,85 m din spatele parapetului doar la înălțimea parapetului | estimare: lasă rândul din față să vadă scena pe lângă perete. Pilaștrii aurii de la parapet rămân pe toată înălțimea |
| Balcon central | 10 rânduri, pas 0,85 m, treaptă 0,38 m, loc 0,55 m | „rows 4–10” din lista Operei; treapta e estimată |
| Balcoane laterale | 8 rânduri | estimare |
| Galerii laterale | 2 rânduri, întrerupte de o ieșire | estimare după hartă |
| Harta: 9 segmente pe latură, lista: lojele 1–7 | Am păstrat 7 loje numerotate, plus lojele de avanscenă doar ca arhitectură. | De verificat pe planul real |

## Numerotare (estimată, de verificat)

- **Parter**: locul 1 e lângă culoarul central, numerele cresc spre pereți, separat pe Stânga și Dreapta. Cod: `PARTER-S-R05-L12`.
- **Loje laterale**: loja 1 e lângă scenă, loja 7 spre centru. În lojă, locurile 1–3 sunt în rândul 1 (față), începând dinspre scenă, iar 4–6 în rândul 2. Cod: `LOJA-R1-D-03-L2`.
- **Loja centrală**: locurile 1–5 în față, 6–10 în spate, de la stânga la dreapta. Cod: `LOJA-R1-C-L4`.
- **Balcon central**: de la stânga la dreapta. Cod: `BALCON-C-R04-L08`.
- **Balcoane laterale și galerii**: de la axa sălii spre scenă. Coduri: `BALCON-S-R02-L05`, `GALERIE-D-R01-L10`.

## Prețuri și categorii

- Se folosesc **prețurile de bază ale Operei** (stagiunea 2024–2025). Al doilea preț din listă („depinde de distribuție”) este ignorat.
- **Teatrul Național are alte prețuri** (20–60 lei, pe 5 niveluri, conform paginii de bilete). Dacă demo-ul se folosește pentru teatru, se schimbă doar prețurile din JSON.
- Repartizarea pe categorii urmează lista Operei. Două completări sunt deduse:
  - **rândul 9 din parter** nu apare în listă și l-am pus la categoria III;
  - **rândurile 1–3 din balconul central** sunt la categoria III, pentru că lista pune rândurile 4–10 la IV.
- Locurile din spatele lojelor au prețul „back seats” (ex. 90 lei în loc de 120).

## Disponibilitate

Este **simulată** (seed 1906), stabilă la reîncărcare:
- pe fiecare zonă se vând 25–45% din locuri, în grupuri de 1–4, cu preferință pentru față și culoar;
- o parte din loje sunt vândute integral sau parțial.

Nu provine din niciun sistem de ticketing. Adaptorul [`src/data/availabilityProvider.ts`](src/data/availabilityProvider.ts) arată unde se conectează unul real.

## Priveliștea din loc

- Ochiul spectatorului: 1,15 m deasupra podelei locului, 8 cm în spatele centrului scaunului.
- Punctul privit: centrul scenei, la 2,8 m înălțime (fața unui actor), la 3,5 m în spatele portalului.
- În **rândul 1 al lojelor, balconului și galeriilor**, spectatorul e considerat **ușor aplecat în față**, cum se stă la parapet: 0,30 m (galerii 0,35 m) înainte și 8 cm mai sus.
- Obstrucțiile vin din geometria modelului: parapete, pilaștri, pereți dintre loje, draperii, consola nivelului de deasupra și unghiul pereților portalului. **Nu sunt validate cu fotografii din locurile respective.**
- Pe locurile indisponibile apar **siluete generice de spectatori**, ca ilustrare.
- Distanța, unghiul („frontală”, „laterală”…) și notele din cardul locului sunt calculate din model, deci tot estimări.

## Aspect

- Decorul de pe scenă (fundal pictat cu arcade, două coloane) e generic și nu reproduce un spectacol real.
- Plafonul pictat, damascul, balustradele, frizele și candelabrul sunt **generate procedural**. Evocă stilul sălii, nu îl copiază.
- În vederea de ansamblu, plafonul, peretele portalului, rama aurită și cortina se ascund când camera e deasupra lor, ca la o machetă deschisă.

## Ce date reale ar trebui cerute

1. **Planul sălii cu cote** (DWG/PDF): plan pe fiecare nivel și secțiune longitudinală, cu înălțimile nivelurilor, parapetelor și scenei.
2. **Lista oficială a locurilor**, ca export din sistemul de ticketing (Entertix pentru teatru, Bilete.ro pentru Operă): zonă, rând, loc, categorie. Se importă în același format JSON.
3. **Numerotarea reală**: sensul numerelor pe rând și în loje, plus lojele de avanscenă (se vând sau nu?).
4. **Fotografii din locuri-cheie**, ca să validăm priveliștea, de exemplu:
   - parter rândurile 1, 9 și 17 (centru și margine);
   - loja 1 și loja 7, Rang I și Rang II, rândul 1 și rândul 2;
   - loja centrală;
   - balcon central rândurile 1 și 10;
   - balcon lateral;
   - galerie, lângă scenă.
5. **Prețurile pe spectacol** și regula „distribuție” (al doilea preț).
6. **Un API de disponibilitate** (sau un export periodic) pentru adaptorul `availabilityProvider`.
