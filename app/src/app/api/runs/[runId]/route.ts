import { NextResponse } from "next/server";
import { join } from "path";
import { readFile } from "fs/promises";
import { getRunAsync, setRunResults } from "@/lib/run-store";

// Validate runId format to prevent path traversal
function isValidRunId(runId: string): boolean {
  if (!runId || typeof runId !== "string") return false;
  // Only allow alphanumeric, hyphens, and underscores
  if (!/^[a-zA-Z0-9_-]+$/.test(runId)) return false;
  // Prevent directory traversal
  if (runId.includes("..") || runId.includes("/") || runId.includes("\\")) return false;
  // Reasonable length limit
  if (runId.length > 100) return false;
  return true;
}

// Safely parse JSON with validation
function safeParseResults(data: string): { clients?: unknown[]; metadata?: unknown; summary?: unknown } | null {
  try {
    const parsed = JSON.parse(data);
    if (typeof parsed !== "object" || parsed === null) return null;
    return parsed as { clients?: unknown[]; metadata?: unknown; summary?: unknown };
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  try {
    const { runId } = await params;

    // Validate runId
    if (!isValidRunId(runId)) {
      return NextResponse.json(
        { error: "Invalid run ID format" },
        { status: 400 }
      );
    }

    const run = await getRunAsync(runId);

    if (!run) {
      // Try to load from disk if not in memory
      try {
        const projectRoot = join(process.cwd(), "..");
        const outputDir = join(projectRoot, "output", runId);
        const resultsPath = join(outputDir, "final-report.json");
        const resultsData = await readFile(resultsPath, "utf-8");
        const results = safeParseResults(resultsData);

        if (!results) {
          console.error(`[API /runs/${runId}] Invalid results JSON format`);
          return NextResponse.json({ error: "Invalid results data" }, { status: 500 });
        }

        const summary = results.summary as { totalClients?: number; clientsResearched?: number } | undefined;
        const metadata = results.metadata as { runDate?: string } | undefined;

        return NextResponse.json({
          status: {
            id: runId,
            config: results.metadata,
            phase: "complete",
            progress: {
              totalClients: summary?.totalClients ?? 0,
              completedClients: summary?.clientsResearched ?? 0,
            },
            completedAt: metadata?.runDate,
          },
          results: Array.isArray(results.clients) ? results.clients : [],
        });
      } catch (error) {
        // Differentiate between file not found and other errors
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          return NextResponse.json({ error: "Run not found" }, { status: 404 });
        }
        console.error(`[API /runs/${runId}] Error loading results:`, error);
        return NextResponse.json({ error: "Failed to load run data" }, { status: 500 });
      }
    }

    // If run is complete but we don't have results, try to load them
    if (run.status.phase === "complete" && run.results.length === 0) {
      try {
        const projectRoot = join(process.cwd(), "..");
        const outputDir = join(projectRoot, "output", runId);
        const resultsPath = join(outputDir, "final-report.json");
        const resultsData = await readFile(resultsPath, "utf-8");
        const results = safeParseResults(resultsData);

        if (results && Array.isArray(results.clients)) {
          // Type assertion - data comes from our own CLI output
          const clientResults = results.clients as Parameters<typeof setRunResults>[1];
          setRunResults(runId, clientResults);
          run.results = clientResults;
        }
      } catch (error) {
        // Results file not ready yet - this is expected during processing
        console.debug(`[API /runs/${runId}] Results not ready yet:`, (error as Error).message);
      }
    }

    return NextResponse.json({
      status: run.status,
      results: run.results,
    });
  } catch (error) {
    console.error("[API /runs/[runId]] Unexpected error:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred" },
      { status: 500 }
    );
  }
}
