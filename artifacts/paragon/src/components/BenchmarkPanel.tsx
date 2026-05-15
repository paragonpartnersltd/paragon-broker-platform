import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BarChart3, AlertTriangle, Info, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type BenchmarkResult = {
  planId: number;
  carrier: string;
  planType: string;
  percentileRank: number | null;
  medianRate: number | null;
  sampleSize: number;
  state: string | null;
  fundingType: string | null;
  groupSizeBand: string | null;
  carrierComparison: string | null;
  caveat: string | null;
  thinPool: boolean;
  submittedRate: number | null;
};

function useBenchmarks(analysisId: number) {
  return useQuery<BenchmarkResult[]>({
    queryKey: ["benchmarks", analysisId],
    queryFn: async () => {
      const res = await fetch(`${BASE}/api/quotes/${analysisId}/benchmarks`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch benchmarks");
      return res.json();
    },
    staleTime: 60_000,
  });
}

function percentileColor(pct: number): string {
  if (pct <= 25) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (pct <= 50) return "bg-blue-50 text-blue-700 border-blue-200";
  if (pct <= 75) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-red-50 text-red-700 border-red-200";
}

function percentileIcon(pct: number) {
  if (pct <= 25) return <TrendingDown className="h-3.5 w-3.5" />;
  if (pct <= 75) return <Minus className="h-3.5 w-3.5" />;
  return <TrendingUp className="h-3.5 w-3.5" />;
}

function formatRate(rate: number | null): string {
  if (rate == null) return "—";
  return `$${rate.toFixed(2)}`;
}

function planTypeLabel(pt: string): string {
  const map: Record<string, string> = {
    medical: "Medical",
    dental: "Dental",
    vision: "Vision",
    life: "Life/AD&D",
    std: "STD",
    ltd: "LTD",
    vol_life: "Vol Life",
    vol_ci: "Vol CI",
    vol_accident: "Vol Accident",
    vol_hospital: "Vol Hospital",
  };
  return map[pt] ?? pt;
}

function bandLabel(band: string | null): string {
  if (!band) return "";
  const map: Record<string, string> = {
    "2_10": "2–10 lives",
    "11_25": "11–25 lives",
    "26_50": "26–50 lives",
    "51_100": "51–100 lives",
    "101_250": "101–250 lives",
    "250_plus": "250+ lives",
  };
  return map[band] ?? band;
}

function fundingLabel(ft: string | null): string {
  if (!ft) return "";
  const map: Record<string, string> = {
    fully_insured: "Fully Insured",
    level_funded: "Level Funded",
    self_funded: "Self Funded",
  };
  return map[ft] ?? ft;
}

export default function BenchmarkPanel({ analysisId }: { analysisId: number }) {
  const { data: benchmarks, isLoading } = useBenchmarks(analysisId);

  if (isLoading) return null;
  if (!benchmarks || benchmarks.length === 0) return null;

  return (
    <Card className="border-indigo-200/50 dark:border-indigo-700/30">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-indigo-500" />
          Quote Benchmarking
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {benchmarks.map((bm) => (
            <div
              key={bm.planId}
              className="rounded-lg border border-border bg-card p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-foreground">{planTypeLabel(bm.planType)}</p>
                  <p className="text-xs text-muted-foreground">{bm.carrier}</p>
                </div>
                {bm.percentileRank != null && !bm.thinPool && (
                  <Badge
                    variant="outline"
                    className={cn("text-xs font-semibold gap-1", percentileColor(bm.percentileRank))}
                  >
                    {percentileIcon(bm.percentileRank)}
                    {bm.percentileRank}th pctl
                  </Badge>
                )}
              </div>

              {bm.thinPool ? (
                <div className="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2">
                  <Info className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Not enough comparable data yet — this benchmark will improve as more quotes are processed
                  </p>
                </div>
              ) : (
                <>
                  {bm.percentileRank != null && (
                    <p className="text-sm text-foreground leading-snug">
                      This rate is in the <span className="font-semibold">{bm.percentileRank}th percentile</span> — higher than {bm.percentileRank}% of comparable quotes
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded bg-muted/40 px-2.5 py-1.5">
                      <p className="text-muted-foreground">Your EE Rate</p>
                      <p className="font-semibold text-foreground">{formatRate(bm.submittedRate)}</p>
                    </div>
                    <div className="rounded bg-muted/40 px-2.5 py-1.5">
                      <p className="text-muted-foreground">Median EE Rate</p>
                      <p className="font-semibold text-foreground">{formatRate(bm.medianRate)}</p>
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                  {bm.sampleSize} comparable {bm.sampleSize === 1 ? "quote" : "quotes"}{bm.state ? ` in ${bm.state}` : ""}
                </Badge>
                {bm.groupSizeBand && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    {bandLabel(bm.groupSizeBand)}
                  </Badge>
                )}
                {bm.fundingType && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    {fundingLabel(bm.fundingType)}
                  </Badge>
                )}
              </div>

              {bm.carrierComparison && (
                <div className="flex items-start gap-2 rounded-md bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200/30 px-3 py-2">
                  <Info className="h-3.5 w-3.5 text-blue-500 mt-0.5 shrink-0" />
                  <p className="text-xs text-blue-700 dark:text-blue-300 leading-relaxed">{bm.carrierComparison}</p>
                </div>
              )}

              {bm.caveat && (
                <div className="flex items-start gap-2 rounded-md bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/30 px-3 py-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
                  <p className="text-xs text-amber-700 dark:text-amber-300 leading-relaxed">{bm.caveat}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
