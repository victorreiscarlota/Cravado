import type { Metadata } from "next";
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
    <article className="wrap narrow prose">
      <h1 className="display">Política de privacidade</h1>
      <p className="muted">Última atualização: 30 de novembro de 2026.</p>

      <h2>O que guardamos</h2>
      <p>
        O Cravado não tem cadastro nem login. Seus resultados, recordes e sequências ficam salvos apenas no
        armazenamento local do seu navegador (localStorage). Esses dados não são enviados para os nossos
        servidores e você pode apagá-los a qualquer momento limpando os dados do site no navegador.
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
        o tratamento de dados, correção ou exclusão. Como não coletamos dados pessoais diretamente, a maior
        parte desses pedidos se refere aos cookies de publicidade, que podem ser geridos no próprio navegador e
        nas configurações do Google.
      </p>

      <h2>Contato</h2>
      <p>
        Dúvidas sobre privacidade: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
      </p>
    </article>
  );
}
