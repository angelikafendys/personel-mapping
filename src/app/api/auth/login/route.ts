import { NextRequest, NextResponse } from "next/server";
import {
  authenticateCredentials,
  SESSION_COOKIE_NAME,
  signSession,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || "");
    const password = String(body.password || "");
    const session = authenticateCredentials(username, password);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Username atau password salah." },
        { status: 401 }
      );
    }

    const token = signSession(session);
    const res = NextResponse.json({ ok: true, user: session });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Permintaan login tidak valid." },
      { status: 400 }
    );
  }
}
