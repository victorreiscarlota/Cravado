import { GamePage, gameMetadata } from "@/components/GamePage";
import { ChegadaGame } from "@/games/chegada";

export const metadata = gameMetadata("chegada");

export default function Page() {
  return (
    <GamePage slug="chegada">
      <ChegadaGame />
    </GamePage>
  );
}
