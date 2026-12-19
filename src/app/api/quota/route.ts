import { NextResponse } from "next/server";
import { getGoogleQuotaSnapshot } from "@/lib/utils/quota-guard";
import { isGoogleMapJsConfigured, isGoogleRoutesConfigured } from "@/lib/config/env";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    googleServerConfigured: isGoogleRoutesConfigured(),
    googleMapJsConfigured: isGoogleMapJsConfigured(),
    quota: getGoogleQuotaSnapshot(),
  });
}
