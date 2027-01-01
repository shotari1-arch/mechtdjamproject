// sim/mech.js - ruch mecha, energia, boost/hover, odrzut, HP slotow i utrata funkcji.
// 5 slotow: leftArm, rightArm, legs, torso, booster. Kazdy slot: hp i broken (hp === 0).
// leftArm/rightArm broken -> bron z tego slotu nie strzela. legs broken -> predkosc 35%, brak skoku.
// booster broken -> brak lotu/zawisu i dashu. torso broken -> porazka.
// Czysta logika: bez Canvas, document i window. Importuje tylko data/ i sim/.
export {};
