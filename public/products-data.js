// public/products-data.js — Catalogue officiel YONIX partagé
window.YONIX_PRODUCTS = [
  {
    id: 'test-paypal',
    img: '/logos/Yonix.png?v=8',
    banner: '/logos/paysages/chatgpt-fa.jpg',
    cat: 'services',
    name: 'Test',
    sub: 'Article temporaire de test (0,10 €)',
    badge: 'TEST',
    desc: "Produit temporaire de 0,10 € pour tester le paiement PayPal et la vérification automatique.",
    feat: [
      "Montant test : 0,10 €",
      "Vérification PayPal automatique"
    ],
    tiers: [
      { dur: 'Test 0,10 €', price: '0,10€', oldPrice: '', note: 'Test temporaire', best: true }
    ]
  },
  {
    id: 'gta-6',
    img: '/logos/gta6.png',
    banner: '/logos/paysages/gta-6.jpg',
    cat: 'services',
    name: 'Grand Theft Auto 6',
    sub: 'Profil PSN Secondaire · PS5 Uniquement',
    badge: 'PS5 EXCLUSIF',
    desc: "Accès via un profil PSN secondaire (pas une clé personnelle).\nVous devez jouer sur le profil fourni. PS5 uniquement.",
    feat: [
      "Jeu complet GTA 6 sur PlayStation 5",
      "Profil PSN secondaire fourni",
      "PS5 uniquement · Prix fixe 30€",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: 'PS5 · Profil PSN', price: '30€', oldPrice: '79,99€', note: 'PS5 Uniquement · Prix fixe 30€', best: true }
    ]
  },
  {
    id: 'gemini-pro-18m',
    img: '/logos/gemini.png',
    banner: '/logos/paysages/gemini-pro-18m.jpg',
    cat: 'ia',
    name: 'Gemini',
    sub: 'Formules 18 Mois, 2 Ans & 30 To Google One',
    badge: 'POPULAIRE',
    desc: "Abonnement officiel Google Gemini Pro (18 mois ou 2 ans) et formule Gemini AI 30 To activable sur votre compte via lien officiel.",
    feat: [
      "Modèles Gemini 1.5 & 2.0 Pro sans limite",
      "30 To Google One activable via lien officiel",
      "Activation sans carte bancaire",
      "Garantie complète · Support Discord 24/7"
    ],
    tiers: [
      { dur: 'Standard 18 Mois', price: '25€', oldPrice: '380,00€', note: 'Compte privé 18 mois', best: true },
      { dur: 'Gemini Pro 2 Ans', price: '35€', oldPrice: '520,00€', note: 'Accès garanti 24 mois' },
      { dur: 'Gemini AI 30 To (18 Mois)', price: '45€', oldPrice: '1 800,00€', note: 'Lien direct compte perso' }
    ]
  },
  {
    id: 'photoshop-2025',
    img: '/logos/adobe.png',
    banner: '/logos/paysages/photoshop-2025.jpg',
    cat: 'ia',
    name: 'Photoshop',
    sub: 'Version complète · Outils IA inclus',
    badge: 'COMPLET',
    desc: "Version complète d'Adobe Photoshop 2025 avec outils IA et retouche professionnelle débloqués.",
    feat: [
      "Toutes les fonctionnalités Photoshop 2025",
      "Outils IA Generative Fill inclus",
      "Compatible PC & Mac",
      "Accès permanent et support 24/7"
    ],
    tiers: [
      { dur: 'Complet 2025', price: '25€', oldPrice: '314,35€/an', note: 'Version complète', best: true }
    ]
  },
  {
    id: 'otacos',
    img: '/logos/otacos.png',
    banner: '/logos/paysages/otacos.jpg',
    cat: 'lifestyle',
    name: "O'Tacos",
    sub: 'Méthode exclusive en fichier .txt',
    badge: 'EXCLUSIF',
    desc: "Méthode exclusive pour accumuler des points fidélité O'Tacos en illimité.",
    feat: [
      "Points fidélité en illimité",
      "Valable dans tous les O'Tacos",
      "Livraison immédiate en fichier .txt",
      "Rentabilisé dès la 1ère commande"
    ],
    tiers: [
      { dur: 'Tech Illimitée (.txt)', price: '20€', oldPrice: '150,00€/an', note: 'Points illimités', best: true }
    ],
    file: 'tech-otacos.txt'
  },
  {
    id: 'basic-fit',
    img: '/logos/basicfit.png',
    banner: '/logos/paysages/basic-fit.jpg',
    cat: 'lifestyle',
    name: 'Basic fit',
    sub: 'Accès illimité toutes salles',
    badge: 'FITNESS',
    desc: "Abonnement complet Basic-Fit Ultimate valable dans toutes les salles en Europe, sans engagement.",
    feat: [
      "Accès illimité à toutes les salles",
      "Formule Ultimate avec accès amis",
      "Activation rapide et sécurisée",
      "Garantie totale sur la durée"
    ],
    tiers: [
      { dur: '2 Mois Ultimate', price: '15,00€', oldPrice: '89,97€', note: 'Accès 2 mois' },
      { dur: '1 An Ultimate', price: '100,00€', oldPrice: '419,88€/an', note: 'Accès 12 mois', best: true },
      { dur: 'Tech 2 Mois', price: '200,00€', oldPrice: '600,00€', note: 'Méthode création incluse' }
    ]
  },
  {
    id: 'chatgpt-fa',
    img: '/logos/chatgpt.png',
    banner: '/logos/paysages/chatgpt-fa.jpg',
    cat: 'ia',
    name: 'ChatGPT',
    sub: 'Accès IA complet sans restriction',
    badge: 'IA',
    desc: "Compte personnel ChatGPT FA avec accès illimité aux modèles avancés d'OpenAI.",
    feat: [
      "Accès illimité sans restriction",
      "Modèles avancés et historique complet",
      "Compatible ordinateur et mobile",
      "Livraison immédiate après paiement"
    ],
    tiers: [
      { dur: '1 Jour', price: '11,28€', oldPrice: '24,00€/mois', note: 'Accès 24h' },
      { dur: '7 Jours', price: '13,19€', oldPrice: '24,00€/mois', note: 'Accès 7 jours' },
      { dur: '1 Mois', price: '17,02€', oldPrice: '229,00€/mois', note: 'Accès 30 jours', best: true },
      { dur: 'ChatGPT Go 12 Mois (Lien)', price: '25€', oldPrice: '240,00€/an', note: 'Lien officiel 12 mois' }
    ]
  },
  {
    id: 'nitro-boost',
    img: '/logos/nitro_boost.png',
    banner: '/logos/paysages/nitro-boost.jpg',
    cat: 'services',
    name: 'Discord',
    sub: 'Abonnement Nitro + 2 Boosts',
    badge: 'DISCORD',
    desc: "Abonnement Discord Nitro complet avec 2 boosts de serveur, émojis globaux et streaming HD.",
    feat: [
      "Discord Nitro complet + 2 Server Boosts",
      "Émojis & stickers partout sur Discord",
      "Streaming 1080p 60 FPS et fichiers 500 Mo",
      "Activation rapide sur votre profil"
    ],
    tiers: [
      { dur: '1 Mois', price: '6,28€', oldPrice: '9,99€/mois', note: 'Boost 1 mois' },
      { dur: '3 Mois', price: '6,96€', oldPrice: '29,97€', note: 'Boost 3 mois', best: true },
      { dur: 'Décorations Aléatoires', price: '6,75€', oldPrice: '14,99€', note: 'Décoration Discord aléatoire' }
    ]
  },
  {
    id: 'spotify',
    img: '/logos/spotify.png',
    banner: '/logos/paysages/spotify.jpg',
    cat: 'streaming',
    name: 'Spotify',
    sub: 'Activé sur votre propre compte',
    badge: 'POPULAIRE',
    desc: "Abonnement Spotify Premium 12 mois sans publicité, écoute hors-ligne et qualité audio maximale.",
    feat: [
      "Activé directement sur votre compte",
      "12 mois sans publicité",
      "Téléchargement hors-connexion",
      "Qualité Very High & garantie 1 an"
    ],
    tiers: [
      { dur: '1 An', price: '35€', oldPrice: '133,44€/an', note: 'Activé sur votre compte', best: true }
    ]
  },
  {
    id: 'netflix',
    img: '/logos/netflix.png',
    banner: '/logos/paysages/netflix.jpg',
    cat: 'streaming',
    name: 'Netflix',
    sub: 'Ultra HD 4K · Multi-écrans',
    badge: '4K ULTRA HD',
    desc: "Abonnement Netflix Premium 12 mois avec streaming 4K HDR sur tous vos appareils.",
    feat: [
      "Résolution 4K Ultra HD et Dolby Atmos",
      "Garantie active 12 mois complets",
      "Compatible TV, PC, tablette et mobile",
      "Profil personnel sécurisé"
    ],
    tiers: [
      { dur: '1 An (4K Ultra HD)', price: '15€', oldPrice: '239,88€/an', note: 'Abonnement 12 mois', best: true }
    ]
  },
  {
    id: 'crunchyroll',
    img: '/logos/crunchyroll.png',
    banner: '/logos/paysages/crunchyroll.jpg',
    cat: 'streaming',
    name: 'Crunchyroll',
    sub: 'Activé sur votre propre compte',
    badge: 'ANIME',
    desc: "Abonnement Crunchyroll Fan 12 mois pour profiter de tout le catalogue anime sans publicité.",
    feat: [
      "Activé sur votre propre compte",
      "Catalogue anime intégral sans pub",
      "Simulcast 1h après le Japon",
      "Full HD & garantie 12 mois"
    ],
    tiers: [
      { dur: '1 An FAN', price: '28€', oldPrice: '71,88€/an', note: 'Activé sur votre compte', best: true }
    ]
  },
  {
    id: 'canva',
    img: '/logos/canva.png',
    banner: '/logos/paysages/canva.jpg',
    cat: 'ia',
    name: 'Canva',
    sub: 'Activé sur votre propre compte',
    badge: 'DESIGN',
    desc: "Accès Canva Pro 12 mois avec tous les templates premium, détourage 1 clic et outils IA.",
    feat: [
      "Activé sur votre propre compte",
      "100M+ photos, vidéos et templates",
      "Outils IA et suppression de fond",
      "1 To cloud & garantie 1 an"
    ],
    tiers: [
      { dur: '1 An Pro', price: '15€', oldPrice: '110,00€/an', note: 'Activé sur votre compte', best: true }
    ]
  },
  {
    id: 'disneyplus',
    img: '/logos/disneyplus.png',
    banner: '/logos/paysages/disneyplus.jpg',
    cat: 'streaming',
    name: 'Disney +',
    sub: 'Catalogue complet · 12 Mois',
    badge: 'STREAMING',
    desc: "Abonnement Disney+ 12 mois avec Disney, Pixar, Marvel, Star Wars et Star en 4K UHD.",
    feat: [
      "Disney, Marvel, Pixar et Star Wars",
      "Streaming 4K UHD & HDR",
      "Garanti pendant 12 mois",
      "Livraison immédiate après paiement"
    ],
    tiers: [
      { dur: '1 An', price: '15€', oldPrice: '139,90€/an', note: 'Livraison immédiate', best: true }
    ]
  },
  {
    id: 'deezer',
    img: '/logos/deezer.png',
    banner: '/logos/paysages/deezer.jpg',
    cat: 'streaming',
    name: 'Deezer',
    sub: '3 Mois · Tech Deezer FA 2 Mois',
    badge: 'MUSIQUE',
    desc: "Abonnement Deezer Premium sans pub ou méthode Tech Deezer FA 2 mois.",
    feat: [
      "Audio HiFi sans publicité",
      "Écoute hors-connexion illimitée",
      "Choix 3 Mois ou Tech FA 2 Mois",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: '3 Mois', price: '5€', oldPrice: '35,97€', note: 'Accès 3 mois', best: true },
      { dur: 'Tech Deezer FA 2 Mois', price: '35€', oldPrice: '119,88€', note: 'Méthode FA 2 mois' }
    ]
  },
  {
    id: 'apple-music',
    img: '/logos/apple-music.png',
    banner: '/logos/paysages/apple-music.jpg',
    cat: 'streaming',
    name: 'Apple Music',
    sub: '1 Mois · Tech Apple Music',
    badge: 'MUSIQUE',
    desc: "Accès Apple Music 1 mois sans pub ou méthode Tech Apple Music.",
    feat: [
      "Audio spatial & lossless sans pub",
      "Compatible iPhone, Android & PC",
      "Choix 1 Mois ou Tech complète",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: '1 Mois', price: '3€', oldPrice: '10,99€', note: 'Accès 1 mois', best: true },
      { dur: 'Tech Apple Music', price: '25€', oldPrice: '131,88€/an', note: 'Méthode complète' }
    ]
  },
  {
    id: 'sncf',
    img: '/logos/sncf.png',
    banner: '/logos/paysages/sncf.jpg',
    cat: 'lifestyle',
    name: 'SNCF',
    sub: 'Réduction -90% · 1 An',
    badge: 'VOYAGE',
    desc: "Accès réduction SNCF -90% valable pendant 1 an.",
    feat: [
      "-90% sur vos trajets SNCF",
      "Valable 12 mois complets",
      "Livraison sur ticket Discord",
      "Support réactif 24/7"
    ],
    tiers: [
      { dur: '1 An (-90%)', price: '40€', oldPrice: '490,00€/an', note: 'Valable 1 an', best: true }
    ]
  },
  {
    id: 'prime-video',
    img: '/logos/prime-video.png',
    banner: '/logos/paysages/prime-video.jpg',
    cat: 'streaming',
    name: 'Prime Video',
    sub: 'FA 6 Mois · Tech Free Amazon Prime',
    badge: 'STREAMING',
    desc: "Compte Prime Video FA 6 mois ou méthode Tech Free Amazon Prime.",
    feat: [
      "Films, séries & Originals en HD/4K",
      "Compte FA 6 mois garanti",
      "Option Tech Free Amazon Prime",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: 'FA 6 Mois', price: '20€', oldPrice: '41,94€', note: 'Compte FA 6 mois', best: true },
      { dur: 'Tech Free Amazon Prime', price: '40€', oldPrice: '120,00€/an', note: 'Méthode incluse' }
    ]
  },
  {
    id: 'fortnite',
    img: '/logos/fortnite.png',
    banner: '/logos/paysages/fortnite.jpg',
    cat: 'services',
    name: 'Fortnite',
    sub: 'Comptes Random, 5-10 & 50-300 Skins',
    badge: 'FORTNITE',
    desc: "Comptes Fortnite livrés avec accès : Random, 5-10 skins ou 50-300 skins.",
    feat: [
      "Livraison rapide après paiement",
      "3 paliers de skins au choix",
      "Vérifié avant envoi",
      "Support Discord 24/7"
    ],
    tiers: [
      { dur: 'Compte Random', price: '2,50€', oldPrice: '15,00€', note: 'Skins aléatoires' },
      { dur: '5-10 Skins', price: '4,50€', oldPrice: '29,99€', note: '5 à 10 skins', best: true },
      { dur: '50-300 Skins', price: '8,50€', oldPrice: '79,99€', note: '50 à 300 skins' }
    ]
  },
  {
    id: 'apple-tv',
    img: '/logos/apple-tv.png',
    banner: '/logos/paysages/apple-tv.jpg',
    cat: 'streaming',
    name: 'Apple TV+',
    sub: 'Formules 1 Mois & 12 Mois',
    badge: 'STREAMING',
    desc: "Abonnement Apple TV+ en 4K HDR avec tout le catalogue Apple Originals.",
    feat: [
      "Séries & films Apple Originals 4K HDR",
      "Sans publicité · Multi-appareils",
      "Choix 1 Mois ou 12 Mois",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: '1 Mois', price: '5€', oldPrice: '9,99€', note: 'Accès 1 mois' },
      { dur: '12 Mois', price: '30€', oldPrice: '119,88€/an', note: 'Accès 12 mois', best: true }
    ]
  },
  {
    id: 'duolingo',
    img: '/logos/duolingo.png',
    banner: '/logos/paysages/duolingo.jpg',
    cat: 'lifestyle',
    name: 'Duolingo',
    sub: 'Formules 1 Mois & 12 Mois',
    badge: 'LANGUES',
    desc: "Abonnement Duolingo Super sans pub avec vies illimitées.",
    feat: [
      "Vies illimitées & zéro pub",
      "Révisions personnalisées incluses",
      "Choix 1 Mois ou 12 Mois",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: '1 Mois', price: '2,50€', oldPrice: '12,99€', note: 'Super 1 mois' },
      { dur: '12 Mois', price: '25€', oldPrice: '89,99€/an', note: 'Accès 12 mois', best: true }
    ]
  },
  {
    id: 'twitch-prime',
    img: '/logos/twitch-prime.png',
    banner: '/logos/paysages/twitch-prime.jpg',
    cat: 'streaming',
    name: 'Twitch Prime',
    sub: 'Accès FA · 1 Mois',
    badge: 'TWITCH',
    desc: "Compte Twitch Prime FA actif 1 mois avec abonnement gratuit inclus.",
    feat: [
      "Compte Twitch Prime Full Access",
      "1 sub gratuit inclus",
      "Badges & récompenses Prime",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: '1 Mois', price: '2,50€', oldPrice: '9,99€', note: 'Prime FA 1 mois', best: true }
    ]
  },
  {
    id: 'vbucks',
    img: '/logos/vbucks.png',
    banner: '/logos/paysages/vbucks.jpg',
    cat: 'services',
    name: 'V-Bucks',
    sub: '800 V-Bucks pour 1€',
    badge: 'TECH',
    desc: "Méthode exclusive pour obtenir 800 V-Bucks pour seulement 1€.",
    feat: [
      "800 V-Bucks pour 1€",
      "Guide clair & rapide",
      "Réutilisable instantanément",
      "Support Discord 24/7"
    ],
    tiers: [
      { dur: 'Tech 800 V-Bucks pour 1€', price: '5€', oldPrice: '29,99€', note: 'Méthode complète', best: true }
    ]
  },
  {
    id: 'booking',
    img: '/logos/booking.png',
    banner: '/logos/paysages/booking.jpg',
    cat: 'lifestyle',
    name: 'Booking',
    sub: 'Méthode exclusive Booking',
    badge: 'VOYAGE',
    desc: "Méthode exclusive Booking pour réduire fortement vos réservations d'hôtels.",
    feat: [
      "Méthode Booking complète",
      "Instructions étape par étape",
      "Rentabilisée dès la 1ère réservation",
      "Support Discord 24/7"
    ],
    tiers: [
      { dur: 'Tech Booking', price: '45€', oldPrice: '250,00€', note: 'Méthode complète', best: true }
    ]
  },
  {
    id: 'iptv',
    img: '/logos/iptv.png',
    banner: '/logos/paysages/iptv.jpg',
    cat: 'streaming',
    name: 'IPTV',
    sub: '24 Heures · 3 Mois · Tech Lifetime',
    badge: 'TV 4K',
    desc: "Accès IPTV 4K (24h ou 3 mois) ou méthode Tech Free IPTV Lifetime.",
    feat: [
      "Chaînes TV, sport, films & séries 4K",
      "Compatible Smart TV, Box, PC & mobile",
      "Choix 24h, 3 mois ou Tech Lifetime",
      "Livraison rapide sur ticket Discord"
    ],
    tiers: [
      { dur: 'Account 24 Heures', price: '2,75€', oldPrice: '9,99€', note: 'Accès 24h' },
      { dur: '3 Mois', price: '15€', oldPrice: '39,99€', note: 'Accès 3 mois', best: true },
      { dur: 'Tech Free IPTV Lifetime', price: '45€', oldPrice: '240,00€', note: 'Méthode à vie' }
    ]
  },
  {
    id: 'dominos',
    img: '/logos/dominos.png',
    banner: '/logos/paysages/dominos.jpg',
    cat: 'lifestyle',
    name: "Domino's Pizza",
    sub: 'Méthode pizza gratuite',
    badge: 'FOOD',
    desc: "Méthode exclusive Domino's Pizza pour commander vos pizzas gratuitement.",
    feat: [
      "Méthode pizza gratuite Domino's",
      "Instructions simples & rapides",
      "Rentabilisée dès la 1ère commande",
      "Support Discord 24/7"
    ],
    tiers: [
      { dur: 'Tech Pizza Gratuite', price: '15€', oldPrice: '90,00€', note: 'Méthode complète', best: true }
    ]
  }
];
