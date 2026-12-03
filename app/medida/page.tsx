import { GamePage, gameMetadata } from "@/components/GamePage";
import { MedidaGame } from "@/games/medida";

export const metadata = gameMetadata("medida");

export default function Page() {
  return (
    <GamePage slug="medida">
      <MedidaGame />
    </GamePage>
  );
}
