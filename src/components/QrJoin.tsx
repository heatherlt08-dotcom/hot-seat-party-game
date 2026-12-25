"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function joinUrlFor(code: string): string {
  if (typeof window === "undefined") return `/?room=${code}`;
  return `${window.location.origin}/?room=${code}`;
}

export function QrJoin({ code, large = false }: { code: string; large?: boolean }) {
  const [svg, setSvg] = useState("");
  const [url, setUrl] = useState(`/?room=${code}`);

  useEffect(() => {
    const next = joinUrlFor(code);
    setUrl(next);
    let cancelled = false;
    QRCode.toString(next, {
      type: "svg",
      margin: 1,
      width: large ? 280 : 220,
      errorCorrectionLevel: "M",
      color: { dark: "#120c08", light: "#fff6dc" },
    })
      .then((markup) => {
        if (!cancelled) setSvg(markup);
      })
      .catch(() => {
        if (!cancelled) setSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [code, large]);

  return (
    <div className={`qr-card ${large ? "qr-card-large" : ""}`}>
      <div className="qr-frame" aria-label={`QR code to join room ${code}`}>
        {svg ? <div className="qr-svg" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="qr-fallback">QR</div>}
      </div>
      <p className="qr-code">{code}</p>
      <p className="qr-url">{url}</p>
    </div>
  );
}
