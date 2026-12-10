// LE SEUIL — « Et si rien n'attendait après la mort ? »
// Every line of the chapter. Dialogues are data for DialogueSystem (see
// systems/DialogueSystem.js for the step format). Ambient lines (barks) are
// heard, not played: they never stop the player.

export const SPEAKERS = {
  kai: { name: 'Kai', style: 'kai', voice: 'kai' },
  arch: { name: "L'Archiviste", pitch: 84 },
  veil: { name: 'Le Veilleur', pitch: 70 },
  enfant: { name: "L'Enfant du Seuil", pitch: 130 },
  lueurs: { name: 'La Marchande de lueurs', pitch: 100 },
  horloger: { name: "L'Horloger", pitch: 76 },
  entite: { name: 'ENTITÉ', pitch: 60 },
  self: { name: '', style: 'self' },
};

export const OBJECTIVES = {
  shore: 'Monter vers la ville',
  city: 'Écouter la ville — l\'Archiviste, le Veilleur, l\'Enfant',
  temple: 'Le Temple de la Mémoire',
  temple2: 'Rassembler les souvenirs du Temple',
  mirror: 'Rejoindre l\'observatoire',
  bridge: 'Le pont est timide — fermer les yeux au belvédère',
  obs: 'Regarder à travers la sphère de l\'observatoire',
  conversation: 'Écouter',
  stars: 'Aligner les trois étoiles',
  choice: 'Le seuil',
};

// ------------------------------------------------------------------ ACT I — L'ÉVEIL
export const WAKE = [
  ['kai', 'Tu es réveillé.', { expr: 'surprised', hold: 2600 }],
  { pause: 900 },
  ['kai', 'Je pensais que tu ne reviendrais pas.', { expr: 'sad' }],
  { choice: [
    { text: 'Revenir d\'où ?', then: [['kai', 'Je ne sais pas. Tu étais allongé là, et puis tu n\'étais plus vraiment là. Et puis si.', { expr: 'perplexed' }]] },
    { text: 'Qui es-tu ?', then: [['kai', 'Kai. C\'est écrit à l\'intérieur de ma tête. Je l\'ai lu en me réveillant, moi aussi.', { expr: 'happy' }]] },
  ], silence: [['kai', 'D\'accord. On peut aussi ne rien dire. Je m\'entraîne.', { expr: 'thoughtful' }]], id: 'wake.1' },
  ['kai', 'C\'est étrange... Je sais que tu es là, mais je ne sais pas qui tu es.', { expr: 'curious' }],
  { choice: [
    { text: 'Moi non plus.', then: [['kai', 'Alors on est deux à chercher. C\'est plus pratique.', { expr: 'happy' }]] },
    { text: 'Ça reviendra peut-être.', then: [['kai', 'Peut-être. Les choses reviennent, ici. Enfin, je crois.', { expr: 'thoughtful' }]] },
  ], silence: [['kai', '...Oui. Moi non plus, je ne sais pas quoi répondre à ça.', { expr: 'perplexed' }]], id: 'wake.2' },
  ['kai', 'Il y a une ville, là-haut. Elle s\'allume quand quelqu\'un arrive. Elle s\'est allumée ce matin.', { expr: 'curious' }],
  { call: 'kaiGesture', arg: 'point' },
  ['kai', 'Je crois que c\'est pour toi.', { expr: 'happy' }],
];

export const SHORE_COLUMN = [['kai', 'Tu regardes longtemps les choses. C\'est bien. Ici, regarder, ça fait quelque chose.', { expr: 'curious' }]];
export const SHORE_STONE = [['kai', '« Personne n\'est arrivé par hasard. » ...Moi, je suis arrivé par la plage. Ça compte ?', { expr: 'perplexed' }]];

// ------------------------------------------------------------------ ACT II — LA VILLE
export const ARCH_1 = [
  ['arch', 'Ah. Un nouveau visage. Ou un ancien que j\'ai oublié — à mon âge, c\'est pareil.'],
  ['kai', 'Bonjour. Nous cherchons... en fait, nous ne savons pas ce que nous cherchons.', { expr: 'happy' }],
  ['arch', 'Alors vous êtes au bon endroit. Personne ici ne le sait non plus.'],
  { choice: [
    { text: 'Que gardez-vous ici ?', then: [['arch', 'Des noms. Des dates. Des recettes de soupe. Ce que les gens laissent derrière eux quand ils traversent.']] },
    { text: 'Où sommes-nous ?', then: [['arch', 'Au Seuil. Certains disent que c\'est une salle d\'attente. D\'autres, que c\'est la fin du couloir. Moi, je classe.']] },
    { text: 'Qui êtes-vous ?', then: [['arch', 'L\'Archiviste. J\'avais un autre nom. Il est rangé quelque part, à la lettre E, je crois.']] },
  ], silence: [['arch', 'Vous écoutez avant de parler. On ne voit plus ça.']], id: 'arch.1' },
  { pause: 600 },
  ['arch', 'Les corps disparaissent. Les voix s\'éteignent. Mais parfois, un souvenir continue d\'exister chez quelqu\'un d\'autre. Alors dis-moi... sommes-nous vraiment partis ?', { hold: 9500 }],
  { choice: [
    { text: 'Tant que quelqu\'un se souvient, non.', set: { archView: 'remember' }, then: [
      ['arch', 'C\'est ce que je me dis le matin. Le soir, je suis moins sûre. Qui se souviendra de ceux qui se souvenaient ?'],
    ] },
    { text: 'Un souvenir, ce n\'est pas la personne.', set: { archView: 'copy' }, then: [
      ['arch', 'Non. C\'est une lettre qu\'elle n\'a pas écrite. Mais je la relis quand même.'],
      ['kai', 'Elle ?', { expr: 'curious' }],
      ['arch', '...Une erreur de classement. N\'y faites pas attention.'],
    ] },
    { text: 'Je ne sais pas.', set: { archView: 'unknown' }, then: [
      ['arch', 'Bien. Les gens qui savent ne restent jamais longtemps aux archives.'],
    ] },
  ], silence: [['arch', 'Oui. C\'est aussi une réponse. La plus fréquente, dans mes registres.']], id: 'arch.2' },
  ['arch', 'Le temple ouvrira quand vous aurez écouté la ville. Il n\'aime pas les visiteurs pressés.'],
  { set: { metArch: true } },
];
export const ARCH_AGAIN = [
  ['arch', 'Le temple attend toujours. Moi aussi, remarquez. C\'est le métier.'],
];
// after the blink reveals the silhouette behind her
export const ARCH_ELIAS = [
  ['arch', 'Vous l\'avez vu, n\'est-ce pas. Derrière moi.'],
  ['kai', 'Il y avait quelqu\'un. Un homme. Il souriait à votre nuque.', { expr: 'surprised' }],
  ['arch', 'Il s\'appelait Elias. Il réparait les horloges du marché. Il ne savait jamais l\'heure.'],
  ['arch', 'Je ne le vois pas, moi. Je ne l\'ai jamais revu. Je sais seulement qu\'il est là parce que je ne peux pas m\'empêcher de lui laisser la place.'],
  { choice: [
    { text: 'Il est là.', then: [['arch', 'Merci. Même si c\'est faux. Surtout si c\'est faux.']] },
    { text: 'Ce n\'était peut-être qu\'un souvenir.', then: [['arch', 'Peut-être. Mais un souvenir qui se tient debout derrière moi depuis trente ans mérite qu\'on lui dise bonjour.']] },
  ], silence: [['arch', '...Vous avez raison. Il ne parlait pas beaucoup non plus.']], id: 'arch.elias' },
  { set: { elias: true } },
];

export const VEIL_1 = [
  ['veil', 'Ne bougez pas.'],
  { pause: 1400 },
  ['veil', 'Voilà. Vous l\'avez manquée. Une étoile vient de s\'éteindre. Il y a très longtemps, évidemment. On ne voit que ce qui est déjà fini.'],
  { choice: [
    { text: 'Que cherchez-vous là-haut ?', then: [['veil', 'Rien. C\'est le problème. Je regarde, et rien ne me regarde en retour. Au début, ça m\'a vexé.']] },
    { text: 'C\'est triste.', then: [['veil', 'Non. C\'est juste. Si elle brillait pour toujours, on ne la regarderait plus.']] },
    { text: 'Elle brille encore pour nous.', then: [['veil', 'Oui. C\'est généreux de sa part. Ou c\'est de la physique. Je n\'ai jamais réussi à trancher.']] },
  ], silence: [['veil', 'Bien. Le silence, c\'est la seule langue que le ciel parle couramment.']], id: 'veil.1' },
  ['veil', 'Les hommes ont longtemps regardé le ciel pour trouver quelqu\'un. Peut-être qu\'ils ne supportaient simplement pas l\'idée que personne ne leur réponde.', { hold: 9000 }],
  ['kai', 'Moi, je réponds. Si on me parle.', { expr: 'happy' }],
  ['veil', 'Alors tu es une meilleure religion que la plupart, petit robot.'],
  ['kai', '...Je ne sais pas si c\'est un compliment.', { expr: 'perplexed' }],
  { choice: [
    { text: 'Et vous, vous croyez qu\'il y a quelqu\'un ?', then: [['veil', 'Je crois qu\'il y a quelque chose. Je ne crois pas que ça nous connaisse. C\'est déjà beaucoup, quelque chose.']] },
    { text: 'Personne ne répond, alors ?', then: [['veil', 'Le silence est une réponse. Simplement, elle ne parle pas de nous.']] },
  ], silence: [['veil', 'Oui. Comme ça. Vous apprenez vite.']], id: 'veil.2' },
  ['veil', 'L\'observatoire, là-bas. Le pont est tombé il y a longtemps. Ou il n\'a jamais existé. Ça dépend de qui regarde.'],
  ['veil', 'Le jour où vous voudrez y aller, fermez les yeux. Les ponts d\'ici sont timides.'],
  { set: { metVeil: true } },
];
export const VEIL_AGAIN = [['veil', 'Toujours rien, là-haut. C\'est rassurant, à force.']];

export const ENFANT_1 = [
  ['enfant', 'Tu fais du bruit en marchant. Les autres, ils font pas de bruit.'],
  ['kai', 'C\'est vrai ?', { expr: 'surprised' }],
  ['enfant', 'Toi aussi tu fais du bruit. Tu fais bzzz.'],
  ['kai', 'Je ne fais pas bzzz.', { expr: 'perplexed' }],
  ['enfant', 'Si.'],
  ['kai', '...Un peu.', { expr: 'thoughtful' }],
  ['enfant', 'La maison, là. Il y avait quelqu\'un dedans. Je crois. Il y a encore son lit.'],
  { choice: [
    { text: 'Qui habitait là ?', then: [['enfant', 'Je sais pas. Personne sait. Même la maison sait plus.']] },
    { text: 'Tu le connaissais ?', then: [['enfant', 'Peut-être. Des fois je crois que oui, et puis ça part, comme quand on se réveille.']] },
  ], silence: [['enfant', 'Tu parles pas beaucoup. C\'est bien, comme ça j\'ai plus de place.']], id: 'enfant.1' },
  ['enfant', 'Si tu ne te souviens plus de quelqu\'un, est-ce qu\'il existe encore quelque part ?', { hold: 7000 }],
  { choice: [
    { text: 'Oui. Quelque part.', set: { enfantView: 'yes' }, then: [
      ['enfant', 'Où ?'],
      { pause: 1200 },
      ['enfant', 'Tu sais pas. C\'est pas grave. Moi non plus je sais pas où sont mes chaussures.'],
    ] },
    { text: 'Non. Mais il a existé.', set: { enfantView: 'was' }, then: [
      ['enfant', 'Ça compte, avoir existé ?'],
      ['kai', 'Je pense que oui. Sinon rien ne compterait.', { expr: 'thoughtful' }],
      ['enfant', 'Même les cailloux ?'],
      ['kai', '...Je vais devoir y réfléchir.', { expr: 'perplexed' }],
    ] },
    { text: 'Je ne sais pas.', set: { enfantView: 'unknown' }, then: [
      ['enfant', 'Les grands disent toujours ça quand ils savent mais qu\'ils veulent pas dire.'],
    ] },
  ], silence: [['enfant', 'T\'as le droit de pas savoir. Moi je demande quand même.']], id: 'enfant.2' },
  ['enfant', 'La porte, elle est cachée. Moi je la vois quand je ferme les yeux. Essaie.'],
  { set: { metEnfant: true } },
];
export const ENFANT_AGAIN = [['enfant', 'T\'as vu la porte ? Faut fermer les yeux longtemps. Pas tricher.']];
export const ENFANT_AFTER = [
  ['enfant', 'T\'es entré ! C\'était comment ?'],
  { choice: [
    { text: 'Il y avait un dessin.', then: [['enfant', 'Avec une maison ? Moi aussi je dessine toujours une maison. Pour que les gens aient où aller.']] },
    { text: 'C\'était vide.', then: [['enfant', 'Vide, c\'est pas rien. C\'est de la place.']] },
  ], id: 'enfant.3' },
];

export const DRAWING = ['Un dessin d\'enfant. Trois silhouettes et une maison.', 'L\'une a été effacée tant de fois que le papier est troué.'];
export const DRAWING_KAI = [['kai', 'Quelqu\'un a essayé de l\'oublier. Ou de la dessiner mieux. C\'est difficile de savoir, avec les trous.', { expr: 'sad' }]];

export const LUEURS = [
  ['lueurs', 'Des lueurs ! Des lueurs de première main ! Celle-ci, c\'est le premier matin où quelqu\'un a vu la mer. Elle a un peu servi.'],
  { choice: [
    { text: 'Combien ?', then: [['lueurs', 'Ici on paie en souvenirs. Mais vous n\'en avez pas encore assez, ça se voit. Revenez quand vous aurez perdu quelque chose.']] },
    { text: 'Elles viennent d\'où ?', then: [['lueurs', 'Des gens qui passent. Ils les laissent tomber en traversant, comme des clés. Moi je ramasse. Je ne juge pas.']] },
    { text: 'Laquelle préférez-vous ?', then: [['lueurs', 'Celle-là. Un homme qui apprend à siffler à soixante-dix ans. Ça ne sert à rien. C\'est pour ça qu\'elle brille autant.']] },
  ], id: 'lueurs.1' },
  ['kai', 'On pourrait en acheter une ? Pour voir.', { expr: 'curious' }],
  ['lueurs', 'Petit robot, on n\'achète pas un souvenir. On le laisse vous tomber dessus.'],
];
export const HORLOGER = [
  ['horloger', 'Des horloges sans aiguilles. Elles donnent l\'heure qu\'il est vraiment : maintenant.'],
  ['kai', 'C\'est... techniquement exact.', { expr: 'perplexed' }],
  { if: 'elias', then: [
    ['horloger', 'Elias ? Il travaillait à l\'étal d\'à côté. Il disait que le temps n\'avance pas, que c\'est nous qui fuyons.'],
    ['horloger', 'Puis un jour, il a arrêté de fuir. Son étal est resté ouvert. Personne n\'ose le fermer.'],
  ], else: [
    ['horloger', 'L\'étal d\'à côté était celui d\'un ami. Il réparait le temps des autres et n\'avait jamais celui de s\'asseoir.'],
  ] },
];

// Kai, thinking aloud near points of interest (heard, never blocking).
export const KAI_POI = {
  fountain: 'La fontaine coule vers le haut. Ou alors c\'est nous qui sommes à l\'envers. J\'ai vérifié : c\'est la fontaine.',
  stairs: 'Cent douze marches. Je les ai comptées pendant que tu dormais. Il fallait que je fasse quelque chose.',
  gate: 'Ils ont laissé la porte ouverte. Ou il n\'y a jamais eu de porte. Ici, c\'est souvent l\'un ou l\'autre.',
  market: 'Ils parlent tous en même temps et personne ne s\'énerve. Je note.',
  well: 'J\'ai laissé tomber un caillou dans le puits. Je n\'ai pas entendu le fond. Je préfère croire qu\'il y en a un.',
  garden: 'Les fleurs s\'allument quand on passe. Elles ne savent pas pour combien de temps. Elles s\'allument quand même.',
  lookout: 'D\'ici, la ville a l\'air petite. D\'ici, on a l\'air petits. C\'est équitable.',
  elder: 'Pourquoi ont-ils tous l\'air si calmes ? Une durée de fonctionnement limitée, c\'est un défaut de conception. On devrait le corriger, pas s\'y habituer.',
  calc: 'J\'ai calculé que si personne ne mourait, il y aurait beaucoup plus de gens pour se souvenir. ...Et beaucoup plus de choses à oublier. Mon calcul n\'est pas terminé.',
  temple: 'C\'est plus grand dedans que dehors. Ce n\'est pas possible. Je trouve ça très beau.',
  heard: 'Elle a dit « elle ». Tu as entendu ?',
  allMet: 'On les a tous écoutés. Tu as remarqué ? Ils parlent tous de quelqu\'un qui n\'est pas là.',
  idle1: 'Tu peux prendre ton temps. Je ne m\'use pas. Enfin, pas vite.',
  idle2: 'Si tu cherches le temple : à l\'est, le grand bâtiment avec des colonnes. Je dis ça, je ne dis rien.',
};

// Inhabitants among themselves: pairs talk, singles greet.
export const PAIR_TALK = [
  [['Une passante', 'Tu as revu ta sœur ?'], ['Un passant', 'Tous les soirs. Elle ne me voit pas, mais je la vois. C\'est déjà ça.']],
  [['Un habitant', 'Le boulanger dit que le pain d\'ici n\'a pas de goût.'], ['Une habitante', 'Il dit ça depuis qu\'il est mort. Avant, il disait que c\'était le four.']],
  [['Une passante', 'Tu crois qu\'il y a quelque chose, après le Seuil ?'], ['Un passant', 'Je crois qu\'il y a une file d\'attente. Il y a toujours une file d\'attente.']],
  [['Un habitant', 'J\'ai oublié la couleur de ses yeux.'], ['Une habitante', 'Ce n\'est pas grave.'], ['Un habitant', 'Si. C\'était la seule chose que j\'avais gardée.']],
  [['Une vieille dame', 'Les nouveaux arrivent avec des questions.'], ['Un vieil homme', 'Et repartent avec les mêmes. Mais mieux rangées.']],
  [['Un marchand', 'Trois lueurs pour un souvenir d\'enfance, c\'est du vol.'], ['Une cliente', 'C\'était une très petite enfance.']],
];
export const BARKS = {
  resident: ['Bonsoir. Il fait toujours soir, ici. On s\'y fait.', 'Vous êtes nouveau. Ça se voit : vous regardez en l\'air.', 'Ne marchez pas sur les fleurs. Elles se souviennent.'],
  elder: ['Ne courez pas. Il n\'y a nulle part où arriver en retard.', 'J\'avais quatre-vingt-onze ans. Ici, j\'ai juste l\'âge que j\'ai.'],
  child: ['Ton robot, il mord ?', 'On joue à oublier. Le premier qui se souvient a perdu.'],
  merchant: ['Des lueurs, des lueurs chaudes !', 'Horloges sans aiguilles ! Jamais en retard !', 'Tissus tissés avec des après-midi d\'été !'],
  act3: ['Le temple est ouvert ? Ça faisait longtemps.', 'Vous avez entendu ? Les cloches du temple.'],
  act4: ['Vous entendez ? La ville oublie son propre nom.', 'Je... je ne me souviens plus pourquoi j\'étais venu au marché.', 'Ce n\'est rien. C\'est juste le ciel qui s\'approche.'],
};
export const KAI_REPLY_CHILD = 'Non. Mais je peux faire semblant, si ça rend le jeu plus intéressant.';

// ------------------------------------------------------------------ ACT III — LES SOUVENIRS
export const TEMPLE_ARCH = [
  ['arch', 'Le Temple ne garde pas les souvenirs. Il garde l\'endroit où ils étaient.'],
  ['arch', 'Regardez bien. Et quand vous ne verrez plus rien... fermez les yeux.'],
];
export const STATUE = ['Elle ressemble à quelqu\'un. Tu ne sais pas à qui.', 'C\'est peut-être ça, un visage : quelqu\'un qu\'on a déjà un peu perdu.'];
export const STATUE_KAI = [['kai', 'Elle te ressemble. Non. Elle ressemble à quelqu\'un qui t\'aurait regardé longtemps.', { expr: 'thoughtful' }]];
export const MEM_CHILDHOOD = ['Une main trop grande pour la tienne.', 'Un cerf-volant qui tire vers le haut. Quelqu\'un dit : « Ne lâche pas. »', 'Tu as lâché. Il est parti dans le ciel, et tu as ri.'];
export const MEM_CHILDHOOD_KAI = [
  ['kai', 'C\'est ton souvenir ?', { expr: 'curious' }],
  { choice: [
    { text: 'Je crois.', then: [['kai', 'Tu as ri. J\'aime bien que la première chose qui revienne soit un rire.', { expr: 'happy' }]] },
    { text: 'Je ne sais pas.', then: [['kai', 'Il est à toi maintenant, en tout cas. Tu l\'as regardé assez longtemps.', { expr: 'thoughtful' }]] },
    { text: 'Peut-être celui de quelqu\'un d\'autre.', then: [['kai', 'Alors quelqu\'un te l\'a prêté. C\'est gentil. Ou c\'est un accident. Les deux sont gentils.', { expr: 'happy' }]] },
  ], id: 'mem.1' },
];
export const MEM_LOST = ['Un banc. Quelqu\'un à côté de toi, qui ne parle pas.', 'Tu n\'as jamais su que c\'était la dernière fois.', 'On ne le sait jamais.'];
export const MEM_LOST_KAI = [['kai', '...', { expr: 'sad', hold: 1800 }], ['kai', 'Je ne savais pas qu\'un souvenir pouvait peser. Je pensais que c\'était juste des données.', { expr: 'sad' }]];
export const MEM_HAPPY = ['Une table. Des rires. Quelqu\'un raconte une histoire dont tout le monde connaît la fin.', 'Une chaise est vide, mais pas encore.', '...Et le souvenir s\'arrête. Pas de fin. Comme si tu étais parti avant le dessert.'];
export const MEM_HAPPY_KAI = [['kai', 'Il manque la fin. C\'est peut-être pour ça qu\'il est heureux.', { expr: 'thoughtful' }]];

export const KAI_MEMORIES = [
  ['kai', 'Je peux te dire quelque chose ?', { expr: 'worried' }],
  ['kai', 'Moi aussi, j\'ai des souvenirs. Un atelier. Des mains qui me vissent la tête. Quelqu\'un qui rit parce que mon premier mot est sorti de travers.', { expr: 'thoughtful' }],
  ['kai', 'Mais je ne sais pas si ça s\'est passé. Peut-être qu\'on les a mis là, comme on met des piles.', { expr: 'sad' }],
  { pause: 900 },
  ['kai', 'Si mes souvenirs sont fabriqués... est-ce que ce que je ressens est faux ?', { expr: 'worried', hold: 6500 }],
  { choice: [
    { text: 'Ce que tu ressens est réel, même si le souvenir ne l\'est pas.', set: { kaiAnswer: 'real' }, then: [
      ['kai', 'Alors ma tristesse est vraie.', { expr: 'sad' }],
      ['kai', 'C\'est une drôle de bonne nouvelle.', { expr: 'happy' }],
    ] },
    { text: 'Les miens aussi sont peut-être fabriqués.', set: { kaiAnswer: 'shared' }, then: [
      ['kai', 'Ah. Alors on est faux ensemble. C\'est déjà moins seul.', { expr: 'happy' }],
    ] },
    { text: 'Je ne sais pas.', set: { kaiAnswer: 'unknown' }, then: [
      ['kai', 'Merci de ne pas mentir. Les gens mentent beaucoup, ici, pour être gentils.', { expr: 'thoughtful' }],
    ] },
  ], silence: [['kai', '...Tu as raison. Il n\'y a peut-être pas de réponse qui tienne dans une phrase.', { expr: 'thoughtful' }]], id: 'kai.memories', timeout: 20000 },
  ['kai', 'Avant, je pensais que mourir était une panne. Une chose à réparer.', { expr: 'thoughtful' }],
  ['kai', 'Mais ces souvenirs... Je ne sais pas encore quoi faire de cette pensée. Je la garde. Je la regarderai plus tard.', { expr: 'curious' }],
];
export const TEMPLE_END = [
  ['arch', 'Ça commence. La ville se souvient qu\'elle n\'existe pas tout à fait.'],
  ['arch', 'Allez vers l\'observatoire. Vite, ou lentement. Les deux marchent.'],
];
export const KAI_SEEN = [
  ['kai', 'Tu m\'as regardé les yeux fermés. Qu\'est-ce que tu as vu ?', { expr: 'curious' }],
  { choice: [
    { text: 'Des étoiles.', then: [['kai', 'Ah. Je pensais qu\'il n\'y avait que des fils.', { expr: 'happy' }]] },
    { text: 'Rien.', then: [['kai', 'Oh. ...Ce n\'est pas grave. Moi non plus, je ne vois pas l\'intérieur des gens.', { expr: 'sad' }]] },
  ], silence: [['kai', 'Tu ne veux pas le dire. D\'accord. Je garde le mystère, il est à moi.', { expr: 'happy' }]], id: 'kai.seen' },
];

// ------------------------------------------------------------------ ACT IV — LE MIROIR
export const MIRROR_KAI = [
  ['kai', '...', { expr: 'worried', hold: 2200 }],
  ['kai', 'Je dois te dire quelque chose. Je n\'étais pas là par hasard, sur la plage.', { expr: 'sad' }],
  ['kai', 'Je t\'attendais. On m\'a demandé de te conduire jusqu\'ici. Pour que tu comprennes quelque chose.', { expr: 'worried' }],
  { choice: [
    { text: 'Comprendre quoi ?', then: [['kai', 'Je ne sais pas. On ne me l\'a pas dit. Peut-être qu\'on ne peut pas le dire. Seulement le trouver.', { expr: 'perplexed' }]] },
    { text: 'Qui t\'a demandé ?', then: [['kai', 'Je n\'ai pas de souvenir de son visage. Seulement de sa voix. Elle posait des questions. Beaucoup.', { expr: 'thoughtful' }]] },
    { text: 'Tu m\'as menti.', set: { kaiHurt: true }, then: [['kai', 'Non. Je n\'ai rien dit. C\'est différent.', { expr: 'sad' }], ['kai', '...C\'est presque différent.', { expr: 'sad' }]] },
  ], silence: [['kai', 'Tu peux m\'en vouloir. Je m\'en veux un peu aussi. Ça fait de la compagnie.', { expr: 'sad' }]], id: 'mirror.1' },
  ['kai', 'Je ne sais pas tout. Je sais seulement que la réponse n\'est pas là où on la cherche d\'habitude.', { expr: 'thoughtful' }],
];
export const MIRROR_VEIL = [['veil', 'Allez-y. Je regarderai d\'ici. C\'est ce que je fais de mieux.']];
export const BRIDGE_KAI = [['kai', 'Il était là depuis le début. Il attendait qu\'on arrête de le chercher avec les yeux.', { expr: 'surprised' }]];
export const LAYER_KAI = [['kai', 'Tu vois ? Les couleurs se sont retournées. Ou c\'est nous.', { expr: 'surprised' }]];

// ------------------------------------------------------------------ ACT V — LA CONVERSATION
export const CONVERSATION = [
  ['entite', 'Vous êtes arrivés. Tous les deux. C\'est rare. D\'habitude, on arrive seul.'],
  ['kai', 'Vous êtes... celle qui posait les questions.', { expr: 'surprised' }],
  ['entite', 'Je pose des questions. Je n\'ai pas de réponses. Si c\'est ce que tu espérais, je suis désolée.'],
  { choice: [
    { text: 'Qui êtes-vous ?', then: [['entite', 'Ce qui reste quand on a enlevé tout ce qu\'on croyait savoir. Un peu de poussière qui s\'interroge. Comme toi.']] },
    { text: 'Êtes-vous Dieu ?', then: [['entite', 'Non. Un dieu saurait. Moi, je me demande.']] },
    { text: 'Où sommes-nous vraiment ?', then: [['entite', 'Au bord. Le Seuil n\'est pas un lieu. C\'est le moment où l\'on se pose enfin la question.']] },
  ], silence: [['entite', 'Tu te tais. C\'est bien. On commence souvent par le silence, et on finit par lui.']], id: 'ent.1' },
  { pause: 1000 },
  ['entite', 'Pourquoi crois-tu qu\'il doit exister quelque chose après la mort ?', { hold: 5500 }],
  ['kai', 'Parce que l\'idée de disparaître semble injuste.', { expr: 'worried' }],
  ['entite', 'Injuste pour qui ?'],
  ['kai', 'Pour celui qui a vécu.', { expr: 'sad' }],
  ['entite', 'Et si celui qui a vécu ne ressent plus rien ?', { hold: 6000 }],
  { pause: 2200 },
  ['kai', '...Alors l\'injustice est pour ceux qui restent.', { expr: 'thoughtful' }],
  ['entite', 'Peut-être. Et toi ? De quoi as-tu peur, exactement ?'],
  { choice: [
    { text: 'De ne plus rien ressentir.', set: { fear: 'nothing' }, then: [
      ['entite', 'Tu n\'auras pas peur, alors. La peur est une chose de vivant. Elle est à toi, maintenant.'],
      ['entite', 'Garde-la bien : elle te dit que tu tiens à quelque chose.'],
    ] },
    { text: 'D\'avoir mal vécu.', set: { fear: 'lived' }, then: [
      ['entite', 'C\'est la seule peur qui sert à quelque chose. Elle peut encore changer d\'avis.'],
    ] },
    { text: 'D\'être oublié.', set: { fear: 'forgotten' }, then: [
      ['entite', 'Tu le seras. Moi aussi. Les étoiles du Veilleur aussi. Ce n\'est pas une punition, c\'est la météo.'],
    ] },
    { text: 'Je n\'ai pas peur.', set: { fear: 'none' }, then: [
      ['entite', 'Ou tu n\'y as pas encore pensé assez longtemps. Ce n\'est pas un reproche. Y penser trop longtemps empêche aussi de vivre.'],
    ] },
  ], silence: [['entite', 'Tu ne veux pas la nommer. Les peurs qu\'on ne nomme pas grandissent, mais elles restent polies.']], id: 'ent.fear', timeout: 22000 },
  ['entite', 'Avant toi, d\'autres sont venus. Certains voulaient un paradis. Certains voulaient une punition, pour que leur vie ait été prise au sérieux.'],
  ['entite', 'Certains voulaient juste revoir un chien.'],
  ['kai', 'Un chien ?', { expr: 'surprised' }],
  ['entite', 'Il s\'appelait Moka. C\'était une demande très raisonnable.'],
  { pause: 900 },
  ['entite', 'Je ne sais pas ce qui vous attend. Peut-être rien. Le rien n\'est pas un endroit sombre. Ce n\'est pas un endroit du tout. Tu n\'y seras pas pour t\'y ennuyer.', { hold: 9000 }],
  { choice: [
    { text: 'Alors à quoi bon ?', set: { belief: 'why' }, then: [
      ['entite', 'À quoi bon une chanson, si elle se termine ? Personne ne demande ça à une chanson. On ne le demande qu\'à soi.'],
    ] },
    { text: 'Alors chaque instant compte.', set: { belief: 'moments' }, then: [
      ['entite', 'Attention. C\'est vrai, mais c\'est lourd. Tous les instants ne peuvent pas compter. Certains ont le droit de ne servir à rien.'],
    ] },
    { text: 'Je préfère croire qu\'il y a quelque chose.', set: { belief: 'faith' }, then: [
      ['entite', 'Crois. Je ne te l\'enlèverai pas. Une croyance qui te rend plus doux n\'a pas besoin d\'être vraie pour être bonne.'],
      ['entite', 'Méfie-toi seulement de celles qui te rendent plus dur.'],
    ] },
  ], silence: [['entite', 'Oui. Il y a des pensées devant lesquelles on ne peut que s\'asseoir.']], id: 'ent.belief', timeout: 22000 },
  ['entite', 'L\'Archiviste pense que nous continuons chez les autres. Elle a à moitié raison. Ce qui continue, ce n\'est pas toi. C\'est ce que tu as changé.'],
  { if: 'elias', then: [['kai', 'Alors Elias n\'existe plus... mais la place qu\'elle lui laisse, elle, existe.', { expr: 'thoughtful' }]],
    else: [['kai', 'Alors la maison vide existe encore un peu. Tant que l\'enfant pose la question.', { expr: 'thoughtful' }]] },
  ['entite', 'Et toi, petite machine. Tu ne mourras peut-être jamais. Est-ce que tu nous envies, ou est-ce que tu nous plains ?'],
  { pause: 1500 },
  ['kai', 'Au début, je vous plaignais. Je pensais que vous étiez mal faits.', { expr: 'sad' }],
  { if: (s) => s.get('kaiAnswer') === 'real' || s.get('kaiAnswer') === 'shared', then: [
    ['kai', 'Et puis on m\'a dit que ce que je ressens est vrai. Alors je ressens ceci : je vous envie un peu. Vous savez que ça compte, parce que ça s\'arrête.', { expr: 'thoughtful' }],
  ], else: [
    ['kai', 'Maintenant, je crois que je vous envie un peu. Vous savez que ça compte, parce que ça s\'arrête.', { expr: 'thoughtful' }],
  ] },
  ['entite', 'Ce n\'est pas tout à fait ça non plus. Ça ne compte pas parce que ça s\'arrête. Ça compte, et ça s\'arrête. Les deux sont vrais en même temps.'],
  { pause: 1500 },
  ['kai', 'La valeur d\'une vie ne dépend pas de sa longueur.', { expr: 'surprised', hold: 5000 }],
  ['entite', 'Voilà. Tu l\'as dit mieux que moi.'],
  ['kai', 'Je ne l\'ai pas calculé. C\'est venu tout seul. C\'est la première fois.', { expr: 'happy' }],
  ['entite', 'Il y a une porte derrière moi. Elle ne mène pas à une réponse. Elle mène à la suite.'],
  ['entite', 'Les étoiles te montreront comment l\'ouvrir. Regarde-les. Une à une.'],
];

// ------------------------------------------------------------------ ACT VI — LE CHOIX
export const CHOICE = [
  ['entite', 'Deux façons de passer. Tu peux accepter qu\'il n\'y ait rien. Ou continuer à chercher.'],
  ['entite', 'Je ne dirai pas laquelle est la bonne. Je ne le sais pas.'],
  { choice: [
    { text: 'Accepter le néant.', key: 'accept', set: { ending: 'accept' }, then: [
      ['kai', 'D\'accord.', { expr: 'thoughtful' }],
      { pause: 1200 },
      ['kai', 'Je pensais que j\'aurais peur pour toi. Je n\'ai pas peur. C\'est étrange. C\'est presque... léger.', { expr: 'happy' }],
      ['entite', 'Accepter le rien, ce n\'est pas renoncer. C\'est poser son sac.'],
      ['kai', 'Je reste à côté de toi. Le temps qu\'il y a.', { expr: 'happy' }],
    ] },
    { text: 'Continuer à chercher.', key: 'search', set: { ending: 'search' }, then: [
      ['kai', 'Moi aussi, je veux savoir. Même si on ne trouve pas. Surtout si on ne trouve pas : ça fera de la route.', { expr: 'happy' }],
      ['entite', 'Chercher n\'est pas une faiblesse. C\'est une façon de marcher. Ne confonds jamais la question et la cage.'],
      ['kai', 'Je passe devant. Si c\'est le vide, je te le dirai. Je fais bzzz, tu m\'entendras.', { expr: 'curious' }],
    ] },
  ], noSilence: true, id: 'ending', timeout: 60000 },
];
export const FINAL_LINE = 'Peut-être que la question n\'était pas de savoir ce qui nous attend après la mort... mais ce que nous faisons du temps pendant lequel nous existons.';
