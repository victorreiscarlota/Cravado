import { GamePage, gameMetadata } from "@/components/GamePage";
import { AnguloGame } from "@/games/angulo";

export const metadata = gameMetadata("angulo");

export default function Page() {
  return (
    <GamePage slug="angulo">
      <AnguloGame />
    </GamePage>
  );
}
