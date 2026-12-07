// Raro's questions: what each one asks, and where its answers come from. Client-safe and
// small; the answers themselves are fetched by the server (lib/raro/source.ts).
//
// `source` says where the answers live:
//   - "wikidata": a query in lib/raro/wikidata.ts, refreshed weekly and cached. The
//     curated list of the same id (lib/raro/bundled.ts), or a small snapshot of the query,
//     stands in when Wikidata or the database can't be reached.
//   - "list": a curated list in lib/raro/*.ts. For closed sets (countries, books of the
//     Bible, bones) and for things Wikidata models badly (colours, dishes, rhythms).
//
// The daily schedule (lib/raro/schedule.ts) is worked out from this list, so:
//   - never remove a question or change its id: give it `until` instead;
//   - a new question gets `since` (the first day it may be asked), so the days before it
//     keep their questions.
// `family` groups questions too alike to be asked on the same day.

export interface Question {
  prompt: string;
  source: "wikidata" | "list";
  family?: string;
  /** First day (YYYY-MM-DD) the schedule may ask it. */
  since?: string;
  /** Last day the schedule may ask it. */
  until?: string;
}

export const CATEGORIES: Record<string, Question> = {
  // ---------- From the first lists ----------
  pais: { prompt: "Um país", source: "list", family: "pais" },
  "pais-africa": { prompt: "Um país da África", source: "list", family: "pais" },
  "pais-americas": { prompt: "Um país das Américas", source: "list", family: "pais" },
  "pais-asia": { prompt: "Um país da Ásia", source: "list", family: "pais" },
  "pais-europa": { prompt: "Um país da Europa", source: "list", family: "pais" },
  "pais-oceania": { prompt: "Um país da Oceania", source: "list", family: "pais" },
  "capital-europa": { prompt: "Uma capital da Europa", source: "list", family: "capital" },
  "capital-americas": { prompt: "Uma capital das Américas", source: "list", family: "capital" },
  "capital-asia": { prompt: "Uma capital da Ásia", source: "list", family: "capital" },
  "capital-africa": { prompt: "Uma capital da África", source: "list", family: "capital" },
  "estado-br": { prompt: "Um estado brasileiro", source: "list", family: "capital" },
  "capital-br": { prompt: "Uma capital de estado brasileiro", source: "list", family: "capital" },
  elementos: { prompt: "Um elemento químico", source: "list" },
  constelacoes: { prompt: "Uma constelação", source: "list", family: "espaco" },
  ossos: { prompt: "Um osso do corpo humano", source: "list", family: "corpo" },
  biblia: { prompt: "Um livro da Bíblia", source: "list", family: "religiao" },
  deuses: { prompt: "Um deus da mitologia grega", source: "list", family: "mitologia" },
  presidentes: { prompt: "Um presidente do Brasil", source: "list" },
  idiomas: { prompt: "Um idioma", source: "wikidata" },
  esportes: { prompt: "Um esporte olímpico", source: "list", family: "esporte" },
  frutas: { prompt: "Uma fruta", source: "list", family: "planta" },
  caes: { prompt: "Uma raça de cachorro", source: "wikidata", family: "raca" },
  instrumentos: { prompt: "Um instrumento musical", source: "list" },
  rios: { prompt: "Um rio", source: "wikidata", family: "rio" },
  vulcoes: { prompt: "Um vulcão", source: "wikidata", family: "montanha" },
  orgaos: { prompt: "Um órgão do corpo humano", source: "list", family: "corpo" },
  musculos: { prompt: "Um músculo do corpo humano", source: "list", family: "corpo" },
  planetas: { prompt: "Um planeta, planeta anão ou lua do Sistema Solar", source: "list", family: "espaco" },
  pedras: { prompt: "Uma pedra ou mineral", source: "list" },
  pintores: { prompt: "Um pintor ou pintora", source: "wikidata", family: "arte" },
  compositores: { prompt: "Um compositor de música clássica", source: "wikidata", family: "classica" },
  escritores: { prompt: "Um escritor ou escritora brasileira", source: "wikidata", family: "letras" },
  ritmos: { prompt: "Um ritmo musical brasileiro", source: "list", family: "musica-br" },
  signos: { prompt: "Um signo do zodíaco (ou do horóscopo chinês)", source: "list" },
  "clubes-br": { prompt: "Um clube de futebol brasileiro", source: "wikidata", family: "futebol" },
  "clubes-europa": { prompt: "Um clube de futebol europeu", source: "wikidata", family: "futebol" },
  animais: { prompt: "Um animal da fauna brasileira", source: "list", family: "bicho" },
  aves: { prompt: "Uma ave brasileira", source: "list", family: "bicho" },
  peixes: { prompt: "Um peixe", source: "list", family: "agua" },
  arvores: { prompt: "Uma árvore", source: "list", family: "planta" },
  flores: { prompt: "Uma flor", source: "list", family: "planta" },
  cores: { prompt: "Uma cor", source: "list" },
  pratos: { prompt: "Um prato ou doce brasileiro", source: "list" },
  moedas: { prompt: "Uma moeda, atual ou antiga", source: "wikidata" },

  // ---------- Brasil ----------
  "cidade-br": { prompt: "Uma cidade brasileira", source: "wikidata", family: "cidade" },
  "ilha-br": { prompt: "Uma ilha brasileira", source: "wikidata", family: "ilha" },
  "praia-br": { prompt: "Uma praia brasileira", source: "wikidata" },
  "rio-br": { prompt: "Um rio brasileiro", source: "wikidata", family: "rio" },
  "parque-br": { prompt: "Um parque nacional brasileiro", source: "wikidata" },
  "montanha-br": { prompt: "Uma montanha, pico ou serra do Brasil", source: "wikidata", family: "montanha" },
  novela: { prompt: "Uma novela brasileira", source: "wikidata", family: "tv" },
  "filme-br": { prompt: "Um filme brasileiro", source: "wikidata", family: "filme" },
  "cantor-br": { prompt: "Um cantor ou cantora brasileira", source: "wikidata", family: "musica-br" },
  "banda-br": { prompt: "Uma banda brasileira", source: "wikidata", family: "musica-br" },
  "escola-samba": { prompt: "Uma escola de samba", source: "wikidata", family: "musica-br" },
  selecao: { prompt: "Um jogador da seleção brasileira de futebol", source: "wikidata", family: "futebol" },
  "estadio-br": { prompt: "Um estádio de futebol brasileiro", source: "wikidata", family: "futebol" },

  // ---------- Mundo e natureza ----------
  ilha: { prompt: "Uma ilha", source: "wikidata", family: "ilha" },
  montanha: { prompt: "Uma montanha", source: "wikidata", family: "montanha" },
  lago: { prompt: "Um lago", source: "wikidata", family: "agua" },
  mar: { prompt: "Um mar ou oceano", source: "wikidata", family: "agua" },
  cachoeira: { prompt: "Uma cachoeira ou catarata", source: "wikidata", family: "rio" },
  deserto: { prompt: "Um deserto", source: "wikidata" },
  "cidade-grande": { prompt: "Uma cidade com mais de um milhão de habitantes", source: "wikidata", family: "cidade" },
  lua: { prompt: "Uma lua do Sistema Solar", source: "wikidata", family: "espaco" },
  cometa: { prompt: "Um cometa ou asteroide", source: "wikidata", family: "espaco" },
  dinossauro: { prompt: "Um dinossauro", source: "wikidata" },
  tubarao: { prompt: "Uma espécie de tubarão", source: "wikidata", family: "agua" },
  cetaceo: { prompt: "Uma baleia, golfinho ou boto", source: "wikidata", family: "bicho" },
  gato: { prompt: "Uma raça de gato", source: "wikidata", family: "raca" },
  cavalo: { prompt: "Uma raça de cavalo", source: "wikidata", family: "raca" },

  // ---------- Cultura e história ----------
  filosofo: { prompt: "Um filósofo ou filósofa", source: "wikidata", family: "letras" },
  nobel: { prompt: "Um ganhador ou ganhadora do Prêmio Nobel", source: "wikidata" },
  livro: { prompt: "Um livro famoso", source: "wikidata", family: "letras" },
  pintura: { prompt: "Uma pintura famosa", source: "wikidata", family: "arte" },
  opera: { prompt: "Uma ópera", source: "wikidata", family: "classica" },
  imperio: { prompt: "Um império ou dinastia", source: "wikidata", family: "historia" },
  "imperador-romano": { prompt: "Um imperador romano", source: "wikidata", family: "historia" },
  guerra: { prompt: "Uma guerra", source: "wikidata", family: "historia" },
  batalha: { prompt: "Uma batalha", source: "wikidata", family: "historia" },
  revolucao: { prompt: "Uma revolução", source: "wikidata", family: "historia" },
  papa: { prompt: "Um papa", source: "wikidata", family: "religiao" },
  religiao: { prompt: "Uma religião", source: "wikidata", family: "religiao" },
  nordica: { prompt: "Um deus ou deusa da mitologia nórdica", source: "wikidata", family: "mitologia" },
  egipcia: { prompt: "Um deus ou deusa do Egito antigo", source: "wikidata", family: "mitologia" },
  orixa: { prompt: "Um orixá", source: "wikidata", family: "mitologia" },
  criatura: { prompt: "Uma criatura mitológica ou lendária", source: "wikidata", family: "mitologia" },

  // ---------- Cultura pop e esporte ----------
  filme: { prompt: "Um filme", source: "wikidata", family: "filme" },
  serie: { prompt: "Uma série de TV", source: "wikidata", family: "tv" },
  desenho: { prompt: "Um desenho animado", source: "wikidata", family: "tv" },
  anime: { prompt: "Um anime", source: "wikidata", family: "tv" },
  videogame: { prompt: "Um videogame", source: "wikidata", family: "jogo" },
  tabuleiro: { prompt: "Um jogo de tabuleiro", source: "wikidata", family: "jogo" },
  pokemon: { prompt: "Um Pokémon", source: "wikidata", family: "jogo" },
  heroi: { prompt: "Um herói ou vilão da Marvel ou da DC", source: "wikidata" },
  "banda-rock": { prompt: "Uma banda de rock", source: "wikidata" },
  "marca-carro": { prompt: "Uma marca de carro", source: "wikidata" },
  futebolista: { prompt: "Um jogador de futebol", source: "wikidata", family: "futebol" },
  estadio: { prompt: "Um estádio de futebol", source: "wikidata", family: "futebol" },
  "piloto-f1": { prompt: "Um piloto de Fórmula 1", source: "wikidata", family: "esporte" },
  tenista: { prompt: "Um tenista", source: "wikidata", family: "esporte" },
};

export type CategoryId = string;

export const isCategory = (id: unknown): id is CategoryId => typeof id === "string" && Object.hasOwn(CATEGORIES, id);
