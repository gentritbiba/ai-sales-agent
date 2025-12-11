import pLimit from "p-limit";
import ora, { type Ora } from "ora";
import chalk from "chalk";
import { join } from "path";
import { config, validateConfig } from "../config.ts";
import { generateRunId, ensureDir } from "../utils.ts";
import { getTownsByState } from "../data/towns.ts";
import { discoverAllClients } from "../agents/discovery.ts";
import { researchClient } from "./research-pipeline.ts";
import { tokenTracker } from "../services/token-tracker.ts";
import {
  saveRunState,
  loadRunState,
  saveClients,
  loadClients,
  saveClientResearch,
  getCompletedClientIds,
  clearCheckpoints,
  loadAllClientResearch,
} from "../output/checkpoints.ts";
import { writeReports } from "../output/reports.ts";
import type { SalesAgentInput, RunState, DiscoveredClient, ProgressEvent } from "../types/index.ts";

// Check if we're running in a TTY (interactive terminal) vs piped output
const isTTY = process.stdout.isTTY ?? false;

// Create a spinner that's silent when not in TTY mode
function createSpinner(text: string): Ora {
  return ora({
    text,
    // Disable spinner animation when output is piped (not a TTY)
    isEnabled: isTTY,
    // Use simpler stream when not TTY to avoid ANSI codes
    stream: isTTY ? process.stdout : process.stderr,
  });
}

// Emit structured progress event as JSON (for UI consumption)
// Using process.stdout.write with explicit newline to avoid buffering issues
function emitProgress(event: Omit<ProgressEvent, "timestamp">): void {
  const fullEvent: ProgressEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  // Output as JSON line prefixed with [PROGRESS] for easy parsing
  // Use process.stdout.write for immediate flushing (no buffering)
  process.stdout.write(`[PROGRESS]${JSON.stringify(fullEvent)}\n`);
}

export async function runSalesAgent(input: SalesAgentInput): Promise<void> {
  // Reset token tracker for fresh run
  tokenTracker.reset();

  // Emit initial start event
  emitProgress({
    type: "log",
    data: { level: "info", message: "Initializing AI Sales Agent..." },
  });

  // Step 1: Validate config
  const spinner = createSpinner("Validating configuration...").start();
  try {
    validateConfig();
    spinner.succeed("Configuration validated");
    emitProgress({
      type: "log",
      data: { level: "success", message: "Configuration validated successfully" },
    });
  } catch (error) {
    spinner.fail("Configuration error");
    emitProgress({
      type: "error",
      data: { message: `Configuration error: ${error instanceof Error ? error.message : String(error)}` },
    });
    throw error;
  }

  // Step 2: Setup output directory
  const runId = generateRunId(input.market);
  const outputDir = input.outputDir ?? join(process.cwd(), "output", runId);
  await ensureDir(outputDir);
  console.log(chalk.gray(`Output directory: ${outputDir}`));

  emitProgress({
    type: "log",
    data: { level: "info", message: `Output directory: ${outputDir}` },
  });

  // Step 3: Check for existing run (resume logic)
  let runState: RunState | null = null;
  let clients: DiscoveredClient[] = [];
  let completedClientIds: string[] = [];

  if (!input.fresh) {
    runState = await loadRunState(outputDir);
    if (runState) {
      console.log(
        chalk.yellow(`Resuming previous run from phase: ${runState.phase}`)
      );
      clients = runState.clients;
      completedClientIds = await getCompletedClientIds(outputDir);
      console.log(
        chalk.gray(
          `Found ${completedClientIds.length}/${clients.length} completed clients`
        )
      );
    }
  } else {
    await clearCheckpoints(outputDir);
  }

  // Step 4: Phase 1 - Discovery
  if (!runState || runState.phase === "discovery") {
    spinner.start("Loading towns...");

    // Use specific towns if provided, otherwise get all towns for the state
    let towns: string[];
    if (input.towns && input.towns.length > 0) {
      towns = input.towns;
      spinner.succeed(`Using ${towns.length} selected towns for ${input.state}`);
    } else {
      towns = getTownsByState(input.state);

      // Apply maxTowns limit if specified
      if (input.maxTowns && input.maxTowns > 0) {
        towns = towns.slice(0, input.maxTowns);
        spinner.succeed(`Loaded ${towns.length} towns for ${input.state} (limited to ${input.maxTowns})`);
      } else {
        spinner.succeed(`Loaded ${towns.length} towns for ${input.state}`);
      }
    }

    emitProgress({
      type: "phase",
      data: { phase: "discovery", message: `Starting discovery across ${towns.length} towns` },
    });

    emitProgress({
      type: "log",
      data: { level: "info", message: `Searching for ${input.market} in ${input.state}` },
    });

    spinner.start("Discovering potential clients...");
    let discoveryCount = 0;

    clients = await discoverAllClients(
      towns,
      input.state,
      input.market,
      ({ town, found, total }) => {
        discoveryCount++;
        spinner.text = `Discovering clients: ${town} (${found} found, ${total} total) [${discoveryCount}/${towns.length} towns]`;

        // Emit detailed discovery progress
        emitProgress({
          type: "discovery",
          data: {
            currentTown: town,
            townsSearched: discoveryCount,
            totalTowns: towns.length,
            clientsFound: total,
          },
        });
      },
      input.maxClients
    );

    // Apply maxClients limit if specified (in case discovery returned more)
    if (input.maxClients && input.maxClients > 0 && clients.length > input.maxClients) {
      clients = clients.slice(0, input.maxClients);
      spinner.succeed(`Found ${clients.length} potential clients (limited to ${input.maxClients})`);
    } else {
      spinner.succeed(`Found ${clients.length} potential clients`);
    }

    emitProgress({
      type: "log",
      data: { level: "success", message: `Discovery complete: found ${clients.length} potential clients` },
    });

    // Save checkpoint
    await saveClients(outputDir, clients);
    runState = {
      id: runId,
      input,
      startedAt: new Date().toISOString(),
      phase: "research",
      clients,
      completedClientIds: [],
      errors: [],
    };
    await saveRunState(outputDir, runState);
  }

  // Step 5: Phase 2 - Research
  if (runState?.phase === "research" || runState?.phase === "discovery") {
    const concurrency = input.concurrency ?? config.defaultConcurrency;
    const limit = pLimit(concurrency);

    const clientsToProcess = clients.filter(
      (c) => !completedClientIds.includes(c.id)
    );

    emitProgress({
      type: "phase",
      data: { phase: "research", message: `Starting research on ${clientsToProcess.length} clients` },
    });

    // Emit initial queued state for all clients
    for (const client of clientsToProcess) {
      emitProgress({
        type: "client",
        data: {
          clientId: client.id,
          clientName: client.name,
          town: client.town,
          step: "searching",
          message: "Queued for research",
        },
      });
    }

    console.log(
      chalk.blue(
        `\nResearching ${clientsToProcess.length} clients (${concurrency} in parallel)...\n`
      )
    );

    let completed = completedClientIds.length;
    const total = clients.length;

    const researchPromises = clientsToProcess.map((client) =>
      limit(async () => {
        const clientSpinner = ora({
          text: `${client.name} - Starting...`,
          prefixText: isTTY ? chalk.gray(`[${completed + 1}/${total}]`) : "",
          isEnabled: isTTY,
          stream: isTTY ? process.stdout : process.stderr,
        }).start();

        emitProgress({
          type: "log",
          data: {
            level: "info",
            message: `Starting research`,
            clientId: client.id,
            clientName: client.name,
          },
        });

        try {
          const research = await researchClient(client, input.salesPitch, (update) => {
            clientSpinner.text = `${client.name} - ${update.message}`;

            // Emit detailed client progress
            emitProgress({
              type: "client",
              data: {
                clientId: update.clientId,
                clientName: update.clientName,
                town: update.town,
                step: update.step,
                message: update.message || "",
                urlsFound: update.urlsFound,
                urlsCurated: update.urlsCurated,
                urlsExtracted: update.urlsExtracted,
              },
            });
          });

          // Save checkpoint
          await saveClientResearch(outputDir, research);
          completed++;
          completedClientIds.push(client.id);

          // Update run state
          if (runState) {
            runState.completedClientIds = completedClientIds;
            await saveRunState(outputDir, runState);
          }

          clientSpinner.succeed(`${client.name} - Complete`);

          emitProgress({
            type: "log",
            data: {
              level: "success",
              message: `Research complete - ${research.people.contacts.length} contacts found`,
              clientId: client.id,
              clientName: client.name,
            },
          });

          // Emit the full research result so UI can show it immediately
          emitProgress({
            type: "result",
            data: {
              clientId: client.id,
              research,
            },
          });

          // Emit token usage update after each client
          emitProgress({
            type: "tokens",
            data: tokenTracker.getSummary(),
          });

          return research;
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          clientSpinner.fail(`${client.name} - Failed: ${errorMessage}`);

          emitProgress({
            type: "error",
            data: {
              message: errorMessage,
              clientId: client.id,
            },
          });

          emitProgress({
            type: "client",
            data: {
              clientId: client.id,
              clientName: client.name,
              town: client.town,
              step: "complete",
              message: `Failed: ${errorMessage}`,
            },
          });

          if (runState) {
            runState.errors.push({
              clientId: client.id,
              error: errorMessage,
              timestamp: new Date().toISOString(),
            });
            await saveRunState(outputDir, runState);
          }

          return null;
        }
      })
    );

    await Promise.all(researchPromises);

    // Update phase
    if (runState) {
      runState.phase = "compilation";
      await saveRunState(outputDir, runState);
    }
  }

  // Step 6: Phase 3 - Compilation
  emitProgress({
    type: "phase",
    data: { phase: "compilation", message: "Compiling final reports" },
  });

  spinner.start("Generating reports...");

  const allResearch = await loadAllClientResearch(outputDir);
  await writeReports(outputDir, allResearch, input);

  // Update final state
  if (runState) {
    runState.phase = "complete";
    await saveRunState(outputDir, runState);
  }

  spinner.succeed("Reports generated");

  // Emit final token usage
  const tokenSummary = tokenTracker.getSummary();
  emitProgress({
    type: "tokens",
    data: tokenSummary,
  });

  // Emit completion event
  emitProgress({
    type: "complete",
    data: {
      totalClients: clients.length,
      successfulClients: allResearch.length,
      failedClients: clients.length - allResearch.length,
    },
  });

  emitProgress({
    type: "log",
    data: {
      level: "success",
      message: `Run complete! ${allResearch.length}/${clients.length} clients researched successfully`,
    },
  });

  // Summary
  console.log(chalk.green("\n=== Run Complete ==="));
  console.log(chalk.white(`Total clients: ${clients.length}`));
  console.log(chalk.white(`Successfully researched: ${allResearch.length}`));
  console.log(
    chalk.white(
      `Emails with warnings: ${allResearch.filter((r) => r.email.warnings.length > 0).length}`
    )
  );

  // Token usage summary
  console.log(chalk.cyan("\n=== Token Usage ==="));
  console.log(chalk.white(`Total tokens: ${tokenSummary.total.totalTokens.toLocaleString()}`));
  console.log(chalk.white(`  Input: ${tokenSummary.total.inputTokens.toLocaleString()}`));
  console.log(chalk.white(`  Output: ${tokenSummary.total.outputTokens.toLocaleString()}`));
  console.log(chalk.green(`Total cost: $${tokenSummary.total.cost.toFixed(4)}`));

  console.log(chalk.gray("\nBy model:"));
  for (const [model, usage] of Object.entries(tokenSummary.byModel)) {
    console.log(chalk.gray(`  ${model}: ${usage.totalTokens.toLocaleString()} tokens ($${usage.cost.toFixed(4)})`));
  }

  console.log(chalk.gray(`\nOutput: ${outputDir}`));
  console.log(chalk.gray(`  - final-report.json`));
  console.log(chalk.gray(`  - final-report.md`));
  console.log(chalk.gray(`  - research/{client-id}/research.json`));
}
