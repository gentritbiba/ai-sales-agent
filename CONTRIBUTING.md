# Contributing to AI Sales Agent

Thank you for your interest in contributing! This document provides guidelines for contributing to the project.

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) v1.0 or later
- A Google AI API key ([get one here](https://aistudio.google.com/))
- A Tavily API key ([get one here](https://tavily.com/))

### Development Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/gentritbiba/ai-sales-agent.git
   cd ai-sales-agent
   ```

2. Install dependencies:
   ```bash
   bun install
   ```

3. Copy the environment template and add your API keys:
   ```bash
   cp .env.example .env
   # Edit .env with your API keys
   ```

4. Run the CLI:
   ```bash
   bun start --help
   ```

5. Run the Web UI (optional):
   ```bash
   cd app && bun install && cd ..
   bun run dev
   ```

## Development Guidelines

### Code Style

- Use TypeScript with strict mode
- Follow existing naming conventions (camelCase for variables/functions, PascalCase for types/interfaces)
- Keep functions focused and single-purpose
- Add JSDoc comments for exported functions

### Project Structure

```
src/
├── agents/        # Individual AI agent implementations
├── orchestrator/  # Pipeline orchestration
├── services/      # External service integrations
├── output/        # Report generation and checkpoints
├── types/         # TypeScript type definitions
├── config.ts      # Configuration management
├── utils.ts       # Utility functions
└── index.ts       # CLI entry point

app/               # Next.js web UI
```

### Making Changes

1. Create a new branch for your feature or fix:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. Make your changes following the code style guidelines

3. Test your changes:
   ```bash
   bun run typecheck
   ```

4. Commit with a clear message:
   ```bash
   git commit -m "Add feature: description of what you added"
   ```

## Submitting Changes

### Pull Requests

1. Push your branch to your fork
2. Open a Pull Request against the `main` branch
3. Provide a clear description of:
   - What the change does
   - Why the change is needed
   - Any breaking changes

### Pull Request Checklist

- [ ] Code follows the existing style
- [ ] TypeScript compiles without errors (`bun run typecheck`)
- [ ] Changes are documented if needed
- [ ] Commit messages are clear and descriptive

## Reporting Issues

When reporting issues, please include:

- A clear description of the problem
- Steps to reproduce
- Expected vs actual behavior
- Environment details (OS, Bun version)
- Relevant error messages or logs

## Questions?

Feel free to open an issue for questions or discussions about the project.

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
