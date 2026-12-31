/**
 * Causes solidaires affichées en bas du site. Les informations des pop-ups proviennent
 * de sources sûres (ONU/OCHA/HCR/PAM/CICR, fondations et ONG citées). Chaque fait porte sa source.
 * pourlepeuple.fr ne perçoit AUCUN don : les liens pointent directement vers les associations.
 */
export type Reliability = 'Absolue' | 'Très Haute' | 'Haute' | 'Bonne';

export interface Source {
  name: string;
  url: string;
}
export interface Fact {
  text: string;
  source: Source;
}
export interface DonateLink {
  org: string;
  url: string;
  reliability: Reliability;
  note: string;
}
export interface Cause {
  id: string;
  emoji: string;
  /** Code drapeau (clé de FLAGS) pour les causes dédiées à un pays. Affiché à la place de l'emoji. */
  flag?: string;
  title: string;
  intro: string;
  facts: Fact[];
  donate: DonateLink[];
}

/**
 * Drapeaux SVG inline (souverains, auto-hébergés — rendu fiable partout, contrairement aux
 * emojis-drapeaux que Windows n'affiche pas). viewBox 3:2. Géométrie simplifiée mais reconnaissable.
 */
const STAR = '50,5 61,40 98,40 68,62 79,96 50,75 21,96 32,62 2,40 39,40';
export const FLAGS: Record<string, string> = {
  // Ukraine — bleu sur jaune
  ua: '<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau ukrainien"><rect width="60" height="20" fill="#0057b7"/><rect y="20" width="60" height="20" fill="#ffd700"/></svg>',
  // Palestine — noir/blanc/vert + triangle rouge
  ps: '<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau palestinien"><rect width="60" height="40" fill="#fff"/><rect width="60" height="13.34" fill="#000"/><rect y="26.66" width="60" height="13.34" fill="#007a3d"/><path d="M0,0 26,20 0,40Z" fill="#ce1126"/></svg>',
  // Soudan — rouge/blanc/noir + triangle vert
  sd: '<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau soudanais"><rect width="60" height="40" fill="#fff"/><rect width="60" height="13.34" fill="#d21034"/><rect y="26.66" width="60" height="13.34" fill="#000"/><path d="M0,0 26,20 0,40Z" fill="#007229"/></svg>',
  // Liban — rouge/blanc/rouge + cèdre vert (simplifié)
  lb: '<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau libanais"><rect width="60" height="40" fill="#fff"/><rect width="60" height="10" fill="#ed1c24"/><rect y="30" width="60" height="10" fill="#ed1c24"/><path d="M30,11 37,26 23,26Z" fill="#00813e"/><rect x="28.7" y="25" width="2.6" height="4.5" fill="#00813e"/></svg>',
  // RD Congo — bleu ciel, bande diagonale rouge bordée jaune, étoile jaune
  cd: `<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau congolais (RDC)"><rect width="60" height="40" fill="#007fff"/><line x1="-2" y1="42" x2="62" y2="-2" stroke="#f7d618" stroke-width="13"/><line x1="-2" y1="42" x2="62" y2="-2" stroke="#ce1021" stroke-width="7"/><g transform="translate(11,11) scale(0.1) translate(-50,-50)"><polygon points="${STAR}" fill="#f7d618"/></g></svg>`,
  // Birmanie — jaune/vert/rouge + grande étoile blanche
  mm: `<svg viewBox="0 0 60 40" width="36" height="24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Drapeau birman"><rect width="60" height="13.34" fill="#fecb00"/><rect y="13.34" width="60" height="13.34" fill="#34b233"/><rect y="26.68" width="60" height="13.34" fill="#ea2839"/><g transform="translate(30,20) scale(0.2) translate(-50,-50)"><polygon points="${STAR}" fill="#fff"/></g></svg>`,
};

export const RELIABILITY: Record<Reliability, { hex: string; label: string }> = {
  Absolue: { hex: '#1b5e20', label: 'Fiabilité absolue' },
  'Très Haute': { hex: '#2d6a4f', label: 'Fiabilité très haute' },
  Haute: { hex: '#1b3a8f', label: 'Fiabilité haute' },
  Bonne: { hex: '#b9762a', label: 'Fiabilité bonne' },
};

const ORDER: Reliability[] = ['Bonne', 'Haute', 'Très Haute', 'Absolue'];
/** Meilleur niveau de fiabilité parmi les organisations d'une cause (pour le badge de la carte). */
export const bestReliability = (c: Cause): Reliability =>
  [...c.donate].sort((a, b) => ORDER.indexOf(b.reliability) - ORDER.indexOf(a.reliability))[0]!.reliability;

export const CAUSES: Cause[] = [
  {
    id: 'sdf',
    emoji: '🏠',
    title: 'Aidons les sans-abri',
    intro: 'En France, le mal-logement bat des records et des centaines de milliers de personnes n’ont pas de toit.',
    facts: [
      {
        text: 'Le nombre de personnes sans domicile en France atteint un record de 350 000 — le double d’il y a dix ans.',
        source: { name: 'Fondation pour le Logement (ex-Abbé Pierre), 30ᵉ rapport (2025)', url: 'https://www.fondationpourlelogement.fr/30e-rapport-sur-letat-du-mal-logement-en-france-2025/' },
      },
      {
        text: 'Parmi elles, environ 27 000 personnes dorment à la rue, dans le métro, sous une tente ou dans une voiture.',
        source: { name: 'Fondation pour le Logement, rapport sur le mal-logement', url: 'https://www.fondationpourlelogement.fr/30e-rapport-sur-letat-du-mal-logement-en-france-2025/' },
      },
    ],
    donate: [
      {
        org: 'Fondation pour le Logement',
        url: 'https://don.fondationpourlelogement.fr/un-combat-en-heritage/~mon-don?_cv=1',
        reliability: 'Très Haute',
        note: 'Membre du Comité de la Charte du « Don en Confiance » : transparence financière totale.',
      },
    ],
  },
  {
    id: 'etudiants',
    emoji: '🎓',
    title: 'Aidons les étudiants',
    intro: 'La précarité étudiante explose : de plus en plus de jeunes ne mangent pas à leur faim.',
    facts: [
      {
        text: '78 % des étudiants aidés vivent avec moins de 100 € par mois une fois le loyer payé, et 97 % vivent sous le seuil de pauvreté.',
        source: { name: 'Linkee, étude « Avoir 20 ans en 2025 » (20 000+ étudiants)', url: 'https://linkee.co/wp-content/uploads/2025/02/Linkee-etude_2025_digital_03-2.pdf' },
      },
      {
        text: 'Linkee a distribué près de 250 000 colis alimentaires en 2024, contre 100 000 en 2022.',
        source: { name: 'Linkee', url: 'https://linkee.co/' },
      },
      {
        text: '2 étudiants sur 3 sautent des repas chaque semaine.',
        source: { name: 'Baromètre FAGE 2025 (via L’Étudiant)', url: 'https://www.letudiant.fr/lifestyle/aides-financieres/barometre-de-la-fage-sur-la-precarite-2-etudiants-sur-3-sautent-des-repas-toutes-les-semaines.html' },
      },
    ],
    donate: [
      {
        org: 'Linkee',
        url: 'https://www.helloasso.com/associations/linkee-paris/formulaires/1',
        reliability: 'Haute',
        note: 'Association de premier plan pour l’aide alimentaire aux étudiants, reconnue et soutenue par les pouvoirs publics.',
      },
    ],
  },
  {
    id: 'palestine',
    emoji: '🇵🇸',
    flag: 'ps',
    title: 'Soutenez la Palestine',
    intro: 'Gaza traverse l’une des pires crises humanitaires actuelles : déplacements de masse et famine.',
    facts: [
      {
        text: 'La quasi-totalité des 2,1 millions d’habitants de Gaza a été déplacée, sans abri, nourriture ni soins suffisants.',
        source: { name: 'OCHA (Bureau de la coordination humanitaire de l’ONU)', url: 'https://www.unocha.org/occupied-palestinian-territory' },
      },
      {
        text: 'La famine a été confirmée dans la ville de Gaza en août 2025 (classification IPC).',
        source: { name: 'OCHA oPt', url: 'https://www.ochaopt.org/content/humanitarian-situation-update-326-gaza-strip' },
      },
      {
        text: 'L’ONU a lancé un appel éclair 2026 de plus de 4 milliards de dollars pour 3,6 millions de personnes (Gaza et Cisjordanie).',
        source: { name: 'OCHA — Flash Appeal 2026', url: 'https://www.unocha.org/occupied-palestinian-territory' },
      },
    ],
    donate: [
      {
        org: 'Secours Populaire — Palestine',
        url: 'https://don.secourspopulaire.fr/palestine/~mon-don?_cv=1',
        reliability: 'Très Haute',
        note: 'Association historique française, label « Don en Confiance », régulièrement auditée.',
      },
    ],
  },
  {
    id: 'soudan',
    emoji: '🇸🇩',
    flag: 'sd',
    title: 'Soutenez le Soudan',
    intro: 'Le Soudan est devenu la plus grande crise humanitaire au monde, dans une quasi-indifférence.',
    facts: [
      {
        text: 'Près de 30 millions de personnes — plus des deux tiers de la population — ont besoin d’aide.',
        source: { name: 'ONU Info', url: 'https://news.un.org/fr/story/2025/04/1154666' },
      },
      {
        text: 'Avec près de 14 millions de personnes déplacées, c’est la pire crise de déplacement au monde.',
        source: { name: 'ONU / HCR', url: 'https://news.un.org/fr/story/2025/04/1154666' },
      },
      {
        text: 'La famine a été confirmée au Darfour (camp de Zamzam, juin 2025), puis à El-Fasher et Kadugli.',
        source: { name: 'ONU Genève', url: 'https://www.ungeneva.org/fr/news-media/news/2026/02/116041/soudan-la-guerre-sans-fin-qui-menace-dembraser-toute-la-region' },
      },
    ],
    donate: [
      {
        org: 'Comité International de la Croix-Rouge (CICR)',
        url: 'https://www.icrc.org/en/donate/sudan-crisis',
        reliability: 'Absolue',
        note: 'Institution de référence mondiale du droit humanitaire et de l’aide médicale d’urgence en zone de conflit.',
      },
    ],
  },
  {
    id: 'rdc',
    emoji: '🇨🇩',
    flag: 'cd',
    title: 'Soutenez la RDC',
    intro: 'L’est de la RD Congo vit l’une des plus graves crises de déplacement au monde, aggravée par l’offensive du M23.',
    facts: [
      {
        text: 'Plus de 7 millions de personnes sont déplacées en RDC ; plus de 27 millions avaient besoin d’aide en 2025.',
        source: { name: 'HCR / OCHA via ONU Info', url: 'https://news.un.org/fr/story/2025/01/1152571' },
      },
      {
        text: 'La prise de Goma par le M23 (janvier 2025) a déplacé plus de 700 000 personnes en quelques semaines.',
        source: { name: 'OCHA / ONU Info', url: 'https://news.un.org/fr/story/2025/01/1152571' },
      },
    ],
    donate: [
      {
        org: 'Médecins Sans Frontières (MSF)',
        url: 'https://soutenir.msf.fr/rdc-postsfh/~mon-don',
        reliability: 'Très Haute',
        note: 'ONG médicale de référence mondiale (prix Nobel de la paix), indépendance et transparence financière strictes.',
      },
    ],
  },
  {
    id: 'congo',
    emoji: '⚕️',
    flag: 'cd',
    title: 'Soutenez le Congo (femmes victimes)',
    intro: 'À l’est de la RDC, le viol est utilisé comme arme de guerre. La Fondation Panzi soigne et reconstruit les survivantes.',
    facts: [
      {
        text: 'L’hôpital de Panzi, fondé par le Dr Denis Mukwege, a soigné plus de 82 000 patientes ; environ 60 % de ces blessures résultent de violences sexuelles utilisées comme arme de guerre.',
        source: { name: 'Fondation Panzi', url: 'https://panzifoundation.org/dr-denis-mukwege/' },
      },
      {
        text: 'En 2018, le Dr Mukwege a reçu le prix Nobel de la paix pour sa lutte contre les violences sexuelles en temps de guerre.',
        source: { name: 'Comité Nobel (via Wikipédia)', url: 'https://en.wikipedia.org/wiki/Denis_Mukwege' },
      },
    ],
    donate: [
      {
        org: 'Fondation Panzi (Dr Mukwege)',
        url: 'https://panzifoundation.org/fr/donate/',
        reliability: 'Très Haute',
        note: 'Fondation du Dr Denis Mukwege, prix Nobel de la paix 2018, reconnue mondialement.',
      },
    ],
  },
  {
    id: 'liban',
    emoji: '🇱🇧',
    flag: 'lb',
    title: 'Soutenez le Liban',
    intro: 'Le Liban subit l’une des pires crises économiques de l’histoire moderne, aggravée par le conflit.',
    facts: [
      {
        text: 'Environ 874 000 personnes (17 % de la population) sont en insécurité alimentaire aiguë (analyse nov. 2025 – mars 2026).',
        source: { name: 'Programme Alimentaire Mondial (PAM/WFP)', url: 'https://www.wfp.org/countries/lebanon' },
      },
      {
        text: 'La livre libanaise a perdu plus de 98 % de sa valeur depuis 2019.',
        source: { name: 'PAM (WFP)', url: 'https://www.wfp.org/countries/lebanon' },
      },
      {
        text: 'La faim touche 13 % des Libanais, 28 % des réfugiés syriens et 30 % des réfugiés palestiniens.',
        source: { name: 'PAM (WFP)', url: 'https://www.wfp.org/countries/lebanon' },
      },
    ],
    donate: [
      {
        org: 'Programme Alimentaire Mondial (PAM)',
        url: 'https://donate.wfp.org/fr/1244/donation/single/?campaign=5754',
        reliability: 'Absolue',
        note: 'Agence des Nations Unies (prix Nobel de la paix 2020), plus grande organisation de lutte contre la faim.',
      },
    ],
  },
  {
    id: 'ukraine',
    emoji: '🇺🇦',
    flag: 'ua',
    title: 'Soutenez l’Ukraine',
    intro: 'Après quatre ans de guerre, les besoins humanitaires en Ukraine s’intensifient.',
    facts: [
      {
        text: 'Environ un tiers de la population a été déplacée ; ~3,7 millions de personnes restent déplacées à l’intérieur du pays (fin 2025).',
        source: { name: 'PAM (WFP)', url: 'https://www.wfp.org/stories/ukraine-2025-soaring-humanitarian-challenges-need-just-peace' },
      },
      {
        text: '2025 a été l’année la plus meurtrière pour les civils : plus de 2 500 tués et 12 000 blessés (+31 % vs 2024).',
        source: { name: 'OCHA / PAM', url: 'https://www.wfp.org/stories/ukraine-2025-soaring-humanitarian-challenges-need-just-peace' },
      },
      {
        text: '12,7 millions de personnes manquent d’un abri fiable, de soins, d’eau potable ou de sécurité.',
        source: { name: 'Fédération internationale de la Croix-Rouge (IFRC)', url: 'https://www.ifrc.org/press-release/conflict-enters-fifth-year-humanitarian-needs-ukraine-intensify-amid-deepening-energy' },
      },
    ],
    donate: [
      {
        org: 'Programme Alimentaire Mondial (PAM)',
        url: 'https://donate.wfp.org/fr/1243/donation/regular?campaign=1808',
        reliability: 'Absolue',
        note: 'Agence des Nations Unies garantissant une logistique mondiale au cœur des crises.',
      },
      {
        org: 'Croix-Rouge française',
        url: 'https://donner.croix-rouge.fr/urgence-ukraine/~mon-don',
        reliability: 'Très Haute',
        note: 'Acteur historique de l’humanitaire, comptes audités et certifiés, label « Don en Confiance ».',
      },
    ],
  },
  {
    id: 'sahel',
    emoji: '🏜️',
    title: 'Soutenez le Sahel',
    intro: 'Le Sahel central (Mali, Burkina Faso, Niger) est l’une des crises de déplacement qui croissent le plus vite.',
    facts: [
      {
        text: 'Environ 4 millions de personnes sont déplacées au Burkina Faso, au Mali, au Niger et dans les pays voisins.',
        source: { name: 'HCR — portail Crise au Sahel', url: 'https://data.unhcr.org/fr/situations/sahelcrisis' },
      },
      {
        text: 'Plus de 14 800 écoles ont fermé (3 millions d’enfants privés d’école) et plus de 900 centres de santé ont dû fermer.',
        source: { name: 'HCR / ONU (UNRIC)', url: 'https://unric.org/fr/sahel-central-mali-burkina-faso-et-niger-trois-pays-au-bord-du-gouffre/' },
      },
      {
        text: 'Femmes et enfants représentent 80 % des personnes déplacées de force dans la région.',
        source: { name: 'HCR', url: 'https://data.unhcr.org/fr/situations/sahelcrisis' },
      },
    ],
    donate: [
      {
        org: 'HCR — Agence de l’ONU pour les réfugiés',
        url: 'https://donner.unhcr.org/fr/fr-fr/sahel',
        reliability: 'Absolue',
        note: 'Agence des Nations Unies chargée de la protection des populations déplacées.',
      },
    ],
  },
  {
    id: 'birmanie',
    emoji: '🇲🇲',
    flag: 'mm',
    title: 'Soutenez la Birmanie',
    intro: 'Depuis le coup d’État de 2021, le Myanmar sombre dans une crise « oubliée » ; les Rohingyas fuient à nouveau.',
    facts: [
      {
        text: 'Plus de 3,5 millions de personnes sont déplacées à l’intérieur du Myanmar.',
        source: { name: 'HCR — Urgence Myanmar', url: 'https://www.unhcr.org/emergencies/myanmar-emergency' },
      },
      {
        text: '150 000 Rohingyas ont de nouveau fui vers le Bangladesh (plus grand exode depuis 2017) ; plus d’un million de Rohingyas apatrides y vivent, dont 95 % dépendent de l’aide.',
        source: { name: 'HCR / ONU Info', url: 'https://news.un.org/en/story/2025/09/1165826' },
      },
    ],
    donate: [
      {
        org: 'HCR — Urgence Rohingya',
        url: 'https://www.unhcr.org/emergencies/rohingya-emergency',
        reliability: 'Absolue',
        note: 'Agence de l’ONU pour les réfugiés, protection des populations déplacées.',
      },
      {
        org: 'Action contre la Faim',
        url: 'https://www.actioncontrelafaim.org/nos-operations/myanmar/',
        reliability: 'Très Haute',
        note: 'ONG française historique, experte mondiale en sécurité alimentaire, label « Don en Confiance ».',
      },
    ],
  },
  {
    id: 'secours-populaire',
    emoji: '✊',
    title: 'Secours Populaire (France & monde)',
    intro: 'Le Secours populaire français agit partout, contre la pauvreté et l’exclusion, en France comme à l’international.',
    facts: [
      {
        text: 'Association reconnue d’utilité publique, fondée en 1945, actrice majeure de la solidarité (aide alimentaire, accès aux droits, aux soins, aux vacances).',
        source: { name: 'Secours populaire français', url: 'https://www.secourspopulaire.fr/' },
      },
      {
        text: 'Titulaire du label « Don en Confiance » et régulièrement auditée.',
        source: { name: 'Don en Confiance', url: 'https://www.secourspopulaire.fr/' },
      },
    ],
    donate: [
      {
        org: 'Secours Populaire',
        url: 'https://don.secourspopulaire.fr/defaut/~mon-don',
        reliability: 'Très Haute',
        note: 'Reconnue d’utilité publique, label « Don en Confiance ».',
      },
    ],
  },
  {
    id: 'msf',
    emoji: '🩺',
    title: 'Médecins Sans Frontières',
    intro: 'MSF apporte une aide médicale d’urgence dans plus de 70 pays, indépendamment de toute considération politique ou religieuse.',
    facts: [
      {
        text: 'ONG médicale fondée en 1971, prix Nobel de la paix 1999.',
        source: { name: 'Médecins Sans Frontières', url: 'https://www.msf.fr/' },
      },
      {
        text: 'L’immense majorité des dons va directement aux missions sur le terrain ; comptes audités et publics.',
        source: { name: 'MSF — Rapports financiers', url: 'https://www.msf.fr/agir/soutenir-nos-actions/donner-msf' },
      },
    ],
    donate: [
      {
        org: 'Médecins Sans Frontières',
        url: 'https://www.msf.fr/agir/soutenir-nos-actions/donner-msf',
        reliability: 'Très Haute',
        note: 'Une des ONG les plus fiables au monde, transparence financière stricte.',
      },
    ],
  },
];
