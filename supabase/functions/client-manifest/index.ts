// Dynamic Web App Manifest + icon per client token.
// Allows "Add to Home Screen" to open directly into /c/:token with the
// coach's brand name and an SVG icon (logo or generated initials).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "JV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function shade(hex: string, percent: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  const mix = (c: number) =>
    percent >= 0 ? Math.round(c + (255 - c) * percent) : Math.round(c * (1 + percent));
  const to = (c: number) => mix(c).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

function buildIconSvg(initials: string, primaryColor: string): string {
  const light = shade(primaryColor, 0.20);
  const dark = shade(primaryColor, -0.25);
  const ink = "#FAF7F5";
  const isMonogram = initials.length === 2;
  const left = initials[0] ?? "J";
  const right = initials[1] ?? "V";

  const monogram = `
    <g font-family="'Playfair Display', Georgia, 'Times New Roman', serif" fill="${ink}">
      <text x="182" y="338" text-anchor="middle" font-size="290" font-weight="500" font-style="italic" letter-spacing="-8" opacity="0.97">${left}</text>
      <text x="342" y="338" text-anchor="middle" font-size="290" font-weight="500" letter-spacing="-8" opacity="0.97">${right}</text>
    </g>
    <line x1="256" y1="148" x2="256" y2="372" stroke="${ink}" stroke-opacity="0.20" stroke-width="2"/>
  `;

  const single = `
    <text x="256" y="338" text-anchor="middle"
          font-family="'Playfair Display', Georgia, 'Times New Roman', serif"
          font-size="270" font-weight="500" fill="${ink}"
          letter-spacing="-8">${initials}</text>
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="55%" stop-color="${primaryColor}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <radialGradient id="glow" cx="28%" cy="22%" r="75%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
      <stop offset="60%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect width="512" height="512" rx="112" fill="url(#glow)"/>
  <rect x="8" y="8" width="496" height="496" rx="106" fill="none" stroke="${ink}" stroke-opacity="0.18" stroke-width="1.5"/>
  ${isMonogram ? monogram : single}
</svg>`;
}

async function loadBrand(token: string) {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
  const { data: tok } = await supabase
    .from("client_access_tokens")
    .select("user_id, revoked_at")
    .eq("token", token)
    .maybeSingle();

  let brandName = "Juli Vigano App";
  let logoUrl: string | null = null;
  let themeColor = "#B5838D";
  let bgColor = "#FAF7F5";

  if (tok && !tok.revoked_at) {
    const { data: brand } = await supabase
      .from("brand_settings")
      .select("brand_name, logo_url, primary_color, background_color")
      .eq("user_id", tok.user_id)
      .maybeSingle();
    if (brand) {
      brandName = brand.brand_name || brandName;
      logoUrl = brand.logo_url || null;
      themeColor = brand.primary_color || themeColor;
      bgColor = brand.background_color || bgColor;
    }
  }
  return { brandName, logoUrl, themeColor, bgColor };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    const mode = url.searchParams.get("mode") || "manifest"; // manifest | icon

    if (!token) {
      return new Response(JSON.stringify({ error: "missing token" }), {
        status: 400,
        headers: { ...corsHeaders, "content-type": "application/json" },
      });
    }

    const { brandName, logoUrl, themeColor, bgColor } = await loadBrand(token);

    // Mode: serve generated icon SVG (initials)
    if (mode === "icon") {
      const initials = getInitials(brandName);
      const svg = buildIconSvg(initials, themeColor);
      return new Response(svg, {
        headers: {
          ...corsHeaders,
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "public, max-age=3600",
        },
      });
    }

    // Mode: manifest
    // Start directly at this client's portal. Installed manifests cache start_url,
    // so this keeps each new home-screen icon tied to the correct client access.
    const startUrl = `/c/${token}`;
    const scopeUrl = `/`;
    const iconBase = `${url.origin}${url.pathname}?token=${token}&mode=icon`;
    const icons = logoUrl
      ? [
          { src: logoUrl, sizes: "192x192", type: "image/png", purpose: "any maskable" },
          { src: logoUrl, sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ]
      : [
          { src: iconBase, sizes: "192x192", type: "image/svg+xml", purpose: "any maskable" },
          { src: iconBase, sizes: "512x512", type: "image/svg+xml", purpose: "any maskable" },
        ];

    const shortName = brandName.length > 12 ? brandName.split(" ").slice(0, 2).join(" ") : brandName;

    const manifest = {
      name: brandName,
      short_name: shortName,
      start_url: startUrl,
      scope: scopeUrl,
      id: startUrl,
      display: "standalone",
      orientation: "portrait",
      background_color: bgColor,
      theme_color: themeColor,
      icons,
    };

    return new Response(JSON.stringify(manifest), {
      headers: {
        ...corsHeaders,
        "content-type": "application/manifest+json; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "content-type": "application/json" },
    });
  }
});
