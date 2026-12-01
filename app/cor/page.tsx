import { GamePage, gameMetadata } from "@/components/GamePage";
import { CorGame } from "@/games/cor";

export const metadata = gameMetadata("cor");

export default function Page() {
  return (
    <GamePage slug="cor">
      <CorGame />
    </GamePage>
  );
}
