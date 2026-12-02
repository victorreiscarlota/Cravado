import type { Metadata } from "next";
import Link from "next/link";
import { GAMES } from "@/lib/games";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sobre",
  description: "O que é o Cravado, como funcionam os desafios diários e como falar com a gente.",
  alternates: { canonical: "/sobre" },
};

export default function Sobre() {
  return (
    <article className="wrap narrow prose">
      <h1 className="display">Sobre o Cravado</h1>
      <p>
        O Cravado é uma coleção de jogos curtos de percepção. Cada um testa um sentido diferente: o ouvido para
        notas, a memória para cores, a noção de direção, a estimativa de quantidades, o senso de ritmo e o relógio interno.
      </p>
      <h2>Como funciona o desafio diário</h2>
      <p>
        Todo dia, à meia-noite no horário de Brasília, cada jogo gera cinco rodadas novas. Elas são iguais
        para todo mundo, então dá para comparar resultados com amigos de forma justa. O desafio do dia vale uma
        tentativa; o modo treino é ilimitado.
      </p>
      <p>
        Cada rodada vale até 10 pontos, calculados pela distância entre o alvo e o seu palpite. O placar
        máximo de cada jogo é 50.
      </p>
      <h2>Os jogos</h2>
      <ul>
        {GAMES.map((g) => (
          <li key={g.slug}>
            <Link href={`/${g.slug}`}>{g.name}</Link>: {g.short}
          </li>
        ))}
      </ul>
      <h2>Seus dados</h2>
      <p>
        Dá para jogar sem conta: seu histórico fica salvo no seu navegador. Se quiser ver suas estatísticas em
        outros aparelhos, entre com uma conta e um resumo dos resultados vai junto. Veja a{" "}
        <Link href="/privacidade">política de privacidade</Link>.
      </p>
      <h2>Contato</h2>
      <p>
        Sugestões de jogos, erros ou parcerias: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </article>
  );
}
