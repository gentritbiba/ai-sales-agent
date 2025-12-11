"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { RunStatus, ClientResearch, ClientProgress, ActivityLogEntry, TokenSummary, TokenUsageBreakdown } from "@/types";

// Step display helpers
const STEP_LABELS: Record<string, string> = {
  queued: "Queued",
  searching: "Searching",
  curating: "Curating",
  extracting: "Extracting",
  "analyzing-people": "Analyzing",
  "analyzing-company": "Analyzing",
  "analyzing-context": "Analyzing",
  analyzing: "Analyzing",
  "writing-email": "Writing",
  complete: "Complete",
  error: "Error",
};

const STEP_ORDER = [
  "searching",
  "curating",
  "extracting",
  "analyzing",
  "writing-email",
  "complete",
];

function getStepProgress(step: string): number {
  const idx = STEP_ORDER.indexOf(step);
  if (idx === -1) return 0;
  return ((idx + 1) / STEP_ORDER.length) * 100;
}

function ClientProgressCard({ progress }: { progress: ClientProgress }) {
  const stepPercent = getStepProgress(progress.step);
  const isComplete = progress.step === "complete";
  const isError = progress.step === "error";

  return (
    <div className={`group relative rounded-xl border p-4 transition-all duration-200 ${
      isComplete
        ? "border-[#10b981]/30 bg-[#10b981]/5"
        : isError
        ? "border-destructive/30 bg-destructive/5"
        : "border-border/50 bg-card/50 hover:border-primary/30"
    }`}>
      {/* Status indicator */}
      <div className={`absolute top-4 right-4 status-dot ${
        isComplete ? "status-dot-success" : isError ? "status-dot-error" : "status-dot-active animate-pulse"
      }`} />

      <div className="pr-6">
        <div className="font-medium text-sm mb-0.5 truncate">{progress.clientName}</div>
        <div className="text-xs text-muted-foreground mb-3">{progress.town}</div>

        {/* Step badge */}
        <Badge
          variant={isComplete ? "success" : isError ? "destructive" : "default"}
          className="mb-3"
        >
          {STEP_LABELS[progress.step] || progress.step}
        </Badge>

        {/* Progress bar */}
        {!isComplete && !isError && (
          <Progress value={stepPercent} className="h-1 mb-2" />
        )}

        {/* Message */}
        {progress.message && (
          <p className="text-xs text-muted-foreground truncate">{progress.message}</p>
        )}

        {/* URL stats */}
        {(progress.urlsFound || progress.urlsCurated || progress.urlsExtracted) && (
          <div className="flex gap-3 mt-2 text-xs text-muted-foreground font-mono">
            {progress.urlsFound !== undefined && (
              <span>{progress.urlsFound} found</span>
            )}
            {progress.urlsCurated !== undefined && (
              <span>{progress.urlsCurated} curated</span>
            )}
            {progress.urlsExtracted !== undefined && (
              <span>{progress.urlsExtracted} extracted</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityLogItem({ entry }: { entry: ActivityLogEntry }) {
  const typeConfig = {
    info: { color: "text-primary", icon: "ℹ" },
    success: { color: "text-[#10b981]", icon: "✓" },
    warning: { color: "text-[#f59e0b]", icon: "!" },
    error: { color: "text-destructive", icon: "✕" },
    progress: { color: "text-muted-foreground", icon: "→" },
  };

  const config = typeConfig[entry.type] || typeConfig.info;
  const time = new Date(entry.timestamp).toLocaleTimeString();

  return (
    <div className="flex items-start gap-3 py-2 text-sm border-b border-border/20 last:border-0">
      <span className="font-mono text-xs text-muted-foreground w-16 shrink-0 pt-0.5">{time}</span>
      <span className={`w-4 text-center ${config.color}`}>{config.icon}</span>
      <span className={config.color}>
        {entry.clientName && (
          <span className="font-medium">[{entry.clientName}] </span>
        )}
        {entry.message}
      </span>
    </div>
  );
}

// Format cost with proper precision
function formatCost(cost: number): string {
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}

// Format token count with commas
function formatTokens(count: number): string {
  return count.toLocaleString();
}

// Operation display names
const OPERATION_LABELS: Record<string, string> = {
  discovery: "Discovery",
  search: "Search",
  "url-curator": "URL Curation",
  analyzer: "Analysis",
  "email-writer": "Email Writing",
};

// Model display names
const MODEL_LABELS: Record<string, string> = {
  "gemini-2.5-flash": "Gemini 2.5 Flash",
  "gemini-2.5-flash-lite": "Gemini 2.5 Flash Lite",
  "gemini-3-pro-preview": "Gemini 3 Pro",
};

function TokenUsageRow({ label, usage }: { label: string; usage: TokenUsageBreakdown }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-border/20 last:border-0">
      <span className="font-medium text-sm">{label}</span>
      <div className="flex items-center gap-6 text-sm">
        <span className="text-muted-foreground font-mono w-24 text-right">{formatTokens(usage.totalTokens)}</span>
        <span className="text-[#10b981] font-mono w-20 text-right">{formatCost(usage.cost)}</span>
      </div>
    </div>
  );
}

export default function RunDetailPage() {
  const params = useParams();
  const runId = params.runId as string;

  const [status, setStatus] = useState<RunStatus | null>(null);
  const [results, setResults] = useState<ClientResearch[]>([]);
  const [selectedClient, setSelectedClient] = useState<ClientResearch | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("progress");
  const logScrollRef = useRef<HTMLDivElement>(null);
  const retryCountRef = useRef(0);
  // Use ref to track phase without causing effect re-runs
  const phaseRef = useRef<string | undefined>(undefined);

  // Keep phaseRef in sync with status
  useEffect(() => {
    phaseRef.current = status?.phase;
  }, [status?.phase]);

  useEffect(() => {
    let isMounted = true;
    let intervalId: NodeJS.Timeout | null = null;

    const fetchStatus = async () => {
      try {
        const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`, {
          headers: { Accept: "application/json" },
          // Prevent caching to ensure fresh data
          cache: "no-store",
        });

        if (!isMounted) return;

        if (!res.ok) {
          if (res.status === 404) {
            setError("Run not found. It may have been deleted or the ID is invalid.");
            setIsLoading(false);
            if (intervalId) clearInterval(intervalId);
            return;
          }
          throw new Error(`Server error: ${res.status}`);
        }

        const contentType = res.headers.get("content-type");
        if (!contentType || !contentType.includes("application/json")) {
          throw new Error("Invalid response format");
        }

        const data = await res.json();

        if (!data.status) {
          throw new Error("Invalid response: missing status");
        }

        setStatus(data.status);
        if (data.results && Array.isArray(data.results)) {
          setResults(data.results);
        }
        setError(null);
        retryCountRef.current = 0;
      } catch (err) {
        if (!isMounted) return;

        console.error("Failed to fetch run status:", err);
        retryCountRef.current++;

        if (retryCountRef.current >= 3) {
          setError(
            err instanceof Error
              ? `Connection error: ${err.message}`
              : "Failed to load run status"
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchStatus();

    // Use phaseRef to avoid stale closure issues
    intervalId = setInterval(() => {
      const currentPhase = phaseRef.current;
      if (currentPhase !== "complete" && currentPhase !== "error") {
        fetchStatus();
      }
    }, 1000);

    return () => {
      isMounted = false;
      if (intervalId) clearInterval(intervalId);
    };
  }, [runId]); // Only depend on runId - use ref for phase

  useEffect(() => {
    if (logScrollRef.current) {
      logScrollRef.current.scrollTop = logScrollRef.current.scrollHeight;
    }
  }, [status?.activityLog]);

  const getStatusBadge = (phase: RunStatus["phase"]) => {
    switch (phase) {
      case "complete":
        return <Badge variant="success" className="badge-glow-green">Complete</Badge>;
      case "error":
        return <Badge variant="destructive" className="badge-glow-red">Error</Badge>;
      case "discovery":
        return <Badge variant="default" className="badge-glow-cyan">Discovering</Badge>;
      case "research":
        return <Badge variant="purple" className="badge-glow-purple">Researching</Badge>;
      case "compilation":
        return <Badge variant="warning" className="badge-glow-amber">Compiling</Badge>;
      default:
        return <Badge variant="secondary">Idle</Badge>;
    }
  };

  // Error state
  if (error && !status) {
    return (
      <div className="animate-in mx-auto max-w-2xl py-16">
        <Card className="border-destructive/30">
          <CardContent className="py-12 text-center">
            <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 border border-destructive/20">
              <svg className="h-8 w-8 text-destructive" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold mb-2">Failed to Load Mission</h2>
            <p className="text-muted-foreground mb-6">{error}</p>
            <div className="flex gap-3 justify-center">
              <Button
                variant="outline"
                onClick={() => {
                  setError(null);
                  setIsLoading(true);
                  retryCountRef.current = 0;
                }}
              >
                Retry
              </Button>
              <Link href="/runs">
                <Button>Back to Missions</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading || !status) {
    return (
      <div className="animate-in mx-auto max-w-2xl py-16">
        <Card>
          <CardContent className="py-16 text-center">
            <div className="relative mx-auto mb-6 h-16 w-16">
              <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
            </div>
            <h2 className="text-lg font-semibold mb-2">Initializing Mission...</h2>
            <p className="text-muted-foreground mb-6">
              The AI agent is warming up. This may take a few seconds.
            </p>
            {retryCountRef.current > 0 && (
              <div className="text-sm text-[#f59e0b] mb-4">
                Waiting for run to start... ({retryCountRef.current}/3)
              </div>
            )}
            <Link href="/runs">
              <Button variant="outline">Back to Missions</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const progressPercent =
    status.progress.totalClients > 0
      ? (status.progress.completedClients / status.progress.totalClients) * 100
      : 0;

  const clientProgressList = Object.values(status.clientProgress || {});
  const activeClients = clientProgressList.filter(
    (c) => c.step !== "complete" && c.step !== "error" && c.step !== "queued"
  );
  const completedClients = clientProgressList.filter((c) => c.step === "complete");
  const queuedClients = clientProgressList.filter((c) => c.step === "queued");

  return (
    <div className="animate-in">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <svg className="h-6 w-6 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold tracking-tight">{status.config.market}</h1>
              {getStatusBadge(status.phase)}
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              {status.config.state}
            </div>
          </div>
        </div>
        <Link href="/runs">
          <Button variant="outline">
            <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            All Missions
          </Button>
        </Link>
      </div>

      {/* Progress Overview Card */}
      <Card className="mb-6 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold mb-1">Mission Progress</h3>
              <p className="text-sm text-muted-foreground">
                {status.phase === "discovery" ? (
                  <>
                    Discovering clients in <span className="text-primary font-medium">{status.progress.currentTown || "..."}</span>
                    {status.progress.townsSearched !== undefined && status.progress.totalTowns && (
                      <span className="ml-2 font-mono">({status.progress.townsSearched}/{status.progress.totalTowns} towns)</span>
                    )}
                    {status.progress.totalClients > 0 && (
                      <span className="ml-2">• Found {status.progress.totalClients} potential clients</span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="font-mono text-primary">{status.progress.completedClients}</span>
                    <span className="mx-1">of</span>
                    <span className="font-mono">{status.progress.totalClients}</span>
                    <span className="ml-1">clients researched</span>
                  </>
                )}
              </p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-bold metric text-primary">{Math.round(progressPercent)}%</span>
            </div>
          </div>

          <Progress value={progressPercent} className="h-2 mb-4" />

          {/* Live stats */}
          <div className="flex flex-wrap gap-6 text-sm">
            {activeClients.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-active animate-pulse" />
                <span className="text-muted-foreground">{activeClients.length} active</span>
              </div>
            )}
            {completedClients.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="status-dot status-dot-success" />
                <span className="text-muted-foreground">{completedClients.length} completed</span>
              </div>
            )}
            {queuedClients.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="status-dot bg-muted-foreground" />
                <span className="text-muted-foreground">{queuedClients.length} queued</span>
              </div>
            )}
          </div>

          {status.error && (
            <div className="mt-4 flex items-center gap-2 text-sm text-destructive">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              {status.error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="progress">
            <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Live Progress
          </TabsTrigger>
          <TabsTrigger value="activity">
            <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
            Activity Log
            <Badge variant="secondary" className="ml-2">{status.activityLog?.length || 0}</Badge>
          </TabsTrigger>
          {results.length > 0 && (
            <TabsTrigger value="results">
              <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Results
              <Badge
                variant="success"
                className={`ml-2 ${status.phase !== "complete" && status.phase !== "error" ? "animate-pulse" : ""}`}
              >
                {results.length}
                {status.phase !== "complete" && status.phase !== "error" && status.progress.totalClients > 0 && (
                  <span className="text-[#10b981]/70">/{status.progress.totalClients}</span>
                )}
              </Badge>
            </TabsTrigger>
          )}
          {status.tokenUsage && (
            <TabsTrigger value="costs">
              <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Costs
              <Badge variant="secondary" className="ml-2">{formatCost(status.tokenUsage.total.cost)}</Badge>
            </TabsTrigger>
          )}
        </TabsList>

        {/* Live Progress Tab */}
        <TabsContent value="progress">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Active clients first */}
            {activeClients.map((client) => (
              <ClientProgressCard key={client.clientId} progress={client} />
            ))}
            {/* Then queued */}
            {queuedClients.slice(0, 6).map((client) => (
              <ClientProgressCard key={client.clientId} progress={client} />
            ))}
            {queuedClients.length > 6 && (
              <div className="rounded-xl border border-border/30 bg-muted/20 p-4 flex items-center justify-center text-sm text-muted-foreground">
                +{queuedClients.length - 6} more in queue
              </div>
            )}
            {/* Show some completed */}
            {completedClients.slice(-3).map((client) => (
              <ClientProgressCard key={client.clientId} progress={client} />
            ))}
          </div>

          {clientProgressList.length === 0 && status.phase === "discovery" && (
            <Card>
              <CardContent className="py-16 text-center">
                <div className="relative mx-auto mb-6 h-16 w-16">
                  <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                  <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 border border-primary/20">
                    <svg className="h-8 w-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
                <h3 className="font-semibold mb-2">Discovering Businesses</h3>
                <p className="text-muted-foreground">
                  Searching for {status.config.market} in {status.config.state}...
                </p>
                {status.progress.currentTown && (
                  <p className="mt-2 text-primary">Currently scanning: <strong>{status.progress.currentTown}</strong></p>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Activity Log Tab */}
        <TabsContent value="activity">
          <Card>
            <CardContent className="p-0">
              <ScrollArea className="h-[500px]" ref={logScrollRef}>
                <div className="p-4">
                  {status.activityLog && status.activityLog.length > 0 ? (
                    status.activityLog.map((entry, i) => (
                      <ActivityLogItem key={i} entry={entry} />
                    ))
                  ) : (
                    <div className="text-center text-muted-foreground py-16">
                      <svg className="mx-auto h-12 w-12 mb-4 text-muted-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                      </svg>
                      <p>No activity yet...</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Results Tab */}
        <TabsContent value="results">
          {results.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Client List */}
              <Card className="lg:col-span-1">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Researched Clients</CardTitle>
                  <CardDescription>{results.length} results available</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <ScrollArea className="h-[600px]">
                    {results.map((client) => (
                      <div
                        key={client.client.id}
                        className={`cursor-pointer p-4 border-b border-border/20 transition-colors ${
                          selectedClient?.client.id === client.client.id
                            ? "bg-primary/10 border-l-2 border-l-primary"
                            : "hover:bg-muted/50"
                        }`}
                        onClick={() => setSelectedClient(client)}
                      >
                        <div className="font-medium text-sm">{client.client.name}</div>
                        <div className="text-xs text-muted-foreground">{client.client.town}</div>
                        {client.email.warnings.length > 0 && (
                          <Badge variant="warning" className="mt-2 text-xs">
                            {client.email.warnings.length} warning{client.email.warnings.length > 1 ? "s" : ""}
                          </Badge>
                        )}
                      </div>
                    ))}
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Client Detail */}
              <Card className="lg:col-span-2">
                {selectedClient ? (
                  <>
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle>{selectedClient.client.name}</CardTitle>
                          <CardDescription>
                            {selectedClient.client.town}, {selectedClient.client.state}
                          </CardDescription>
                        </div>
                        {selectedClient.client.website && (
                          <a
                            href={selectedClient.client.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-primary hover:underline flex items-center gap-1"
                          >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                              <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                            Website
                          </a>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <Tabs defaultValue="email">
                        <TabsList className="mb-4">
                          <TabsTrigger value="email">Email</TabsTrigger>
                          <TabsTrigger value="contacts">Contacts</TabsTrigger>
                          <TabsTrigger value="company">Company</TabsTrigger>
                          <TabsTrigger value="context">Context</TabsTrigger>
                          <TabsTrigger value="sources">Sources</TabsTrigger>
                        </TabsList>

                        <TabsContent value="email">
                          <div className="space-y-4">
                            <div>
                              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Subject</label>
                              <div className="mt-1 p-3 rounded-lg bg-muted/30 border border-border/30 font-medium">
                                {selectedClient.email.subject}
                              </div>
                            </div>
                            <div>
                              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Body</label>
                              <div className="mt-1 p-4 rounded-lg bg-muted/30 border border-border/30 whitespace-pre-wrap text-sm leading-relaxed">
                                {selectedClient.email.body}
                              </div>
                            </div>
                            {selectedClient.email.warnings.length > 0 && (
                              <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/10 p-4">
                                <h4 className="text-sm font-medium text-[#f59e0b] mb-2">Warnings</h4>
                                <ul className="text-sm text-[#f59e0b]/80 space-y-1">
                                  {selectedClient.email.warnings.map((w, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                      <span>•</span>
                                      <span>{w}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </TabsContent>

                        <TabsContent value="contacts">
                          {selectedClient.people.contacts.length > 0 ? (
                            <div className="space-y-3">
                              {selectedClient.people.contacts.map((contact, i) => (
                                <div key={i} className="p-4 rounded-lg bg-muted/30 border border-border/30">
                                  <div className="font-medium">{contact.name}</div>
                                  <div className="text-sm text-muted-foreground">{contact.title}</div>
                                  <div className="flex gap-4 mt-2">
                                    {contact.linkedIn && (
                                      <a href={contact.linkedIn} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">
                                        LinkedIn
                                      </a>
                                    )}
                                    {contact.email && (
                                      <span className="text-sm text-muted-foreground">{contact.email}</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-muted-foreground py-8 text-center">No contacts found</p>
                          )}
                        </TabsContent>

                        <TabsContent value="company">
                          <div className="space-y-4">
                            <div>
                              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</label>
                              <p className="mt-1">{selectedClient.company.description}</p>
                            </div>
                            {selectedClient.company.services.length > 0 && (
                              <div>
                                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Services</label>
                                <div className="flex flex-wrap gap-2 mt-2">
                                  {selectedClient.company.services.map((s, i) => (
                                    <Badge key={i} variant="secondary">{s}</Badge>
                                  ))}
                                </div>
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-4">
                              {selectedClient.company.size && (
                                <div>
                                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Size</label>
                                  <p className="mt-1">{selectedClient.company.size}</p>
                                </div>
                              )}
                              {selectedClient.company.reviews && (
                                <div>
                                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Reviews</label>
                                  <p className="mt-1">{selectedClient.company.reviews.rating}/5 ({selectedClient.company.reviews.count} reviews)</p>
                                </div>
                              )}
                            </div>
                          </div>
                        </TabsContent>

                        <TabsContent value="context">
                          <div className="space-y-4">
                            {selectedClient.context.painPoints.length > 0 && (
                              <div>
                                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Pain Points</label>
                                <ul className="mt-2 space-y-2">
                                  {selectedClient.context.painPoints.map((p, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm">
                                      <span className="text-destructive">•</span>
                                      <span>{p}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {selectedClient.context.recentNews.length > 0 && (
                              <div>
                                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Recent News</label>
                                <ul className="mt-2 space-y-2">
                                  {selectedClient.context.recentNews.map((n, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm">
                                      <span className="text-primary">•</span>
                                      <span>{n}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {selectedClient.context.industryTrends.length > 0 && (
                              <div>
                                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Industry Trends</label>
                                <ul className="mt-2 space-y-2">
                                  {selectedClient.context.industryTrends.map((t, i) => (
                                    <li key={i} className="flex items-start gap-2 text-sm">
                                      <span className="text-[#8b5cf6]">•</span>
                                      <span>{t}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </TabsContent>

                        <TabsContent value="sources">
                          <div className="space-y-2">
                            {selectedClient.sources.map((source, i) => (
                              <a
                                key={i}
                                href={source}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors text-sm text-primary truncate"
                              >
                                <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                  <path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                </svg>
                                {source}
                              </a>
                            ))}
                          </div>
                        </TabsContent>
                      </Tabs>
                    </CardContent>
                  </>
                ) : (
                  <CardContent className="flex items-center justify-center h-[600px]">
                    <div className="text-center text-muted-foreground">
                      <svg className="mx-auto h-12 w-12 mb-4 text-muted-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                        <path d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                      </svg>
                      <p>Select a client to view details</p>
                    </div>
                  </CardContent>
                )}
              </Card>
            </div>
          )}
        </TabsContent>

        {/* Costs Tab */}
        <TabsContent value="costs">
          {status.tokenUsage && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Total Summary */}
              <Card className="lg:col-span-2 border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    Total Cost Summary
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    <div>
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Total Cost</div>
                      <div className="text-3xl font-bold text-[#10b981]">{formatCost(status.tokenUsage.total.cost)}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Total Tokens</div>
                      <div className="text-2xl font-bold metric">{formatTokens(status.tokenUsage.total.totalTokens)}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Input Tokens</div>
                      <div className="text-xl font-semibold text-muted-foreground">{formatTokens(status.tokenUsage.total.inputTokens)}</div>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Output Tokens</div>
                      <div className="text-xl font-semibold text-muted-foreground">{formatTokens(status.tokenUsage.total.outputTokens)}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* By Model */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <svg className="h-4 w-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    By Model
                  </CardTitle>
                  <CardDescription>Token usage breakdown by AI model</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="divide-y divide-border/20">
                    {Object.entries(status.tokenUsage.byModel).map(([model, usage]) => (
                      <TokenUsageRow
                        key={model}
                        label={MODEL_LABELS[model] || model}
                        usage={usage}
                      />
                    ))}
                  </div>
                  {Object.keys(status.tokenUsage.byModel).length === 0 && (
                    <p className="text-muted-foreground text-sm text-center py-4">No model data yet</p>
                  )}
                </CardContent>
              </Card>

              {/* By Operation */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <svg className="h-4 w-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
                    </svg>
                    By Operation
                  </CardTitle>
                  <CardDescription>Token usage breakdown by pipeline stage</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="divide-y divide-border/20">
                    {Object.entries(status.tokenUsage.byOperation).map(([op, usage]) => (
                      <TokenUsageRow
                        key={op}
                        label={OPERATION_LABELS[op] || op}
                        usage={usage}
                      />
                    ))}
                  </div>
                  {Object.keys(status.tokenUsage.byOperation).length === 0 && (
                    <p className="text-muted-foreground text-sm text-center py-4">No operation data yet</p>
                  )}
                </CardContent>
              </Card>

              {/* By Client */}
              <Card className="lg:col-span-2">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <svg className="h-4 w-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    By Client
                  </CardTitle>
                  <CardDescription>Token usage breakdown per researched client</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <ScrollArea className="h-[300px]">
                    <div className="p-4 divide-y divide-border/20">
                      {Object.entries(status.tokenUsage.byClient)
                        .sort(([, a], [, b]) => b.cost - a.cost)
                        .map(([clientId, usage]) => {
                          // Try to find client name from progress data
                          const clientProgress = status.clientProgress[clientId];
                          const clientName = clientProgress?.clientName || clientId;
                          return (
                            <TokenUsageRow
                              key={clientId}
                              label={clientName}
                              usage={usage}
                            />
                          );
                        })}
                    </div>
                  </ScrollArea>
                  {Object.keys(status.tokenUsage.byClient).length === 0 && (
                    <p className="text-muted-foreground text-sm text-center py-8">No client data yet</p>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
