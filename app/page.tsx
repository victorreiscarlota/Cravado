import { AdSlot } from "@/components/AdSlot";
import { GameBoard, TodayPanel } from "@/components/HomeBoard";

export default function Home() {
  return (
    <div className="wrap home">
      <section className="hero">
        <div className="hero-text">
          <h1 className="display hero-title">Seis jogos de precisão, um desafio novo por dia</h1>
          <p className="hero-sub">
            Tom, cor, ângulo, quantidade, ritmo e tempo em partidas de um minuto. O desafio muda à meia-noite e é igual
            para todo mundo: jogue, compare com os amigos e volte amanhã.
          </p>
        </div>
        <TodayPanel />
      </section>

      <GameBoard />

      <AdSlot slot="home" />

      <section className="how">
        <div>
          <h2>Um por dia</h2>
          <p>
            À meia-noite (horário de Brasília) cada jogo ganha um desafio novo. Você tem uma tentativa no
            desafio do dia e pode treinar quanto quiser.
          </p>
        </div>
        <div>
          <h2>Igual para todos</h2>
          <p>
            Todo mundo recebe as mesmas cinco rodadas. Compartilhe o resultado e veja quem chegou mais perto.
          </p>
        </div>
        <div>
          <h2>Até 50 pontos</h2>
          <p>
            Cada rodada vale até 10 pontos, conforme a distância entre o alvo e o seu palpite. Cravou, levou
            tudo.
          </p>
        </div>
      </section>
    </div>
  );
}
