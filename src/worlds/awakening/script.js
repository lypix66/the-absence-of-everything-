// THE ABSENCE OF EVERYTHING — Monde I : L'Éveil
// Writing rules: no quotations, no aphorisms for their own sake. The Witness
// contradicts itself, admits it may be wrong, answers questions with the
// player's own habits. Silence is a valid line and is answered.

export const W = 'Le Témoin';

export const INTRO = [
  { text: 'Il y a eu un dernier battement.', hold: 3400 },
  { text: 'Puis plus rien.', hold: 3000 },
  { text: 'Et pourtant —', hold: 2600 },
];

// ---------- First meeting ----------
export const MEET = {
  open: [
    'Tu t\'es réveillé plus tôt que les autres. Ou plus tard. Ici, ça revient au même.',
  ],
  choices: [
    {
      text: 'Où suis-je ?',
      reply: [
        'Tu poses la question comme s\'il fallait forcément un « où ».',
        'Tu es là où tes yeux s\'ouvrent. C\'est déjà beaucoup, pour quelqu\'un qui n\'a plus de paupières.',
      ],
    },
    {
      text: 'Je suis mort ?',
      reply: [
        'Mort, c\'est un mot de vivant. Il décrit un départ vu depuis le quai.',
        'Personne n\'a jamais décrit l\'arrivée. Ce n\'est pas faute d\'avoir essayé.',
      ],
    },
    {
      text: 'Qui es-tu ?',
      reply: [
        'Celui qui regarde.',
        'Enfant, tu croyais que quelqu\'un te voyait même dans le noir. Je suis peut-être ce quelqu\'un.',
        'Ou seulement l\'habitude que tu en avais.',
      ],
    },
  ],
  silence: [
    { pause: 2200 },
    'Bien.',
    'La plupart parlent tout de suite. Ils ont peur que le silence soit la réponse.',
  ],
  close: [
    'Il reste des choses de toi, ici. Pas beaucoup. Des éclats.',
    'Ils ne se voient pas les yeux ouverts.',
    'Ferme les yeux. Ce n\'est pas plus sombre qu\'avant ta naissance — et tu ne t\'en es jamais plaint.',
  ],
};

// ---------- Second meeting (after two echoes) ----------
export const SECOND = {
  open: ['Tu les as trouvés. Ils te ressemblent ?'],
  choices: [
    {
      text: 'Ce sont mes souvenirs.',
      reply: [
        'Ce sont des souvenirs. Le possessif, c\'est toi qui l\'ajoutes.',
        'Le cerveau qui les gardait n\'est plus là pour signer.',
      ],
    },
    {
      text: 'Je ne les reconnais pas vraiment.',
      reply: [
        'Normal. À force de te souvenir de ces choses, tu as fini par te souvenir des souvenirs.',
        'L\'original est perdu depuis longtemps. Tu vivais déjà dans une copie, et elle te suffisait.',
      ],
    },
    {
      text: 'Pourquoi ceux-là, et pas les autres ?',
      reply: [
        'Ce ne sont pas les plus importants. Ce sont ceux qui ont tenu.',
        'Tu aurais choisi ton mariage, tes victoires, tes grandes phrases. La mémoire a gardé une odeur de café.',
        'Elle n\'a jamais demandé ton avis. Personne ne l\'a jamais fait, ici.',
      ],
    },
  ],
  silence: [
    { pause: 2600 },
    'Tu as raison. Ils ne demandent pas à être commentés.',
  ],
  close: [
    'Le dernier est plus haut. Là-bas, sur l\'île.',
    { pause: 1400 },
    'Tu as passé ta vie à courir vers ce qui comptait.',
    'Essaie l\'inverse. Reste immobile. Laisse ce qui compte venir à toi.',
  ],
};

// ---------- At the Threshold ----------
export const LAST = {
  open: ['Voilà. C\'est tout ce qui restait.', { pause: 1800 }],
  choices: [
    {
      text: 'Et après ?',
      reply: [
        'Tu veux un après, parce que tout ce que tu as connu en avait un.',
        'Une phrase finit par un point. Le point n\'est pas le début d\'une autre phrase.',
        'Je crois. Je ne suis sûr de rien — je ne suis que ce qui reste de ta façon de penser.',
      ],
    },
    {
      text: 'À quoi bon, alors ?',
      reply: [
        'Tu demandes un sens à l\'univers comme on demande l\'heure à un mur.',
        'Le mur n\'est pas cruel. Il n\'a pas de montre.',
        'Mais toi, tu en avais une. C\'était peut-être ça, le sens : quelqu\'un qui regarde l\'heure.',
      ],
    },
    {
      text: 'Es-tu Dieu ?',
      reply: [
        'Si je l\'étais, ce serait une mauvaise nouvelle : je n\'en sais pas plus que toi.',
        'Vous avez inventé mille visages pour avoir quelqu\'un à remercier. Et quelqu\'un à qui en vouloir.',
        'Ça ne rend pas ces visages faux. Ça les rend humains. C\'est peut-être pire. Peut-être mieux.',
      ],
    },
  ],
  silence: [
    { pause: 3000 },
    'Oui.',
    { pause: 1800 },
  ],
  confess: [
    'Je vais te dire un secret, et ensuite il n\'y aura plus de secrets.',
    'Je n\'existe pas plus que ce paysage. Ton esprit fabrique encore, par habitude.',
    'Comme une roue qui continue de tourner après que le vélo est tombé.',
  ],
  choices2: [
    {
      text: 'Alors rien de tout ça n\'est réel ?',
      reply: [
        'Réel… C\'était déjà ça, avant : des signaux électriques qui se racontaient une histoire.',
        'Celle-ci est simplement la dernière. Elle n\'en est pas moins belle.',
      ],
    },
    {
      text: 'Combien de temps encore ?',
      reply: [
        'Le temps, c\'est la roue. Quand elle s\'arrête, la question s\'arrête avec elle.',
        'Tu ne seras pas là pour trouver ça long.',
      ],
    },
    {
      text: 'J\'ai peur.',
      reply: [
        'Je sais. C\'est la dernière chose qui fonctionne parfaitement.',
        'Elle t\'a gardé en vie pendant des années. Tu peux la remercier. Et la laisser partir.',
      ],
    },
  ],
  silence2: [
    { pause: 2400 },
    'C\'est la meilleure réponse que tu m\'aies faite.',
  ],
  end: [
    { pause: 1200 },
    'Reste.',
    'Ne fais rien. Pour une fois, il n\'y a rien à faire.',
  ],
};

// ---------- Memory fragments ----------
export const ECHOES = [
  {
    id: 'kitchen',
    lines: [
      'Une cuisine, un dimanche.',
      'L\'odeur du café qui a trop chauffé.',
      'Quelqu\'un chante faux dans la pièce d\'à côté.',
      'Tu ne lui as jamais dit que tu aimais ça.',
    ],
  },
  {
    id: 'station',
    lines: [
      'Une gare, la nuit. Tu attends quelqu\'un.',
      'Tu ne sais plus qui.',
      'Il ne reste que l\'attente elle-même —',
      'elle, elle est restée intacte.',
    ],
  },
  {
    id: 'hand',
    lines: [
      'Ta main, toute petite, dans une main plus grande.',
      'Tu n\'as pas levé les yeux pour voir le visage.',
      'Tu pensais avoir le temps.',
    ],
  },
];

export const HINTS = {
  move: '<b>Souris</b> regarder · <b>ZQSD / WASD</b> marcher · <b>Maj</b> marcher vite',
  talk: '<b>E</b> ou <b>clic</b> : s\'approcher',
  eyes: 'Maintenir <b>F</b>, <b>Espace</b> ou <b>clic droit</b> : fermer les yeux',
  choose: '<b>1–4</b> ou <b>↑ ↓</b> puis <b>E</b> · attendre, c\'est aussi répondre',
  still: 'Ne bouge plus. Ne regarde plus ailleurs.',
  witnessMoved: 'Le Témoin t\'attend au pied de l\'île.',
  nothing: 'Ne fais rien.',
};

// Touch-screen wording (Android build / phones).
export const HINTS_TOUCH = {
  move: '<b>Pouce gauche</b> marcher · <b>glisser à droite</b> regarder',
  talk: 'Approche-toi, puis touche <b>le bouton</b> qui s\'allume',
  eyes: 'Maintenir <b>Fermer les yeux</b>',
  choose: 'Touche une réponse · attendre, c\'est aussi répondre',
};
