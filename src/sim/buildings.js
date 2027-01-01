// sim/buildings.js - wspolna siatka komorek 2D (CELL = 28 px, max 14 komorek wysokosci).
// Materialy: 1 = FRAME (konstrukcja), 2 = EXPLOSIVE (wybucha z opoznieniem 0.08 s, reakcje lancuchowe).
// recomputeSupport(): BFS z kosztem przewieszenia (cantilever) - w gore koszt 0, w bok +1, w dol tylko przy koszcie 0 (koszt 2),
// CANTILEVER_LIMIT = 2. Komorki bez podpory spadaja jako FallingDebris (damage = 35 + height * 6),
// po upadku tylko decal w groundDecals, zero kolizji z lezacym gruzem.
// Uruchamiane tylko, gdy jakas komorka spadnie do 0 HP.
export {};
