import { NextRequest, NextResponse } from "next/server";
import { googlePlaceDetails } from "@/lib/providers/google-places";
import { checkIpRateLimit } from "@/lib/utils/quota-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkIpRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Retry in ${rl.retryAfterS}s.` },
      { status: 429 }
    );
  }

  const placeId = req.nextUrl.searchParams.get("placeId")?.trim();
  const sessionToken = req.nextUrl.searchParams.get("sessionToken") ?? undefined;
  if (!placeId) {
    return NextResponse.json({ ok: false, error: "Missing placeId" }, { status: 400 });
  }

  const res = await googlePlaceDetails({ placeId, sessionToken });
  if (!res.ok || !res.place) {
    return NextResponse.json(res, { status: 503 });
  }
  return NextResponse.json(res);
}
