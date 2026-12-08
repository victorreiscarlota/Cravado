import type { Metadata } from "next";
import { PageTransition } from "@/components/PageTransition";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description: "Como o Cravado trata dados, cookies e publicidade.",
  alternates: { canonical: "/privacidade" },
};

// Review this text with your own details before going live. It is a starting
// point written for a site that runs Google AdSense and keeps progress in localStorage.
export default function Privacidade() {
  return (
    <PageTransition>
      <article className="wrap narrow prose">
        <h1 className="display">Política de privacidade</h1>
        <p className="muted">Última atualização: 8 de dezembro de 2026.</p>

        <h2>O que guardamos</h2>
        <p>
          Você pode jogar sem conta. Nesse caso seus resultados, recordes e sequências ficam salvos apenas no
          armazenamento local do seu navegador (localStorage) e você pode apagá-los a qualquer momento limpando os
          dados do site no navegador.
        </p>

        <h2>Conta (opcional)</h2>
        <p>
          Se você decidir entrar, o login é feito pela{" "}
          <a href="https://clerk.com/legal/privacy" target="_blank" rel="noreferrer">
            Clerk
          </a>
          , que guarda o seu e-mail ou a conta usada para entrar (como Google) e o seu nome e foto, se houver. Junto
          da conta guardamos o que você escolher no perfil (descrição, cidade, capa, cor, jogo favorito e conquista em destaque) e um resumo dos seus resultados: totais por jogo e as pontuações diárias dos últimos 60
          dias, para mostrar suas estatísticas em qualquer aparelho. Você pode excluir a conta a qualquer momento
          pelo menu da conta, e o resumo é apagado junto.
        </p>

        <h2>Ranking</h2>
        <p>
          Com conta, o resultado de cada desafio diário que você termina vai para o nosso banco de dados, guardado
          pela Upstash, para montar o ranking: o total do dia em cada jogo e as médias de todos os dias. As respostas
          de cada rodada são enviadas só para o servidor conferir a pontuação, e não ficam guardadas. No ranking você
          aparece com um nome neutro, como &quot;Jogador 4821&quot;, sem foto. O nome, a foto, as conquistas e as
          estatísticas do seu perfil só ficam visíveis para outros jogadores (no ranking, na busca de jogadores e no link
          do seu perfil) se você escolher &quot;Mostrar meu nome&quot; no perfil ou na página do ranking, e dá para voltar
          a ficar anônimo quando quiser: a troca vale na hora. Nunca mostramos seu e-mail.
        </p>

        <h2>Cátedras e colegas</h2>
        <p>
          Se você criar ou entrar em uma cátedra, ou adicionar colegas, guardamos na Upstash os vínculos de amizade,
          os convites pendentes, os dados públicos da cátedra (nome, sigla, selo, lema e lista de membros) e as
          pontuações diárias do grupo. Só jogadores com nome público ativo (&quot;Mostrar meu nome&quot;) podem ser
          adicionados como colegas ou convidados para cátedras. Você pode sair de uma cátedra ou remover um colega
          quando quiser, e o vínculo é apagado na hora.
        </p>

        <h2>Quantas pessoas jogaram hoje</h2>
        <p>
          Na primeira rodada que você joga no dia, o navegador envia um código aleatório, guardado só nele, para
          contarmos quantas pessoas jogaram. O banco de dados não guarda o código: guarda só uma estimativa do total de
          códigos diferentes, que some depois de três dias.
        </p>

        <h2>Respostas do Raro</h2>
        <p>
          Cada resposta do Raro é contada no nosso banco de dados junto com a pergunta e o dia, sem nada que identifique
          quem digitou: as reconhecidas, para saber quais respostas os jogadores mais dão e pontuar as raras; as que o
          Raro não reconhece, para descobrirmos o que falta nas listas. Para evitar abusos, o endereço de internet passa
          por um resumo irreversível e só serve para limitar envios por um minuto.
        </p>

        <h2>Visitas</h2>
        <p>
          Contamos visitas e páginas vistas com o{" "}
          <a href="https://vercel.com/docs/analytics/privacy-policy" target="_blank" rel="noreferrer">
            Vercel Web Analytics
          </a>
          , que não usa cookies e não guarda nada que identifique você.
        </p>

        <h2>Publicidade</h2>
        <p>
          O site é mantido com anúncios exibidos pelo Google AdSense. O Google e seus parceiros podem usar cookies
          e identificadores para exibir anúncios com base em visitas anteriores a este e a outros sites. Você pode
          desativar a publicidade personalizada nas{" "}
          <a href="https://adssettings.google.com" target="_blank" rel="noreferrer">
            configurações de anúncios do Google
          </a>{" "}
          e saber mais em{" "}
          <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noreferrer">
            como o Google usa dados em publicidade
          </a>
          .
        </p>

        <h2>Seus direitos (LGPD)</h2>
        <p>
          Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode solicitar informações sobre
          o tratamento de dados, correção ou exclusão. Os dados da conta podem ser corrigidos ou excluídos pelo
          próprio menu da conta; os cookies de publicidade podem ser geridos no navegador e nas configurações do
          Google. Para qualquer outro pedido, fale com a gente pelo contato abaixo.
        </p>

        <h2>Contato</h2>
        <p>
          Dúvidas sobre privacidade: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
        </p>
      </article>
    </PageTransition>
  );
}
