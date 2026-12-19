import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { planMultimodalJourneys } from "@/lib/engines/route-planner";
import { checkIpRateLimit } from "@/lib/utils/quota-guard";

export const dynamic = "force-dynamic";

const PlanSchema = z.object({
  system: z.string().max(64).optional(),
  citySlug: z.string().max(64).optional(),
  from: z.string().min(1).max(200),
  to: z.string().min(1).max(200),
  fromCoord: z
    .object({ lat: z.number(), lon: z.number(), name: z.string().optional() })
    .optional(),
  toCoord: z
    .object({ lat: z.number(), lon: z.number(), name: z.string().optional() })
    .optional(),
  time: z.string().max(16).optional(),
  maxWalkMin: z.number().min(2).max(60).optional(),
  maxTransfers: z.number().min(0).max(5).optional(),
  accessibleOnly: z.boolean().optional(),
  includeAuto: z.boolean().optional(),
  autoBaseInr: z.number().min(0).max(500).optional(),
  autoPerKmInr: z.number().min(1).max(100).optional(),
  weights: z
    .object({
      time: z.number().min(0).max(100),
      cost: z.number().min(0).max(100),
      environment: z.number().min(0).max(100),
    })
    .optional(),
  privateVehicle: z
    .object({
      carMileageKmPerL: z.number().min(3).max(50).optional(),
      fuelPriceInrPerL: z.number().min(40).max(250).optional(),
      fuelType: z.enum(["petrol", "diesel"]).optional(),
      carOccupancy: z.number().min(1).max(7).optional(),
      twoWheelerMileageKmPerL: z.number().min(10).max(120).optional(),
    })
    .optional(),
  busAssumptions: z
    .object({
      occupancy: z.number().min(5).max(80).optional(),
      fuelType: z.enum(["mixed", "diesel", "cng", "electric"]).optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkIpRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit reached. Please retry in ${rl.retryAfterS}s.` },
      { status: 429 }
    );
  }
  try {
    const json = await req.json();
    const parsed = PlanSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid journey request parameters.",
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const result = await planMultimodalJourneys(parsed.data);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to plan multimodal journey.",
      },
      { status: 500 }
    );
  }
}
