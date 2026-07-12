"use client";
import { useState, useRef, useEffect, Suspense } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter, useSearchParams } from "next/navigation";
import { createSSEConnection, submitFeedback, saveQaRecord } from "@/lib/api";
import Navbar from "@/components/layout/Navbar";
import { Send, Plus, X, ThumbsUp, ThumbsDown, Copy, MessageSquare, Trash2 } from "lucide-react";

const EXAMPLES = [
  "钻时异常的原因有哪些？如何判断？",
  "ATSJ09日报表怎么填写？",
  "什么是气测录井？它的工作原理是什么？",
  "防喷器试压的标准步骤是什么？",
];

interface Message { role: "user" | "ai"; content: string; sources?: { docTitle: string; score: number }[]; intent?: string; confidence?: number; recordId?: number; feedback?: string; }
interface Reasoning { intent: string; confidence: number; subQuestions: string[]; kgNodes: { label: string; type: string }[]; kgEdges: { from: number; to: number; relation: string }[]; sources: { title: string; score: number }[]; }
interface Session { id: string; title: string; messages: Message[]; updatedAt: number; }

function getTruncatedTitle(text: string, maxLen = 25): string {
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

function getSessionKey(username: string): string {
  return `geolog_sessions_${username}`;
}

function loadSessions(username: string): Session[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(getSessionKey(username)) || "[]"); } catch { return []; }
}

function saveSessions(username: string, sessions: Session[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(getSessionKey(username), JSON.stringify(sessions.slice(0, 50)));
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="h-screen flex items-center justify-center text-sm text-[#A1A1AA]">加载中...</div>}>
      <ChatContent />
    </Suspense>
  );
}

function ChatContent() {
  const { user, isLoggedIn, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const streamingRef = useRef(false); // sync guard
  const [reasoning, setReasoning] = useState<Reasoning | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load saved sessions on mount
  // Pre-fill input from URL ?q= param
  useEffect(() => {
    const q = searchParams.get("q");
    if (q) setInput(q);
  }, [searchParams]);

  useEffect(() => {
    if (!user) return;
    // One-time migration: move old shared sessions to admin user
    if (typeof window !== "undefined" && localStorage.getItem("geolog_sessions_migrated") !== "1") {
      const oldSessions = localStorage.getItem("geolog_sessions");
      if (oldSessions) {
        localStorage.setItem("geolog_sessions_系统管理员", oldSessions);
        localStorage.removeItem("geolog_sessions");
      }
      localStorage.setItem("geolog_sessions_migrated", "1");
    }
    const saved = loadSessions(user.username);
    setSessions(saved);
    if (saved.length > 0) {
      setActiveId(saved[0].id);
      setMessages(saved[0].messages);
    }
  }, [user]);

  // Save sessions whenever messages or activeId changes
  useEffect(() => {
    if (!activeId || messages.length === 0 || !user) return;
    setSessions(prev => {
      const idx = prev.findIndex(s => s.id === activeId);
      const updated: Session = {
        id: activeId,
        title: getTruncatedTitle(messages[0]?.content || "新对话"),
        messages,
        updatedAt: Date.now(),
      };
      const next = idx >= 0
        ? [updated, ...prev.filter(s => s.id !== activeId)]
        : [updated, ...prev];
      saveSessions(user.username, next);
      return next;
    });
  }, [messages, activeId, user]);

  useEffect(() => { messagesEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, streaming]);

  if (loading) return <div className="h-screen flex items-center justify-center text-sm text-[#A1A1AA]">加载中...</div>;
  if (!isLoggedIn) { router.push("/login"); return null; }

  function newSession() {
    setMessages([]);
    setReasoning(null);
    setStreaming("");
    setIsStreaming(false);
    const id = Date.now().toString();
    setActiveId(id);
    setSessions(prev => [{ id, title: "新对话", messages: [], updatedAt: Date.now() }, ...prev]);
  }

  function switchSession(id: string) {
    const s = sessions.find(s => s.id === id);
    if (s) {
      setActiveId(id);
      setMessages(s.messages);
      setReasoning(null);
      setStreaming("");
      setIsStreaming(false);
    }
  }

  function deleteSession(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const next = sessions.filter(s => s.id !== id);
    setSessions(next);
    if (user) saveSessions(user.username, next);
    if (activeId === id) {
      if (next.length > 0) {
        setActiveId(next[0].id);
        setMessages(next[0].messages);
      } else {
        setActiveId("");
        setMessages([]);
      }
    }
  }

  async function ask(question: string) {
    const q = question.trim();
    if (!q || isStreaming || streamingRef.current) return;
    streamingRef.current = true;
    const userMsg: Message = { role: "user", content: q };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsStreaming(true);
    setReasoning(null);
    if (!activeId) { setActiveId(Date.now().toString()); }

    let fullText = "";
    let sources: { docTitle: string; score: number }[] = [];
    let msgIntent = "";
    let msgConfidence = 0;
    let recordId: number | undefined;
    let finished = false;

    const startTime = Date.now();
    const addAiMessage = () => {
      if (finished) return;
      finished = true;
      streamingRef.current = false;
      const latencyMs = Date.now() - startTime;
      // Save to backend, then update message with recordId
      saveQaRecord({
        question: q,
        answer: fullText,
        intent: msgIntent || "AI",
        confidence: msgConfidence || undefined,
        sources,
        latencyMs,
      }).then(res => {
        recordId = res.id;
        const msg: Message = { role: "ai", content: fullText, sources, intent: msgIntent || undefined, confidence: msgConfidence || undefined, recordId };
        setMessages(prev => [...prev, msg]);
      }).catch(() => {
        const msg: Message = { role: "ai", content: fullText, sources, intent: msgIntent || undefined, confidence: msgConfidence || undefined, recordId };
        setMessages(prev => [...prev, msg]);
      }).finally(() => {
        setStreaming("");
        setIsStreaming(false);
      });
    };

    createSSEConnection(
      q,
      (event, data) => {
        if (event === "intent") {
          msgIntent = data.intent || data.type || "";
          msgConfidence = data.confidence || 0;
          setReasoning(prev => ({ intent: msgIntent, confidence: msgConfidence, subQuestions: prev?.subQuestions || [], kgNodes: prev?.kgNodes || [], kgEdges: prev?.kgEdges || [], sources: prev?.sources || [] }));
        } else if (event === "sub_questions") {
          setReasoning(prev => ({ intent: prev?.intent || "", confidence: prev?.confidence || 0, subQuestions: data.questions || [], kgNodes: prev?.kgNodes || [], kgEdges: prev?.kgEdges || [], sources: prev?.sources || [] }));
        } else if (event === "kg_path") {
          setReasoning(prev => ({ intent: prev?.intent || "", confidence: prev?.confidence || 0, subQuestions: prev?.subQuestions || [], kgNodes: data.nodes || [], kgEdges: data.edges || [], sources: prev?.sources || [] }));
        } else if (event === "token") {
          fullText += data.text;
          setStreaming(fullText);
        } else if (event === "sources") {
          sources = (data.chunks || []).map((c: any) => ({ docTitle: c.docTitle, score: c.score }));
          setReasoning(prev => ({ intent: prev?.intent || "", confidence: prev?.confidence || 0, subQuestions: prev?.subQuestions || [], kgNodes: prev?.kgNodes || [], kgEdges: prev?.kgEdges || [], sources: (data.chunks || []).map((c: any) => ({ title: c.docTitle, score: c.score })) }));
        } else if (event === "saved") {
          recordId = data.recordId;
        }
      },
      (errMsg) => {
        if (fullText) fullText += `\n\n[错误: ${errMsg}]`;
        else fullText = `[错误: ${errMsg}]`;
        addAiMessage();
      },
      addAiMessage
    );
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input); }
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text).catch(() => {});
  }

  function handleFeedback(msg: Message, rating: "positive" | "negative") {
    if (msg.recordId) {
      submitFeedback(msg.recordId, rating).catch(() => {});
    }
    setMessages(prev => prev.map(m =>
      m === msg ? { ...m, feedback: m.feedback === rating ? "" : rating } : m
    ));
  }

  function renderMarkdown(text: string) {
    const lines = text.split("\n");
    const elements: React.ReactNode[] = [];
    let inTable = false; let tableRows: string[][] = []; let inCode = false;
    lines.forEach((line, idx) => {
      if (line.startsWith("```")) { inCode = !inCode; return; }
      if (inCode) { elements.push(<pre key={idx} className="bg-[#F5F5F5] p-3 rounded-md text-xs overflow-x-auto my-2"><code>{line}</code></pre>); return; }
      if (line.startsWith("|") && line.endsWith("|")) {
        const cells = line.split("|").filter(c => c.trim()).map(c => c.trim());
        if (!inTable) { inTable = true; tableRows = [cells]; }
        else if (!line.includes("---")) { tableRows.push(cells); }
        return;
      } else if (inTable) {
        inTable = false;
        const [header, ...body] = tableRows;
        elements.push(
          <table key={idx} className="w-full border-collapse my-3 text-[13px]">
            <thead><tr>{header?.map((h, i) => <th key={i} className="text-left p-2 bg-[#F5F5F5] font-semibold text-xs text-[#52525B] border-b border-[#E4E4E7]">{h}</th>)}</tr></thead>
            <tbody>{body.map((row, ri) => <tr key={ri}>{row.map((c, ci) => <td key={ci} className="p-2 border-b border-[#F4F4F5]">{c}</td>)}</tr>)}</tbody>
          </table>
        );
        tableRows = [];
      }
      if (line.startsWith("## ")) { elements.push(<h3 key={idx} className="text-[15px] font-semibold mt-4 mb-2 text-[#09090B]">{line.slice(3)}</h3>); }
      else if (line.startsWith("**") && line.endsWith("**")) { elements.push(<p key={idx} className="mb-2"><strong className="font-semibold text-[#09090B]">{line.slice(2, -2)}</strong></p>); }
      else if (line.startsWith("- ")) { elements.push(<li key={idx} className="ml-5 mb-1 text-[#52525B]">{line.slice(2)}</li>); }
      else if (/^\d+\.\s/.test(line)) { elements.push(<li key={idx} className="ml-5 mb-1 text-[#52525B]">{line.replace(/^\d+\.\s/, "")}</li>); }
      else if (line.startsWith("> ")) { elements.push(<blockquote key={idx} className="border-l-2 border-[#D4D4D8] pl-4 my-2 text-[#52525B] italic text-[13px]">{line.slice(2)}</blockquote>); }
      else if (line.trim()) { elements.push(<p key={idx} className="mb-2 text-[#52525B]">{line}</p>); }
      else if (!line.trim() && !inTable) { elements.push(<div key={idx} className="h-2" />); }
    });
    return elements;
  }

  return (
    <div className="h-screen flex flex-col">
      <Navbar />
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[260px] bg-[#F5F5F5] border-r border-[#E4E4E7] flex flex-col shrink-0">
          <div className="p-4 border-b border-[#F4F4F5]">
            <button onClick={() => { newSession(); }} className="w-full py-2.5 bg-[#18181B] text-white border-none rounded-md text-[13px] font-medium cursor-pointer hover:bg-[#27272A] transition-colors flex items-center justify-center gap-1.5">
              <Plus size={16} /> 新建对话
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] px-2 py-2">最近对话</div>
            {sessions.filter(s => s.messages.length > 0).map(s => (
              <div key={s.id} onClick={() => { switchSession(s.id); }} className={`group px-3 py-2.5 rounded-md cursor-pointer text-[13px] transition-colors mb-0.5 flex items-center ${s.id === activeId ? "bg-white text-[#09090B] font-medium border border-[#E4E4E7]" : "text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]"}`}>
                <span className="flex items-center gap-1.5 flex-1 min-w-0 whitespace-nowrap overflow-hidden text-ellipsis"><MessageSquare size={12} className="text-[#A1A1AA] shrink-0" />{s.title}</span>
                <button onClick={(e) => deleteSession(s.id, e)} className="w-5 h-5 border-none bg-transparent cursor-pointer text-[#A1A1AA] hover:text-[#DC2626] rounded shrink-0 items-center justify-center hidden group-hover:flex transition-colors"><Trash2 size={12} /></button>
              </div>
            ))}
            {sessions.filter(s => s.messages.length > 0).length === 0 && (
              <div className="text-[12px] text-[#A1A1AA] px-2 py-4 text-center">暂无对话记录<br/>开始提问吧</div>
            )}
          </div>
        </aside>

        {/* Chat area */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 overflow-y-auto py-6 px-[10%]">
            {messages.length === 0 && !isStreaming ? (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-14 h-14 bg-[#18181B] rounded-lg flex items-center justify-center text-white text-2xl font-bold mb-5">L</div>
                <h2 className="text-[22px] font-semibold mb-2 tracking-[-0.02em]">向录井知识库提问</h2>
                <p className="text-sm text-[#A1A1AA] mb-8 max-w-[360px]">获取基于录井规范和专业文献的AI智能回答</p>
                <div className="grid grid-cols-2 gap-3 max-w-[560px] w-full">
                  {EXAMPLES.map((ex, i) => (
                    <div key={i} onClick={() => ask(ex)} className="p-4 bg-white border border-[#E4E4E7] rounded-lg cursor-pointer hover:border-[#3F3F46] hover:-translate-y-px transition-all duration-200 text-left text-[13px] text-[#52525B] leading-relaxed">
                      <div className="font-semibold text-[#09090B] text-[13px] mb-1">{ex}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((m, i) => (
                  <div key={i} className={`mb-6 ${m.role === "user" ? "flex justify-end" : ""}`}>
                    {m.role === "user" ? (
                      <div className="max-w-[70%] px-4 py-3 bg-[#18181B] text-[#FAFAFA] rounded-xl text-sm leading-relaxed">{m.content}</div>
                    ) : (
                      <div className="max-w-[85%] px-5 py-5 bg-white border border-[#E4E4E7] rounded-xl text-sm leading-relaxed">
                        {(m.intent || reasoning?.intent) && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F5F5F5] rounded text-[11px] font-medium text-[#52525B] mb-3.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#3F3F46]" /> {m.intent || reasoning?.intent} | 置信度 {m.confidence ?? reasoning?.confidence}
                          </div>
                        )}
                        <div className="text-[#52525B]">{renderMarkdown(m.content)}</div>
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-4 pt-3 border-t border-[#F4F4F5]">
                            <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2">参考来源</div>
                            {m.sources.map((src, si) => (
                              <div key={si} className="flex items-center gap-2.5 py-1.5 text-xs text-[#52525B]">
                                <span className="w-5 h-5 rounded bg-[#F4F4F5] flex items-center justify-center text-[11px] font-semibold shrink-0">{si + 1}</span>
                                <span>{src.docTitle}</span>
                                <span className="ml-auto text-[11px] text-[#A1A1AA] font-medium">{src.score.toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex gap-2 mt-3.5 pt-3 border-t border-[#F4F4F5]">
                          <button onClick={() => handleFeedback(m, "positive")} className={`flex items-center gap-1 px-3 py-1.5 border rounded-md bg-transparent cursor-pointer text-xs transition-colors ${m.feedback === "positive" ? "border-[#18181B] text-[#18181B] bg-[#F4F4F5]" : "border-[#E4E4E7] text-[#A1A1AA] hover:text-[#09090B] hover:border-[#A1A1AA]"}`}><ThumbsUp size={12} /> 有用</button>
                          <button onClick={() => handleFeedback(m, "negative")} className={`flex items-center gap-1 px-3 py-1.5 border rounded-md bg-transparent cursor-pointer text-xs transition-colors ${m.feedback === "negative" ? "border-[#DC2626] text-[#DC2626] bg-[#FEF2F2]" : "border-[#E4E4E7] text-[#A1A1AA] hover:text-[#09090B] hover:border-[#A1A1AA]"}`}><ThumbsDown size={12} /> 无用</button>
                          <button onClick={() => handleCopy(m.content)} className="flex items-center gap-1 px-3 py-1.5 border border-[#E4E4E7] rounded-md bg-transparent cursor-pointer text-xs text-[#A1A1AA] hover:text-[#09090B] hover:border-[#A1A1AA] transition-colors ml-auto"><Copy size={12} /> 复制</button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Streaming message */}
                {isStreaming && streaming && (
                  <div className="mb-6">
                    <div className="max-w-[85%] px-5 py-5 bg-white border border-[#E4E4E7] rounded-xl text-sm leading-relaxed">
                      {reasoning?.intent && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F5F5F5] rounded text-[11px] font-medium text-[#52525B] mb-3.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#3F3F46]" /> {reasoning.intent} | Confidence {reasoning.confidence}
                        </div>
                      )}
                      <div className="text-[#52525B]">{renderMarkdown(streaming)}<span className="inline-block w-1.5 h-4 bg-[#18181B] ml-0.5 animate-pulse align-middle" /></div>
                    </div>
                  </div>
                )}
                <div ref={messagesEnd} />
              </>
            )}
          </div>

          {/* Input */}
          <div className="py-4 px-[10%] bg-[#FAFAFA]">
            <div className="flex gap-2.5 items-end bg-white border border-[#E4E4E7] rounded-xl p-2 transition-colors focus-within:border-[#3F3F46]">
              <textarea ref={textareaRef} value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKeyDown} rows={1} placeholder="输入录井相关问题..." className="flex-1 border-none outline-none resize-none font-[inherit] text-sm leading-relaxed py-1 px-0 min-h-[24px] max-h-[160px] text-[#09090B] bg-transparent placeholder:text-[#A1A1AA]" />
              <button onClick={() => ask(input)} disabled={!input.trim() || isStreaming} className="w-9 h-9 rounded-md border-none bg-[#18181B] text-white cursor-pointer flex items-center justify-center shrink-0 transition-colors hover:bg-[#27272A] disabled:bg-[#E4E4E7] disabled:cursor-not-allowed"><Send size={16} /></button>
            </div>
            <div className="text-[11px] text-[#A1A1AA] mt-2 text-center">支持：术语查询 · 规范检索 · 故障诊断 · 日报规则 · 答案由录井知识库 + AI 生成</div>
          </div>
        </div>

        {/* Reasoning Panel */}
        {panelOpen && (
          <aside className="w-[280px] bg-white border-l border-[#E4E4E7] flex flex-col shrink-0 overflow-y-auto">
            <div className="p-3.5 border-b border-[#F4F4F5] flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#09090B]">推理过程</span>
              <button onClick={() => setPanelOpen(false)} className="w-6 h-6 border-none bg-transparent cursor-pointer text-[#A1A1AA] text-base flex items-center justify-center rounded hover:bg-[#F4F4F5]"><X size={16} /></button>
            </div>
            {reasoning ? (
              <>
                <div className="p-3.5 border-b border-[#F4F4F5]">
                  <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2.5">意图识别</div>
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="px-2 py-0.5 bg-[#F4F4F5] rounded text-xs font-medium">{reasoning.intent}</span>
                    <span className="text-xs text-[#A1A1AA]">置信度 {reasoning.confidence}</span>
                  </div>
                </div>
                {reasoning.subQuestions.length > 0 && (
                  <div className="p-3.5 border-b border-[#F4F4F5]">
                    <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2.5">子问题分解</div>
                    {reasoning.subQuestions.map((q, i) => (
                      <div key={i} className="px-2.5 py-1.5 bg-[#F5F5F5] rounded-md text-xs text-[#52525B] mb-1.5">{i + 1}. {q}</div>
                    ))}
                  </div>
                )}
                {reasoning.kgNodes.length > 0 && (
                  <div className="p-3.5 border-b border-[#F4F4F5]">
                    <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2.5">知识图谱路径</div>
                    {reasoning.kgNodes.map((node, i) => (
                      <div key={i}>
                        <div className="flex items-center gap-2 mb-1.5">
                          <div className="w-2 h-2 rounded-full border-2 border-[#18181B] shrink-0" />
                          <div className="text-xs text-[#52525B] px-2.5 py-1 bg-[#F4F4F5] rounded">{node.label}</div>
                        </div>
                        {i < reasoning.kgNodes.length - 1 && (
                          <>
                            <div className="w-0.5 h-4 bg-[#E4E4E7] ml-[3px] mb-1.5" />
                            <div className="text-[10px] text-[#A1A1AA] ml-3.5 -mt-1 mb-1.5">{reasoning.kgEdges[i]?.relation}</div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {reasoning.sources.length > 0 && (
                  <div className="p-3.5">
                    <div className="text-[11px] font-semibold text-[#A1A1AA] uppercase tracking-[0.05em] mb-2.5">检索来源</div>
                    {reasoning.sources.map((src, i) => (
                      <div key={i} className="flex items-center gap-2 mb-2">
                        <span className="text-[11px] text-[#52525B] max-w-[150px] truncate whitespace-nowrap">{src.title}</span>
                        <div className="flex-1 h-1 bg-[#F4F4F5] rounded-sm overflow-hidden"><div className="h-full bg-[#18181B] rounded-sm" style={{ width: `${src.score * 100}%` }} /></div>
                        <span className="text-[11px] font-medium text-[#A1A1AA] w-[34px] text-right">{src.score.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-[13px] text-[#A1A1AA] p-6 text-center">提出问题后将展示推理过程</div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
