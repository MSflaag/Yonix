// public/products-data.js — Catalogue officiel YONIX partagé
window.YONIX_PRODUCTS = [
  {
    id: 'gta-6',
    img: '/logos/gta6.png',
    banner: '/logos/paysages/gta-6.jpg',
    cat: 'gaming',
    name: 'GTA 6 — PS5',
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
    name: 'Gemini Pro+ & AI (30 To)',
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
    name: 'Adobe Photoshop 2025',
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
    name: "O'Tacos — Tech Points Illimités",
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
    name: 'Basic-Fit Ultimate',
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
    name: 'ChatGPT FA Illimité',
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
      { dur: '1 Mois', price: '17,02€', oldPrice: '229,00€/mois', note: 'Accès 30 jours', best: true }
    ]
  },
  {
    id: 'nitro-boost',
    img: '/logos/nitro_boost.png',
    banner: '/logos/paysages/nitro-boost.jpg',
    cat: 'gaming',
    name: 'Discord Nitro Boost',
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
      { dur: '3 Mois', price: '6,96€', oldPrice: '29,97€', note: 'Boost 3 mois', best: true }
    ]
  },
  {
    id: 'spotify',
    img: '/logos/spotify.png',
    banner: '/logos/paysages/spotify.jpg',
    cat: 'streaming',
    name: 'Spotify Premium 1 An',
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
    name: 'Netflix Premium 4K · 1 An',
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
    name: 'Crunchyroll Fan · 1 An',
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
    name: 'Canva Pro · 1 An',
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
    name: 'Disney+ Premium · 1 An',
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
  }
];
