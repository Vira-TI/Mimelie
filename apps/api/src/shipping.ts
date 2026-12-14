import type { Database, ShippingZone } from "./types";

export type ShippingQuote = {
  priceCents: number;
  deadlineDays: number;
  zone: string;
  free: boolean;
};

export const defaultShippingZones: Array<Omit<ShippingZone, "createdAt" | "updatedAt">> = [
  {
    id: "f0000000-0000-4000-8000-000000000001",
    name: "Sudeste",
    cepStart: "01000000",
    cepEnd: "39999999",
    priceCents: 1990,
    deadlineDays: 5,
    freeAboveCents: 15000,
    active: true,
  },
  {
    id: "f0000000-0000-4000-8000-000000000002",
    name: "Sul",
    cepStart: "80000000",
    cepEnd: "99999999",
    priceCents: 2490,
    deadlineDays: 7,
    freeAboveCents: 15000,
    active: true,
  },
  {
    id: "f0000000-0000-4000-8000-000000000003",
    name: "Centro-Oeste",
    cepStart: "70000000",
    cepEnd: "79999999",
    priceCents: 2790,
    deadlineDays: 8,
    freeAboveCents: 15000,
    active: true,
  },
  {
    id: "f0000000-0000-4000-8000-000000000004",
    name: "Nordeste",
    cepStart: "40000000",
    cepEnd: "65999999",
    priceCents: 3290,
    deadlineDays: 10,
    freeAboveCents: 15000,
    active: true,
  },
  {
    id: "f0000000-0000-4000-8000-000000000005",
    name: "Norte",
    cepStart: "66000000",
    cepEnd: "69999999",
    priceCents: 3990,
    deadlineDays: 12,
    freeAboveCents: 15000,
    active: true,
  },
];

export async function quoteShipping(
  db: Database,
  postalCode: string,
  subtotalCents: number,
): Promise<ShippingQuote> {
  const digits = postalCode.replace(/\D/g, "");

  if (digits.length === 8) {
    const zone = await db.shippingZones.findOne({
      active: true,
      cepStart: { $lte: digits },
      cepEnd: { $gte: digits },
    });

    if (zone) {
      const free =
        zone.freeAboveCents != null && subtotalCents >= zone.freeAboveCents;
      return {
        priceCents: free ? 0 : zone.priceCents,
        deadlineDays: zone.deadlineDays,
        zone: zone.name,
        free,
      };
    }
  }

  return { priceCents: 1990, deadlineDays: 7, zone: "Padrão", free: false };
}
