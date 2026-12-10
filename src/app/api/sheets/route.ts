import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySession } from "@/lib/auth";

function getWebhookUrl(req: NextRequest): string | null {
  const headerUrl = req.headers.get("x-sheets-url")?.trim();
  const envUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const url = headerUrl || envUrl || "";
  if (!url || !url.startsWith("https://script.google.com/")) {
    return null;
  }
  return url;
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySession(token);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const webhookUrl = getWebhookUrl(req);
  if (!webhookUrl) {
    return NextResponse.json({
      ok: false,
      configured: false,
      error: "URL Google Apps Script Web App belum dikonfigurasi.",
    });
  }

  try {
    const resp = await fetch(webhookUrl, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
    });
    const text = await resp.text();
    const json = JSON.parse(text);
    return NextResponse.json({ ...json, configured: true });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: `Gagal mengambil data dari Google Sheets: ${String(err)}`,
      },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const user = verifySession(token);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const webhookUrl = getWebhookUrl(req);
  if (!webhookUrl) {
    return NextResponse.json({
      ok: false,
      configured: false,
      error: "URL Google Apps Script Web App belum dikonfigurasi.",
    });
  }

  try {
    const body = await req.json();
    const resp = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "follow",
    });
    const text = await resp.text();
    const json = JSON.parse(text);
    return NextResponse.json({ ...json, configured: true });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        error: `Gagal mengirim data ke Google Sheets: ${String(err)}`,
      },
      { status: 502 }
    );
  }
}
