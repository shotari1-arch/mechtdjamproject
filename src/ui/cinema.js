// ui/cinema.js - the frame of the kill cam: black bars slide in above and below, and the panels step back.
export function createCinema() {
  const frame = document.createElement('div'); let on = false;
  frame.id = 'cinema'; frame.setAttribute('aria-hidden', 'true'); document.body.append(frame);
  return ({ shot, zoom }) => { const now = !!(shot && zoom); if (now !== on) document.body.classList.toggle('cinema', on = now); };
}
