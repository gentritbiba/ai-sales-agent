import { NextResponse } from "next/server";
import { spawn } from "child_process";
import { join } from "path";
import { readFile } from "fs/promises";
import {
  createRun,
  getAllRuns,
  updateRunStatus,
  updateRunProgress,
  setRunResults,
  updateClientProgress,
  addActivityLog,
  addClientResult,
  updateDiscoveryProgress,
  updateTokenUsage,
} from "@/lib/run-store";
import type { ProgressEvent, ClientProgress, ActivityLogEntry, TokenSummary, ClientResearch } from "@/types";

export async function GET() {
  try {
    const runs = getAllRuns();
    return NextResponse.json({ runs });
  } catch (error) {
    console.error("[API /runs GET] Failed to get runs:", error);
    return NextResponse.json(
      { error: "Failed to retrieve runs", runs: [] },
      { status: 500 }
    );
  }
}

// Parse structured progress events from CLI output
function parseProgressEvent(line: string): ProgressEvent | null {
  if (!line.startsWith("[PROGRESS]")) return null;
  try {
    const json = line.substring("[PROGRESS]".length);
    return JSON.parse(json) as ProgressEvent;
  } catch (error) {
    // Log parse failures for debugging
    console.warn(`[Progress] Failed to parse event: ${line.slice(0, 100)}...`, error);
    return null;
  }
}

// Line buffer for handling partial lines from stdout chunks
// Key: runId, Value: incomplete line buffer
const lineBuffers = new Map<string, string>();

// Process stdout data with proper line buffering
function processStdoutChunk(runId: string, chunk: string): string[] {
  // Get existing buffer for this run (or empty string)
  const existingBuffer = lineBuffers.get(runId) || "";

  // Combine buffer with new chunk
  const combined = existingBuffer + chunk;

  // Split by newlines
  const parts = combined.split("\n");

  // The last part might be incomplete (no trailing newline)
  // Store it in the buffer for next chunk
  const lastPart = parts.pop() || "";
  lineBuffers.set(runId, lastPart);

  // Return complete lines only
  return parts.filter(Boolean);
}

// Clean up line buffer when process ends
function cleanupLineBuffer(runId: string): void {
  const remaining = lineBuffers.get(runId);
  if (remaining && remaining.trim()) {
    console.log(`[${runId}] Remaining buffered data: ${remaining.slice(0, 100)}...`);
  }
  lineBuffers.delete(runId);
}

// Handle structured progress events
function handleProgressEvent(runId: string, event: ProgressEvent): void {
  switch (event.type) {
    case "discovery": {
      const data = event.data as { currentTown: string; townsSearched: number; totalTowns: number; clientsFound: number };
      updateDiscoveryProgress(runId, data);
      break;
    }

    case "client": {
      const data = event.data as {
        clientId: string;
        clientName: string;
        town: string;
        step: string;
        message: string;
        urlsFound?: number;
        urlsCurated?: number;
        urlsExtracted?: number;
      };
      updateClientProgress(runId, data.clientId, {
        clientId: data.clientId,
        clientName: data.clientName,
        town: data.town,
        step: data.step as ClientProgress["step"],
        message: data.message,
        urlsFound: data.urlsFound,
        urlsCurated: data.urlsCurated,
        urlsExtracted: data.urlsExtracted,
      });

      // Also update current client in progress
      updateRunProgress(runId, {
        currentClient: data.clientName,
        currentStep: data.message,
      });

      // Add activity log for significant step changes
      if (data.step === "searching" || data.step === "complete") {
        addActivityLog(runId, {
          timestamp: event.timestamp,
          type: data.step === "complete" ? "success" : "progress",
          clientId: data.clientId,
          clientName: data.clientName,
          message: data.message || (data.step === "searching" ? "Starting research" : "Research complete"),
        });
      }
      break;
    }

    case "log": {
      const data = event.data as { level: string; message: string; clientId?: string; clientName?: string; details?: string };
      addActivityLog(runId, {
        timestamp: event.timestamp,
        type: data.level as ActivityLogEntry["type"],
        clientId: data.clientId,
        clientName: data.clientName,
        message: data.message,
        details: data.details,
      });
      break;
    }

    case "phase": {
      const data = event.data as { phase: string; message: string };
      updateRunStatus(runId, { phase: data.phase as "discovery" | "research" | "compilation" | "complete" });
      addActivityLog(runId, {
        timestamp: event.timestamp,
        type: "info",
        message: data.message,
      });
      break;
    }

    case "complete": {
      const data = event.data as { totalClients: number; successfulClients: number; failedClients: number };
      updateRunStatus(runId, {
        phase: "complete",
        completedAt: new Date().toISOString(),
      });
      updateRunProgress(runId, {
        totalClients: data.totalClients,
        completedClients: data.successfulClients,
      });
      break;
    }

    case "error": {
      const data = event.data as { message: string; clientId?: string };
      addActivityLog(runId, {
        timestamp: event.timestamp,
        type: "error",
        clientId: data.clientId,
        message: data.message,
      });
      break;
    }

    case "tokens": {
      const data = event.data as unknown as TokenSummary;
      updateTokenUsage(runId, data);
      break;
    }

    case "result": {
      const data = event.data as { clientId: string; research: ClientResearch };
      // Add the client result immediately so UI can show it
      addClientResult(runId, data.research);
      break;
    }
  }
}

// Validate and sanitize input string
function sanitizeInput(input: unknown, maxLength: number = 500): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  // Limit length and remove potentially dangerous characters
  return trimmed.slice(0, maxLength).replace(/[<>{}]/g, "");
}

// Validate concurrency value
function validateConcurrency(value: unknown): number {
  const num = typeof value === "number" ? value : parseInt(String(value), 10);
  if (isNaN(num) || num < 1) return 5;
  if (num > 20) return 20;
  return num;
}

// Validate maxClients value
function validateMaxClients(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const num = typeof value === "number" ? value : parseInt(String(value), 10);
  if (isNaN(num) || num < 1) return undefined;
  if (num > 1000) return 1000;
  return num;
}

// Validate towns array
function validateTowns(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim().slice(0, 100))
    .slice(0, 500); // Max 500 towns
}

export async function POST(request: Request) {
  try {
    // Parse JSON body with error handling
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch (parseError) {
      console.error("[API /runs POST] Failed to parse request body:", parseError);
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    // Validate and sanitize inputs
    const state = sanitizeInput(body.state, 50);
    const market = sanitizeInput(body.market, 200);
    const salesPitch = sanitizeInput(body.salesPitch, 2000);
    const concurrency = validateConcurrency(body.concurrency);
    const maxClients = validateMaxClients(body.maxClients);
    const towns = validateTowns(body.towns);

    // Check required fields
    if (!state) {
      return NextResponse.json(
        { error: "State is required" },
        { status: 400 }
      );
    }
    if (!market) {
      return NextResponse.json(
        { error: "Market is required" },
        { status: 400 }
      );
    }
    if (!salesPitch) {
      return NextResponse.json(
        { error: "Sales pitch is required" },
        { status: 400 }
      );
    }

    // Generate run ID
    const date = new Date().toISOString().split("T")[0];
    const slug = market.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const runId = `${date}-${slug}-${Date.now()}`;

    // Create run in store
    createRun(runId, { state, market, salesPitch, concurrency });

    // Start the CLI process in the background
    const projectRoot = join(process.cwd(), "..");
    const outputDir = join(projectRoot, "output", runId);

    // Build CLI arguments
    const cliArgs = [
      "run",
      "src/index.ts",
      "--state",
      state,
      "--market",
      market,
      "--pitch",
      salesPitch,
      "--concurrency",
      String(concurrency || 5),
      "--output",
      outputDir,
    ];

    // Add maxClients if specified
    if (maxClients && maxClients > 0) {
      cliArgs.push("--max-clients", String(maxClients));
    }

    // Add specific towns if selected
    if (towns && Array.isArray(towns) && towns.length > 0) {
      cliArgs.push("--towns", towns.join(","));
    }

    const cliProcess = spawn("bun", cliArgs, {
      cwd: projectRoot,
      env: {
        ...process.env,
        // Force unbuffered output for child process
        FORCE_COLOR: "0",
        NO_COLOR: "1",
        // Try to force line buffering
        PYTHONUNBUFFERED: "1",
        NODE_OPTIONS: "--no-warnings",
      },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    // Ensure stdout is flowing (not paused)
    cliProcess.stdout?.resume();

    // Update status as the process runs
    updateRunStatus(runId, { phase: "discovery" });

    // Add initial activity log
    addActivityLog(runId, {
      timestamp: new Date().toISOString(),
      type: "info",
      message: `Starting run for ${market} in ${state}`,
    });

    cliProcess.stdout?.on("data", (data: Buffer) => {
      const chunk = data.toString();

      // Process chunk with proper line buffering to handle partial lines
      const lines = processStdoutChunk(runId, chunk);

      for (const line of lines) {
        // Try to parse structured progress event
        const event = parseProgressEvent(line);

        if (event) {
          // Debug: log that we received an event
          console.log(`[${runId}] Event: ${event.type}${event.type === "client" ? ` (${(event.data as { step?: string }).step})` : ""}`);
          handleProgressEvent(runId, event);
        } else {
          // Fallback to legacy text parsing
          console.log(`[${runId}] ${line}`);

          if (line.includes("Discovering")) {
            updateRunStatus(runId, { phase: "discovery" });
          } else if (line.includes("Researching")) {
            updateRunStatus(runId, { phase: "research" });
            const match = line.match(/(\d+)\/(\d+)/);
            if (match) {
              updateRunProgress(runId, {
                completedClients: parseInt(match[1] ?? "0", 10),
                totalClients: parseInt(match[2] ?? "0", 10),
              });
            }
          } else if (line.includes("Found") && line.includes("clients")) {
            const match = line.match(/Found (\d+)/);
            if (match) {
              updateRunProgress(runId, {
                totalClients: parseInt(match[1] ?? "0", 10),
              });
            }
          }
        }
      }
    });

    cliProcess.stderr?.on("data", (data: Buffer) => {
      const errorOutput = data.toString().trim();
      if (errorOutput.length > 0) {
        console.error(`[${runId}] stderr: ${errorOutput}`);

        // Log significant errors to the activity log
        // Skip warning prefixes that are informational
        if (
          !errorOutput.startsWith("[AI Service] Retry") &&
          !errorOutput.startsWith("[Tavily] Retry") &&
          !errorOutput.startsWith("[Discovery]") &&
          !errorOutput.startsWith("[Search]") &&
          !errorOutput.startsWith("[URL Curator]")
        ) {
          addActivityLog(runId, {
            timestamp: new Date().toISOString(),
            type: "warning",
            message: errorOutput.slice(0, 200), // Truncate long messages
          });
        }
      }
    });

    cliProcess.on("close", async (code) => {
      // Process any remaining buffered data before cleanup
      const remainingBuffer = lineBuffers.get(runId);
      if (remainingBuffer && remainingBuffer.trim()) {
        const event = parseProgressEvent(remainingBuffer.trim());
        if (event) {
          console.log(`[${runId}] Final buffered event: ${event.type}`);
          handleProgressEvent(runId, event);
        }
      }

      // Clean up line buffer
      cleanupLineBuffer(runId);

      if (code === 0) {
        updateRunStatus(runId, {
          phase: "complete",
          completedAt: new Date().toISOString(),
        });

        // Load results from file
        try {
          const resultsPath = join(outputDir, "final-report.json");
          const resultsData = await readFile(resultsPath, "utf-8");
          const results = JSON.parse(resultsData);
          setRunResults(runId, results.clients || []);
          console.log(`[${runId}] Successfully loaded ${results.clients?.length || 0} client results`);
        } catch (loadError) {
          const errorMsg = loadError instanceof Error ? loadError.message : String(loadError);
          console.error(`[${runId}] Failed to load results: ${errorMsg}`);
        }
      } else {
        updateRunStatus(runId, {
          phase: "error",
          error: `Process exited with code ${code}`,
        });
      }
    });

    // Don't wait for the process to complete
    cliProcess.unref();

    return NextResponse.json({ runId });
  } catch (error) {
    console.error("Error starting run:", error);
    return NextResponse.json(
      { error: "Failed to start run" },
      { status: 500 }
    );
  }
}
