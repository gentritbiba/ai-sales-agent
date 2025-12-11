import type { RunStatus, ClientResearch, ClientProgress, ActivityLogEntry, TokenSummary } from "@/types";
import { writeFile, readFile, mkdir, readdir } from "fs/promises";
import { join } from "path";

interface RunData {
  status: RunStatus;
  results: ClientResearch[];
}

// File-based persistence for run state (survives module reloads in dev)
const STATE_DIR = join(process.cwd(), "..", ".run-states");

// Use globalThis to survive hot-reloads in Next.js dev mode
const globalForRuns = globalThis as unknown as {
  runs: Map<string, RunData> | undefined;
};

// In-memory store for runs (survives hot-reloads via globalThis)
const runs = globalForRuns.runs ?? new Map<string, RunData>();
globalForRuns.runs = runs;

async function ensureStateDir(): Promise<void> {
  try {
    await mkdir(STATE_DIR, { recursive: true });
  } catch {
    // Directory may already exist
  }
}

async function persistRunState(id: string, status: RunStatus): Promise<void> {
  try {
    await ensureStateDir();
    const statePath = join(STATE_DIR, `${id}.json`);
    await writeFile(statePath, JSON.stringify(status, null, 2));
  } catch (error) {
    console.error(`[run-store] Failed to persist state for ${id}:`, error);
  }
}

async function loadRunState(id: string): Promise<RunStatus | null> {
  try {
    const statePath = join(STATE_DIR, `${id}.json`);
    const data = await readFile(statePath, "utf-8");
    return JSON.parse(data) as RunStatus;
  } catch {
    return null;
  }
}

// Synchronously get or lazily init a run entry (for update functions)
// If not in memory, creates a placeholder that will be populated
function getOrInitRun(id: string): RunData {
  let run = runs.get(id);
  if (!run) {
    // Create a minimal placeholder - will be populated by events or file load
    run = {
      status: {
        id,
        config: { state: "", market: "", salesPitch: "", concurrency: 5 },
        phase: "idle",
        progress: { totalClients: 0, completedClients: 0 },
        clientProgress: {},
        activityLog: [],
      },
      results: [],
    };
    runs.set(id, run);

    // Async load from file to populate (fire and forget)
    loadRunState(id).then((status) => {
      if (status && run) {
        run.status = { ...run.status, ...status };
      }
    }).catch(() => {});
  }
  return run;
}

// Try to restore run from file if not in memory
export async function getRunAsync(id: string): Promise<RunData | undefined> {
  // Check memory first
  const memoryRun = runs.get(id);
  if (memoryRun) return memoryRun;

  // Try to load from state file
  const status = await loadRunState(id);
  if (status) {
    const runData: RunData = { status, results: [] };
    runs.set(id, runData);
    return runData;
  }

  return undefined;
}

export function createRun(id: string, config: RunStatus["config"]): RunStatus {
  const status: RunStatus = {
    id,
    config,
    phase: "idle",
    progress: {
      totalClients: 0,
      completedClients: 0,
    },
    clientProgress: {},
    activityLog: [],
    startedAt: new Date().toISOString(),
  };

  runs.set(id, { status, results: [] });

  // Persist to file immediately (fire and forget)
  persistRunState(id, status).catch(() => {});

  return status;
}

export function getRun(id: string): RunData | undefined {
  return runs.get(id);
}

export function getAllRuns(): RunStatus[] {
  return Array.from(runs.values())
    .map((r) => r.status)
    .sort((a, b) => {
      const aTime = a.startedAt ? new Date(a.startedAt).getTime() : 0;
      const bTime = b.startedAt ? new Date(b.startedAt).getTime() : 0;
      return bTime - aTime;
    });
}

export function updateRunStatus(
  id: string,
  updates: Partial<RunStatus>
): RunStatus | undefined {
  const run = getOrInitRun(id);

  run.status = { ...run.status, ...updates };

  // Persist significant updates (phase changes, completion)
  if (updates.phase || updates.completedAt || updates.error) {
    persistRunState(id, run.status).catch(() => {});
  }

  return run.status;
}

// Track last persist time for debouncing
const lastPersistTime = new Map<string, number>();
const PERSIST_DEBOUNCE_MS = 2000; // Persist at most every 2 seconds for progress updates

export function updateRunProgress(
  id: string,
  progress: Partial<RunStatus["progress"]>
): void {
  const run = getOrInitRun(id);

  run.status.progress = { ...run.status.progress, ...progress };

  // Debounced persist for frequent progress updates
  const now = Date.now();
  const lastPersist = lastPersistTime.get(id) || 0;
  if (now - lastPersist > PERSIST_DEBOUNCE_MS) {
    lastPersistTime.set(id, now);
    persistRunState(id, run.status).catch(() => {});
  }
}

export function addClientResult(id: string, result: ClientResearch): void {
  const run = getOrInitRun(id);

  // Check if result already exists (avoid duplicates)
  const existingIndex = run.results.findIndex(r => r.client.id === result.client.id);
  if (existingIndex >= 0) {
    // Update existing result
    run.results[existingIndex] = result;
  } else {
    // Add new result
    run.results.push(result);
  }

  run.status.progress.completedClients = run.results.length;
}

export function setRunResults(id: string, results: ClientResearch[]): void {
  const run = getOrInitRun(id);
  run.results = results;
}

export function updateClientProgress(id: string, clientId: string, progress: ClientProgress): void {
  const run = getOrInitRun(id);
  run.status.clientProgress[clientId] = progress;
}

export function addActivityLog(id: string, entry: ActivityLogEntry): void {
  const run = getOrInitRun(id);

  // Keep only the last 100 entries to prevent memory issues
  run.status.activityLog.push(entry);
  if (run.status.activityLog.length > 100) {
    run.status.activityLog = run.status.activityLog.slice(-100);
  }
}

export function updateDiscoveryProgress(
  id: string,
  data: { currentTown: string; townsSearched: number; totalTowns: number; clientsFound: number }
): void {
  const run = getOrInitRun(id);

  run.status.progress.currentTown = data.currentTown;
  run.status.progress.townsSearched = data.townsSearched;
  run.status.progress.totalTowns = data.totalTowns;
  run.status.progress.totalClients = data.clientsFound;
}

export function updateTokenUsage(id: string, tokenUsage: TokenSummary): void {
  const run = getOrInitRun(id);
  run.status.tokenUsage = tokenUsage;
}
