import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";

// State name normalization (mirrors the CLI logic)
const stateAliases: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

function normalizeStateName(state: string): string {
  const trimmed = state.trim();
  const upper = trimmed.toUpperCase();

  if (stateAliases[upper]) {
    return stateAliases[upper];
  }

  // Title case
  return trimmed
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ state: string }> }
) {
  try {
    const { state } = await params;
    const normalizedState = normalizeStateName(decodeURIComponent(state));

    // Load towns data from the parent project
    const projectRoot = join(process.cwd(), "..");
    const townsPath = join(projectRoot, "data", "us-towns.json");

    const townsData = JSON.parse(await readFile(townsPath, "utf-8")) as {
      states: Record<string, string[]>;
    };

    const towns = townsData.states[normalizedState];

    if (!towns) {
      return NextResponse.json(
        { error: `State "${state}" not found`, towns: [] },
        { status: 404 }
      );
    }

    return NextResponse.json({
      state: normalizedState,
      towns: towns.sort()
    });
  } catch (error) {
    console.error("Error loading towns:", error);
    return NextResponse.json(
      { error: "Failed to load towns", towns: [] },
      { status: 500 }
    );
  }
}
