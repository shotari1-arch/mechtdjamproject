// data/training.js - the training fight against one elite: what every freeze frame says and what the player does next. Pure
// data, no imports. The order is the order of the fight; sim/training.js runs it, ui/training.js shows it.
//   title, text  of the freeze frame. {fire} {second} {dash} {strike} {skill}: the key, or the button on a touch screen
//   spot         what it points at: 'elite', 'part' (the marked one), 'pips' over the elite, 'mech'
//   lead         what the player reads before it; task: what there is to do after it, with the event that completes it
//   delay        [s] between its cue and the freeze, so that the picture shows what the text is about

export const TRAINING = {
  elite: 'mauler', distance: 360, first: 'leftLeg', // the part that is marked first: its loss is the easiest to see
  near: 300, patience: 5, // [px], [s]: the elite is close enough for a freeze frame, or this much time has passed
  mercy: 9,               // [s] without success after which every hit on the chest counts for the marked part
  blows: 2,               // strikes to land
  guard: 0.4,             // [s] a freeze frame cannot be closed by what was pressed in the heat of the fight
  floor: 0.8,             // share of the armor of the player's chest that nothing takes away
  rest: 1.4,              // [s] from the last blow to the summary
  clear: 36,              // no buildings left of this column: the arena
  steps: [
    { id: 'parts', spot: 'pips', delay: 0.5, title: 'Six parts, six shields',
      text: 'An elite is built like you: two arms, two legs, a head and a chest. Each has a shield of its own over its own armor. Above it are five pips and a bar for the chest: blue means the shield still holds.',
      lead: 'An elite walks up to you.', task: 'Break the shield of the marked leg: aim at it and hold {fire}', done: 'SHIELD_BROKEN' },
    { id: 'breach', spot: 'part', delay: 0.1, title: 'Shield broken',
      text: 'The flash and the orange pip tell you: this part has only its armor left. The hit that breaks a shield stops there; the next ones cut into metal. Stay on the same part, damage spread over the whole machine is wasted.',
      task: 'Tear that part off', done: 'PART_LOST' },
    { id: 'lost', spot: 'part', delay: 0.45, title: 'Part lost',
      text: 'A part that is gone takes its use along. {lost} Your mech plays by the same rules: every leg is half of your speed and of your energy, an arm is its weapon, the head is your skill. Without the chest it is over.' },
    { id: 'telegraph', spot: 'elite', delay: 0.16, title: 'It is about to strike',
      text: 'The cross of light announces every blow. This is the moment to dash: it costs energy, and a lost leg halves what you have of that. Close to the elite a dash also answers the blow: it throws the elite back and costs it a part.',
      lead: 'Stay close. It is going to strike.', task: 'Press {dash} now', done: 'DASH' },
    { id: 'slow', spot: 'mech', delay: 0.13, title: 'Slow time',
      text: 'The dash does not make you faster, it slows down everything else: enemies and their shots crawl at a quarter of their speed while you walk, jump and fire at yours. It lasts less than a second. Use it to step out of a shot or to get in a few free hits.' },
    { id: 'strike', spot: 'mech', delay: 0.2, title: 'Strike',
      text: 'Every Core can simply hit, with whatever it has for a fist. It is short and weak, but it needs no energy and no loaded gun, and it works even without arms. Use it to finish a part, or when nothing else is left. Look for the sparks: they mean that you reached it.',
      task: 'Walk up to the elite and hit it twice with {strike}', done: 'HIT_ENEMY' },
    { id: 'weak', spot: 'elite', delay: 0.5, title: 'Where it hurts',
      text: 'The chest is its life, and has the thickest shield. The arms are its blows, the legs its speed, the head its skill: take what bothers you most, or go straight for the chest. An orange pip is always the quickest way in, and right after a blow it stands still for a moment.',
      task: 'Destroy it. It fights back now. Skill: {skill}', done: 'DEATH' },
  ],
  // What happens to the player is explained the first time it happens in the last part of the fight.
  asides: {
    hit: { spot: 'mech', title: 'Your shield took that', text: 'Your parts have shields as well, shown in the panel: blue is the shield, grey the armor under it. Leave a part alone for five seconds and its shield comes back. A broken shield takes fourteen.' },
    loss: { spot: 'mech', title: 'You lost a part', text: '{lost} You can still fight. Keep the rest out of its reach, and remember the strike: it never runs out.' },
  },
  // Of the elite and of the player alike; the second one is for the player.
  loss: {
    leftArm: ['The arm took its blow along.', 'Your left arm is gone, and its weapon with it.'],
    rightArm: ['The arm took its blow along.', 'Your right arm is gone, and its weapon with it.'],
    leftLeg: ['On one leg it has half of its speed; the small engine at its hip keeps it upright.', 'One leg is half of your speed and half of your energy. The small engine at the hip keeps you upright.'],
    rightLeg: ['On one leg it has half of its speed; the small engine at its hip keeps it upright.', 'One leg is half of your speed and half of your energy. The small engine at the hip keeps you upright.'],
    head: ['Without its head it cannot use its skill.', 'Without the head you have no skill any more.'],
    chest: ['', ''],
  },
  end: { title: 'Training complete', text: 'One part at a time, dash when it announces a blow, strike when the guns are empty.' },
};
