// render/mechRig.js - analityczne 2-bone IK (twierdzenie cosinusow, bez solverow iteracyjnych).
// Wejscie: biodro, cel stopy, L1, L2, bendDir (1 ciezkie/ludzkie, -1 ptasie).
// Krok proceduralny po elipsie od mech.vx; ladowanie: impuls biodra na tlumionej sprezynie + event HEAVY_LAND.
// Zlamane nogi: nizsze biodro, krok jednej nogi -50%. Czesci rysowane z danych (sylwetka + kolor, bez napisow).
export {};
