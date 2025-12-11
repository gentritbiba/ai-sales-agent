# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-12-11

### Added

- **Discovery Phase**: Automated client discovery across all towns in a US state using Google Search with Gemini grounding
- **Research Pipeline**: Multi-agent research system with parallel processing
  - Main Search Agent for finding relevant URLs
  - URL Curator Agent for filtering and categorizing sources
  - Combined Analysis Agent for extracting contacts, company info, and context
  - Email Writer Agent for personalized outreach generation
- **Tavily Integration**: Web content extraction for deep research
- **Checkpointing System**: Resume interrupted runs without losing progress
- **Token Tracking**: Real-time cost monitoring across all AI operations
- **Output Formats**: JSON and Markdown reports for each client
- **CLI Interface**: Full command-line interface with configurable options
  - State and market targeting
  - Custom sales pitch input
  - Adjustable concurrency (1-20 parallel clients)
  - Custom output directories
- **Web UI**: Next.js interface for easier interaction
  - Configuration form
  - Real-time progress monitoring
  - Results browser
  - Past runs access
- **Error Handling**: Comprehensive error recovery with retry logic and exponential backoff

### Technical

- Built with Bun runtime
- TypeScript with strict mode
- Zod schema validation for AI responses
- Modular agent architecture
