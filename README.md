# mechtdjamproject

Gra na Asmongold's AI Game Jam: mech survivor + obrona hangaru w czasie rzeczywistym. Mech z wymiennych części walczy z falami skażonych przez cyberplagę, a wspólny złom finansuje części mecha i obronę bazy.

- Start pracy: **2027-01-01** (repozytorium założone pierwszego dnia okna jamu; historia commitów dokumentuje przebieg prac)
- Stack: natywne ES Modules bez build-stepu, Canvas + overlay HTML, symulacja w stałym kroku 1/60
- Architektura: twardy rozdział `src/sim/` (czysta logika, bez DOM/Canvas) od `src/render/` i `src/ui/`; dane gry w `src/data/`

Struktura katalogów i kontrakty modułów: patrz nagłówki plików w `src/`.
