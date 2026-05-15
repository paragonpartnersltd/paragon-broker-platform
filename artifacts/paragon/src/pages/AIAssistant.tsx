import { useState, useEffect, useRef, useCallback } from "react";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useUser } from "@clerk/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  Bot, Plus, Send, Trash2, MessageSquare, Sparkles,
  Download, ChevronRight, X, Presentation,
} from "lucide-react";
const _BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

interface Conversation {
  id: number;
  title: string;
  createdAt: string;
}

interface Message {
  id?: number;
  conversationId?: number;
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
  streaming?: boolean;
}

interface SlideData {
  title: string;
  bullets: string[];
  notes?: string;
}

const BASE = `${_BASE_URL}/api`;

async function apiJson<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) throw new Error(await res.text());
  if (res.status === 204) return undefined as T;
  return res.json();
}

function extractSlides(text: string): SlideData[] | null {
  const match = text.match(/```json\s*([\s\S]*?)\s*```/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]);
    if (Array.isArray(parsed.slides)) return parsed.slides;
    if (Array.isArray(parsed)) return parsed;
  } catch {
    return null;
  }
  return null;
}

async function downloadPptx(slides: SlideData[], title: string) {
  const pptxgen = (await import("pptxgenjs")).default;
  const prs = new pptxgen();

  prs.layout = "LAYOUT_WIDE";
  prs.title = title;

  const BRAND_VIOLET = "5333FC";
  const DARK = "1E293B";
  const MID = "475569";
  const WHITE = "FFFFFF";

  slides.forEach((slide, idx) => {
    const s = prs.addSlide();

    if (idx === 0) {
      s.background = { color: BRAND_VIOLET };
      s.addText(slide.title, {
        x: 0.8, y: 2.2, w: 10.5, h: 1.6,
        fontSize: 40, bold: true, color: WHITE,
        align: "center",
      });
      if (slide.bullets?.[0]) {
        s.addText(slide.bullets[0], {
          x: 0.8, y: 3.9, w: 10.5, h: 0.7,
          fontSize: 20, color: "C7D2FE",
          align: "center",
        });
      }
      s.addText("Paragon Partners", {
        x: 0.8, y: 5.8, w: 10.5, h: 0.4,
        fontSize: 12, color: "818CF8",
        align: "center",
      });
    } else {
      s.background = { color: WHITE };
      s.addShape(prs.ShapeType.rect, {
        x: 0, y: 0, w: 13.33, h: 0.08,
        fill: { color: BRAND_VIOLET },
        line: { color: BRAND_VIOLET },
      });

      s.addText(slide.title, {
        x: 0.5, y: 0.3, w: 12.3, h: 0.9,
        fontSize: 28, bold: true, color: DARK,
      });

      if (slide.bullets?.length) {
        const bulletText = slide.bullets.map(b => ({ text: `${b}`, options: { bullet: { type: "bullet" } } }));
        s.addText(bulletText as any, {
          x: 0.7, y: 1.4, w: 11.6, h: 4.6,
          fontSize: 16, color: MID,
          valign: "top",
          lineSpacingMultiple: 1.4,
        });
      }

      s.addText(`${idx + 1}`, {
        x: 12.5, y: 6.9, w: 0.5, h: 0.3,
        fontSize: 10, color: "CBD5E1",
        align: "right",
      });
    }

    if (slide.notes) {
      s.addNotes(slide.notes);
    }
  });

  await prs.writeFile({ fileName: `${title.replace(/[^a-z0-9]/gi, "_")}.pptx` });
}

const PRESENTATION_PROMPT = `Create me a PowerPoint presentation with 8–10 slides for a prospect client.

Client / Prospect Name: {prospect}
Meeting Purpose: {purpose}
Key Notes / Talking Points:
{notes}

Please return a JSON block with a "slides" array. Each slide must have:
- "title": the slide heading
- "bullets": array of 3–5 concise bullet points
- "notes": optional speaker notes

Start with a title slide, end with a Next Steps / CTA slide.`;

export default function AIAssistant() {
  usePageTitle("AI Assistant");
  const { user } = useUser();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [presentMode, setPresentMode] = useState(false);
  const [prospect, setProspect] = useState("");
  const [purpose, setPurpose] = useState("");
  const [presentNotes, setPresentNotes] = useState("");
  const [generatingPptx, setGeneratingPptx] = useState(false);
  const [lastSlides, setLastSlides] = useState<SlideData[] | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    apiJson<Conversation[]>("/anthropic/conversations")
      .then(setConversations)
      .finally(() => setLoadingConvs(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadConversation = useCallback(async (id: number) => {
    setActiveId(id);
    setLoadingMsgs(true);
    setPresentMode(false);
    try {
      const data = await apiJson<{ messages: Message[] }>(`/anthropic/conversations/${id}`);
      setMessages(data.messages);
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  const newConversation = async (title?: string) => {
    const conv = await apiJson<Conversation>("/anthropic/conversations", {
      method: "POST",
      body: JSON.stringify({ title: title || `Chat ${new Date().toLocaleDateString()}` }),
    });
    setConversations(prev => [conv, ...prev]);
    setActiveId(conv.id);
    setMessages([]);
    setSidebarOpen(false);
    return conv;
  };

  const deleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await apiJson(`/anthropic/conversations/${id}`, { method: "DELETE" });
    setConversations(prev => prev.filter(c => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  };

  const sendMessage = async (content: string, convId?: number) => {
    if (!content.trim() || streaming) return;

    let id = convId ?? activeId;
    if (!id) {
      const conv = await newConversation(content.slice(0, 60));
      id = conv.id;
    }

    const userMsg: Message = { role: "user", content };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setStreaming(true);

    const assistantMsg: Message = { role: "assistant", content: "", streaming: true };
    setMessages(prev => [...prev, assistantMsg]);

    abortRef.current = new AbortController();

    try {
      const res = await fetch(`${BASE}/anthropic/conversations/${id}/messages`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
        signal: abortRef.current.signal,
      });

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let full = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.content) {
              full += evt.content;
              setMessages(prev => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", content: full, streaming: true };
                return copy;
              });
            }
            if (evt.done) {
              setMessages(prev => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: "assistant", content: full, streaming: false };
                return copy;
              });
              const slides = extractSlides(full);
              if (slides) setLastSlides(slides);
            }
          } catch {}
        }
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setMessages(prev => {
          const copy = [...prev];
          copy[copy.length - 1] = { role: "assistant", content: "Sorry, something went wrong. Please try again.", streaming: false };
          return copy;
        });
      }
    } finally {
      setStreaming(false);
    }
  };

  const generatePresentation = async () => {
    if (!prospect.trim() || !presentNotes.trim()) return;
    setGeneratingPptx(true);
    setLastSlides(null);

    const title = `${prospect} – Benefits Presentation`;
    let conv: Conversation;
    if (activeId) {
      conv = conversations.find(c => c.id === activeId)!;
    } else {
      conv = await newConversation(title);
    }

    const prompt = PRESENTATION_PROMPT
      .replace("{prospect}", prospect)
      .replace("{purpose}", purpose || "Benefits Proposal")
      .replace("{notes}", presentNotes);

    setPresentMode(false);
    await sendMessage(prompt, conv.id);
    setGeneratingPptx(false);
  };

  const handleDownload = async () => {
    if (!lastSlides) return;
    const title = conversations.find(c => c.id === activeId)?.title ?? "Presentation";
    await downloadPptx(lastSlides, title);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const activeTitle = conversations.find(c => c.id === activeId)?.title;

  return (
    <div className="flex h-[calc(100vh-80px)] -my-7 md:-my-9 -mx-6 md:-mx-10 overflow-hidden">

      {/* Sidebar */}
      <aside className={cn(
        "flex-col border-r border-slate-200 bg-white transition-all duration-200 overflow-hidden",
        sidebarOpen ? "w-64 flex" : "w-0 hidden md:flex md:w-0"
      )} style={{ minWidth: sidebarOpen ? 256 : 0 }}>
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
          <span className="text-sm font-semibold text-slate-700">Conversations</span>
          <Button
            size="icon" variant="ghost"
            className="h-7 w-7 text-slate-400 hover:text-slate-700"
            onClick={() => newConversation()}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
          {loadingConvs ? (
            [1, 2, 3].map(i => <Skeleton key={i} className="h-9 w-full rounded-lg" />)
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6 px-4">No conversations yet. Start one below.</p>
          ) : (
            conversations.map(conv => (
              <button
                key={conv.id}
                onClick={() => loadConversation(conv.id)}
                className={cn(
                  "w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-[13px] text-left transition-colors group",
                  activeId === conv.id
                    ? "bg-[#5333FC]/8 text-[#5333FC] font-medium"
                    : "text-slate-600 hover:bg-slate-50"
                )}
              >
                <MessageSquare className="h-3.5 w-3.5 flex-shrink-0 opacity-60" />
                <span className="flex-1 truncate">{conv.title}</span>
                <Trash2
                  className="h-3.5 w-3.5 flex-shrink-0 opacity-0 group-hover:opacity-40 hover:!opacity-100 hover:text-red-500 transition-opacity"
                  onClick={(e) => deleteConversation(conv.id, e)}
                />
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50/50">

        {/* Top bar */}
        <div className="flex items-center gap-3 px-5 py-3 bg-white border-b border-slate-200 shrink-0">
          <Button
            variant="ghost" size="icon"
            className="h-8 w-8 text-slate-400 hover:text-slate-700 shrink-0"
            onClick={() => setSidebarOpen(o => !o)}
          >
            {sidebarOpen ? <X className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
          </Button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#5333FC]/10 flex items-center justify-center shrink-0">
              <Bot className="h-4 w-4 text-[#5333FC]" />
            </div>
            <div className="min-w-0">
              <span className="text-sm font-semibold text-slate-800 truncate block">
                {activeTitle ?? "Paragon AI"}
              </span>
              <span className="text-[10px] text-slate-400">Powered by Claude Opus</span>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {lastSlides && (
              <Button
                size="sm" variant="outline"
                className="h-8 gap-1.5 text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                onClick={handleDownload}
              >
                <Download className="h-3.5 w-3.5" />
                Download PPTX
              </Button>
            )}
            <Button
              size="sm" variant="outline"
              className={cn(
                "h-8 gap-1.5 text-xs",
                presentMode ? "border-[#5333FC]/30 bg-[#5333FC]/5 text-[#5333FC]" : "text-slate-600"
              )}
              onClick={() => setPresentMode(m => !m)}
            >
              <Presentation className="h-3.5 w-3.5" />
              Create Presentation
            </Button>
            <Button
              size="sm" variant="ghost"
              className="h-8 gap-1.5 text-xs text-slate-500"
              onClick={() => newConversation()}
            >
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </Button>
          </div>
        </div>

        {/* Presentation builder panel */}
        {presentMode && (
          <div className="mx-5 mt-4 bg-white border border-slate-200 rounded-2xl p-5 shrink-0 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="h-4 w-4 text-[#5333FC]" />
              <h3 className="text-sm font-semibold text-slate-800">Presentation Generator</h3>
              <span className="ml-auto text-[10px] text-slate-400 bg-slate-100 rounded-full px-2 py-0.5">Claude Opus · PPTX output</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Prospect / Client Name *</label>
                <Input
                  placeholder="e.g. Acme Corporation"
                  value={prospect}
                  onChange={e => setProspect(e.target.value)}
                  className="h-9 text-sm rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Meeting Purpose</label>
                <Input
                  placeholder="e.g. Annual renewal proposal"
                  value={purpose}
                  onChange={e => setPurpose(e.target.value)}
                  className="h-9 text-sm rounded-lg"
                />
              </div>
            </div>
            <div className="space-y-1.5 mb-4">
              <label className="text-xs font-medium text-slate-600">Key Notes & Talking Points *</label>
              <Textarea
                placeholder={"- 120 employees, medical + dental + vision\n- Renewal increase of 12%, need alternatives\n- Highlight cost-saving voluntary options\n- CEO is focused on mental health benefits"}
                value={presentNotes}
                onChange={e => setPresentNotes(e.target.value)}
                className="text-sm rounded-lg resize-none"
                rows={4}
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                className="bg-[#5333FC] hover:bg-[#4726e8] text-white h-9 px-4 text-sm font-semibold rounded-xl gap-2"
                disabled={!prospect.trim() || !presentNotes.trim() || generatingPptx || streaming}
                onClick={generatePresentation}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generatingPptx ? "Generating…" : "Generate Presentation"}
              </Button>
              <Button variant="ghost" size="sm" className="text-slate-500 h-9" onClick={() => setPresentMode(false)}>
                Cancel
              </Button>
              <p className="text-[11px] text-slate-400 ml-auto">Claude will draft slides — download as .pptx when ready</p>
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5">
          {!activeId && !loadingMsgs && (
            <div className="flex flex-col items-center justify-center h-full text-center pb-20">
              <div className="w-14 h-14 rounded-2xl bg-[#5333FC]/10 flex items-center justify-center mb-5">
                <Bot className="h-7 w-7 text-[#5333FC]" />
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">Paragon AI Assistant</h2>
              <p className="text-slate-400 text-sm max-w-sm mb-8">
                Your AI-powered partner for benefit proposals, presentations, RFP summaries, and client communications.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg w-full">
                {[
                  { label: "Draft a renewal summary for a 200-life group with a 10% increase", icon: Sparkles },
                  { label: "Create a 9-slide benefits presentation for a new prospect", icon: Presentation },
                  { label: "Write a professional email to a carrier requesting better dental rates", icon: MessageSquare },
                  { label: "Summarize the key differences between PPO and HDHP plans for an employer", icon: Bot },
                ].map(({ label, icon: Icon }) => (
                  <button
                    key={label}
                    onClick={() => sendMessage(label)}
                    className="flex items-start gap-3 p-3.5 bg-white border border-slate-200 rounded-xl text-left hover:border-[#5333FC]/30 hover:shadow-sm transition-all group text-sm text-slate-600"
                  >
                    <Icon className="h-4 w-4 text-slate-400 group-hover:text-[#5333FC] mt-0.5 shrink-0 transition-colors" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loadingMsgs && (
            <div className="space-y-4">
              {[1, 2, 3].map(i => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
            </div>
          )}

          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={cn("flex gap-3", msg.role === "user" ? "justify-end" : "justify-start")}
            >
              {msg.role === "assistant" && (
                <div className="w-7 h-7 rounded-lg bg-[#5333FC]/10 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="h-3.5 w-3.5 text-[#5333FC]" />
                </div>
              )}

              <div className={cn(
                "max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed",
                msg.role === "user"
                  ? "bg-[#5333FC] text-white rounded-tr-sm"
                  : "bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-sm"
              )}>
                {msg.role === "assistant" ? (
                  <AssistantMessage content={msg.content} streaming={msg.streaming} />
                ) : (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                )}
              </div>

              {msg.role === "user" && (
                <div className="w-7 h-7 rounded-full bg-slate-200 flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                  {user?.imageUrl
                    ? <img src={user.imageUrl} alt="" className="h-full w-full object-cover" />
                    : <span className="text-[10px] font-semibold text-slate-600">{(user?.firstName?.[0] ?? "") + (user?.lastName?.[0] ?? "")}</span>
                  }
                </div>
              )}
            </div>
          ))}

          {lastSlides && !streaming && (
            <div className="flex justify-start gap-3">
              <div className="w-7 h-7" />
              <Button
                size="sm"
                className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-2 h-9 text-xs font-semibold"
                onClick={handleDownload}
              >
                <Download className="h-3.5 w-3.5" />
                Download PPTX ({lastSlides.length} slides)
              </Button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="px-5 pb-5 pt-2 bg-slate-50/50 shrink-0">
          <div className="flex items-end gap-2.5 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm focus-within:border-[#5333FC]/40 transition-colors">
            <Textarea
              placeholder={streaming ? "Paragon AI is responding…" : "Message Paragon AI… (Shift+Enter for new line)"}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              disabled={streaming}
              className="flex-1 border-none shadow-none resize-none bg-transparent text-sm placeholder:text-slate-400 focus-visible:ring-0 min-h-[20px] max-h-40 p-0"
              rows={1}
            />
            <Button
              size="icon"
              className={cn(
                "h-8 w-8 rounded-xl shrink-0 transition-all",
                input.trim() && !streaming
                  ? "bg-[#5333FC] hover:bg-[#4726e8] text-white"
                  : "bg-slate-100 text-slate-400 cursor-not-allowed"
              )}
              disabled={!input.trim() || streaming}
              onClick={() => sendMessage(input)}
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="text-[10px] text-slate-400 text-center mt-2">
            AI responses may contain errors. Always review before sharing with clients.
          </p>
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ content, streaming }: { content: string; streaming?: boolean }) {
  const slides = extractSlides(content);

  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-3">
      {parts.map((part, i) => {
        if (part.startsWith("```")) {
          const lang = part.match(/```(\w*)/)?.[1] ?? "";
          const code = part.replace(/```\w*\n?/, "").replace(/```$/, "");
          if (lang === "json" && slides) {
            return (
              <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div className="flex items-center gap-1.5 mb-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  <Presentation className="h-3 w-3" />
                  {slides.length} slides structured
                </div>
                <div className="space-y-2">
                  {slides.map((sl, si) => (
                    <div key={si} className="flex items-center gap-2 text-xs text-slate-600">
                      <span className="w-5 h-5 rounded-md bg-[#5333FC]/10 text-[#5333FC] flex items-center justify-center font-bold text-[10px] shrink-0">{si + 1}</span>
                      <span className="font-medium">{sl.title}</span>
                      <ChevronRight className="h-3 w-3 text-slate-300 ml-auto shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <pre key={i} className="bg-slate-900 text-slate-100 rounded-xl p-3 text-xs overflow-x-auto whitespace-pre-wrap">{code}</pre>
          );
        }
        return <p key={i} className="whitespace-pre-wrap">{part}</p>;
      })}
      {streaming && (
        <span className="inline-block w-1.5 h-4 bg-[#5333FC] rounded-sm animate-pulse ml-0.5" />
      )}
    </div>
  );
}
