import { AdSlot } from "@/components/AdSlot";
import { GameBoard, TodayPanel } from "@/components/HomeBoard";
import { PageTransition } from "@/components/PageTransition";

export default function Home() {
  return (
    <PageTransition>
      <div className="wrap home">
        <section className="hero">
          <div className="hero-text">
            <h1 className="display hero-title">Quão preciso você é?</h1>
            <p className="hero-sub">Nove jogos rápidos. Um desafio novo todo dia.</p>
          </div>
          <TodayPanel />
        </section>

        <GameBoard />

        <AdSlot slot="home" />

        <section className="how">
          <div>
            <h2>Um por dia</h2>
            <p>Novo à meia-noite</p>
          </div>
          <div>
            <h2>Igual para todos</h2>
            <p>As mesmas rodadas para todo mundo</p>
          </div>
          <div>
            <h2>Até 50 pontos</h2>
            <p>10 por rodada. Cravou, levou tudo</p>
          </div>
        </section>
      </div>
    </PageTransition>
  );
}
