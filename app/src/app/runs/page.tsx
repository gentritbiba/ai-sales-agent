"use client";

import { useEffect, useState } from "react";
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
import type { RunStatus } from "@/types";

export default function RunsPage() {
  const [runs, setRuns] = useState<RunStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/runs")
      .then((res) => res.json())
      .then((data) => {
        setRuns(data.runs || []);
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, []);

  const getStatusConfig = (phase: RunStatus["phase"]) => {
    switch (phase) {
      case "complete":
        return {
          badge: <Badge variant="success" className="badge-glow-green">Complete</Badge>,
          dot: "status-dot-success",
          color: "text-[#10b981]",
        };
      case "error":
        return {
          badge: <Badge variant="destructive" className="badge-glow-red">Error</Badge>,
          dot: "status-dot-error",
          color: "text-destructive",
        };
      case "idle":
        return {
          badge: <Badge variant="secondary">Idle</Badge>,
          dot: "bg-muted-foreground",
          color: "text-muted-foreground",
        };
      default:
        return {
          badge: <Badge variant="default" className="badge-glow-cyan">In Progress</Badge>,
          dot: "status-dot-active",
          color: "text-primary",
        };
    }
  };

  if (isLoading) {
    return (
      <div className="animate-in flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="h-12 w-12 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-6 w-6 rounded-full bg-primary/10" />
            </div>
          </div>
          <p className="text-sm text-muted-foreground">Loading missions...</p>
        </div>
      </div>
    );
  }

  if (runs.length === 0) {
    return (
      <div className="animate-in">
        <div className="mx-auto max-w-2xl py-16">
          <Card className="text-center">
            <CardContent className="py-16">
              <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-muted/50 border border-border/50">
                <svg className="h-10 w-10 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <h2 className="mb-2 text-xl font-semibold">No Missions Yet</h2>
              <p className="mb-8 text-muted-foreground">
                Launch your first AI-powered sales research mission to get started
              </p>
              <Link href="/">
                <Button size="lg">
                  <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  Launch First Mission
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-in">
      {/* Page header */}
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Mission Control</h1>
            <p className="text-sm text-muted-foreground">{runs.length} research {runs.length === 1 ? "mission" : "missions"} tracked</p>
          </div>
        </div>
        <Link href="/">
          <Button>
            <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M12 4v16m8-8H4" />
            </svg>
            New Mission
          </Button>
        </Link>
      </div>

      {/* Stats overview */}
      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        <Card className="border-border/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold metric">{runs.length}</p>
                <p className="text-xs text-muted-foreground">Total Runs</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#10b981]/10">
                <svg className="h-5 w-5 text-[#10b981]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold metric">{runs.filter(r => r.phase === "complete").length}</p>
                <p className="text-xs text-muted-foreground">Completed</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              </div>
              <div>
                <p className="text-2xl font-bold metric">{runs.filter(r => !["complete", "error", "idle"].includes(r.phase)).length}</p>
                <p className="text-xs text-muted-foreground">In Progress</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border/30">
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#8b5cf6]/10">
                <svg className="h-5 w-5 text-[#8b5cf6]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div>
                <p className="text-2xl font-bold metric">{runs.reduce((acc, r) => acc + r.progress.completedClients, 0)}</p>
                <p className="text-xs text-muted-foreground">Clients Researched</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Runs list */}
      <div className="flex flex-col gap-4">
        {runs.map((run, index) => {
          const statusConfig = getStatusConfig(run.phase);
          const progressPercent = run.progress.totalClients > 0
            ? (run.progress.completedClients / run.progress.totalClients) * 100
            : 0;

          return (
            <Link key={run.id} href={`/runs/${run.id}`}>
              <Card
                className={`group cursor-pointer transition-all duration-200 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 opacity-0 animate-in`}
                style={{ animationDelay: `${index * 0.05}s` }}
              >
                <CardContent className="p-6">
                  <div className="flex items-center justify-between gap-6">
                    {/* Left section */}
                    <div className="flex items-center gap-4 min-w-0">
                      {/* Status indicator */}
                      <div className={`status-dot ${statusConfig.dot} shrink-0`} />

                      {/* Main info */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-3 mb-1">
                          <h3 className="font-semibold text-foreground truncate">{run.config.market}</h3>
                          {statusConfig.badge}
                        </div>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span>{run.config.state}</span>
                          <span className="text-border">•</span>
                          <span className="font-mono text-xs">
                            {run.progress.completedClients}/{run.progress.totalClients} clients
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right section */}
                    <div className="flex items-center gap-6 shrink-0">
                      {/* Progress */}
                      {run.progress.totalClients > 0 && (
                        <div className="hidden sm:block w-32">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs text-muted-foreground">Progress</span>
                            <span className="font-mono text-xs text-primary">{Math.round(progressPercent)}%</span>
                          </div>
                          <Progress value={progressPercent} className="h-1.5" />
                        </div>
                      )}

                      {/* Date */}
                      <div className="text-right hidden md:block">
                        {run.startedAt && (
                          <p className="text-xs text-muted-foreground">
                            {new Date(run.startedAt).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </p>
                        )}
                      </div>

                      {/* Arrow */}
                      <svg className="h-5 w-5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
