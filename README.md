# AI Sales Agent

Automated sales research and outreach agent that discovers potential clients in a specific market within a US state, researches them deeply using AI, and generates personalized outreach emails.

## Features

- **Automated Discovery**: Finds businesses in your target market across all towns in a state using Google Search
- **Deep Research**: Parallel AI agents analyze each client's LinkedIn, website, news, and reviews
- **Personalized Emails**: Generates customized outreach emails with minimal placeholders
- **Checkpointing**: Resume interrupted runs without losing progress
- **Comprehensive Reports**: JSON + Markdown output with all findings and source URLs

## Installation

```bash
bun install
```

## Configuration

Copy `.env.example` to `.env` and add your API keys:

```bash
cp .env.example .env
```

Required environment variables:

| Variable | Description | Get it at |
|----------|-------------|-----------|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google Gemini API key | https://aistudio.google.com/apikey |
| `TAVILY_API_KEY` | Tavily API key for web extraction | https://tavily.com/ |

## Usage

```bash
bun run start --state "Texas" --market "car dealerships" --pitch "We offer AI-powered CRM solutions that help dealerships increase customer retention by 40%"
```

### Options

| Flag | Description | Default |
|------|-------------|---------|
| `-s, --state` | US state to search | required |
| `-m, --market` | Industry/business type | required |
| `-p, --pitch` | Sales pitch context | required |
| `-c, --concurrency` | Parallel clients | 5 |
| `-o, --output` | Output directory | ./output/{run-id} |
| `--fresh` | Ignore checkpoints | false |

### Examples

```bash
# Research HVAC contractors in California
bun run start -s "California" -m "HVAC contractors" -p "Our scheduling software reduces missed appointments by 60%"

# With custom concurrency and output
bun run start -s "Florida" -m "dental practices" -p "We help dental offices automate patient reminders" -c 3 -o ./my-output

# Resume an interrupted run
bun run start -s "Texas" -m "car dealerships" -p "..." -o ./output/2024-12-06-car-dealerships
```

## Output

Results are saved to `./output/{run-id}/`:

```
output/2024-12-06-car-dealerships/
├── clients.json          # Discovered clients
├── final-report.json     # Complete structured data
├── final-report.md       # Human-readable report
└── research/
    └── {client-id}/
        ├── research.json  # Client research data
        └── research.md    # Client research report
```

### Report Format

Each client in the report includes:
- **Contacts**: Decision makers with names, titles, LinkedIn, emails
- **Company Overview**: Description, services, size, reviews
- **Context**: Recent news, industry trends, pain points
- **Sources**: All URLs used in research
- **Email Draft**: Personalized outreach email with warnings for fallbacks

## Architecture

```
Phase 1: Discovery
├── Load towns for state
├── Search for businesses in each town (Gemini + Google Search)
└── Save clients.json

Phase 2: Research (5 clients in parallel)
├── Main Search Agent → finds URLs
├── URL Curator Agent → filters and categorizes
├── Tavily Extract → fetches page content
├── 3 Analysis Agents (parallel):
│   ├── People Agent → contacts
│   ├── Company Agent → company info
│   └── Context Agent → news, pain points
└── Email Writer Agent → personalized email

Phase 3: Compilation
└── Generate final reports
```

## Web UI

The project includes a Next.js web interface for easier interaction.

### Running the UI

```bash
# Install UI dependencies
cd app && bun install && cd ..

# Start development server
bun run dev
```

Then open http://localhost:3000 in your browser.

### UI Features

- **Configuration Form**: Easy setup for state, market, and sales pitch
- **Real-time Progress**: Watch as clients are discovered and researched
- **Results Viewer**: Browse all researched clients and their generated emails
- **Past Runs**: Access previous research runs

## Future Enhancements

- LinkedIn API integration for verified contact data
- CRM export (HubSpot, Salesforce)
- Email verification and auto-sending
- Bulk email sending via SendGrid/Resend

## License

MIT
