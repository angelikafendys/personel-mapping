import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/auth";

interface CandidateUrl {
  url: string;
  kind: "csv" | "xlsx";
}

function buildCandidateUrls(rawUrl: string): CandidateUrl[] {
  const trimmed = rawUrl.trim();
  if (!trimmed) return [];

  // Already a direct CSV export / published CSV link
  if (
    trimmed.includes("output=csv") ||
    trimmed.includes("format=csv") ||
    trimmed.endsWith(".csv")
  ) {
    return [{ url: trimmed, kind: "csv" }];
  }

  const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : null;

  // Published to web link: https://docs.google.com/spreadsheets/d/e/2PACX-.../pubhtml
  const pubMatch = trimmed.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/);
  if (pubMatch) {
    const pubId = pubMatch[1];
    const candidates: CandidateUrl[] = [];
    if (gid) {
      candidates.push({
        url: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?gid=${gid}&single=true&output=csv`,
        kind: "csv",
      });
    }
    candidates.push({
      url: `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv`,
      kind: "csv",
    });
    return candidates;
  }

  // Standard Google Sheets link (/spreadsheets/d/<ID>/...) or Google Drive (/file/d/<ID>/... or ?id=<ID>)
  const idMatch =
    trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/) ||
    trimmed.match(/\/file\/d\/([a-zA-Z0-9-_]+)/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (!idMatch) return [];

  const sheetId = idMatch[1];
  const candidates: CandidateUrl[] = [];
  if (gid) {
    candidates.push({
      url: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`,
      kind: "csv",
    });
  }
  candidates.push({
    url: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`,
    kind: "csv",
  });
  candidates.push({
    url: `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx`,
    kind: "xlsx",
  });
  candidates.push({
    url: `https://drive.google.com/uc?export=download&id=${sheetId}`,
    kind: "xlsx",
  });
  return candidates;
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
    const candidates = buildCandidateUrls(rawUrl);

    if (candidates.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "URL Google Spreadsheet tidak valid. Gunakan link seperti https://docs.google.com/spreadsheets/d/... atau link Publish to Web.",
        },
        { status: 400 }
      );
    }

    let lastStatus = 0;
    let sawLoginHtml = false;

    for (const candidate of candidates) {
      const resp = await fetch(candidate.url, { redirect: "follow", cache: "no-store" });
      if (!resp.ok) {
        lastStatus = resp.status;
        continue;
      }

      const contentType = (resp.headers.get("content-type") || "").toLowerCase();
      const buf = await resp.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isZipXlsx = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;

      if (!isZipXlsx) {
        const text = new TextDecoder("utf-8").decode(bytes);
        const trimmedText = text.trim();
        if (
          trimmedText.startsWith("<!DOCTYPE html") ||
          trimmedText.startsWith("<html") ||
          contentType.includes("text/html")
        ) {
          sawLoginHtml = true;
          continue;
        }
        const wb = XLSX.read(text, { type: "string" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
        return NextResponse.json({ ok: true, rows, rowCount: rows.length });
      }

      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      return NextResponse.json({ ok: true, rows, rowCount: rows.length });
    }

    if (sawLoginHtml) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Google Spreadsheet meminta login. Pastikan izin berbagi diubah ke 'Anyone with the link (Viewer)' atau gunakan menu File > Share > Publish to web (CSV).",
        },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: `Gagal mengakses Google Spreadsheet (HTTP ${lastStatus || 400}). Pastikan link benar, akses diset 'Anyone with the link can view', atau jika file berasal dari Excel (.xlsx) di Google Drive, simpan sebagai Google Sheets (File > Save as Google Sheets).`,
      },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: `Gagal memproses Google Spreadsheet: ${String(err)}` },
      { status: 500 }
    );
  }
}
