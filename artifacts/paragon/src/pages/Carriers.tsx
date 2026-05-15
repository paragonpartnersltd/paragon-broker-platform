import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@clerk/react";
import {
  Trash2, Upload, Building2, Mail, Plus, Pencil,
  FileText, Download, File, FileSpreadsheet, BookOpen, DollarSign, FolderOpen,
  Sparkles, Loader2
} from "lucide-react";
import { useCarrierLogos, useCarrierLogoMutations, CarrierLogo } from "@/lib/carrierLogosApi";
import { useCarrierContacts, useCarrierContactMutations, CarrierContact } from "@/lib/carrierContactsApi";
import { useCarrierDocuments, useCarrierDocumentMutations, downloadCarrierDocument, parseDocumentMeta, CarrierDocumentMeta } from "@/lib/carrierDocumentsApi";

const CATEGORIES: { value: string; label: string; icon: React.ReactNode }[] = [
  { value: "bonus",                   label: "Bonus",                   icon: <DollarSign className="h-3.5 w-3.5" /> },
  { value: "commission_schedule",     label: "Commission Schedule",     icon: <DollarSign className="h-3.5 w-3.5" /> },
  { value: "enrollment_form",         label: "Enrollment Form",         icon: <FileText className="h-3.5 w-3.5" /> },
  { value: "network_guide",           label: "Network Guide",           icon: <FolderOpen className="h-3.5 w-3.5" /> },
  { value: "producer_guide",          label: "Producer Guide",          icon: <BookOpen className="h-3.5 w-3.5" /> },
  { value: "underwriting_guidelines", label: "Underwriting Guidelines", icon: <File className="h-3.5 w-3.5" /> },
  { value: "other",                   label: "Other",                   icon: <File className="h-3.5 w-3.5" /> },
];

function categoryLabel(v: string) {
  return CATEGORIES.find(c => c.value === v)?.label ?? v;
}

function categoryBadgeColor(v: string): string {
  const map: Record<string, string> = {
    bonus:                   "bg-amber-50 text-amber-700 border border-amber-100",
    commission_schedule:     "bg-emerald-50 text-emerald-700 border border-emerald-100",
    enrollment_form:         "bg-blue-50 text-blue-700 border border-blue-100",
    network_guide:           "bg-cyan-50 text-cyan-700 border border-cyan-100",
    producer_guide:          "bg-violet-50 text-violet-700 border border-violet-100",
    underwriting_guidelines: "bg-rose-50 text-rose-700 border border-rose-100",
    other:                   "bg-slate-100 text-slate-600 border border-slate-200",
  };
  return map[v] ?? "bg-slate-100 text-slate-600 border border-slate-200";
}

const CONTACT_TYPE_META: Record<string, { label: string; color: string }> = {
  billing:     { label: "Billing",     color: "bg-orange-50 text-orange-700 border border-orange-100" },
  claims:      { label: "Claims",      color: "bg-red-50 text-red-700 border border-red-100" },
  eligibility: { label: "Eligibility", color: "bg-teal-50 text-teal-700 border border-teal-100" },
  quoting:     { label: "Quoting",     color: "bg-blue-50 text-blue-700 border border-blue-100" },
  renewal:     { label: "Renewal",     color: "bg-violet-50 text-violet-700 border border-violet-100" },
};

function contactTypeBadge(dept: string) {
  const meta = CONTACT_TYPE_META[dept.toLowerCase()] ?? { label: dept, color: "bg-slate-100 text-slate-700" };
  return (
    <span className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full ${meta.color}`}>
      {meta.label}
    </span>
  );
}

function fileIcon(mime: string) {
  if (mime.includes("pdf")) return <FileText className="h-4 w-4 text-red-500" />;
  if (mime.includes("sheet") || mime.includes("excel") || mime.includes("csv")) return <FileSpreadsheet className="h-4 w-4 text-green-600" />;
  if (mime.includes("word") || mime.includes("document")) return <FileText className="h-4 w-4 text-blue-600" />;
  return <File className="h-4 w-4 text-muted-foreground" />;
}

export default function Carriers() {
  // ── Logos ────────────────────────────────────────────────────────────────────
  const { logos } = useCarrierLogos();
  const { upsert, remove: removeLogo } = useCarrierLogoMutations();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docFileInputRef = useRef<HTMLInputElement>(null);

  const [newName, setNewName] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const url = ev.target?.result as string;
      setPreviewUrl(url);
      setPendingFile(url);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleAddLogo() {
    if (!newName.trim() || !pendingFile) {
      toast({ title: "Please enter a carrier name and select a logo image.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      await upsert.mutateAsync({ carrierName: newName.trim(), logoDataUrl: pendingFile });
      toast({ title: `Logo saved for ${newName.trim()}` });
      setNewName(""); setPreviewUrl(null); setPendingFile(null);
    } catch {
      toast({ title: "Failed to save logo", variant: "destructive" });
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteLogo(logo: CarrierLogo) {
    try {
      await removeLogo.mutateAsync(logo.id);
      toast({ title: `Removed logo for ${logo.carrierName}` });
    } catch {
      toast({ title: "Failed to remove logo", variant: "destructive" });
    }
  }

  // ── Carrier Contacts ─────────────────────────────────────────────────────────
  const { data: contacts = [], isLoading: loadingContacts } = useCarrierContacts();
  const { create: createContact, update: updateContact, remove: removeContact } = useCarrierContactMutations();

  const [contactDialog, setContactDialog] = useState<{ open: boolean; editing: CarrierContact | null }>({ open: false, editing: null });
  const [cfCarrier, setCfCarrier] = useState("");
  const [cfName, setCfName] = useState("");
  const [cfEmail, setCfEmail] = useState("");
  const [cfDept, setCfDept] = useState("quoting");
  const [cfNotes, setCfNotes] = useState("");

  function openAddContact() {
    setCfCarrier(""); setCfName(""); setCfEmail(""); setCfDept("quoting"); setCfNotes("");
    setContactDialog({ open: true, editing: null });
  }
  function openEditContact(c: CarrierContact) {
    setCfCarrier(c.carrierName); setCfName(c.contactName ?? ""); setCfEmail(c.email); setCfDept(c.department); setCfNotes(c.notes ?? "");
    setContactDialog({ open: true, editing: c });
  }

  async function handleSaveContact() {
    if (!cfCarrier.trim() || !cfEmail.trim()) {
      toast({ title: "Carrier name and email are required.", variant: "destructive" }); return;
    }
    try {
      if (contactDialog.editing) {
        await updateContact.mutateAsync({ id: contactDialog.editing.id, carrierName: cfCarrier, contactName: cfName || null, email: cfEmail, department: cfDept, notes: cfNotes || null });
        toast({ title: "Contact updated." });
      } else {
        await createContact.mutateAsync({ carrierName: cfCarrier, contactName: cfName || null, email: cfEmail, department: cfDept, notes: cfNotes || null });
        toast({ title: `Contact added for ${cfCarrier}.` });
      }
      setContactDialog({ open: false, editing: null });
    } catch {
      toast({ title: "Failed to save contact.", variant: "destructive" });
    }
  }

  async function handleDeleteContact(c: CarrierContact) {
    try {
      await removeContact.mutateAsync(c.id);
      toast({ title: `Removed contact ${c.email}` });
    } catch {
      toast({ title: "Failed to delete contact.", variant: "destructive" });
    }
  }

  // ── Carrier Documents ────────────────────────────────────────────────────────
  const { data: documents = [], isLoading: loadingDocs } = useCarrierDocuments();
  const { create: createDoc, remove: removeDoc } = useCarrierDocumentMutations();
  const { getToken } = useAuth();

  const [docDialog, setDocDialog] = useState(false);
  const [ddCarrier, setDdCarrier] = useState("");
  const [ddTitle, setDdTitle] = useState("");
  const [ddCategory, setDdCategory] = useState("enrollment_form");
  const [ddNotes, setDdNotes] = useState("");
  const [ddFile, setDdFile] = useState<{ name: string; mime: string; data: string } | null>(null);
  const [docUploading, setDocUploading] = useState(false);
  const [docParseLoading, setDocParseLoading] = useState(false);
  const [aiSuggested, setAiSuggested] = useState(false);
  const [docSearch, setDocSearch] = useState("");
  const [docCategoryFilter, setDocCategoryFilter] = useState<string | null>(null);

  async function handleDocFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast({ title: "File too large. Maximum size is 15 MB.", variant: "destructive" });
      e.target.value = ""; return;
    }
    const mime = file.type || "application/octet-stream";
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const data = ev.target?.result as string;
      setDdFile({ name: file.name, mime, data });
      setAiSuggested(false);
      setDocParseLoading(true);
      try {
        const token = await getToken();
        const meta = await parseDocumentMeta(file.name, mime, token);
        if (meta.carrierName) setDdCarrier(meta.carrierName);
        if (meta.title) setDdTitle(meta.title);
        setDdCategory(meta.category || "enrollment_form");
        setAiSuggested(true);
      } catch {
        if (!ddTitle) setDdTitle(file.name.replace(/\.[^.]+$/, ""));
      } finally {
        setDocParseLoading(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleSaveDoc() {
    if (!ddCarrier.trim() || !ddTitle.trim() || !ddFile) {
      toast({ title: "Carrier name, title, and file are required.", variant: "destructive" }); return;
    }
    setDocUploading(true);
    try {
      await createDoc.mutateAsync({
        carrierName: ddCarrier.trim(),
        title: ddTitle.trim(),
        category: ddCategory,
        fileName: ddFile.name,
        mimeType: ddFile.mime,
        fileData: ddFile.data,
        notes: ddNotes.trim() || null,
      });
      toast({ title: `Document "${ddTitle}" saved.` });
      setDocDialog(false);
      setDdCarrier(""); setDdTitle(""); setDdCategory("other"); setDdNotes(""); setDdFile(null);
    } catch {
      toast({ title: "Failed to save document.", variant: "destructive" });
    } finally {
      setDocUploading(false);
    }
  }

  async function handleDeleteDoc(doc: CarrierDocumentMeta) {
    try {
      await removeDoc.mutateAsync(doc.id);
      toast({ title: `Removed "${doc.title}"` });
    } catch {
      toast({ title: "Failed to delete document.", variant: "destructive" });
    }
  }

  const filteredDocs = documents.filter(d => {
    if (docCategoryFilter && d.category !== docCategoryFilter) return false;
    if (!docSearch) return true;
    return (
      d.carrierName.toLowerCase().includes(docSearch.toLowerCase()) ||
      d.title.toLowerCase().includes(docSearch.toLowerCase()) ||
      categoryLabel(d.category).toLowerCase().includes(docSearch.toLowerCase())
    );
  });

  // Group documents by carrier
  const docsByCarrier = filteredDocs.reduce<Record<string, CarrierDocumentMeta[]>>((acc, d) => {
    if (!acc[d.carrierName]) acc[d.carrierName] = [];
    acc[d.carrierName].push(d);
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.1em] mb-1.5">Operations</p>
          <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-none">Carrier Info</h1>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed max-w-xl">
            Manage carrier logos, eligibility contacts, and carrier documents — forms, producer guides, commission schedules, and more.
          </p>
        </div>
      </div>

      <Tabs defaultValue="logos">
        <TabsList>
          <TabsTrigger value="logos">Logos</TabsTrigger>
          <TabsTrigger value="contacts">
            Contacts
            {contacts.length > 0 && <Badge variant="secondary" className="ml-2 text-xs">{contacts.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="documents">
            Documents
            {documents.length > 0 && <Badge variant="secondary" className="ml-2 text-xs">{documents.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        {/* ── Logos ─────────────────────────────────────────────────────────── */}
        <TabsContent value="logos" className="space-y-5 mt-5">
          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Add or Update a Logo</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="flex-1 space-y-2 w-full">
                  <Input placeholder="Carrier name (e.g. Blue Cross Blue Shield of Arizona)" value={newName} onChange={e => setNewName(e.target.value)} />
                  <div className="flex items-center gap-3">
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelect} />
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="h-4 w-4 mr-1.5" />
                      {previewUrl ? "Change Image" : "Select Logo Image"}
                    </Button>
                    {previewUrl && <img src={previewUrl} alt="preview" className="h-9 max-w-[120px] object-contain rounded border border-slate-200 bg-white p-1" />}
                  </div>
                </div>
                <Button onClick={handleAddLogo} disabled={uploading || !newName.trim() || !pendingFile} className="shrink-0">
                  {uploading ? "Saving..." : "Save Logo"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/60 shadow-sm">
            <CardHeader className="bg-white pb-4 border-b border-slate-100">
              <CardTitle className="text-lg font-medium text-slate-800">Logo Library ({logos.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              {logos.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Building2 className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">No carrier logos yet.</p>
                </div>
              ) : (
                <div className="divide-y">
                  {logos.map(logo => (
                    <div key={logo.id} className="flex items-center justify-between py-3 gap-4">
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="h-10 w-28 shrink-0 flex items-center justify-center bg-white border border-slate-100 rounded p-1">
                          <img src={logo.logoDataUrl} alt={logo.carrierName} className="max-h-full max-w-full object-contain" />
                        </div>
                        <span className="text-sm font-medium truncate">{logo.carrierName}</span>
                      </div>
                      <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive shrink-0" onClick={() => handleDeleteLogo(logo)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Contacts ──────────────────────────────────────────────────────── */}
        <TabsContent value="contacts" className="space-y-5 mt-5">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground max-w-xl">
              Carrier contacts by type — Quoting, Renewal, Eligibility, Billing, and Claims. Eligibility contacts are auto-filled when requesting carrier updates after a Membership Audit.
            </p>
            <Button onClick={openAddContact} className="shrink-0 gap-2">
              <Plus className="h-4 w-4" /> Add Contact
            </Button>
          </div>
          <Card className="border-slate-200/60 shadow-sm">
            <CardContent className="p-0">
              {loadingContacts ? (
                <div className="py-12 text-center text-muted-foreground text-sm">Loading…</div>
              ) : contacts.length === 0 ? (
                <div className="text-center py-14 text-muted-foreground">
                  <Mail className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium">No eligibility contacts yet.</p>
                  <p className="text-xs mt-1">Add carrier inboxes so Paragon can pre-fill update requests.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                    <TableRow>
                      <TableHead className="px-6 py-4 font-medium">Carrier</TableHead>
                      <TableHead className="px-6 py-4 font-medium">Contact Name</TableHead>
                      <TableHead className="px-6 py-4 font-medium">Email</TableHead>
                      <TableHead className="px-6 py-4 font-medium">Type</TableHead>
                      <TableHead className="px-6 py-4 font-medium">Notes</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {contacts.map(c => (
                      <TableRow key={c.id} className="bg-white hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-medium">{c.carrierName}</TableCell>
                        <TableCell className="text-muted-foreground">{c.contactName ?? "—"}</TableCell>
                        <TableCell><a href={`mailto:${c.email}`} className="text-primary hover:underline text-sm">{c.email}</a></TableCell>
                        <TableCell>{contactTypeBadge(c.department)}</TableCell>
                        <TableCell className="text-muted-foreground text-sm max-w-[200px] truncate">{c.notes ?? "—"}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditContact(c)}><Pencil className="h-3.5 w-3.5" /></Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteContact(c)}><Trash2 className="h-3.5 w-3.5" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Documents ─────────────────────────────────────────────────────── */}
        <TabsContent value="documents" className="space-y-5 mt-5">
          <div className="flex items-center gap-3 justify-between flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <Input
                placeholder="Search by carrier, title, or category…"
                value={docSearch}
                onChange={e => setDocSearch(e.target.value)}
                className="max-w-sm"
              />
            </div>
            <Button onClick={() => {
              setDdCarrier(""); setDdTitle(""); setDdCategory("enrollment_form"); setDdNotes(""); setDdFile(null); setAiSuggested(false);
              setDocDialog(true);
            }} className="shrink-0 gap-2">
              <Plus className="h-4 w-4" /> Upload Document
            </Button>
          </div>

          {/* Category filter chips */}
          <div className="flex flex-wrap gap-2 items-center">
            <span className="text-xs text-muted-foreground font-medium">Filter:</span>
            <button
              onClick={() => setDocCategoryFilter(null)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
                docCategoryFilter === null
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-muted-foreground border-border hover:border-foreground hover:text-foreground"
              }`}
            >
              All
            </button>
            {CATEGORIES.map(c => {
              const active = docCategoryFilter === c.value;
              return (
                <button
                  key={c.value}
                  onClick={() => setDocCategoryFilter(active ? null : c.value)}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${
                    active
                      ? `${categoryBadgeColor(c.value)} border-transparent ring-1 ring-offset-1 ring-current`
                      : `bg-background text-muted-foreground border-border hover:${categoryBadgeColor(c.value)} hover:border-transparent`
                  }`}
                >
                  {c.icon} {c.label}
                </button>
              );
            })}
          </div>

          {loadingDocs ? (
            <div className="py-12 text-center text-muted-foreground text-sm">Loading…</div>
          ) : Object.keys(docsByCarrier).length === 0 ? (
            <Card className="border-slate-200/60 shadow-sm">
              <CardContent className="text-center py-16 text-muted-foreground">
                <FileText className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <p className="text-sm font-medium">{docSearch ? "No documents match your search." : "No documents uploaded yet."}</p>
                {!docSearch && <p className="text-xs mt-1">Upload forms, producer guides, commission schedules, and more.</p>}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {Object.entries(docsByCarrier).sort(([a], [b]) => a.localeCompare(b)).map(([carrier, docs]) => (
                <Card key={carrier} className="border-slate-200/60 shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      {carrier}
                      <Badge variant="outline" className="ml-1 text-xs font-normal">{docs.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader className="text-xs text-slate-500 uppercase bg-slate-50/50 border-b border-slate-100">
                        <TableRow>
                          <TableHead className="w-8" />
                          <TableHead className="px-6 py-4 font-medium">Title</TableHead>
                          <TableHead className="px-6 py-4 font-medium">Category</TableHead>
                          <TableHead className="px-6 py-4 font-medium">File</TableHead>
                          <TableHead className="px-6 py-4 font-medium">Notes</TableHead>
                          <TableHead className="px-6 py-4 font-medium">Added</TableHead>
                          <TableHead className="w-20" />
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-slate-100">
                        {docs.map(doc => (
                          <TableRow key={doc.id} className="bg-white hover:bg-slate-50/70 transition-colors">
                            <TableCell>{fileIcon(doc.mimeType)}</TableCell>
                            <TableCell className="font-medium">{doc.title}</TableCell>
                            <TableCell>
                              <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${categoryBadgeColor(doc.category)}`}>
                                {categoryLabel(doc.category)}
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-sm max-w-[160px] truncate">{doc.fileName}</TableCell>
                            <TableCell className="text-muted-foreground text-sm max-w-[180px] truncate">{doc.notes ?? "—"}</TableCell>
                            <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                              {new Date(doc.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost" size="icon" className="h-7 w-7"
                                  title="Download"
                                  onClick={async () => {
                                    const token = await getToken();
                                    downloadCarrierDocument(doc.id, doc.fileName, token);
                                  }}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDeleteDoc(doc)}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ── Add/Edit Contact Dialog ───────────────────────────────────────────── */}
      <Dialog open={contactDialog.open} onOpenChange={o => setContactDialog(d => ({ ...d, open: o }))}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{contactDialog.editing ? "Edit Contact" : "Add Eligibility Contact"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <label className="text-sm font-medium">Carrier Name <span className="text-destructive">*</span></label>
              <Input placeholder="e.g. UnitedHealthcare" value={cfCarrier} onChange={e => setCfCarrier(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Contact Name</label>
              <Input placeholder="e.g. UHC Eligibility Team" value={cfName} onChange={e => setCfName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Email <span className="text-destructive">*</span></label>
              <Input type="email" placeholder="eligibility@uhc.com" value={cfEmail} onChange={e => setCfEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Contact Type</label>
              <Select value={cfDept} onValueChange={setCfDept}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="billing">Billing</SelectItem>
                  <SelectItem value="claims">Claims</SelectItem>
                  <SelectItem value="eligibility">Eligibility</SelectItem>
                  <SelectItem value="quoting">Quoting</SelectItem>
                  <SelectItem value="renewal">Renewal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Notes</label>
              <Input placeholder="Optional — e.g. group #, turnaround time" value={cfNotes} onChange={e => setCfNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContactDialog({ open: false, editing: null })}>Cancel</Button>
            <Button onClick={handleSaveContact} disabled={createContact.isPending || updateContact.isPending}>
              {contactDialog.editing ? "Save Changes" : "Add Contact"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Upload Document Dialog ────────────────────────────────────────────── */}
      <Dialog open={docDialog} onOpenChange={setDocDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-primary" /> Upload Carrier Document
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            {aiSuggested && (
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                AI pre-filled carrier, title, and category from your file — review and adjust as needed.
              </div>
            )}
            <div className="space-y-1">
              <label className="text-sm font-medium flex items-center gap-1.5">
                Carrier Name <span className="text-destructive">*</span>
                {docParseLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </label>
              <Input placeholder="e.g. UnitedHealthcare" value={ddCarrier} onChange={e => { setDdCarrier(e.target.value); setAiSuggested(false); }} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium flex items-center gap-1.5">
                Document Title <span className="text-destructive">*</span>
                {docParseLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </label>
              <Input placeholder="e.g. 2025 Producer Guide" value={ddTitle} onChange={e => { setDdTitle(e.target.value); setAiSuggested(false); }} />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium flex items-center gap-1.5">
                Category
                {docParseLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
              </label>
              <Select value={ddCategory} onValueChange={v => { setDdCategory(v); setAiSuggested(false); }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map(c => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">File <span className="text-destructive">*</span></label>
              <input ref={docFileInputRef} type="file" className="hidden" onChange={handleDocFileSelect} />
              <div
                className="flex items-center gap-3 rounded-md border border-dashed p-3 cursor-pointer hover:bg-muted/40 transition-colors"
                onClick={() => docFileInputRef.current?.click()}
              >
                {ddFile ? (
                  <>
                    {fileIcon(ddFile.mime)}
                    <span className="text-sm truncate">{ddFile.name}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-sm text-muted-foreground">Click to select a file (max 15 MB)</span>
                  </>
                )}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Notes</label>
              <Input placeholder="Optional — year, version, coverage line…" value={ddNotes} onChange={e => setDdNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocDialog(false)}>Cancel</Button>
            <Button onClick={handleSaveDoc} disabled={docUploading || !ddCarrier.trim() || !ddTitle.trim() || !ddFile} className="gap-2">
              {docUploading ? "Saving…" : <><Upload className="h-4 w-4" /> Save Document</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
