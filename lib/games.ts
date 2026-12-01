// Game catalogue. Plain data, safe to import from server and client code.

import type { Difficulty } from "./config";

export type GameSlug = "tom" | "cor" | "angulo" | "quantos" | "ritmo" | "tempo";

export interface GameMeta {
  slug: GameSlug;
  name: string;
  /** One line for cards. */
  short: string;
  /** Page title tail used in <title>. */
  seoTitle: string;
  howTo: string[];
  /** What changes between easy and hard, one line each. */
  modes: Record<Difficulty, string>;
  /** Paragraphs under the game: real content for readers, search and AdSense review. */
  about: string[];
}

export const GAMES: GameMeta[] = [
  {
    slug: "tom",
    name: "Tom",
    short: "Escute um tom e encontre a mesma nota de memória",
    seoTitle: "Tom: teste seu ouvido para notas",
    howTo: [
      "Ouça o tom com atenção",
      "Segure a onda e arraste: para a direita fica mais agudo, para a esquerda mais grave",
      "Solte, segure de novo e ajuste até cravar, depois confirme",
    ],
    modes: {
      facil: "Tom mais longo, notas centrais e uma chance de ouvir de novo",
      dificil: "Tom curto, faixa de notas bem maior e nenhuma repetição",
    },
    about: [
      "Pouca gente tem ouvido absoluto. Lembrar a altura exata de uma nota sem nenhuma referência é difícil até para músicos experientes, e é justamente isso que o Tom mede.",
      "A distância entre o tom original e o seu é calculada em cents, a centésima parte de um semitom. Errar por um quarto de tom ainda rende bons pontos; errar por meio tom já é, tecnicamente, outra nota.",
    ],
  },
  {
    slug: "cor",
    name: "Cor",
    short: "Veja uma cor por alguns segundos e recrie de cabeça",
    seoTitle: "Cor: teste sua memória para cores",
    howTo: [
      "A cor aparece por alguns segundos",
      "Ajuste os controles até chegar nela",
      "A pontuação usa a diferença que o olho percebe entre as duas cores",
    ],
    modes: {
      facil: "4 segundos para olhar e a saturação já vem certa, então você ajusta só matiz e luz",
      dificil: "2 segundos para olhar e os três controles soltos",
    },
    about: [
      "A memória para cores é traiçoeira: tendemos a lembrar as cores mais saturadas e mais “típicas” do que elas realmente eram. Um verde-musgo vira verde-bandeira na lembrança.",
      "O Cor compara o alvo com o seu palpite no espaço CIELAB, criado para que distâncias numéricas acompanhem a forma como o olho humano percebe diferenças de cor.",
    ],
  },
  {
    slug: "angulo",
    name: "Ângulo",
    short: "Um ponteiro aparece por um instante e você o coloca de volta",
    seoTitle: "Ângulo: teste sua noção de direção",
    howTo: [
      "O ponteiro aparece por um instante",
      "Toque ou arraste no círculo para apontar na mesma direção",
      "Cada grau de erro custa pontos",
    ],
    modes: {
      facil: "2 segundos para olhar, com as marcas de um relógio no mostrador",
      dificil: "Menos de 1 segundo, mostrador liso e nada de ângulos fáceis",
    },
    about: [
      "Ângulos perto da vertical, da horizontal e das diagonais são fáceis de lembrar, então o modo difícil evita todos eles. O desafio é guardar direções tortas, tipo duas da tarde e um pouquinho.",
      "Use as setas do teclado para ajustes finos de um grau (com Shift, dez graus).",
    ],
  },
  {
    slug: "quantos",
    name: "Quantos",
    short: "Pontos piscam na tela. Quantos eram?",
    seoTitle: "Quantos: teste sua estimativa",
    howTo: [
      "Os pontos aparecem por um instante",
      "Não dá tempo de contar, então estime",
      "Errar por 10% ainda vale bastante, errar pela metade quase nada",
    ],
    modes: {
      facil: "Até 80 pontos, quase 2 segundos na tela",
      dificil: "Até 400 pontos, menos de 1 segundo na tela",
    },
    about: [
      "Acima de quatro ou cinco itens o cérebro para de contar e começa a estimar. Esse senso numérico fica menos preciso quanto maior a quantidade.",
      "Por isso o Quantos pontua pela proporção do erro, não pela diferença absoluta: errar por 10 quando eram 200 é ótimo; errar por 10 quando eram 20 nem tanto.",
    ],
  },
  {
    slug: "ritmo",
    name: "Ritmo",
    short: "Ouça uma frase curta de notas e toque ela de volta",
    seoTitle: "Ritmo: teste sua memória rítmica",
    howTo: [
      "Ouça a contagem e a frase de notas",
      "Toque de volta no mesmo ritmo, cada toque solta a próxima nota",
      "Quanto mais perto do tempo certo de cada nota, mais pontos",
    ],
    modes: {
      facil: "4 notas, uma chance de ouvir de novo e só a forma do ritmo conta",
      dificil: "6 notas em tempos quebrados, com andamento e forma contando ao milissegundo",
    },
    about: [
      "Reproduzir um ritmo de memória junta duas habilidades: lembrar a forma (quais notas vêm juntas e quais têm espaço) e manter o andamento. No fácil o Cravado ajusta a sua velocidade antes de comparar, então só a forma conta. No difícil conta tudo.",
      "As notas seguem uma escala pentatônica, a mesma de muita música folclórica, por isso qualquer frase soa bem e cada toque seu toca a próxima nota da melodia.",
    ],
  },
  {
    slug: "tempo",
    name: "Tempo",
    short: "Sinta quanto dura um som e segure pelo mesmo tempo",
    seoTitle: "Tempo: teste seu relógio interno",
    howTo: [
      "Uma duração toca, sem nenhum relógio na tela",
      "Segure o botão pelo mesmo tempo e solte",
      "Quanto mais perto da duração certa, mais pontos",
    ],
    modes: {
      facil: "De 1 a 4 segundos, com som contínuo e uma chance de ouvir de novo",
      dificil: "De meio segundo a 9 segundos, marcados só por duas batidas, e você segura em silêncio",
    },
    about: [
      "Não temos um órgão para o tempo, mas o cérebro mantém um relógio interno bem razoável. Ele erra de um jeito previsível: quanto mais longa a duração, maior o erro em segundos, enquanto o erro proporcional fica parecido. Por isso o Tempo pontua pela porcentagem, não pelos milissegundos.",
      "No difícil a duração vem vazia, só com uma batida no começo e outra no fim. Intervalos vazios costumam parecer mais curtos do que intervalos preenchidos por som, um efeito conhecido da psicologia da percepção.",
    ],
  },
];

export function getGame(slug: GameSlug): GameMeta {
  const game = GAMES.find((g) => g.slug === slug);
  if (!game) throw new Error(`Unknown game: ${slug}`);
  return game;
}
