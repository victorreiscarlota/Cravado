import { ImageResponse } from "next/og";

export const alt = "Cravado: jogos diários de percepção";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const COLORS = ["#2f5be0", "#c93f27", "#117a4c", "#e0a106", "#0a7480", "#a23a78"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#f4f0e8",
          color: "#1f1b16",
        }}
      >
        <div style={{ display: "flex", fontSize: 150, fontWeight: 600, letterSpacing: -4 }}>
          cravado<span style={{ color: "#c93f27" }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 52 }}>Seis jogos de precisão, um desafio novo por dia</div>
          <div style={{ display: "flex", gap: 16 }}>
            {COLORS.map((c) => (
              <div key={c} style={{ width: 100, height: 16, borderRadius: 4, background: c }} />
            ))}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
