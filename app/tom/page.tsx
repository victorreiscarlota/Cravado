import { GamePage, gameMetadata } from "@/components/GamePage";
import { TomGame } from "@/games/tom";

export const metadata = gameMetadata("tom");

export default function Page() {
  return (
    <GamePage slug="tom">
      <TomGame />
    </GamePage>
  );
}
