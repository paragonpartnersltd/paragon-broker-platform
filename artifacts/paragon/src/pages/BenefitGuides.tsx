import { useState } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Plus, BookOpen, Trash2, ArrowRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { listBenefitGuides, createBenefitGuide, deleteBenefitGuide } from "@/lib/benefitGuidesApi";
import type { BenefitGuide } from "@/lib/benefitGuidesApi";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";

export default function BenefitGuides() {
  usePageTitle("Benefit Guides");
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BenefitGuide | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newEmployer, setNewEmployer] = useState("");

  const { data: guides = [], isLoading } = useQuery({
    queryKey: ["benefit-guides"],
    queryFn: listBenefitGuides,
  });

  const createMutation = useMutation({
    mutationFn: () => createBenefitGuide({
      title: newTitle.trim() || "New Benefit Guide",
      employerName: newEmployer.trim() || undefined,
      status: "draft",
    }),
    onSuccess: (guide) => {
      qc.invalidateQueries({ queryKey: ["benefit-guides"] });
      setCreateOpen(false);
      setNewTitle("");
      setNewEmployer("");
      navigate(`/benefit-guides/${guide.id}`);
    },
    onError: () => toast({ title: "Failed to create guide", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteBenefitGuide(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["benefit-guides"] });
      setDeleteTarget(null);
      toast({ title: "Guide deleted" });
    },
    onError: () => toast({ title: "Failed to delete guide", variant: "destructive" }),
  });

  const coverageLabels: Record<string, string> = {
    medical: "Health", dental: "Dental", vision: "Vision",
    life: "Life", std: "STD", ltd: "LTD",
    vol_life: "Vol. Life", vol_ci: "Crit. Illness",
    vol_accident: "Accident", vol_hospital: "Hospital",
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Overview"
        title="Benefit Guides"
        description="Build polished, white-labeled employee benefit booklets — start from a plan analysis, pull from an existing group, or start fresh."
        action={
          <Button onClick={() => setCreateOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            New Guide
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6">
            <div className="w-10 h-10 rounded-full bg-violet-50 text-violet-600 flex items-center justify-center mb-4">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="text-slate-500 text-sm font-medium mb-1">Total Guides</div>
            <div className="text-3xl font-semibold tracking-tight">{guides.length}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="text-slate-500 text-sm font-medium mb-1">Final / Published</div>
            <div className="text-3xl font-semibold tracking-tight">{guides.filter(g => g.status === "final").length}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-200/60 shadow-sm">
          <CardContent className="p-6">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mb-4">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="text-slate-500 text-sm font-medium mb-1">In Draft</div>
            <div className="text-3xl font-semibold tracking-tight">{guides.filter(g => g.status !== "final").length}</div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200/60 shadow-sm">
        <CardHeader className="bg-white pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg font-semibold text-slate-800">All Guides</CardTitle>
              <CardDescription>{guides.length} {guides.length === 1 ? "guide" : "guides"} in your library</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map(i => (
                <Skeleton key={i} className="h-44 w-full rounded-lg" />
              ))}
            </div>
          ) : guides.length === 0 ? (
            <div className="py-12 text-center">
              <div className="h-14 w-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
                <BookOpen className="h-7 w-7 text-slate-400" />
              </div>
              <h3 className="text-base font-medium text-slate-800 mb-1">No benefit guides yet</h3>
              <p className="text-sm text-slate-500 mb-6 max-w-sm mx-auto">
                Create a guide to generate a professional, white-labeled employee benefit booklet.
              </p>
              <Button onClick={() => setCreateOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" /> Create your first guide
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {guides.map(guide => {
                const plans = guide.selectedPlans || [];
                const coverages = [...new Set(plans.map(p => p.coverageType))];
                const statusTone =
                  guide.status === "final"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-50"
                    : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100";
                return (
                  <div
                    key={guide.id}
                    className="rounded-lg border border-slate-200/60 bg-white p-5 hover:shadow-sm hover:border-slate-300 transition-all cursor-pointer group relative"
                    onClick={() => navigate(`/benefit-guides/${guide.id}`)}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <Badge variant="secondary" className={`capitalize font-normal ${statusTone}`}>
                        {guide.status}
                      </Badge>
                    </div>

                    <h3 className="font-medium text-slate-900 mb-1 line-clamp-1 group-hover:text-slate-700 transition-colors">
                      {guide.title}
                    </h3>
                    {guide.employerName && (
                      <p className="text-sm text-slate-500 mb-3 line-clamp-1">{guide.employerName}</p>
                    )}

                    {guide.planYear && (
                      <p className="text-xs text-slate-500 mb-2">Plan Year: {guide.planYear}</p>
                    )}

                    {coverages.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-4">
                        {coverages.slice(0, 5).map(ct => (
                          <span key={ct} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                            {coverageLabels[ct] || ct}
                          </span>
                        ))}
                        {coverages.length > 5 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            +{coverages.length - 5}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        {plans.length} plan{plans.length !== 1 ? "s" : ""}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-400 hover:text-red-600"
                          onClick={e => { e.stopPropagation(); setDeleteTarget(guide); }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Benefit Guide</DialogTitle>
            <DialogDescription>
              Give your guide a name to get started. You can fill in the details in the editor.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="guide-title">Guide Title</Label>
              <Input
                id="guide-title"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="e.g., 2025 Employee Benefits Guide"
                className="mt-1.5"
                onKeyDown={e => e.key === "Enter" && createMutation.mutate()}
              />
            </div>
            <div>
              <Label htmlFor="guide-employer">Employer / Group Name</Label>
              <Input
                id="guide-employer"
                value={newEmployer}
                onChange={e => setNewEmployer(e.target.value)}
                placeholder="e.g., Acme Corporation"
                className="mt-1.5"
                onKeyDown={e => e.key === "Enter" && createMutation.mutate()}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Creating…" : "Create Guide"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Guide?</DialogTitle>
            <DialogDescription>
              "{deleteTarget?.title}" will be permanently deleted. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
