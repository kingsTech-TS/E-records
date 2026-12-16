import { ImageResponse } from "next/og";

// iOS home-screen icon: the SEMRMS mark (same as app/icon.svg) on a full tile, as iOS rounds the corners itself.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#087f8c", position: "relative" }}>
        <svg width="104" height="104" viewBox="0 0 24 24">
          <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" fill="#ffffff" />
        </svg>
        <div style={{ position: "absolute", top: 26, right: 26, width: 30, height: 30, borderRadius: 15, background: "#f2b84b", border: "6px solid #ffffff" }} />
      </div>
    ),
    size,
  );
}
