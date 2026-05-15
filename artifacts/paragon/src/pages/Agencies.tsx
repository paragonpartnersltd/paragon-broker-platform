import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useProfile } from "@/hooks/useProfile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter,
} from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Building2, MapPin, Pencil, Trash2, Upload, X, Lock } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

const API = `${import.meta.env.BASE_URL?.replace(/\/$/, "")}/api`;

interface Agency {
  id: number;
  name: string;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  logoDataUrl: string | null;
  brandPrimary: string | null;
  brandSecondary: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

const BLANK: Omit<Agency, "id" | "createdAt" | "updatedAt"> = {
  name: "",
  street: null,
  city: null,
  state: null,
  zip: null,
  logoDataUrl: null,
  brandPrimary: "#5333FC",
  brandSecondary: "#162130",
  notes: null,
};

function formatAddress(a: Agency) {
  const parts = [a.street, [a.city, a.state].filter(Boolean).join(", "), a.zip].filter(Boolean);
  return parts.join(" • ") || null;
}

function PaletteSwatch({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="w-4 h-4 rounded-full border border-black/10 flex-shrink-0"
        style={{ background: color }}
      />
      <span className="text-[11px] text-slate-500 font-mono">{color}</span>
      <span className="text-[11px] text-slate-400">{label}</span>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <div className="relative">
          <input
            type="color"
            value={value || "#000000"}
            onChange={(e) => onChange(e.target.value)}
            className="sr-only"
            id={`color-${label}`}
          />
          <label
            htmlFor={`color-${label}`}
            className="w-9 h-9 rounded-md border border-slate-200 cursor-pointer block flex-shrink-0 shadow-sm hover:shadow-md transition-shadow"
            style={{ background: value || "#000000" }}
          />
        </div>
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#5333FC"
          className="font-mono text-xs h-9"
          maxLength={7}
        />
      </div>
    </div>
  );
}

export default function Agencies() {
  const { data: profile } = useProfile();
  const isAdmin = profile?.role === "admin";
  const qc = useQueryClient();
  const { toast } = useToast();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Agency | null>(null);
  const [form, setForm] = useState<typeof BLANK>({ ...BLANK });
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: agencies = [], isLoading } = useQuery<Agency[]>({
    queryKey: ["agencies"],
    queryFn: async () => {
      const res = await fetch(`${API}/agencies`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch agencies");
      return res.json();
    },
    enabled: isAdmin,
  });

  const createMutation = useMutation({
    mutationFn: async (body: typeof BLANK) => {
      const res = await fetch(`${API}/agencies`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["agencies"] }); toast({ title: "Agency added" }); closeSheet(); },
    onError: () => toast({ title: "Failed to save", variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Partial<typeof BLANK> }) => {
      const res = await fetch(`${API}/agencies/${id}`, {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["agencies"] }); toast({ title: "Agency updated" }); closeSheet(); },
    onError: () => toast({ title: "Failed to save", variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API}/agencies/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["agencies"] }); toast({ title: "Agency deleted" }); },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });

  function openNew() {
    setEditing(null);
    setForm({ ...BLANK });
    setSheetOpen(true);
  }

  function openEdit(a: Agency) {
    setEditing(a);
    setForm({
      name: a.name,
      street: a.street,
      city: a.city,
      state: a.state,
      zip: a.zip,
      logoDataUrl: a.logoDataUrl,
      brandPrimary: a.brandPrimary || "#5333FC",
      brandSecondary: a.brandSecondary || "#162130",
      notes: a.notes,
    });
    setSheetOpen(true);
  }

  function closeSheet() { setSheetOpen(false); setEditing(null); setSaving(false); }

  function setF<K extends keyof typeof BLANK>(k: K, v: (typeof BLANK)[K]) {
    setForm((p) => ({ ...p, [k]: v }));
  }

  function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setF("logoDataUrl", (ev.target?.result as string) || null);
    reader.readAsDataURL(file);
  }

  async function handleSave() {
    if (!form.name.trim()) { toast({ title: "Agency name is required", variant: "destructive" }); return; }
    setSaving(true);
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, body: form });
    } else {
      await createMutation.mutateAsync(form);
    }
    setSaving(false);
  }

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center">
        <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center">
          <Lock className="h-6 w-6 text-slate-400" />
        </div>
        <div>
          <p className="font-semibold text-slate-800 text-lg">Admin access required</p>
          <p className="text-sm text-slate-500 mt-1">Only master users can manage agency accounts.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Admin"
        title="Agencies"
        description="Manage the agencies using Paragon. Visible only to you."
        action={
          <Button onClick={openNew} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Agency
          </Button>
        }
      />

      {/* Empty */}
      {!isLoading && agencies.length === 0 && (
        <div
          onClick={openNew}
          className="border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-4 py-20 cursor-pointer hover:border-[#5333FC]/50 hover:bg-[#5333FC]/[0.01] transition-all group"
        >
          <div className="w-14 h-14 rounded-full bg-slate-100 group-hover:bg-[#5333FC]/10 flex items-center justify-center transition-colors">
            <Building2 className="h-6 w-6 text-slate-400 group-hover:text-[#5333FC] transition-colors" />
          </div>
          <div className="text-center">
            <p className="font-semibold text-slate-700">No agencies yet</p>
            <p className="text-sm text-slate-400 mt-1">Click to add your first agency</p>
          </div>
        </div>
      )}

      {/* Loading */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {/* Cards */}
      {!isLoading && agencies.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {agencies.map((a) => {
            const addr = formatAddress(a);
            const primary = a.brandPrimary || "#5333FC";
            const secondary = a.brandSecondary || "#162130";
            return (
              <div
                key={a.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all group"
              >
                {/* Brand bar */}
                <div className="h-1.5 w-full flex">
                  <div className="flex-1" style={{ background: primary }} />
                  <div className="flex-1" style={{ background: secondary }} />
                </div>

                {/* Card body */}
                <div className="p-5 space-y-4">
                  {/* Logo + name row */}
                  <div className="flex items-start gap-3">
                    {a.logoDataUrl ? (
                      <img
                        src={a.logoDataUrl}
                        alt={a.name}
                        className="w-12 h-12 rounded-xl object-contain border border-slate-100 bg-slate-50 flex-shrink-0"
                      />
                    ) : (
                      <div
                        className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 text-white font-bold text-lg"
                        style={{ background: primary }}
                      >
                        {a.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 truncate text-[15px]">{a.name}</p>
                      {addr && (
                        <p className="text-xs text-slate-500 mt-0.5 flex items-start gap-1">
                          <MapPin className="h-3 w-3 mt-0.5 flex-shrink-0" />
                          <span className="line-clamp-2">{addr}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Brand palette */}
                  <div className="flex flex-col gap-1.5">
                    <PaletteSwatch color={primary} label="Primary" />
                    <PaletteSwatch color={secondary} label="Secondary" />
                  </div>

                  {/* Notes */}
                  {a.notes && (
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 border-t border-slate-100 pt-3">{a.notes}</p>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-2 border-t border-slate-100 pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(a)}
                      className="h-7 px-2.5 text-xs text-slate-500 hover:text-slate-900"
                    >
                      <Pencil className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2.5 text-xs text-red-400 hover:text-red-600 hover:bg-red-50 ml-auto"
                        >
                          <Trash2 className="h-3 w-3 mr-1" />
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete {a.name}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This will permanently remove this agency and all its info. This cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-red-600 hover:bg-red-700 text-white"
                            onClick={() => deleteMutation.mutate(a.id)}
                          >
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add card (ghost) */}
          <button
            onClick={openNew}
            className="border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-3 min-h-[200px] text-slate-400 hover:border-[#5333FC]/50 hover:text-[#5333FC] hover:bg-[#5333FC]/[0.01] transition-all group"
          >
            <div className="w-10 h-10 rounded-full border-2 border-dashed border-slate-200 group-hover:border-[#5333FC]/40 flex items-center justify-center transition-colors">
              <Plus className="h-4 w-4" />
            </div>
            <span className="text-xs font-medium">Add Agency</span>
          </button>
        </div>
      )}

      {/* Add / Edit Sheet */}
      <Sheet open={sheetOpen} onOpenChange={(o) => !o && closeSheet()}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader className="pb-4 border-b border-slate-100">
            <SheetTitle>{editing ? "Edit Agency" : "Add Agency"}</SheetTitle>
          </SheetHeader>

          <div className="space-y-5 py-5">
            {/* Logo */}
            <div className="space-y-2">
              <Label className="text-xs">Logo</Label>
              <div className="flex items-center gap-3">
                {form.logoDataUrl ? (
                  <div className="relative">
                    <img
                      src={form.logoDataUrl}
                      alt="Logo preview"
                      className="w-16 h-16 rounded-xl object-contain border border-slate-200 bg-slate-50"
                    />
                    <button
                      onClick={() => setF("logoDataUrl", null)}
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-white border border-slate-200 rounded-full flex items-center justify-center shadow-sm hover:bg-red-50 transition-colors"
                    >
                      <X className="h-2.5 w-2.5 text-slate-400" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-200 flex items-center justify-center cursor-pointer hover:border-[#5333FC]/50 transition-colors"
                    style={{ background: form.brandPrimary || "#5333FC" }}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload className="h-5 w-5 text-white/60" />
                  </div>
                )}
                <div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileRef.current?.click()}
                    className="text-xs h-8"
                  >
                    <Upload className="h-3 w-3 mr-1.5" />
                    {form.logoDataUrl ? "Replace" : "Upload"} Logo
                  </Button>
                  <p className="text-[11px] text-slate-400 mt-1">PNG, JPG, SVG — any size</p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoFile}
                />
              </div>
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-xs">Agency Name <span className="text-red-400">*</span></Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setF("name", e.target.value)}
                placeholder="Acme Insurance Group"
                className="h-9"
              />
            </div>

            {/* Address */}
            <div className="space-y-3">
              <Label className="text-xs text-slate-600">Address</Label>
              <Input
                value={form.street || ""}
                onChange={(e) => setF("street", e.target.value || null)}
                placeholder="Street address"
                className="h-9"
              />
              <div className="grid grid-cols-5 gap-2">
                <Input
                  value={form.city || ""}
                  onChange={(e) => setF("city", e.target.value || null)}
                  placeholder="City"
                  className="h-9 col-span-3"
                />
                <Input
                  value={form.state || ""}
                  onChange={(e) => setF("state", e.target.value || null)}
                  placeholder="ST"
                  className="h-9 col-span-1 uppercase"
                  maxLength={2}
                />
                <Input
                  value={form.zip || ""}
                  onChange={(e) => setF("zip", e.target.value || null)}
                  placeholder="ZIP"
                  className="h-9 col-span-1"
                  maxLength={10}
                />
              </div>
            </div>

            {/* Brand colors */}
            <div className="space-y-3">
              <Label className="text-xs text-slate-600">Brand Palette</Label>
              <div className="grid grid-cols-2 gap-4">
                <ColorField
                  label="Primary"
                  value={form.brandPrimary || ""}
                  onChange={(v) => setF("brandPrimary", v)}
                />
                <ColorField
                  label="Secondary"
                  value={form.brandSecondary || ""}
                  onChange={(v) => setF("brandSecondary", v)}
                />
              </div>
              {/* Preview bar */}
              <div className="h-2 rounded-full flex overflow-hidden border border-black/5">
                <div className="flex-1" style={{ background: form.brandPrimary || "#5333FC" }} />
                <div className="flex-1" style={{ background: form.brandSecondary || "#162130" }} />
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="notes" className="text-xs">Notes</Label>
              <Textarea
                id="notes"
                value={form.notes || ""}
                onChange={(e) => setF("notes", e.target.value || null)}
                placeholder="Key contacts, renewal dates, special terms…"
                rows={3}
                className="text-sm resize-none"
              />
            </div>
          </div>

          <SheetFooter className={cn("flex gap-2 border-t border-slate-100 pt-4", editing ? "justify-between" : "justify-end")}>
            {editing && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button type="button" variant="ghost" size="sm" className="text-red-400 hover:text-red-600 hover:bg-red-50 text-xs">
                    <Trash2 className="h-3.5 w-3.5 mr-1" />
                    Delete Agency
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete {editing.name}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently remove this agency. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-red-600 hover:bg-red-700 text-white"
                      onClick={() => { deleteMutation.mutate(editing.id); closeSheet(); }}
                    >
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={closeSheet} className="text-xs">Cancel</Button>
              <Button
                type="button"
                size="sm"
                disabled={saving || !form.name.trim()}
                onClick={handleSave}
                className="bg-[#5333FC] hover:bg-[#4326e0] text-white text-xs"
              >
                {saving ? "Saving…" : editing ? "Save Changes" : "Add Agency"}
              </Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
