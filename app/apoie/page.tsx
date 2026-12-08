"use client";

import { useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, ArrowLeft, Coffee } from "lucide-react";

const PIX_STATIC = {
  // Cole aqui o código Pix Copia e Cola estático gerado no app do seu banco (000201...)
  copiaECola: "00020126580014BR.GOV.BCB.PIX0136327a99d6-e02c-4542-967a-a4538cd400bd5204000053039865802BR5906Victor6014Belo Horizonte62070503***63048E3C",
  // Chave Pix exibida para copiar separadamente, se desejar
  chave: "327a99d6-e02c-4542-967a-a4538cd400bd",
};

export default function ApoiePage() {
  const [copiado, setCopiado] = useState<"codigo" | "chave" | null>(null);

  const handleCopiar = async (valor: string, tipo: "codigo" | "chave") => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(tipo);
      window.setTimeout(() => setCopiado(null), 2500);
    } catch {
      setCopiado(null);
    }
  };

  return (
    <section className="wrap apoie-page">

      <div className="apoie-grid">
        {/* Coluna da esquerda: apenas texto de apresentação */}
        <div className="apoie-info">
          <div className="apoie-head">
            <span className="apoie-icon" aria-hidden="true">
              <Coffee size={22} />
            </span>
            <h1>Apoie o Cravado</h1>
            <p className="apoie-sub">
              O Cravado é feito para você jogar no seu ritmo — alguns minutos por
              dia testando ouvido, cor, direção, estimativa, ritmo, tempo,
              geometria, medida, movimento e repertório.
            </p>
            <p className="apoie-sub">
              Se essas rodadas fazem parte da sua rotina e você quer ajudar a
              manter o site no ar, rápido e sem travar, qualquer apoio via Pix
              já faz diferença. Valeu demais por jogar e passar por aqui.
            </p>
          </div>
        </div>

        {/* Coluna da direita: QR Code, Pix Copia e Cola e Chave Pix */}
        <div className="apoie-card">
          <div className="apoie-qr-box">
            <div className="apoie-qr-svg-wrap">
              <QRCodeSVG
                value={PIX_STATIC.copiaECola}
                size={184}
                level="M"
                bgColor="transparent"
                fgColor="currentColor"
              />
            </div>
            <span className="small muted">
              Escaneie no app do seu banco e escolha o valor
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleCopiar(PIX_STATIC.copiaECola, "codigo")}
            className="btn apoie-copy-btn"
          >
            {copiado === "codigo" ? (
              <>
                <Check size={18} aria-hidden="true" />
                <span>Pix Copia e Cola copiado</span>
              </>
            ) : (
              <>
                <Copy size={18} aria-hidden="true" />
                <span>Copiar Pix Copia e Cola</span>
              </>
            )}
          </button>

          <div className="apoie-secondary-key">
            <span className="small muted">Chave Pix</span>
            <div className="apoie-key-row">
              <code className="num apoie-key-value">{PIX_STATIC.chave}</code>
              <button
                type="button"
                onClick={() => handleCopiar(PIX_STATIC.chave, "chave")}
                className="btn btn-ghost apoie-key-copy"
                aria-label="Copiar chave Pix"
              >
                {copiado === "chave" ? (
                  <>
                    <Check size={16} aria-hidden="true" />
                    <span>Copiada</span>
                  </>
                ) : (
                  <>
                    <Copy size={16} aria-hidden="true" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}