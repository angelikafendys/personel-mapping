import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/auth";

function toGoogleCsvUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Already a direct CSV export / published CSV link
  if (
    trimmed.includes("output=csv") ||
    trimmed.includes("format=csv") ||
    trimmed.endsWith(".csv")
  ) {
    return trimmed;
  }

  // Standard Google Sheets link: https://docs.google.com/spreadsheets/d/<ID>/edit#gid=0
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) return null;
  const sheetId = idMatch[1];
  const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : "0";
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySession(token);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const rawUrl = String(body.url || "");
    const csvUrl = toGoogleCsvUrl(rawUrl);

    if (!csvUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "URL Google Spreadsheet tidak valid. Gunakan link seperti https://docs.google.com/spreadsheets/d/...",
        },
        { status: 400 }
      );
    }

    const resp = await fetch(csvUrl, { redirect: "follow", cache: "no-store" });
    if (!resp.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Gagal mengakses Google Spreadsheet (HTTP ${resp.status}). Pastikan akses spreadsheet diset 'Anyone with the link can view'.`,
        },
        { status: 502 }
      );
    }

    const text = await resp.text();
    if (text.trim().startsWith("<!DOCTYPE html") || text.trim().startsWith("<html")) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Google Spreadsheet meminta login. Pastikan izin berbagi diubah ke 'Anyone with the link (Viewer)' atau Publish to Web (CSV).",
        },
        { status: 403 }
      );
    }

    const wb = XLSX.read(text, { type: "string" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

    return NextResponse.json({ ok: true, rows, rowCount: rows.length });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: `Gagal memproses Google Spreadsheet: ${String(err)}` },
      { status: 500 }
    );
  }
}
