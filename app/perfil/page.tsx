import type { Metadata } from "next";
import { Profile } from "@/components/Profile";

export const metadata: Metadata = {
  title: "Suas estatísticas",
  description: "Seus resultados no Cravado: desafios terminados, médias, recordes e sequências.",
  robots: { index: false },
};

export default function Page() {
  return (
    <div className="wrap narrow">
      <Profile />
    </div>
  );
}
