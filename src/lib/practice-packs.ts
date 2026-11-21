import type { Tier } from "@/domain/scoring";

export type PracticePack = {
  id: string;
  title: string;
  prompts: {
    category: string;
    question: string;
    source: [name: string, url: string];
    answers: { name: string; tier: Tier; aliases?: string[] }[];
  }[];
};

export const DUEL_CONTENT_PACKS: PracticePack[] = [
  {
    id: "the-map-room",
    title: "The Map Room",
    prompts: [
      {
        category: "Rivers",
        question: "Name one of the six countries the Mekong River flows through or along.",
        source: ["Mekong River Commission", "https://www.mrcmekong.org/mekong-river-basin/"],
        answers: [
          { name: "Vietnam", tier: "common", aliases: ["Viet Nam"] },
          { name: "Thailand", tier: "uncommon" },
          { name: "Cambodia", tier: "rare" },
          { name: "China", tier: "rare", aliases: ["People's Republic of China", "PRC"] },
          { name: "Laos", tier: "deep_cut", aliases: ["Lao PDR", "Lao People's Democratic Republic"] },
          { name: "Myanmar", tier: "top_find", aliases: ["Burma"] },
        ],
      },
      {
        category: "Geography",
        question: "Name one of the nine sovereign South American countries that shares a land border with Brazil.",
        source: ["Brazilian Ministry of Planning and Budget", "https://www.gov.br/planejamento/pt-br/assuntos/noticias/2024/novembro/ministerio-do-planejamento-lanca-o-relatorio-2024-do-projeto-rotas-de-integracao-sul-americana"],
        answers: [
          { name: "Argentina", tier: "common" },
          { name: "Colombia", tier: "uncommon" },
          { name: "Peru", tier: "uncommon" },
          { name: "Uruguay", tier: "rare" },
          { name: "Venezuela", tier: "rare" },
          { name: "Bolivia", tier: "rare" },
          { name: "Paraguay", tier: "deep_cut" },
          { name: "Guyana", tier: "deep_cut" },
          { name: "Suriname", tier: "top_find", aliases: ["Surinam"] },
        ],
      },
      {
        category: "Lakes",
        question: "Name one of the eight U.S. states with a shoreline on a Great Lake.",
        source: ["U.S. Environmental Protection Agency", "https://www.epa.gov/gliclearinghouse/about-great-lakes-initiative"],
        answers: [
          { name: "Michigan", tier: "common", aliases: ["MI"] },
          { name: "Wisconsin", tier: "uncommon", aliases: ["WI"] },
          { name: "Ohio", tier: "uncommon", aliases: ["OH"] },
          { name: "New York", tier: "rare", aliases: ["NY", "New York State"] },
          { name: "Illinois", tier: "rare", aliases: ["IL"] },
          { name: "Minnesota", tier: "deep_cut", aliases: ["MN"] },
          { name: "Indiana", tier: "deep_cut", aliases: ["IN"] },
          { name: "Pennsylvania", tier: "top_find", aliases: ["PA", "Penn"] },
        ],
      },
    ],
  },
  {
    id: "second-feature",
    title: "Second Feature",
    prompts: [
      {
        category: "Film",
        question: "Name an actor who starred as James Bond in an Eon-produced film released from 1962 to 2021.",
        source: ["Amazon MGM Studios film guide", "https://www.aboutamazon.com/news/entertainment/james-bond-movies-watch-prime-video"],
        answers: [
          { name: "Daniel Craig", tier: "common", aliases: ["Craig"] },
          { name: "Sean Connery", tier: "common", aliases: ["Connery"] },
          { name: "Pierce Brosnan", tier: "uncommon", aliases: ["Brosnan"] },
          { name: "Roger Moore", tier: "rare", aliases: ["Moore"] },
          { name: "Timothy Dalton", tier: "deep_cut", aliases: ["Dalton", "Tim Dalton"] },
          { name: "George Lazenby", tier: "top_find", aliases: ["Lazenby"] },
        ],
      },
      {
        category: "Literature",
        question: "Name one of Jane Austen’s six completed novels originally published between 1811 and 1818.",
        source: ["Jane Austen’s House", "https://janeaustens.house/jane-austen/"],
        answers: [
          { name: "Pride and Prejudice", tier: "common" },
          { name: "Sense and Sensibility", tier: "uncommon" },
          { name: "Emma", tier: "uncommon" },
          { name: "Persuasion", tier: "rare" },
          { name: "Mansfield Park", tier: "deep_cut" },
          { name: "Northanger Abbey", tier: "top_find" },
        ],
      },
      {
        category: "Music",
        question: "Name a Beatles studio album first released in the U.K. from 1963 through 1966.",
        source: ["The Beatles official discography", "https://www.thebeatles.com/studio-album-remasters-make-stereo-vinyl-debut"],
        answers: [
          { name: "Revolver", tier: "common" },
          { name: "Help!", tier: "uncommon" },
          { name: "Rubber Soul", tier: "uncommon" },
          { name: "A Hard Day's Night", tier: "rare", aliases: ["Hard Day's Night", "A Hard Days Night"] },
          { name: "Please Please Me", tier: "rare" },
          { name: "With the Beatles", tier: "deep_cut" },
          { name: "Beatles for Sale", tier: "top_find", aliases: ["The Beatles for Sale"] },
        ],
      },
    ],
  },
];

export const EXTRA_PRACTICE_PACKS: PracticePack[] = [
  {
    id: "curiosity-cabinet",
    title: "Curiosity Cabinet",
    prompts: [
      {
        category: "Geography",
        question: "Name one of the five Great Lakes of North America.",
        source: ["U.S. Environmental Protection Agency", "https://www.epa.gov/sites/default/files/2018-10/documents/water-quality-great-lakes-sid.pdf#page=2"],
        answers: [
          { name: "Lake Superior", tier: "common", aliases: ["Superior"] },
          { name: "Lake Michigan", tier: "uncommon", aliases: ["Michigan"] },
          { name: "Lake Ontario", tier: "rare", aliases: ["Ontario"] },
          { name: "Lake Erie", tier: "deep_cut", aliases: ["Erie"] },
          { name: "Lake Huron", tier: "top_find", aliases: ["Huron"] },
        ],
      },
      {
        category: "Science",
        question: "Name one of the seven SI base units, such as those used for time or mass.",
        source: ["International Bureau of Weights and Measures", "https://www.bipm.org/en/measurement-units/si-base-units"],
        answers: [
          { name: "Metre", tier: "common", aliases: ["meter", "metres", "meters", "m"] },
          { name: "Second", tier: "common", aliases: ["seconds", "sec", "s"] },
          { name: "Kilogram", tier: "uncommon", aliases: ["kilograms", "kg", "kilo", "kilos"] },
          { name: "Kelvin", tier: "rare", aliases: ["kelvins", "K"] },
          { name: "Ampere", tier: "rare", aliases: ["amperes", "amp", "amps", "A"] },
          { name: "Mole", tier: "deep_cut", aliases: ["moles", "mol"] },
          { name: "Candela", tier: "top_find", aliases: ["candelas", "cd"] },
        ],
      },
      {
        category: "Literature",
        question: "Name a Shakespeare play printed among the tragedies in his 1623 First Folio.",
        source: ["Folger Shakespeare Library", "https://folgerpedia.folger.edu/images/b/b8/ShaF1B.pdf"],
        answers: [
          { name: "Romeo and Juliet", tier: "common" },
          { name: "Hamlet", tier: "common", aliases: ["Hamlet Prince of Denmark", "The Tragedy of Hamlet"] },
          { name: "Macbeth", tier: "uncommon", aliases: ["The Scottish Play", "The Tragedy of Macbeth"] },
          { name: "Othello", tier: "uncommon", aliases: ["Othello the Moor of Venice"] },
          { name: "Julius Caesar", tier: "rare", aliases: ["Caesar", "The Tragedy of Julius Caesar"] },
          { name: "King Lear", tier: "rare", aliases: ["Lear"] },
          { name: "Antony and Cleopatra", tier: "rare", aliases: ["Anthony and Cleopatra"] },
          { name: "Titus Andronicus", tier: "deep_cut", aliases: ["Titus"] },
          { name: "Coriolanus", tier: "deep_cut", aliases: ["The Tragedy of Coriolanus"] },
          { name: "Cymbeline", tier: "deep_cut", aliases: ["The Tragedy of Cymbeline"] },
          { name: "Timon of Athens", tier: "top_find", aliases: ["The Life of Timon of Athens"] },
          { name: "Troilus and Cressida", tier: "top_find", aliases: ["Troylus and Cressida"] },
        ],
      },
    ],
  },
  {
    id: "game-day",
    title: "Game Day",
    prompts: [
      {
        category: "Baseball",
        question: "Name one of the nine standard defensive positions in baseball.",
        source: ["Major League Baseball", "https://www.mlb.com/glossary/positions"],
        answers: [
          { name: "Pitcher", tier: "common", aliases: ["P"] },
          { name: "Catcher", tier: "uncommon", aliases: ["C"] },
          { name: "First baseman", tier: "uncommon", aliases: ["first base", "1st base", "1st baseman", "1B"] },
          { name: "Second baseman", tier: "rare", aliases: ["second base", "2nd base", "2nd baseman", "2B"] },
          { name: "Third baseman", tier: "rare", aliases: ["third base", "3rd base", "3rd baseman", "3B"] },
          { name: "Shortstop", tier: "deep_cut", aliases: ["short stop", "SS"] },
          { name: "Left fielder", tier: "deep_cut", aliases: ["left field", "LF"] },
          { name: "Centre fielder", tier: "rare", aliases: ["center fielder", "center field", "centre field", "CF"] },
          { name: "Right fielder", tier: "top_find", aliases: ["right field", "RF"] },
        ],
      },
      {
        category: "Football",
        question: "Name a national team that won the men's UEFA European Championship from 1960 through 2024.",
        source: ["UEFA finals archive", "https://www.uefa.com/uefaeuro/history/news/0259-0e5e039dd8b6-ac24fc62a240-1000--all-the-euro-finals-scorers-line-ups-venues/"],
        answers: [
          { name: "Spain", tier: "common" },
          { name: "Germany", tier: "common", aliases: ["West Germany", "Federal Republic of Germany", "FRG"] },
          { name: "France", tier: "uncommon" },
          { name: "Italy", tier: "uncommon" },
          { name: "Portugal", tier: "rare" },
          { name: "Netherlands", tier: "rare", aliases: ["The Netherlands", "Holland"] },
          { name: "Greece", tier: "deep_cut" },
          { name: "Denmark", tier: "deep_cut" },
          { name: "Soviet Union", tier: "deep_cut", aliases: ["USSR", "U S S R", "Union of Soviet Socialist Republics"] },
          { name: "Czechoslovakia", tier: "top_find" },
        ],
      },
      {
        category: "Ice hockey",
        question: "Name one of the NHL's Original Six teams.",
        source: ["National Hockey League", "https://www.nhl.com/history/a-brief-history-of-the-league"],
        answers: [
          { name: "Toronto Maple Leafs", tier: "common", aliases: ["Toronto", "Maple Leafs", "Leafs"] },
          { name: "Montréal Canadiens", tier: "uncommon", aliases: ["Montreal", "Canadiens", "Habs"] },
          { name: "Boston Bruins", tier: "rare", aliases: ["Boston", "Bruins"] },
          { name: "New York Rangers", tier: "rare", aliases: ["Rangers", "NY Rangers", "N Y Rangers", "NYR"] },
          { name: "Detroit Red Wings", tier: "deep_cut", aliases: ["Detroit", "Red Wings"] },
          { name: "Chicago Blackhawks", tier: "top_find", aliases: ["Chicago", "Blackhawks", "Black Hawks", "Chicago Black Hawks"] },
        ],
      },
    ],
  },
  {
    id: "border-crossing",
    title: "Border Crossing",
    prompts: [
      {
        category: "Geography",
        question: "Name one of the nine countries that share a land border with Germany.",
        source: ["Germany's international information portal", "https://www.deutschland.de/en/germany-facts-information-figures-worth-knowing"],
        answers: [
          { name: "France", tier: "common" },
          { name: "Poland", tier: "common" },
          { name: "Austria", tier: "uncommon" },
          { name: "Switzerland", tier: "uncommon" },
          { name: "Netherlands", tier: "rare", aliases: ["The Netherlands", "Holland"] },
          { name: "Belgium", tier: "rare" },
          { name: "Czechia", tier: "rare", aliases: ["Czech Republic"] },
          { name: "Denmark", tier: "deep_cut" },
          { name: "Luxembourg", tier: "top_find" },
        ],
      },
      {
        category: "Language",
        question: "Name one of the six official languages of the United Nations.",
        source: ["United Nations", "https://www.un.org/en/library/general-assembly-guide-now-6-languages"],
        answers: [
          { name: "English", tier: "common" },
          { name: "French", tier: "uncommon" },
          { name: "Spanish", tier: "rare", aliases: ["Castilian"] },
          { name: "Chinese", tier: "rare", aliases: ["Mandarin", "Mandarin Chinese", "Standard Chinese"] },
          { name: "Russian", tier: "deep_cut" },
          { name: "Arabic", tier: "top_find", aliases: ["Standard Arabic", "Modern Standard Arabic"] },
        ],
      },
      {
        category: "Diplomacy",
        question: "Name a country that belonged to ASEAN, the Association of Southeast Asian Nations, in 2024.",
        source: ["ASEAN Charter, 2024 edition, Article 4", "https://asean.org/wp-content/uploads/2024/09/The-ASEAN-Charter-30th-Reprint-September-2024-font-is-not-converted.pdf"],
        answers: [
          { name: "Thailand", tier: "common", aliases: ["Kingdom of Thailand"] },
          { name: "Vietnam", tier: "common", aliases: ["Viet Nam", "Socialist Republic of Vietnam"] },
          { name: "Indonesia", tier: "uncommon", aliases: ["Republic of Indonesia"] },
          { name: "Malaysia", tier: "uncommon" },
          { name: "Philippines", tier: "rare", aliases: ["The Philippines", "Republic of the Philippines"] },
          { name: "Singapore", tier: "rare", aliases: ["Republic of Singapore"] },
          { name: "Cambodia", tier: "rare", aliases: ["Kingdom of Cambodia"] },
          { name: "Myanmar", tier: "deep_cut", aliases: ["Burma", "Union of Myanmar"] },
          { name: "Laos", tier: "deep_cut", aliases: ["Lao PDR", "Lao People's Democratic Republic"] },
          { name: "Brunei", tier: "top_find", aliases: ["Brunei Darussalam"] },
        ],
      },
    ],
  },
  {
    id: "pop-time-capsule",
    title: "Pop Time Capsule",
    prompts: [
      {
        category: "Music",
        question: "Name one of the five Spice Girls. Nicknames count.",
        source: ["Official Charts", "https://www.officialcharts.com/artist/1633/Spice-Girls/"],
        answers: [
          { name: "Victoria Beckham", tier: "common", aliases: ["Victoria", "Victoria Adams", "Posh", "Posh Spice"] },
          { name: "Geri Halliwell", tier: "uncommon", aliases: ["Geri", "Geri Horner", "Geri Halliwell Horner", "Ginger", "Ginger Spice"] },
          { name: "Melanie Brown", tier: "rare", aliases: ["Mel B", "Mel Brown", "Melanie B", "Scary", "Scary Spice"] },
          { name: "Emma Bunton", tier: "deep_cut", aliases: ["Emma", "Baby", "Baby Spice"] },
          { name: "Melanie Chisholm", tier: "top_find", aliases: ["Mel C", "Melanie C", "Mel Chisholm", "Sporty", "Sporty Spice"] },
        ],
      },
      {
        category: "Film",
        question: "Name a numbered Star Wars episode released in cinemas before 2006. Give its title.",
        source: ["Lucasfilm's official film catalogue", "https://www.starwars.com/films/"],
        answers: [
          { name: "A New Hope", tier: "common", aliases: ["Star Wars", "Star Wars A New Hope", "New Hope", "Star Wars Episode IV A New Hope"] },
          { name: "The Empire Strikes Back", tier: "uncommon", aliases: ["Empire Strikes Back", "Star Wars The Empire Strikes Back", "Star Wars Episode V The Empire Strikes Back"] },
          { name: "Return of the Jedi", tier: "uncommon", aliases: ["Star Wars Return of the Jedi", "Star Wars Episode VI Return of the Jedi"] },
          { name: "The Phantom Menace", tier: "rare", aliases: ["Phantom Menace", "Star Wars The Phantom Menace", "Star Wars Episode I The Phantom Menace"] },
          { name: "Revenge of the Sith", tier: "deep_cut", aliases: ["Star Wars Revenge of the Sith", "Star Wars Episode III Revenge of the Sith"] },
          { name: "Attack of the Clones", tier: "top_find", aliases: ["Star Wars Attack of the Clones", "Star Wars Episode II Attack of the Clones"] },
        ],
      },
      {
        category: "Animation",
        question: "Name a feature film directed by Hayao Miyazaki and produced by Studio Ghibli, through 2023.",
        source: ["Studio Ghibli filmography", "https://www.ghibli.jp/works/"],
        answers: [
          { name: "Spirited Away", tier: "common", aliases: ["Sen to Chihiro no Kamikakushi", "千と千尋の神隠し"] },
          { name: "My Neighbor Totoro", tier: "common", aliases: ["My Neighbour Totoro", "Totoro", "Tonari no Totoro", "となりのトトロ"] },
          { name: "Princess Mononoke", tier: "uncommon", aliases: ["Mononoke Hime", "もののけ姫"] },
          { name: "Howl's Moving Castle", tier: "uncommon", aliases: ["Hauru no Ugoku Shiro", "ハウルの動く城"] },
          { name: "Kiki's Delivery Service", tier: "rare", aliases: ["Majo no Takkyūbin", "魔女の宅急便"] },
          { name: "Ponyo", tier: "rare", aliases: ["Ponyo on the Cliff by the Sea", "Gake no Ue no Ponyo", "崖の上のポニョ"] },
          { name: "The Boy and the Heron", tier: "rare", aliases: ["Boy and the Heron", "Kimitachi wa Dō Ikiru ka", "How Do You Live", "君たちはどう生きるか"] },
          { name: "Castle in the Sky", tier: "deep_cut", aliases: ["Laputa", "Laputa Castle in the Sky", "Tenkū no Shiro Laputa", "天空の城ラピュタ"] },
          { name: "The Wind Rises", tier: "deep_cut", aliases: ["Wind Rises", "Kaze Tachinu", "風立ちぬ"] },
          { name: "Porco Rosso", tier: "top_find", aliases: ["Kurenai no Buta", "Crimson Pig", "紅の豚"] },
        ],
      },
    ],
  },
  {
    id: "natural-wonders",
    title: "Natural Wonders",
    prompts: [
      {
        category: "Nature",
        question: "Name one of the eight living bear species.",
        source: ["International Association for Bear Research and Management", "https://www.bearbiology.org/the-eight-bear-species/"],
        answers: [
          { name: "Polar bear", tier: "common", aliases: ["Ursus maritimus"] },
          { name: "Brown bear", tier: "common", aliases: ["Grizzly", "Grizzly bear", "Kodiak bear", "Ursus arctos"] },
          { name: "Giant panda", tier: "uncommon", aliases: ["Panda", "Panda bear", "Ailuropoda melanoleuca"] },
          { name: "American black bear", tier: "uncommon", aliases: ["Black bear", "Ursus americanus"] },
          { name: "Asiatic black bear", tier: "rare", aliases: ["Asian black bear", "Moon bear", "Ursus thibetanus"] },
          { name: "Sloth bear", tier: "deep_cut", aliases: ["Melursus ursinus"] },
          { name: "Sun bear", tier: "deep_cut", aliases: ["Malayan sun bear", "Helarctos malayanus"] },
          { name: "Andean bear", tier: "top_find", aliases: ["Spectacled bear", "Tremarctos ornatus"] },
        ],
      },
      {
        category: "Oceans",
        question: "Name one of Earth's five named oceans.",
        source: ["National Oceanic and Atmospheric Administration", "https://oceanservice.noaa.gov/facts/howmanyoceans.html"],
        answers: [
          { name: "Pacific Ocean", tier: "common", aliases: ["Pacific"] },
          { name: "Atlantic Ocean", tier: "uncommon", aliases: ["Atlantic"] },
          { name: "Indian Ocean", tier: "rare", aliases: ["Indian"] },
          { name: "Arctic Ocean", tier: "deep_cut", aliases: ["Arctic"] },
          { name: "Southern Ocean", tier: "top_find", aliases: ["Southern", "Antarctic", "Antarctic Ocean"] },
        ],
      },
      {
        category: "Science",
        question: "Name one of the seven broad bands of the electromagnetic spectrum shown in NASA's standard diagram.",
        source: ["NASA and the Space Telescope Science Institute", "https://science.nasa.gov/asset/webb/the-electromagnetic-spectrum-ems/"],
        answers: [
          { name: "Visible light", tier: "common", aliases: ["Visible", "Visible spectrum"] },
          { name: "Radio waves", tier: "uncommon", aliases: ["Radio", "Radio wave"] },
          { name: "X-rays", tier: "uncommon", aliases: ["X-ray", "X ray radiation", "Xray", "Xrays"] },
          { name: "Ultraviolet", tier: "rare", aliases: ["UV", "Ultraviolet light", "Ultraviolet radiation"] },
          { name: "Infrared", tier: "rare", aliases: ["IR", "Infrared light", "Infrared radiation"] },
          { name: "Microwaves", tier: "deep_cut", aliases: ["Microwave", "Microwave radiation"] },
          { name: "Gamma rays", tier: "top_find", aliases: ["Gamma", "Gamma ray", "Gamma radiation"] },
        ],
      },
    ],
  },
];
