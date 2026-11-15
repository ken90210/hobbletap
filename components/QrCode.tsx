"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Draws a QR code for a link, with a PNG download. */
export function QrCode({ url, filename, dark = "#0f172a" }: { url: string; filename: string; dark?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: "M", color: { dark, light: "#ffffff" } })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [url, dark]);
  return (
    <div className="qr">
      <div className="qr-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt={`QR code that opens ${url}`} width={200} height={200} /> : <span className="muted">Making QR code…</span>}
      </div>
      {src ? (
        <a className="btn quiet small" href={src} download={`${filename}.png`}>Download QR (PNG)</a>
      ) : null}
    </div>
  );
}
