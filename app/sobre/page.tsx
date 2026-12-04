import type { Metadata } from "next";
import { PageTransition } from "@/components/PageTransition";
import { NavLink } from "@/components/NavLink";
import { GAMES } from "@/lib/games";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Sobre",
  description: "O que é o Cravado, como funcionam os desafios diários e como falar com a gente.",
  alternates: { canonical: "/sobre" },
};

export default function Sobre() {
  return (
    <PageTransition>
      <article className="wrap narrow prose">
        <h1 className="display">Sobre o Cravado</h1>
        <p>Jogos curtos de percepção e repertório: ouvido, cor, direção, estimativa, ritmo, tempo, geometria, medida, movimento e palavras raras.</p>
        <h2>Como funciona</h2>
        <p>
          Todo dia à meia-noite, no horário de Brasília, cada jogo ganha cinco rodadas novas, iguais para todo mundo.
          O desafio do dia vale uma tentativa e o treino é livre. Cada rodada vale até 10 pontos, e errar por menos
          do que dá para perceber conta como acerto em cheio.
        </p>
        <h2>Os jogos</h2>
        <ul>
          {GAMES.map((g) => (
            <li key={g.slug}>
              <NavLink href={`/${g.slug}`}>{g.name}</NavLink>: {g.short}
            </li>
          ))}
        </ul>
        <h2>Seus dados</h2>
        <p>
          Sem conta, tudo fica no seu navegador. Com conta, um resumo vai junto para os seus outros aparelhos. Veja a{" "}
          <NavLink href="/privacidade">política de privacidade</NavLink>.
        </p>
        <h2>Contato</h2>
        <p>
          Sugestões de jogos, erros ou parcerias: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
        </p>
      </article>
    </PageTransition>
  );
}
