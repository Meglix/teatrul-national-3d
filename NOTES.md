# Note: ce am preluat din demo-ul Cluj Arena

Demo-ul Cluj Arena (`Meglix/ticketing-3d`) a fost **doar citit**, ca referință de stil. Nu am făcut commit-uri, branch-uri sau modificări în acel repo ori în proiectul lui de pe Vercel. Acest proiect are repo și proiect Vercel proprii.

| Aspect | Ce am preluat | Ce e diferit aici |
|---|---|---|
| **Biblioteca 3D** | Vite + React 19 + three.js + @react-three/fiber, drei (PerformanceMonitor), @react-three/postprocessing; aceleași versiuni și împărțire în chunk-uri | — |
| **Generarea locurilor** | Locuri generate din parametri, nu desenate manual; date validate la încărcare; erori afișate în română | Un script (`scripts/generate-seats.ts`) scrie **JSON separat de cod** (`public/data/sala-mare.json`), pe care aplicația îl încarcă la runtime. Geometria e o potcoavă (`src/hall/horseshoe.ts`), nu un stadion |
| **Randarea locurilor** | `InstancedMesh`, o culoare per instanță = starea locului; glow prin `onBeforeCompile`; două niveluri de detaliu; meshe separate pentru locul ales (auriu) și cel de sub mouse | Scaune de teatru: catifea + lemn. La intrarea în loc, toate trec lin la catifeaua reală, iar pe locurile ocupate apar siluete |
| **Mișcarea camerei** | Un singur „rig” cu mașină de stări (intro → ansamblu ↔ zbor ↔ loc); fiecare schimbare pornește un zbor din poziția curentă, deci atingerile rapide nu se blochează; easing cubic; interpolarea direcției privirii pe unghiuri (yaw/pitch), nu a punctului privit | Zborul e o curbă Bézier care **intră și iese din loc pe linia privirii spre scenă**, singura linie liberă de parapete și pereți. Intro: din fundul parterului spre scenă, apoi peste candelabru, spre vederea de ansamblu |
| **Selecția** | Pragul tap/drag, hover doar cu mouse, iertare la atingere (cel mai apropiat loc liber), Escape și butonul Back al telefonului urcă un nivel (`src/state/history.ts`, copiat și adaptat) | Trei niveluri: ansamblu → zonă (parter, lojă, balcon, galerie) → loc. Zonele au cutii de atingere orientate |
| **UI** | Panouri „de sticlă” peste canvas, mobile-first, store fără bibliotecă (`useSyncExternalStore`), aceleași acțiuni; loader, ecran de eroare / fără WebGL | Paleta teatrului (bordo, auriu, ivoriu), titluri cu serif; listă de zone; card de loc cu „Adaugă în coș” și coș simulat |
| **Atmosfera de noapte** | Buffer HDR + Bloom (prag 1.0) → ACES → SMAA → Vignette; calitate adaptivă (rezoluție, apoi efecte) | Sala întunecată, scena luminată de spoturi, candelabru și becuri calde. Luminile sălii scad automat în vederea din loc (`src/scene/look.ts`) |

## Ce NU am preluat

- Datele, logourile și textele Cluj Arena; nu există nicio legătură spre Cluj Arena în pagină.
- Efectul „speed blur” și aspectul „holografic” din vederea de ansamblu: la teatru, sala arată materiale reale, cu tăietura tip machetă.
- Modalul de checkout (aici coșul este doar simulat).
