"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { US_STATES } from "@/types";

export default function Home() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    state: "",
    market: "",
    salesPitch: "",
    concurrency: "5",
    maxClients: "",
  });

  // Towns state
  const [availableTowns, setAvailableTowns] = useState<string[]>([]);
  const [selectedTowns, setSelectedTowns] = useState<string[]>([]);
  const [townsLoading, setTownsLoading] = useState(false);
  const [townSearch, setTownSearch] = useState("");

  // State for towns loading error
  const [townsError, setTownsError] = useState<string | null>(null);

  // Fetch towns when state changes
  useEffect(() => {
    if (!formData.state) {
      setAvailableTowns([]);
      setSelectedTowns([]);
      setTownsError(null);
      return;
    }

    const controller = new AbortController();

    const fetchTowns = async () => {
      setTownsLoading(true);
      setTownsError(null);

      try {
        const res = await fetch(
          `/api/towns/${encodeURIComponent(formData.state)}`,
          {
            signal: controller.signal,
            headers: { Accept: "application/json" },
          }
        );

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({ error: "Unknown error" }));
          throw new Error(errorData.error || `HTTP ${res.status}`);
        }

        const data = await res.json();

        if (!data || !Array.isArray(data.towns)) {
          throw new Error("Invalid response format");
        }

        setAvailableTowns(data.towns);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return; // Request was cancelled, ignore
        }
        console.error("Failed to fetch towns:", err);
        setAvailableTowns([]);
        setTownsError(
          err instanceof Error ? err.message : "Failed to load towns"
        );
      } finally {
        setTownsLoading(false);
      }
    };

    fetchTowns();
    setSelectedTowns([]); // Reset selection when state changes

    return () => {
      controller.abort(); // Cleanup on state change or unmount
    };
  }, [formData.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    // Client-side validation
    if (!formData.state || formData.state.trim().length === 0) {
      setError("Please select a state");
      setIsLoading(false);
      return;
    }
    if (!formData.market || formData.market.trim().length === 0) {
      setError("Please enter a market/industry");
      setIsLoading(false);
      return;
    }
    if (!formData.salesPitch || formData.salesPitch.trim().length === 0) {
      setError("Please enter a sales pitch");
      setIsLoading(false);
      return;
    }

    // Validate concurrency
    const concurrency = parseInt(formData.concurrency, 10);
    if (isNaN(concurrency) || concurrency < 1 || concurrency > 20) {
      setError("Concurrency must be between 1 and 20");
      setIsLoading(false);
      return;
    }

    // Validate maxClients if provided
    let maxClients: number | undefined;
    if (formData.maxClients) {
      maxClients = parseInt(formData.maxClients, 10);
      if (isNaN(maxClients) || maxClients < 1) {
        setError("Max clients must be a positive number");
        setIsLoading(false);
        return;
      }
    }

    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          state: formData.state.trim(),
          market: formData.market.trim(),
          salesPitch: formData.salesPitch.trim(),
          concurrency,
          maxClients,
          towns: selectedTowns.length > 0 ? selectedTowns : undefined,
        }),
      });

      // Handle non-JSON responses
      const contentType = response.headers.get("content-type");
      if (!contentType || !contentType.includes("application/json")) {
        throw new Error(`Unexpected response type: ${contentType || "unknown"}`);
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Server error: ${response.status}`);
      }

      if (!data.runId || typeof data.runId !== "string") {
        throw new Error("Invalid response: missing run ID");
      }

      router.push(`/runs/${data.runId}`);
    } catch (err) {
      console.error("Failed to start run:", err);

      // Provide user-friendly error messages
      let errorMessage = "Something went wrong";
      if (err instanceof TypeError && err.message.includes("fetch")) {
        errorMessage = "Network error: Please check your connection";
      } else if (err instanceof Error) {
        errorMessage = err.message;
      }

      setError(errorMessage);
      setIsLoading(false);
    }
  };

  const toggleTown = (town: string) => {
    setSelectedTowns((prev) =>
      prev.includes(town)
        ? prev.filter((t) => t !== town)
        : [...prev, town]
    );
  };

  const selectAllTowns = () => {
    setSelectedTowns([...availableTowns]);
  };

  const clearTowns = () => {
    setSelectedTowns([]);
  };

  const filteredTowns = availableTowns.filter((town) =>
    town.toLowerCase().includes(townSearch.toLowerCase())
  );

  return (
    <div className="animate-in">
      {/* Page header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Initialize New Research Run</h1>
            <p className="text-sm text-muted-foreground">Configure parameters for AI-powered sales research</p>
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr,380px]">
        {/* Main form */}
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-border/30 bg-muted/20">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                <svg className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
              </div>
              <div>
                <CardTitle>Mission Parameters</CardTitle>
                <CardDescription>
                  Define your target market and research criteria
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Target Location Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  TARGET LOCATION
                </div>

                <div className="space-y-2">
                  <Label htmlFor="state">State</Label>
                  <Select
                    value={formData.state}
                    onValueChange={(value) =>
                      setFormData((prev) => ({ ...prev, state: value }))
                    }
                  >
                    <SelectTrigger id="state">
                      <SelectValue placeholder="Select target state" />
                    </SelectTrigger>
                    <SelectContent>
                      {US_STATES.map((state) => (
                        <SelectItem key={state} value={state}>
                          {state}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Towns selector */}
                {formData.state && (
                  <div className="space-y-3 rounded-lg border border-border/30 bg-muted/10 p-4">
                    <div className="flex items-center justify-between">
                      <Label className="text-muted-foreground">Towns (optional filter)</Label>
                      <div className="flex gap-2">
                        {selectedTowns.length > 0 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={clearTowns}
                            className="h-7 text-xs"
                          >
                            Clear ({selectedTowns.length})
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={selectAllTowns}
                          disabled={townsLoading}
                          className="h-7 text-xs"
                        >
                          Select All
                        </Button>
                      </div>
                    </div>

                    {townsLoading ? (
                      <div className="flex items-center justify-center gap-3 py-8 text-muted-foreground">
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        <span className="text-sm">Loading towns...</span>
                      </div>
                    ) : townsError ? (
                      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center">
                        <p className="text-sm font-medium text-destructive">Failed to load towns</p>
                        <p className="mt-1 text-xs text-destructive/80">{townsError}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3"
                          onClick={() => {
                            setTownsError(null);
                            setFormData((prev) => ({ ...prev, state: prev.state }));
                          }}
                        >
                          Retry
                        </Button>
                      </div>
                    ) : (
                      <>
                        <Input
                          placeholder="Search towns..."
                          value={townSearch}
                          onChange={(e) => setTownSearch(e.target.value)}
                          className="h-9"
                        />

                        {/* Selected towns display */}
                        {selectedTowns.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {selectedTowns.slice(0, 8).map((town) => (
                              <Badge
                                key={town}
                                variant="default"
                                className="cursor-pointer hover:bg-destructive/20 hover:text-destructive transition-colors"
                                onClick={() => toggleTown(town)}
                              >
                                {town}
                                <svg className="ml-1 h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                  <path d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </Badge>
                            ))}
                            {selectedTowns.length > 8 && (
                              <Badge variant="outline">
                                +{selectedTowns.length - 8} more
                              </Badge>
                            )}
                          </div>
                        )}

                        <ScrollArea className="h-36 rounded-lg border border-border/30 bg-background/50">
                          <div className="grid grid-cols-2 gap-1 p-2">
                            {filteredTowns.map((town) => (
                              <div
                                key={town}
                                className={`cursor-pointer rounded-md px-3 py-2 text-sm transition-all duration-150 ${
                                  selectedTowns.includes(town)
                                    ? "bg-primary/20 text-primary border border-primary/30"
                                    : "hover:bg-muted/50 border border-transparent"
                                }`}
                                onClick={() => toggleTown(town)}
                              >
                                {town}
                              </div>
                            ))}
                          </div>
                          {filteredTowns.length === 0 && (
                            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                              No towns found
                            </div>
                          )}
                        </ScrollArea>

                        <p className="text-xs text-muted-foreground">
                          {selectedTowns.length === 0
                            ? `All ${availableTowns.length} towns will be searched`
                            : `${selectedTowns.length} of ${availableTowns.length} towns selected`}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Market Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                  </svg>
                  TARGET MARKET
                </div>

                <div className="space-y-2">
                  <Label htmlFor="market">Industry / Business Type</Label>
                  <Input
                    id="market"
                    placeholder="e.g., car dealerships, HVAC contractors, dental practices"
                    value={formData.market}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, market: e.target.value }))
                    }
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Specify the type of business you want to target
                  </p>
                </div>
              </div>

              {/* Sales Pitch Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  SALES CONTEXT
                </div>

                <div className="space-y-2">
                  <Label htmlFor="salesPitch">Sales Pitch / Value Proposition</Label>
                  <Textarea
                    id="salesPitch"
                    placeholder="Describe what you're selling and why it's valuable to the target market..."
                    value={formData.salesPitch}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        salesPitch: e.target.value,
                      }))
                    }
                    rows={4}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    This context helps the AI identify relevant pain points and personalize outreach
                  </p>
                </div>
              </div>

              {/* Advanced Options */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  EXECUTION SETTINGS
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="concurrency">Parallel Processing</Label>
                    <Select
                      value={formData.concurrency}
                      onValueChange={(value) =>
                        setFormData((prev) => ({ ...prev, concurrency: value }))
                      }
                    >
                      <SelectTrigger id="concurrency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5, 10].map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n} concurrent {n === 1 ? "task" : "tasks"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Simultaneous research operations
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="maxClients">Max Targets (optional)</Label>
                    <Input
                      id="maxClients"
                      type="number"
                      placeholder="No limit"
                      min="1"
                      max="500"
                      value={formData.maxClients}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, maxClients: e.target.value }))
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Limit total clients for testing
                    </p>
                  </div>
                </div>
              </div>

              {/* Error display */}
              {error && (
                <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4">
                  <svg className="h-5 w-5 text-destructive shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <p className="text-sm text-destructive">{error}</p>
                </div>
              )}

              {/* Submit button */}
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={
                  isLoading ||
                  !formData.state ||
                  !formData.market ||
                  !formData.salesPitch
                }
              >
                {isLoading ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                    Initializing Run...
                  </>
                ) : (
                  <>
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    Launch Research Mission
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Sidebar info */}
        <div className="space-y-6">
          {/* How it works */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <svg className="h-4 w-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                How It Works
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">1</div>
                <div>
                  <p className="text-sm font-medium">Discovery</p>
                  <p className="text-xs text-muted-foreground">AI searches for businesses matching your criteria</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">2</div>
                <div>
                  <p className="text-sm font-medium">Deep Research</p>
                  <p className="text-xs text-muted-foreground">Analyzes company info, contacts, and market context</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">3</div>
                <div>
                  <p className="text-sm font-medium">Email Generation</p>
                  <p className="text-xs text-muted-foreground">Creates personalized outreach with minimal placeholders</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quick stats placeholder */}
          <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Pro Tip</p>
                  <p className="text-xs text-muted-foreground">
                    Be specific with your sales pitch for better personalization
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
