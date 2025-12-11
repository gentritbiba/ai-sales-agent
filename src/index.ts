#!/usr/bin/env bun
import { Command } from "commander";
import chalk from "chalk";
import { isValidState, getAllStates } from "./data/towns.ts";
import { runSalesAgent } from "./orchestrator/runner.ts";
import type { SalesAgentInput } from "./types/index.ts";

const program = new Command();

program
  .name("ai-sales-agent")
  .description("Automated sales research and outreach agent")
  .version("0.1.0");

program
  .requiredOption("-s, --state <state>", "US state to search (e.g., Texas, CA)")
  .requiredOption(
    "-m, --market <market>",
    "Industry/business type (e.g., car dealerships)"
  )
  .requiredOption(
    "-p, --pitch <pitch>",
    "Sales pitch context - what you are selling"
  )
  .option(
    "-c, --concurrency <number>",
    "Number of clients to process in parallel",
    "5"
  )
  .option("-o, --output <path>", "Output directory path")
  .option("--fresh", "Start fresh, ignoring any existing checkpoints")
  .option("--max-towns <number>", "Limit number of towns to search (for testing)")
  .option("--max-clients <number>", "Limit total clients to research (for testing)")
  .option("--towns <towns>", "Comma-separated list of specific towns to search")
  .action(async (options) => {
    try {
      // Validate state
      if (!isValidState(options.state)) {
        console.error(
          chalk.red(`\nError: "${options.state}" is not a valid US state.`)
        );
        console.log(chalk.gray("\nValid states:"));
        const states = getAllStates();
        console.log(chalk.gray(states.join(", ")));
        process.exit(1);
      }

      // Validate concurrency
      const concurrency = parseInt(options.concurrency, 10);
      if (isNaN(concurrency) || concurrency < 1 || concurrency > 20) {
        console.error(
          chalk.red("\nError: Concurrency must be a number between 1 and 20.")
        );
        process.exit(1);
      }

      // Validate pitch
      if (!options.pitch || options.pitch.trim().length === 0) {
        console.error(chalk.red("\nError: Sales pitch cannot be empty."));
        process.exit(1);
      }

      // Parse towns if provided
      const towns = options.towns
        ? options.towns.split(",").map((t: string) => t.trim()).filter(Boolean)
        : undefined;

      const input: SalesAgentInput = {
        state: options.state,
        market: options.market,
        salesPitch: options.pitch,
        concurrency,
        outputDir: options.output,
        fresh: options.fresh ?? false,
        maxTowns: options.maxTowns ? parseInt(options.maxTowns, 10) : undefined,
        maxClients: options.maxClients ? parseInt(options.maxClients, 10) : undefined,
        towns,
      };

      console.log(chalk.blue("\n=== AI Sales Agent ===\n"));
      console.log(chalk.white(`State: ${input.state}`));
      console.log(chalk.white(`Market: ${input.market}`));
      console.log(chalk.white(`Pitch: ${input.salesPitch.substring(0, 50)}...`));
      console.log(chalk.white(`Concurrency: ${input.concurrency}`));
      if (input.towns && input.towns.length > 0) {
        console.log(chalk.cyan(`Towns: ${input.towns.length} selected (${input.towns.slice(0, 3).join(", ")}${input.towns.length > 3 ? "..." : ""})`));
      }
      if (input.maxTowns) console.log(chalk.yellow(`Max Towns: ${input.maxTowns} (limited)`));
      if (input.maxClients) console.log(chalk.yellow(`Max Clients: ${input.maxClients} (limited)`));
      console.log("");

      await runSalesAgent(input);
    } catch (error) {
      console.error(
        chalk.red("\nError:"),
        error instanceof Error ? error.message : String(error)
      );
      process.exit(1);
    }
  });

program.parse();
