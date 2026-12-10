import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/auth";

function normalizeBaseUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed.startsWith("https://")) return null;
  return trimmed;
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySession(token);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const hasEnvToken = Boolean(process.env.CARTO_ACCESS_TOKEN?.trim());
  const envBaseUrl =
    normalizeBaseUrl(process.env.CARTO_API_BASE_URL) ||
    "https://gcp-asia-northeast1.api.carto.com";
  const defaultConnection = process.env.CARTO_CONNECTION_NAME?.trim() || "carto_dw";

  return NextResponse.json({
    ok: true,
    configured: Boolean(hasEnvToken && envBaseUrl),
    hasEnvToken,
    hasEnvBaseUrl: Boolean(envBaseUrl),
    envBaseUrl,
    defaultConnection,
  });
}

export async function POST(req: NextRequest) {
  const tokenCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySession(tokenCookie);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const type = body.type === "query" ? "query" : "table";
    const source = String(body.source || "").trim();
    const connection = String(
      body.connection || process.env.CARTO_CONNECTION_NAME || "carto_dw"
    ).trim();
    const baseUrl = normalizeBaseUrl(
      body.apiBaseUrl ||
        process.env.CARTO_API_BASE_URL ||
        "https://gcp-asia-northeast1.api.carto.com"
    );
    const accessToken = String(
      body.accessToken || process.env.CARTO_ACCESS_TOKEN || ""
    ).trim();

    if (!source) {
      return NextResponse.json(
        { ok: false, error: "Nama tabel atau query SQL CARTO tidak boleh kosong." },
        { status: 400 }
      );
    }
    if (!baseUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "CARTO API Base URL belum dikonfigurasi (mis. https://gcp-us-east1.api.carto.com).",
        },
        { status: 400 }
      );
    }
    if (!accessToken) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "CARTO Access Token / API Key belum dikonfigurasi di .env.local / Vercel maupun di pengaturan modal.",
        },
        { status: 400 }
      );
    }

    const endpoint =
      type === "query"
        ? `${baseUrl}/v3/maps/${encodeURIComponent(connection)}/query?q=${encodeURIComponent(source)}`
        : `${baseUrl}/v3/maps/${encodeURIComponent(connection)}/table?name=${encodeURIComponent(source)}`;

    const metaRes = await fetch(endpoint, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    const metaText = await metaRes.text();
    let metaJson: Record<string, unknown> = {};
    try {
      metaJson = JSON.parse(metaText);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: `Respons CARTO API tidak valid (HTTP ${metaRes.status}): ${metaText.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    if (!metaRes.ok) {
      const msg = String(metaJson.error || metaJson.message || metaText.slice(0, 200));
      return NextResponse.json(
        {
          ok: false,
          error: `CARTO API menolak permintaan (HTTP ${metaRes.status}): ${msg}`,
        },
        { status: metaRes.status }
      );
    }

    // If CARTO Maps v3 returns a geojson descriptor with URLs
    const geojsonMeta = metaJson.geojson as { url?: string[] } | undefined;
    if (geojsonMeta?.url && Array.isArray(geojsonMeta.url) && geojsonMeta.url[0]) {
      const dataUrl = geojsonMeta.url[0];
      const geoRes = await fetch(dataUrl, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
      });
      if (!geoRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error: `Gagal mengunduh GeoJSON layer dari CARTO (HTTP ${geoRes.status}).`,
          },
          { status: 502 }
        );
      }
      const geojson = await geoRes.json();
      const features = Array.isArray(geojson?.features) ? geojson.features : [];
      return NextResponse.json({
        ok: true,
        geojson,
        featureCount: features.length,
      });
    }

    // Already a direct FeatureCollection
    if (metaJson.type === "FeatureCollection") {
      const features = Array.isArray(metaJson.features) ? metaJson.features : [];
      return NextResponse.json({
        ok: true,
        geojson: metaJson,
        featureCount: features.length,
      });
    }

    return NextResponse.json(
      {
        ok: false,
        error: "CARTO API tidak mengembalikan URL GeoJSON maupun FeatureCollection.",
      },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: `Gagal terhubung ke CARTO 3 API: ${String(err)}` },
      { status: 500 }
    );
  }
}
