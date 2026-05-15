import { useState } from "react";
import { useRoute, Link } from "wouter";
import {
  useGetSalesAnalysis,
  useDeleteSalesAnalysis,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, TrendingUp, TrendingDown, Trash2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/utils";

export default function SalesDetail() {
  const [, params] = useRoute("/sales/:id");
  const analysisId = parseInt(params?.id || "0");
  const queryClient = useQueryClient();

  const { data: analysis, isLoading } = useGetSalesAnalysis(analysisId, { query: { enabled: !!analysisId, queryKey: ["sales-analysis", analysisId] } });
  const deleteAnalysis = useDeleteSalesAnalysis();

  const onDelete = () => {
    if (confirm("Are you sure you want to delete this analysis?")) {
      deleteAnalysis.mutate({ id: analysisId }, {
        onSuccess: () => {
          window.location.href = "/sales";
        }
      });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6 space-y-3">
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
          </CardContent>
        </Card>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="space-y-8">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="py-12 text-center text-sm text-slate-500">
            Analysis not found.
          </CardContent>
        </Card>
      </div>
    );
  }

  const hasAlternative = !!analysis.alternativeCarrier && !!analysis.alternativePremium;
  const isPositiveSavings = (analysis.savings || 0) > 0;

  return (
    <div className="space-y-8">
      {/* Hero header */}
      <Card className="border-slate-200/60 shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Link href="/sales">
                <Button variant="ghost" size="icon" className="mt-0.5 shrink-0">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <div className="min-w-0">
                <h1 className="text-2xl font-semibold text-slate-800 truncate">{analysis.title}</h1>
                <div className="flex items-center gap-2 mt-2 flex-wrap">
                  <Badge variant="secondary" className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 font-normal">
                    <Link href={`/groups/${analysis.groupId}`} className="hover:underline">
                      {analysis.groupName}
                    </Link>
                  </Badge>
                  {hasAlternative && analysis.savings !== null && analysis.savings !== undefined && (
                    <Badge
                      variant="secondary"
                      className={
                        isPositiveSavings
                          ? "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50 font-normal flex items-center gap-1"
                          : "bg-red-50 text-red-700 border-red-100 hover:bg-red-50 font-normal flex items-center gap-1"
                      }
                    >
                      {isPositiveSavings ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {isPositiveSavings ? "+" : ""}{formatCurrency(analysis.savings)}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={onDelete} disabled={deleteAnalysis.isPending} className="text-red-600 hover:text-red-700 border-red-200 hover:bg-red-50">
                <Trash2 className="h-4 w-4 mr-1.5" /> Delete
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Projected Impact */}
      {hasAlternative && analysis.savings !== null && analysis.savings !== undefined && (
        <Card
          className={
            isPositiveSavings
              ? "border-slate-200/60 shadow-sm bg-gradient-to-b from-emerald-50/30 to-white"
              : "border-slate-200/60 shadow-sm bg-gradient-to-b from-red-50/30 to-white"
          }
        >
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <div className={`flex items-center gap-2 ${isPositiveSavings ? "text-emerald-600" : "text-red-600"}`}>
              {isPositiveSavings ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
              <CardTitle className="text-lg font-medium text-slate-900">Projected Impact</CardTitle>
            </div>
            <CardDescription>Annual savings vs. renewal projection</CardDescription>
          </CardHeader>
          <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <div className="text-slate-500 text-sm font-medium mb-1">Estimated Savings</div>
              <span className={`text-3xl font-semibold tracking-tight ${isPositiveSavings ? "text-emerald-600" : "text-red-600"}`}>
                {isPositiveSavings ? "+" : ""}{formatCurrency(analysis.savings)}
              </span>
            </div>
            <div className="flex items-center gap-4 text-slate-500">
              <div className="text-right">
                <div className="font-medium text-slate-900">{analysis.renewalCarrier}</div>
                <div className="text-sm">{formatCurrency(analysis.renewalPremium || 0)}</div>
              </div>
              <ArrowRight className="h-5 w-5 text-slate-400" />
              <div>
                <div className="font-medium text-slate-900">{analysis.alternativeCarrier}</div>
                <div className="text-sm">{formatCurrency(analysis.alternativePremium || 0)}</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-semibold text-slate-800">Incumbent / Renewal</CardTitle>
            <CardDescription>Current plan projections</CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div>
              <p className="text-slate-500 text-sm font-medium mb-1">Carrier</p>
              <p className="text-lg font-medium text-slate-900">{analysis.renewalCarrier}</p>
            </div>
            <div>
              <p className="text-slate-500 text-sm font-medium mb-1">Annual Premium</p>
              <p className="text-3xl font-semibold tracking-tight">{analysis.renewalPremium ? formatCurrency(analysis.renewalPremium) : "—"}</p>
            </div>
            {analysis.memberCount && (
              <div>
                <p className="text-slate-500 text-sm font-medium mb-1">Per Employee Per Month (PEPM)</p>
                <p className="text-base font-medium text-slate-900">
                  {analysis.renewalPremium ? formatCurrency(analysis.renewalPremium / analysis.memberCount / 12) : "—"}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-semibold text-slate-800">Alternative Quote</CardTitle>
            <CardDescription>Market comparison option</CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            {hasAlternative ? (
              <>
                <div>
                  <p className="text-slate-500 text-sm font-medium mb-1">Carrier</p>
                  <p className="text-lg font-medium text-slate-900">{analysis.alternativeCarrier}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-sm font-medium mb-1">Annual Premium</p>
                  <p className="text-3xl font-semibold tracking-tight">{analysis.alternativePremium ? formatCurrency(analysis.alternativePremium) : "—"}</p>
                </div>
                {analysis.memberCount && (
                  <div>
                    <p className="text-slate-500 text-sm font-medium mb-1">Per Employee Per Month (PEPM)</p>
                    <p className="text-base font-medium text-slate-900">
                      {analysis.alternativePremium ? formatCurrency(analysis.alternativePremium / analysis.memberCount / 12) : "—"}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                No alternative quote entered.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {analysis.notes && (
        <Card className="border-slate-200/60 shadow-sm">
          <CardHeader className="bg-white pb-4 border-b border-slate-100">
            <CardTitle className="text-lg font-semibold text-slate-800">Notes</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <p className="whitespace-pre-wrap text-sm text-slate-700">{analysis.notes}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
