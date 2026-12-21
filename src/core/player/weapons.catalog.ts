/**
 * Top 100 pop-culture weapons by tier.
 * Shop prices come from {@link TIER_PRICE_RANGE}, interpolated by position in the tier.
 * Buying any weapon of tier N unlocks tier N+1.
 */

import { formatCopCurrency } from "../../shared/utils/currency/format-cop";

export type WeaponTier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Weapon {
  id: string;
  name: string;
  tier: WeaponTier;
  /** Wallet cost to buy. */
  price: number;
  description: string;
}

const WEAPON_DEFS: readonly Weapon[] = [
  // --- Nivel 1: Basura absoluta (Armas de broma o humillación) ---
  {
    id: "la-chancla-de-mama-cultura-pop-memes",
    name: "La chancla de mamá (Cultura pop / Memes)",
    tier: 1,
    price: 2_500,
    description: "Daño físico nulo, daño psicológico crítico.",
  },
  {
    id: "pez-bofetada-holy-mackerel-team-fortress-2",
    name: "Pez bofetada / Holy Mackerel (Team Fortress 2)",
    tier: 1,
    price: 3_111,
    description:
      "Literalmente un pescado envuelto en periódico para abofetear enemigos.",
  },
  {
    id: "espada-de-madera-the-legend-of-zelda",
    name: "Espada de madera (The Legend of Zelda)",
    tier: 1,
    price: 3_722,
    description: "Se quema si te acercas a una antorcha.",
  },
  {
    id: "cuchara-oxidada-elder-scrolls-rpgs-clasicos",
    name: "Cuchara oxidada (Elder Scrolls / RPGs clásicos)",
    tier: 1,
    price: 4_333,
    description: "Tardas tres horas en matar a una rata.",
  },
  {
    id: "el-palo-de-la-verdad-south-park-the-stick-of-truth",
    name: "El palo de la verdad (South Park: The Stick of Truth)",
    tier: 1,
    price: 4_944,
    description: "Una simple rama que todos se toman demasiado en serio.",
  },
  {
    id: "platano-worms",
    name: "Plátano (Worms)",
    tier: 1,
    price: 5_556,
    description: "Tarda en explotar y suele rebotar hacia ti.",
  },
  {
    id: "sarten-pubg-left-4-dead-2",
    name: "Sartén (PUBG / Left 4 Dead 2)",
    tier: 1,
    price: 6_167,
    description: "Hace un sonido glorioso al golpear, pero tiene cero alcance.",
  },
  {
    id: "lanzapedos-gru-mi-villano-favorito",
    name: "Lanzapedos (Gru, mi villano favorito)",
    tier: 1,
    price: 6_778,
    description: "Aturde por asco, pero no gana guerras.",
  },
  {
    id: "la-pierna-de-wirt-diablo-ii",
    name: "La Pierna de Wirt (Diablo II)",
    tier: 1,
    price: 7_389,
    description:
      "Una prótesis de madera que solo sirve para abrir el nivel de las vacas.",
  },
  {
    id: "ramo-de-flores-gta-san-andreas",
    name: "Ramo de flores (GTA San Andreas)",
    tier: 1,
    price: 8_000,
    description: "Un regalo romántico usado para golpear peatones.",
  },

  // --- Nivel 2: Armas absurdas pero sorprendentemente molestas ---
  {
    id: "el-fierro-golpeador-de-parejas-felices-los-simpson",
    name: "El Fierro Golpeador de Parejas Felices (Los Simpson)",
    tier: 2,
    price: 20_000,
    description:
      "Un tubo de metal con una misión muy específica y cero aerodinámica.",
  },
  {
    id: "el-consolador-gigante-morado-the-penetrator-saints-row-the-t",
    name: "El consolador gigante morado / The Penetrator (Saints Row: The Third)",
    tier: 2,
    price: 23_333,
    description: "Humillante y contundente, aunque ridículo.",
  },
  {
    id: "guante-de-espuma-dead-rising-2",
    name: "Guante de espuma (Dead Rising 2)",
    tier: 2,
    price: 26_667,
    description: "Gigante, inofensivo, pero ideal para empujar zombis.",
  },
  {
    id: "espada-de-globo-terraria",
    name: "Espada de globo (Terraria)",
    tier: 2,
    price: 30_000,
    description: "Hace ruido al golpear y poco más.",
  },
  {
    id: "lanzador-de-discos-de-vinilo-shaun-of-the-dead",
    name: "Lanzador de discos de vinilo (Shaun of the Dead)",
    tier: 2,
    price: 33_333,
    description: "Solo si tienes mala puntería con los discos que odias.",
  },
  {
    id: "oveja-explosiva-worms",
    name: "Oveja explosiva (Worms)",
    tier: 2,
    price: 36_667,
    description: "Caótica y difícil de controlar.",
  },
  {
    id: "pistola-de-clavos-quake-f-e-a-r",
    name: "Pistola de clavos (Quake / F.E.A.R.)",
    tier: 2,
    price: 40_000,
    description: "Útil en la obra, decente a corta distancia.",
  },
  {
    id: "bate-con-clavos-de-steve-stranger-things",
    name: "Bate con clavos de Steve (Stranger Things)",
    tier: 2,
    price: 43_333,
    description:
      "Icónico contra Demogorgons jóvenes, limitado contra algo más grande.",
  },
  {
    id: "regla-de-baldi-baldi-s-basics",
    name: "Regla de Baldi (Baldi's Basics)",
    tier: 2,
    price: 46_667,
    description: "Aterradora en un pasillo escolar, inútil fuera de él.",
  },
  {
    id: "aspiradora-poltergust-3000-luigi-s-mansion",
    name: "Aspiradora Poltergust 3000 (Luigi's Mansion)",
    tier: 2,
    price: 50_000,
    description: "Solo funciona si tu enemigo es un fantasma.",
  },

  // --- Nivel 3: Herramientas convertidas en iconos ---
  {
    id: "la-palanca-crowbar-half-life",
    name: "La Palanca / Crowbar (Half-Life)",
    tier: 3,
    price: 100_000,
    description:
      "El arma insignia de Gordon Freeman; indestructible y confiable.",
  },
  {
    id: "llave-inglesa-bioshock",
    name: "Llave inglesa (BioShock)",
    tier: 3,
    price: 116_667,
    description: "La primera defensa en Rapture.",
  },
  {
    id: "cortadora-de-plasma-dead-space",
    name: "Cortadora de plasma (Dead Space)",
    tier: 3,
    price: 133_333,
    description: "Una herramienta minera perfecta para desmembrar necromorfos.",
  },
  {
    id: "motosierra-doom-gears-of-war-lancer",
    name: "Motosierra (Doom / Gears of War - Lancer)",
    tier: 3,
    price: 150_000,
    description: "Brutal a quemarropa, pero te deja expuesto mientras cortas.",
  },
  {
    id: "bate-lucille-the-walking-dead",
    name: "Bate Lucille (The Walking Dead)",
    tier: 3,
    price: 166_667,
    description:
      "Alambre de púas y madera; intimidante pero requiere fuerza bruta.",
  },
  {
    id: "pistola-de-portales-portal",
    name: "Pistola de portales (Portal)",
    tier: 3,
    price: 183_333,
    description:
      "No hace daño directo, pero puede enviarte a la Luna o a un pozo de ácido.",
  },
  {
    id: "pistola-de-gravedad-half-life-2",
    name: "Pistola de gravedad (Half-Life 2)",
    tier: 3,
    price: 200_000,
    description:
      "Convierte cualquier sierra circular o radiador en un proyectil letal.",
  },
  {
    id: "cuchillo-balistico-call-of-duty-black-ops",
    name: "Cuchillo balístico (Call of Duty: Black Ops)",
    tier: 3,
    price: 216_667,
    description: "Divertido, pero si fallas el disparo te quedas desarmado.",
  },
  {
    id: "pico-de-diamante-minecraft",
    name: "Pico de diamante (Minecraft)",
    tier: 3,
    price: 233_333,
    description: "Mítico para minar, respetable en combate cuerpo a cuerpo.",
  },
  {
    id: "aguijon-hollow-knight",
    name: "Aguijón (Hollow Knight)",
    tier: 3,
    price: 250_000,
    description: "Pequeño en nuestro mundo, letal en Hallownest.",
  },

  // --- Nivel 4: Armas clásicas de videojuegos y cine de acción ---
  {
    id: "punos-de-acero-nudillos-de-bronce-streets-of-rage",
    name: "Puños de acero / Nudillos de bronce (Streets of Rage)",
    tier: 4,
    price: 500_000,
    description: "Clásico callejero.",
  },
  {
    id: "latigo-vampire-killer-castlevania",
    name: "Látigo Vampire Killer (Castlevania)",
    tier: 4,
    price: 577_778,
    description:
      "Letal contra criaturas de la noche, más exigente contra humanos.",
  },
  {
    id: "batarang-batman",
    name: "Batarang (Batman)",
    tier: 4,
    price: 655_556,
    description: "Versátil y preciso, pero no letal.",
  },
  {
    id: "escudo-del-capitan-america-marvel",
    name: "Escudo del Capitán América (Marvel)",
    tier: 4,
    price: 733_333,
    description: "Defensa casi absoluta y rebote imposible.",
  },
  {
    id: "hoja-oculta-assassin-s-creed",
    name: "Hoja oculta (Assassin's Creed)",
    tier: 4,
    price: 811_111,
    description: "La perfección del sigilo, terrible en un duelo abierto.",
  },
  {
    id: "cuchillo-de-rambo-rambo",
    name: "Cuchillo de Rambo (Rambo)",
    tier: 4,
    price: 888_889,
    description: "Supervivencia y combate cercano en la jungla.",
  },
  {
    id: "katana-de-hattori-hanzo-kill-bill",
    name: "Katana de Hattori Hanzo (Kill Bill)",
    tier: 4,
    price: 966_667,
    description: "Filo legendario capaz de cortar acero inferior.",
  },
  {
    id: "sable-de-blade-blade",
    name: "Sable de Blade (Blade)",
    tier: 4,
    price: 1_044_444,
    description: "Diseñado con sistemas anti-robo para cazar vampiros.",
  },
  {
    id: "colt-1911-desert-eagle-counter-strike",
    name: "Colt 1911 / Desert Eagle (Counter-Strike)",
    tier: 4,
    price: 1_122_222,
    description:
      "Icónicas en los shooters, dependen totalmente de tu puntería.",
  },
  {
    id: "needler-aguijoneador-halo",
    name: "Needler / Aguijoneador (Halo)",
    tier: 4,
    price: 1_200_000,
    description: "Sus cristales rosas explotan tras clavarse en el objetivo.",
  },

  // --- Nivel 5: Armamento pesado y mágico de rango medio ---
  {
    id: "lanzagranadas-con-motosierra-lancer-gears-of-war",
    name: "Lanzagranadas con motosierra / Lancer (Gears of War)",
    tier: 5,
    price: 3_000_000,
    description:
      "Rifle de asalto + motosierra; el sueño de todo fan de la acción.",
  },
  {
    id: "fat-man-fallout",
    name: "Fat Man (Fallout)",
    tier: 5,
    price: 3_555_556,
    description:
      "Un lanzador portátil de mini-bombas nucleares; igual de peligroso para ti si disparas muy cerca.",
  },
  {
    id: "bfg-9000-doom",
    name: "BFG 9000 (DOOM)",
    tier: 5,
    price: 4_111_111,
    description:
      "Big Fucking Gun; desintegra habitaciones enteras de demonios.",
  },
  {
    id: "gjallarhorn-destiny",
    name: "Gjallarhorn (Destiny)",
    tier: 5,
    price: 4_666_667,
    description: "El lanzacohetes exótico más famoso de los shooters modernos.",
  },
  {
    id: "martillo-de-gravedad-halo",
    name: "Martillo de gravedad (Halo)",
    tier: 5,
    price: 5_222_222,
    description: "Destroza vehículos y envía enemigos a volar.",
  },
  {
    id: "mjolnir-marvel-mitologia",
    name: "Mjolnir (Marvel / Mitología)",
    tier: 5,
    price: 5_777_778,
    description:
      "Solo los dignos pueden levantarlo; controla el rayo y vuelve a tu mano.",
  },
  {
    id: "stormbreaker-avengers-infinity-war",
    name: "Stormbreaker (Avengers: Infinity War)",
    tier: 5,
    price: 6_333_333,
    description:
      "El hacha capaz de resistir el poder de las Gemas del Infinito.",
  },
  {
    id: "hacha-leviatan-god-of-war",
    name: "Hacha Leviatán (God of War)",
    tier: 5,
    price: 6_888_889,
    description:
      "Imbuida en hielo, vuelve a la mano de Kratos y congela dioses.",
  },
  {
    id: "espadas-del-caos-god-of-war",
    name: "Espadas del Caos (God of War)",
    tier: 5,
    price: 7_444_444,
    description:
      "Encadenadas a los brazos de Kratos y ardientes con fuego primordial.",
  },
  {
    id: "hacha-de-gorehowl-aullavisceras-world-of-warcraft",
    name: "Hacha de Gorehowl / Aullavísceras (World of Warcraft)",
    tier: 5,
    price: 8_000_000,
    description: "El hacha de Grommash Hellscream; pesada, salvaje y letal.",
  },

  // --- Nivel 6: Espadas icónicas de ficción (Potentes pero con límites) ---
  {
    id: "garra-juego-de-tronos",
    name: "Garra (Juego de Tronos)",
    tier: 6,
    price: 20_000_000,
    description:
      "Acero valyrio de Jon Snow; mata Caminantes Blancos sin esfuerzo.",
  },
  {
    id: "aguja-juego-de-tronos",
    name: "Aguja (Juego de Tronos)",
    tier: 6,
    price: 23_333_333,
    description:
      "Ligera y rápida, perfecta para el estilo de danza del agua de Arya Stark.",
  },
  {
    id: "anduril-narsil-el-senor-de-los-anillos",
    name: "Andúril / Narsil (El Señor de los Anillos)",
    tier: 6,
    price: 26_666_667,
    description: "La espada reforjada del rey de Gondor; intimidante y noble.",
  },
  {
    id: "dardo-sting-el-senor-de-los-anillos",
    name: "Dardo / Sting (El Señor de los Anillos)",
    tier: 6,
    price: 30_000_000,
    description: "Brilla en azul cuando hay orcos cerca.",
  },
  {
    id: "espada-de-gryffindor-harry-potter",
    name: "Espada de Gryffindor (Harry Potter)",
    tier: 6,
    price: 33_333_333,
    description: "Absorbe aquello que la fortalece (como veneno de basilisco).",
  },
  {
    id: "espada-de-altair-assassin-s-creed",
    name: "Espada de Altair (Assassin's Creed)",
    tier: 6,
    price: 36_666_667,
    description: "La mejor hoja de la hermandad en su época.",
  },
  {
    id: "espada-del-augurio-thundercats",
    name: "Espada del Augurio (ThunderCats)",
    tier: 6,
    price: 40_000_000,
    description:
      "Permite ver más allá de lo evidente y lanza rayos de energía.",
  },
  {
    id: "espada-de-grayskull-he-man",
    name: "Espada de Grayskull (He-Man)",
    tier: 6,
    price: 43_333_333,
    description: "Canaliza el poder de Grayskull y transforma a su portador.",
  },
  {
    id: "llave-espada-kingdom-key-kingdom-hearts",
    name: "Llave Espada / Kingdom Key (Kingdom Hearts)",
    tier: 6,
    price: 46_666_667,
    description:
      "Parece una llave gigante, pero sella mundos y derrota a la oscuridad.",
  },
  {
    id: "espada-de-energia-halo",
    name: "Espada de energía (Halo)",
    tier: 6,
    price: 50_000_000,
    description:
      "Hoja de plasma puro de los Élites; corta casi cualquier cosa, pero tiene batería limitada.",
  },

  // --- Nivel 7: Espadas legendarias de videojuegos (Poder elemental y sobrenatural) ---
  {
    id: "espada-maestra-master-sword-the-legend-of-zelda",
    name: "Espada Maestra / Master Sword (The Legend of Zelda)",
    tier: 7,
    price: 100_000_000,
    description:
      "La espada destructora del mal; lanza rayos cuando tienes la vida al máximo.",
  },
  {
    id: "espada-biggoron-ocarina-of-time",
    name: "Espada Biggoron (Ocarina of Time)",
    tier: 7,
    price: 116_666_667,
    description:
      "Gigante, a dos manos y el doble de fuerte que la Espada Maestra.",
  },
  {
    id: "espada-de-la-fiera-deidad-majora-s-mask",
    name: "Espada de la Fiera Deidad (Majora's Mask)",
    tier: 7,
    price: 133_333_333,
    description: "Dispara discos de energía mágica con cada tajo.",
  },
  {
    id: "uchigatana-rios-de-sangre-elden-ring",
    name: "Uchigatana / Ríos de Sangre (Elden Ring)",
    tier: 7,
    price: 150_000_000,
    description:
      "Famosa por destrozar jefes a base de acumulación de hemorragia.",
  },
  {
    id: "espada-de-la-noche-y-la-llama-elden-ring",
    name: "Espada de la Noche y la Llama (Elden Ring)",
    tier: 7,
    price: 166_666_667,
    description: "Combina magia cósmica con fuego devastador.",
  },
  {
    id: "espada-de-luz-de-luna-moonlight-greatsword-fromsoftware",
    name: "Espada de Luz de Luna / Moonlight Greatsword (FromSoftware)",
    tier: 7,
    price: 183_333_333,
    description: "Un clásico de FromSoftware que lanza ondas de energía lunar.",
  },
  {
    id: "zweihander-del-caos-dark-souls",
    name: "Zweihänder del Caos (Dark Souls)",
    tier: 7,
    price: 200_000_000,
    description:
      "El arma favorita de los jugadores que quieren aplastar enemigos con pura fuerza.",
  },
  {
    id: "espada-de-astora-claymore-dark-souls",
    name: "Espada de Astora / Claymore (Dark Souls)",
    tier: 7,
    price: 216_666_667,
    description: "Confiable, equilibrada y capaz de acompañarte todo el juego.",
  },
  {
    id: "rebellion-devil-may-cry",
    name: "Rebellion (Devil May Cry)",
    tier: 7,
    price: 233_333_333,
    description: "La espada demoníaca de Dante; despierta su poder interior.",
  },
  {
    id: "red-queen-devil-may-cry",
    name: "Red Queen (Devil May Cry)",
    tier: 7,
    price: 250_000_000,
    description:
      "Tiene un acelerador de motocicleta en la empuñadura para impulsar los cortes con fuego.",
  },

  // --- Nivel 8: Espadas míticas y malditas (Capaces de cambiar el mundo) ---
  {
    id: "alastor-devil-may-cry",
    name: "Alastor (Devil May Cry)",
    tier: 8,
    price: 500_000_000,
    description:
      "Otorga velocidad y poder del rayo a quien sobrevive a ser atravesado por ella.",
  },
  {
    id: "espada-de-sparda-devil-may-cry",
    name: "Espada de Sparda (Devil May Cry)",
    tier: 8,
    price: 577_777_778,
    description:
      "Contiene el poder del legendario caballero oscuro que salvó a la humanidad.",
  },
  {
    id: "soul-edge-soulcalibur",
    name: "Soul Edge (Soulcalibur)",
    tier: 8,
    price: 655_555_556,
    description:
      "Una espada viva y maldita que devora almas y corrompe a su portador.",
  },
  {
    id: "soul-calibur-soulcalibur",
    name: "Soul Calibur (Soulcalibur)",
    tier: 8,
    price: 733_333_333,
    description: "La contraparte sagrada creada para destruir a Soul Edge.",
  },
  {
    id: "dragonslayer-matadragones-berserk",
    name: "Dragonslayer / Matadragones (Berserk)",
    tier: 8,
    price: 811_111_111,
    description:
      "Era demasiado grande para llamarla espada; más bien era un enorme trozo de hierro. Empapada en sangre astral, puede herir seres espirituales.",
  },
  {
    id: "espada-de-plata-de-geralt-aerondight-the-witcher-3",
    name: "Espada de plata de Geralt / Aerondight (The Witcher 3)",
    tier: 8,
    price: 888_888_889,
    description:
      "Carga poder con cada golpe sin recibir daño y escala eternamente con el nivel del jugador.",
  },
  {
    id: "el-druin-la-espada-de-la-justicia-diablo",
    name: "El'druin, la Espada de la Justicia (Diablo)",
    tier: 8,
    price: 966_666_667,
    description:
      "El arma del arcángel Tyrael; atraviesa demonios con luz pura y solo puede ser empuñada por alguien justo.",
  },
  {
    id: "azzinoth-gujas-de-guerra-de-azzinoth-world-of-warcraft",
    name: "Azzinoth / Gujas de guerra de Azzinoth (World of Warcraft)",
    tier: 8,
    price: 1_044_444_444,
    description:
      "Las hojas demoníacas de Illidan Tempestira; rápidas, verdes y devastadoras.",
  },
  {
    id: "crematoria-ashbringer-world-of-warcraft",
    name: "Crematoria / Ashbringer (World of Warcraft)",
    tier: 8,
    price: 1_122_222_222,
    description: "Reduce a cenizas a los no-muertos con un solo toque.",
  },
  {
    id: "agonia-de-escarcha-frostmourne-world-of-warcraft",
    name: "Agonía de Escarcha / Frostmourne (World of Warcraft)",
    tier: 8,
    price: 1_200_000_000,
    description:
      "La espada rúnica del Rey Exánime; roba las almas de quienes mata y controla la muerte.",
  },

  // --- Nivel 9: Espadas de poder cósmico y divino ---
  {
    id: "buster-sword-espada-mortal-final-fantasy-vii",
    name: "Buster Sword / Espada Mortal (Final Fantasy VII)",
    tier: 9,
    price: 3_000_000_000,
    description:
      "Gigante, icónica y símbolo de legado y honor para Cloud Strife.",
  },
  {
    id: "masamune-final-fantasy-vii",
    name: "Masamune (Final Fantasy VII)",
    tier: 9,
    price: 3_555_555_556,
    description:
      "La katana absurdamente larga de Sephiroth; solo él puede manejarla con velocidad sobrehumana.",
  },
  {
    id: "gunblade-sable-pistola-final-fantasy-viii",
    name: "Gunblade / Sable Pistola (Final Fantasy VIII)",
    tier: 9,
    price: 4_111_111_111,
    description:
      "Combina el corte de una espada con la vibración explosiva de un disparo al impactar.",
  },
  {
    id: "ultima-weapon-final-fantasy",
    name: "Ultima Weapon (Final Fantasy)",
    tier: 9,
    price: 4_666_666_667,
    description:
      "Su poder crece proporcionalmente a la vitalidad de su portador.",
  },
  {
    id: "espada-de-muramasa-ninja-gaiden-mitologia",
    name: "Espada de Muramasa (Ninja Gaiden / Mitología)",
    tier: 9,
    price: 5_222_222_222,
    description: "Una hoja sedienta de sangre con un filo sobrenatural.",
  },
  {
    id: "crispin-crissaegrim-castlevania-symphony-of-the-night",
    name: "Crispín / Crissaegrim (Castlevania: Symphony of the Night)",
    tier: 9,
    price: 5_777_777_778,
    description:
      "Tan rápida que corta múltiples veces en un solo paso sin detenerte.",
  },
  {
    id: "sable-de-luz-lightsaber-star-wars",
    name: "Sable de luz / Lightsaber (Star Wars)",
    tier: 9,
    price: 6_333_333_333,
    description:
      "Plasma contenido capaz de cortar casi cualquier materia y desviar disparos láser.",
  },
  {
    id: "sable-oscuro-darksaber-star-wars",
    name: "Sable oscuro / Darksaber (Star Wars)",
    tier: 9,
    price: 6_888_888_889,
    description:
      "Un sable de luz ancestral de hoja negra que simboliza el liderazgo de Mandalore.",
  },
  {
    id: "crisol-the-crucible-doom-eternal",
    name: "Crisol / The Crucible (DOOM Eternal)",
    tier: 9,
    price: 7_444_444_444,
    description:
      "La espada de energía argent del Doom Slayer; paraliza y desintegra titanes demoníacos.",
  },
  {
    id: "excalibur-destino-mito-arturico-fate",
    name: "Excalibur (Destino / Mito artúrico / Fate)",
    tier: 9,
    price: 8_000_000_000,
    description:
      "El rayo de luz dorada definitivo capaz de vaporizar fortalezas enteras.",
  },

  // --- Nivel 10: La Cúspide Absoluta (Espadas que rompen la realidad) ---
  {
    id: "yamato-devil-may-cry",
    name: "Yamato (Devil May Cry)",
    tier: 10,
    price: 20_000_000_000,
    description:
      "La katana de Vergil; es tan afilada que literalmente corta el espacio y las dimensiones para abrir portales.",
  },
  {
    id: "monado-xenoblade-chronicles",
    name: "Monado (Xenoblade Chronicles)",
    tier: 10,
    price: 23_333_333_333,
    description:
      "Manipula el éter, permite ver el futuro y puede reescribir las leyes de su universo.",
  },
  {
    id: "espada-del-olimpo-god-of-war",
    name: "Espada del Olimpo (God of War)",
    tier: 10,
    price: 26_666_666_667,
    description:
      "Forjada por Zeus para terminar la Gran Guerra; drena el poder de dioses y titanes.",
  },
  {
    id: "espada-de-la-verdad-sword-of-truth",
    name: "Espada de la Verdad / Sword of Truth",
    tier: 10,
    price: 30_000_000_000,
    description:
      "Canaliza la ira justa del portador y el conocimiento acumulado de todos sus antiguos dueños.",
  },
  {
    id: "zangetsu-tensa-zangetsu-bleach",
    name: "Zangetsu / Tensa Zangetsu (Bleach)",
    tier: 10,
    price: 33_333_333_333,
    description:
      "Una espada vinculada al alma que lanza torrentes de energía espiritual concentrada.",
  },
  {
    id: "espada-de-la-galaxia-infinity-blade-infinity-blade",
    name: "Espada de la Galaxia / Infinity Blade (Infinity Blade)",
    tier: 10,
    price: 36_666_666_667,
    description:
      "Diseñada específicamente para matar seres inmortales de forma definitiva.",
  },
  {
    id: "espada-de-rhongomyniad-ea-fate",
    name: "Espada de Rhongomyniad / Ea (Fate)",
    tier: 10,
    price: 40_000_000_000,
    description:
      "Aunque Ea es técnicamente una espada de ruptura, desgarra la realidad misma revelando la verdad del mundo.",
  },
  {
    id: "la-espada-del-cosmos-marvel",
    name: "La Espada del Cosmos (Marvel)",
    tier: 10,
    price: 43_333_333_333,
    description: "Un arma cósmica capaz de herir a entidades universales.",
  },
  {
    id: "espada-de-los-cielos-el-druin-con-piedra-del-alma-negra-diab",
    name: "Espada de los Cielos / El'druin con Piedra del Alma Negra (Diablo)",
    tier: 10,
    price: 46_666_666_667,
    description:
      "En el universo de Diablo, representa la fusión de la luz angélica absoluta capaz de erradicar el mal primordial.",
  },
  {
    id: "la-espada-del-infinito-sword-of-a-thousand-truths",
    name: "La Espada del Infinito / Sword of a Thousand Truths",
    tier: 10,
    price: 50_000_000_000,
    description:
      "Una espada tan absurdamente poderosa que rompe las reglas del propio juego, drena toda la energía del rival al instante y vuelve inútil cualquier defensa existente. Es literalmente hacer trampa dentro del universo.",
  },
];

/** Price band for each tier. Position 0 is the cheapest weapon of the tier. */
export const TIER_PRICE_RANGE: Record<
  WeaponTier,
  { min: number; max: number }
> = {
  1: { min: 700, max: 1_600 },
  2: { min: 2_800, max: 4_800 },
  3: { min: 6_500, max: 11_000 },
  4: { min: 14_000, max: 24_000 },
  5: { min: 30_000, max: 52_000 },
  6: { min: 65_000, max: 110_000 },
  7: { min: 140_000, max: 240_000 },
  8: { min: 300_000, max: 520_000 },
  9: { min: 650_000, max: 1_150_000 },
  10: { min: 1_500_000, max: 2_800_000 },
};

function priceForTierPosition(
  tier: WeaponTier,
  indexInTier: number,
  countInTier: number,
): number {
  const range = TIER_PRICE_RANGE[tier];
  if (countInTier <= 1) return range.min;
  const t = indexInTier / (countInTier - 1);
  return Math.round(range.min + (range.max - range.min) * t);
}

export const WEAPONS: readonly Weapon[] = (() => {
  const counts = new Map<WeaponTier, number>();
  const seen = new Map<WeaponTier, number>();
  for (const weapon of WEAPON_DEFS) {
    counts.set(weapon.tier, (counts.get(weapon.tier) ?? 0) + 1);
  }
  return WEAPON_DEFS.map((weapon) => {
    const index = seen.get(weapon.tier) ?? 0;
    seen.set(weapon.tier, index + 1);
    return {
      ...weapon,
      price: priceForTierPosition(
        weapon.tier,
        index,
        counts.get(weapon.tier) ?? 1,
      ),
    };
  });
})();

export function getWeaponById(id: string): Weapon | undefined {
  return WEAPONS.find((weapon) => weapon.id === id);
}

export function getWeaponsByTier(tier: WeaponTier): Weapon[] {
  return WEAPONS.filter((weapon) => weapon.tier === tier);
}

export function getWeaponCatalogIndex(id: string): number {
  return WEAPONS.findIndex((weapon) => weapon.id === id);
}

export function getMaxOwnedTier(ownedWeaponIds: readonly string[]): number {
  const owned = new Set(ownedWeaponIds);
  let max = 0;
  for (const weapon of WEAPONS) {
    if (owned.has(weapon.id) && weapon.tier > max) max = weapon.tier;
  }
  return max;
}

/** Highest tier the player may buy. Tier 1 is always open; owning tier N opens N+1. */
export function getHighestUnlockedTier(
  ownedWeaponIds: readonly string[],
): WeaponTier {
  const unlocked = Math.min(
    10,
    Math.max(1, getMaxOwnedTier(ownedWeaponIds) + 1),
  );
  return unlocked as WeaponTier;
}

/**
 * Next affordable unlock hint: first unowned weapon the player may buy,
 * or `null` if every weapon is owned.
 */
export function getNextUnlockableWeapon(
  ownedWeaponIds: readonly string[],
): Weapon | null {
  const owned = new Set(ownedWeaponIds);
  for (const weapon of WEAPONS) {
    if (!owned.has(weapon.id) && canBuyWeapon(ownedWeaponIds, weapon.id)) {
      return weapon;
    }
  }
  return null;
}

export function ownsWeapon(
  ownedWeaponIds: readonly string[],
  weaponId: string,
): boolean {
  return ownedWeaponIds.includes(weaponId);
}

/** Unowned weapons of the current max tier or the next unlocked tier. */
export function canBuyWeapon(
  ownedWeaponIds: readonly string[],
  weaponId: string,
): boolean {
  const weapon = getWeaponById(weaponId);
  if (!weapon) return false;
  if (ownsWeapon(ownedWeaponIds, weaponId)) return false;
  return weapon.tier <= getHighestUnlockedTier(ownedWeaponIds);
}

export function formatWeaponPrice(price: number): string {
  return formatCopCurrency(price);
}
