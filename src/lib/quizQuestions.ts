export interface QuizQuestion {
  id: string;
  category: 'Weapons' | 'Characters' | 'Maps' | 'Pets' | 'Tactics' | 'Mechanics';
  question: string;
  options: [string, string, string, string];
  answerIndex: number;
}

export interface ShuffledQuizQuestion {
  id: string;
  category: QuizQuestion['category'];
  question: string;
  options: string[];
  correctOptionIndex: number;
}

/**
 * 55 hard, tournament-grade Free Fire questions.
 * Each player receives a freshly shuffled subset AND shuffled option order.
 */
export const FREE_FIRE_HARD_QUESTIONS: QuizQuestion[] = [
  // --- WEAPONS (15) ---
  {
    id: 'w1',
    category: 'Weapons',
    question: 'Which sniper rifle deals extra damage against Gloo Walls with its special armor-piercing round?',
    options: ['M82B', 'AWM', 'Kar98k', 'VSK94'],
    answerIndex: 0,
  },
  {
    id: 'w2',
    category: 'Weapons',
    question: 'Which assault rifle uses AR ammo and can fire in a special Heat Mode instead of reloading?',
    options: ['Plasma', 'AUG', 'G36', 'Kingfisher'],
    answerIndex: 0,
  },
  {
    id: 'w3',
    category: 'Weapons',
    question: 'Which weapon comes with two switchable firing modes: Assault (long range) and Balance (short range)?',
    options: ['G36', 'M4A1', 'XM8', 'AN94'],
    answerIndex: 0,
  },
  {
    id: 'w4',
    category: 'Weapons',
    question: 'Which shotgun fires 2 rapid shots per burst and has a notoriously fast reload?',
    options: ['M1887', 'M1014', 'SPAS12', 'MAG-7'],
    answerIndex: 0,
  },
  {
    id: 'w5',
    category: 'Weapons',
    question: 'Which SMG can be dual-wielded using the Akimbo mode?',
    options: ['Vector', 'MP40', 'UMP', 'Thompson'],
    answerIndex: 0,
  },
  {
    id: 'w6',
    category: 'Weapons',
    question: 'Which Marksman Rifle is exclusively found in airdrops or vending upgrades and has high armor penetration?',
    options: ['SVD', 'SKS', 'AC80', 'Woodpecker'],
    answerIndex: 0,
  },
  {
    id: 'w7',
    category: 'Weapons',
    question: 'Which pistol actually fires healing darts to restore a teammate’s HP?',
    options: ['Treatment Pistol', 'Desert Eagle', 'M1873', 'G18'],
    answerIndex: 0,
  },
  {
    id: 'w8',
    category: 'Weapons',
    question: 'Which SMG is famous for its ultra-fast fire rate but cannot equip a muzzle or foregrip?',
    options: ['MP40', 'P90', 'MP5', 'MAC10'],
    answerIndex: 0,
  },
  {
    id: 'w9',
    category: 'Weapons',
    question: 'Which Marksman Rifle deals bonus damage on the second consecutive shot to the same enemy?',
    options: ['AC80', 'Woodpecker', 'SKS', 'M14'],
    answerIndex: 0,
  },
  {
    id: 'w10',
    category: 'Weapons',
    question: 'Which airdrop LMG deals increased damage while the player is crouching or prone?',
    options: ['M249', 'M60', 'Kord', 'Gatling'],
    answerIndex: 2,
  },
  {
    id: 'w11',
    category: 'Weapons',
    question: 'Which rifle comes pre-equipped with an attached 2x scope by default?',
    options: ['XM8', 'SCAR', 'Famas', 'Groza'],
    answerIndex: 0,
  },
  {
    id: 'w12',
    category: 'Weapons',
    question: 'Which shotgun fires a high-pellet 8-round drum mag and performs great in tight indoor fights?',
    options: ['MAG-7', 'M1887', 'Charge Buster', 'Trogon'],
    answerIndex: 0,
  },
  {
    id: 'w13',
    category: 'Weapons',
    question: 'Which weapon requires holding down the fire button to charge up a blast before releasing?',
    options: ['Charge Buster', 'Trogon', 'SPAS12', 'M79'],
    answerIndex: 0,
  },
  {
    id: 'w14',
    category: 'Weapons',
    question: 'Which weapon has BOTH a Shotgun mode and a Grenade Launcher mode?',
    options: ['Trogon', 'M79', 'FGL-24', 'RGS50'],
    answerIndex: 0,
  },
  {
    id: 'w15',
    category: 'Weapons',
    question: 'Which AR can be upgraded up to Level III using upgrade chips (M4A1-I, II, III)?',
    options: ['M4A1', 'Groza', 'Parafal', 'AK47'],
    answerIndex: 0,
  },

  // --- CHARACTERS (15) ---
  {
    id: 'c1',
    category: 'Characters',
    question: 'Which character’s active skill creates a protective force field dome that blocks incoming enemy damage?',
    options: ['Chrono', 'Skyler', 'Alok', 'K'],
    answerIndex: 0,
  },
  {
    id: 'c2',
    category: 'Characters',
    question: 'Which character fires a sonic wave forward that destroys Gloo Walls in its path?',
    options: ['Skyler', 'Tatsuya', 'Wukong', 'Homero'],
    answerIndex: 0,
  },
  {
    id: 'c3',
    category: 'Characters',
    question: 'Which character has the Master of All skill that switches between Jiu-jitsu and Psychology modes?',
    options: ['K', 'Alok', 'Dimitri', 'J.Biebs'],
    answerIndex: 0,
  },
  {
    id: 'c4',
    category: 'Characters',
    question: 'Which character’s passive skill restores HP when you knock down or eliminate an enemy?',
    options: ['Jota', 'Hayato', 'Kelly', 'Maxim'],
    answerIndex: 0,
  },
  {
    id: 'c5',
    category: 'Characters',
    question: 'Which character speeds up eating mushrooms and using medkits?',
    options: ['Maxim', 'Ford', 'Andrew', 'Miguel'],
    answerIndex: 0,
  },
  {
    id: 'c6',
    category: 'Characters',
    question: 'Which character turns into a bush whose cooldown resets instantly upon scoring a knock?',
    options: ['Wukong', 'Orion', 'Kenta', 'Clu'],
    answerIndex: 0,
  },
  {
    id: 'c7',
    category: 'Characters',
    question: 'Which character creates a healing zone that lets knocked teammates self-recover?',
    options: ['Dimitri', 'Olivia', 'Kapella', 'Thiva'],
    answerIndex: 0,
  },
  {
    id: 'c8',
    category: 'Characters',
    question: 'Which character releases a drone that seeks the nearest enemy within range and reduces their movement/fire speed?',
    options: ['Homer', 'Moco', 'Iris', 'A124'],
    answerIndex: 0,
  },
  {
    id: 'c9',
    category: 'Characters',
    question: 'Which character lets you dash forward rapidly in short bursts and stores up to 2 charges?',
    options: ['Tatsuya', 'Joseph', 'Kelly', 'Santino'],
    answerIndex: 0,
  },
  {
    id: 'c10',
    category: 'Characters',
    question: 'Which character’s skill increases armor penetration as their own HP decreases?',
    options: ['Hayato', 'Antonio', 'Shani', 'Luqueta'],
    answerIndex: 0,
  },
  {
    id: 'c11',
    category: 'Characters',
    question: 'Which character can tag and mark enemies shot by them so teammates can see their location?',
    options: ['Moco', 'Clu', 'Shirou', 'Maro'],
    answerIndex: 0,
  },
  {
    id: 'c12',
    category: 'Characters',
    question: 'Which character increases your damage output the farther away the enemy target is?',
    options: ['Maro', 'Rafael', 'Laura', 'Dasha'],
    answerIndex: 0,
  },
  {
    id: 'c13',
    category: 'Characters',
    question: 'Which character automatically adds a silencing effect when firing snipers and marksman rifles?',
    options: ['Rafael', 'Moco', 'Laura', 'Nairi'],
    answerIndex: 0,
  },
  {
    id: 'c14',
    category: 'Characters',
    question: 'Which character spawns a mannequin you can teleport back to after moving away?',
    options: ['Santino', 'Kenta', 'Sonia', 'Ryden'],
    answerIndex: 0,
  },
  {
    id: 'c15',
    category: 'Characters',
    question: 'Which character launches a robotic spider that slows and damages enemies caught in its web?',
    options: ['Ryden', 'Iris', 'Sonia', 'Luna'],
    answerIndex: 0,
  },

  // --- MAPS & LANDMARKS (10) ---
  {
    id: 'm1',
    category: 'Maps',
    question: 'Which classic Bermuda compound sits on the highest central hill overlooking Bimasakti Strip?',
    options: ['Peak', 'Clock Tower', 'Mill', 'Factory'],
    answerIndex: 0,
  },
  {
    id: 'm2',
    category: 'Maps',
    question: 'On which map would you find the landmarks "Refinery", "Council Hall", and "Mammoth"?',
    options: ['Kalahari', 'Purgatory', 'Alpine', 'NeXTerra'],
    answerIndex: 0,
  },
  {
    id: 'm3',
    category: 'Maps',
    question: 'Which map features the famous central "Brasilia" compound split by rivers and bridges?',
    options: ['Purgatory', 'Bermuda', 'Kalahari', 'Alpine'],
    answerIndex: 0,
  },
  {
    id: 'm4',
    category: 'Maps',
    question: 'Which map contains anti-gravity zones inside "Intellect Center" and "Grav Labs"?',
    options: ['NeXTerra', 'Alpine', 'Kalahari', 'Purgatory'],
    answerIndex: 0,
  },
  {
    id: 'm5',
    category: 'Maps',
    question: 'On Alpine, which landmark is well-known for its snowy train station and tight mid-range fights?',
    options: ['Railroad', 'Militia', 'Vantage', 'Dock'],
    answerIndex: 0,
  },
  {
    id: 'm6',
    category: 'Maps',
    question: 'Which Bermuda area sits in the far northwest corner known for high-tier loot but risky rotations?',
    options: ['Observatory', 'Sentosa', 'Cape Town', 'Rim Nam Village'],
    answerIndex: 0,
  },
  {
    id: 'm7',
    category: 'Maps',
    question: 'Which island area in Bermuda is separated from the mainland by water and linked by ziplines/bridges?',
    options: ['Sentosa', 'Shipyard', 'Plantation', 'Keraton'],
    answerIndex: 0,
  },
  {
    id: 'm8',
    category: 'Maps',
    question: 'Which Purgatory landmark features large parallel warehouses and open sniper lines across fields?',
    options: ['Fields', 'Crossroads', 'Golf Course', 'Marbleworks'],
    answerIndex: 0,
  },
  {
    id: 'm9',
    category: 'Maps',
    question: 'Which desert map has no swimming rivers and relies heavily on vertical high-ground battles?',
    options: ['Kalahari', 'Bermuda', 'Purgatory', 'Alpine'],
    answerIndex: 0,
  },
  {
    id: 'm10',
    category: 'Maps',
    question: 'Which NeXTerra landmark features moving turbine structures and futuristic bridges?',
    options: ['Turbine', 'Farmtopia', 'Deca Square', 'Plazaria'],
    answerIndex: 0,
  },

  // --- PETS (7) ---
  {
    id: 'p1',
    category: 'Pets',
    question: 'Which pet periodically generates free Gloo Walls in your backpack if you have fewer than the limit?',
    options: ['Mr. Waggor', 'Falco', 'Ottero', 'Rockie'],
    answerIndex: 0,
  },
  {
    id: 'p2',
    category: 'Pets',
    question: 'Which pet increases gliding speed when skydiving and diving speed after the parachute opens?',
    options: ['Falco', 'Beaston', 'Dreki', 'Detective Panda'],
    answerIndex: 0,
  },
  {
    id: 'p3',
    category: 'Pets',
    question: 'Which pet increases the throwing distance of grenades, flashbangs, and Gloo Walls?',
    options: ['Beaston', 'Mr. Waggor', 'Robo', 'Spirit Fox'],
    answerIndex: 0,
  },
  {
    id: 'p4',
    category: 'Pets',
    question: 'Which pet reduces the cooldown time of your equipped active character skill?',
    options: ['Rockie', 'Agent Hop', 'Finn', 'Arvon'],
    answerIndex: 0,
  },
  {
    id: 'p5',
    category: 'Pets',
    question: 'Which pet detects nearby enemies using medkits within a certain radius?',
    options: ['Dreki', 'Shiba', 'Dr. Beanie', 'Sensei Tig'],
    answerIndex: 0,
  },
  {
    id: 'p6',
    category: 'Pets',
    question: 'Which pet grants extra EP every time the safe zone shrinks?',
    options: ['Agent Hop', 'Ottero', 'Spirit Fox', 'Zasil'],
    answerIndex: 0,
  },
  {
    id: 'p7',
    category: 'Pets',
    question: 'Which pet adds an extra protective shield HP layer directly to your Gloo Walls?',
    options: ['Robo', 'Mr. Waggor', 'Flash', 'Yeti'],
    answerIndex: 0,
  },

  // --- MECHANICS & TACTICS (8) ---
  {
    id: 't1',
    category: 'Mechanics',
    question: 'What is the maximum standard HP bar of a Free Fire player without extra shield skills or booster vests?',
    options: ['200 HP', '150 HP', '250 HP', '100 HP'],
    answerIndex: 0,
  },
  {
    id: 't2',
    category: 'Mechanics',
    question: 'Which utility item permanently reveals enemies’ positions inside a smoke area when scanned?',
    options: ['Hit List / UAV', 'Gloo Melter', 'Flash Freeze', 'Mini Turret'],
    answerIndex: 0,
  },
  {
    id: 't3',
    category: 'Mechanics',
    question: 'Which grenade melts and destroys enemy Gloo Walls continuously over time?',
    options: ['Gloo Melter', 'Smoke Grenade', 'Flashbang', 'Flash Freeze'],
    answerIndex: 0,
  },
  {
    id: 't4',
    category: 'Mechanics',
    question: 'Which tactical gadget lets players launch themselves quickly onto high roofs or mountains?',
    options: ['Grappling Hook', 'Launch Pad', 'Gloo Maker', 'Repair Kit'],
    answerIndex: 1,
  },
  {
    id: 't5',
    category: 'Mechanics',
    question: 'In a standard Clash Squad match, how many rounds must a team win to claim victory?',
    options: ['4 rounds', '5 rounds', '6 rounds', '7 rounds'],
    answerIndex: 0,
  },
  {
    id: 't6',
    category: 'Tactics',
    question: 'What does a "Revival Point" require you to do in Battle Royale to bring back eliminated teammates?',
    options: ['Hold inside the circle until capture completes', 'Kill 3 enemies instantly', 'Pay 1000 FF Coins', 'Reach top 5 alive'],
    answerIndex: 0,
  },
  {
    id: 't7',
    category: 'Tactics',
    question: 'Which utility item creates a chilly zone that slows movement and deals continuous tick damage inside?',
    options: ['Flash Freeze', 'Smoke Grenade', 'Gloo Melter', 'Flashbang'],
    answerIndex: 0,
  },
  {
    id: 't8',
    category: 'Mechanics',
    question: 'Which weapon attachment specifically increases stability and reduces vertical recoil on ARs?',
    options: ['Foregrip', 'Magazine', 'Muzzle', 'Silencer'],
    answerIndex: 0,
  },
];

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

function fisherYatesShuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks `count` unique hard questions in a fresh random order
 * AND shuffles each question's 4 answer options independently per player.
 */
export function pickShuffledQuizQuestions(count = 10): ShuffledQuizQuestion[] {
  const safeCount = Math.max(1, Math.min(FREE_FIRE_HARD_QUESTIONS.length, Math.round(count)));
  const selected = fisherYatesShuffle(FREE_FIRE_HARD_QUESTIONS).slice(0, safeCount);
  return selected.map((q) => {
    const indexed = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.answerIndex,
    }));
    const shuffledOptions = fisherYatesShuffle(indexed);
    return {
      id: q.id,
      category: q.category,
      question: q.question,
      options: shuffledOptions.map((o) => o.text),
      correctOptionIndex: shuffledOptions.findIndex((o) => o.isCorrect),
    };
  });
}

/**
 * Speed + Accuracy scoring formula:
 * - Wrong or timed out: 0 pts
 * - Correct: 100 base points + up to 100 speed bonus based on remaining time
 */
export function calculateQuizQuestionScore(
  isCorrect: boolean,
  timeTakenMs: number,
  maxSecondsPerQuestion: number
): number {
  if (!isCorrect) return 0;
  const maxMs = Math.max(1000, maxSecondsPerQuestion * 1000);
  const clamped = Math.max(0, Math.min(maxMs, timeTakenMs));
  const speedRatio = 1 - clamped / maxMs;
  const speedBonus = Math.round(speedRatio * 100);
  return 100 + speedBonus;
}

export function formatQuizTimeSec(ms: number): string {
  const sec = Math.max(0, Number(ms) || 0) / 1000;
  return `${sec.toFixed(2)}s`;
}
