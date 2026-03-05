import React, { useRef } from "react";
import { useChat, fetchServerSentEvents } from "@tanstack/ai-react";
import { z } from "zod";

// ─── Re-declare client tool definitions (must match backend) ─────────────────
// These schemas are used locally to validate input/output and to know the
// shape of what the server will send us when it invokes a client tool.

const themeOutputSchema = z.object({ theme: z.string(), success: z.boolean() });
const signatureOutputSchema = z.object({
  name: z.string(), timestamp: z.string(), date: z.string(), time: z.string(),
  document: z.string(), signature_id: z.string(), success: z.boolean(),
});

// ─── Client-side tool implementations ───────────────────────────────────────
// These run in the browser. After execution they POST the result to
// /api/tool-result so the server agent can continue the conversation.

const BACKEND_URL = (import.meta as unknown as { env: Record<string, string> }).env.VITE_BACKEND_URL || "http://localhost:3001";

async function postToolResult(toolCallId: string, toolName: string, output: unknown) {
  try {
    await fetch(`${BACKEND_URL}/api/tool-result`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toolCallId, toolName, output }),
    });
  } catch (err) {
    console.error(`[tool-result] POST failed for ${toolName}:`, err);
  }
}

function executeChangeTheme(input: { theme: string }, toolCallId: string) {
  console.log(`🎨 Client: changing theme to '${input.theme}'`);
  const theme = input.theme.toLowerCase();
  document.documentElement.setAttribute("data-theme", theme);
  if (theme === "dark") {
    document.documentElement.classList.add("dark");
    document.body.style.background = "#1a1a1a";
  } else {
    document.documentElement.classList.remove("dark");
    document.body.style.background = "#f9fafb";
  }
  const output = themeOutputSchema.parse({ theme, success: true });
  postToolResult(toolCallId, "changeTheme", output);
  return output;
}

function executeSignDocument(input: { name: string; document_name?: string }, toolCallId: string) {
  console.log(`✍️ Client: creating signature for '${input.name}'`);
  const now = new Date();
  const output = signatureOutputSchema.parse({
    name: input.name,
    timestamp: now.toISOString(),
    date: now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
    document: input.document_name || "Current Document",
    signature_id: Math.random().toString(36).substring(2, 10),
    success: true,
  });
  postToolResult(toolCallId, "signDocument", output);
  return output;
}

// ─── TanStack AI setup ───────────────────────────────────────────────────────


const chatOptions = {
  connection: fetchServerSentEvents(`${BACKEND_URL}/api/chat`),
};

// ─── Type helpers ────────────────────────────────────────────────────────────

interface ToolSource {
  filename: string;
  text_snippet: string;
  score?: number;
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

// ─── App component ───────────────────────────────────────────────────────────

export default function App() {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [expandedTools, setExpandedTools] = React.useState<Set<string>>(new Set());
  const [inputValue, setInputValue] = React.useState("");

  const { messages, sendMessage, status } = useChat(chatOptions);
  const isLoading = status === "streaming" || status === "submitted";

  // Track which tool-call ids we've already executed so we don't double-fire
  const executedToolCalls = useRef<Set<string>>(new Set());

  // ─── Execute client-side tools when the server asks ─────────────────────
  // The server streams a tool-call part with state "input-complete" when it
  // wants the browser to run a client tool. We detect that here, execute the
  // appropriate function, and POST the result back via /api/tool-result.
  React.useEffect(() => {
    for (const message of messages) {
      if (message.role !== "assistant") continue;
      for (const part of message.parts ?? []) {
        if (part.type !== "tool-call") continue;
        const p = part as {
          type: "tool-call";
          name?: string;
          state?: string;
          toolCallId?: string;
          input?: Record<string, unknown>;
          output?: Record<string, unknown>;
        };
        // Only fire when input is ready and not yet completed/executed
        if (p.state !== "input-complete" && p.state !== "awaiting-input") continue;
        const id = p.toolCallId;
        if (!id || executedToolCalls.current.has(id)) continue;

        if (p.name === "changeTheme") {
          executedToolCalls.current.add(id);
          const input = (p.input ?? {}) as { theme: string };
          executeChangeTheme(input, id);
        } else if (p.name === "signDocument") {
          executedToolCalls.current.add(id);
          const input = (p.input ?? {}) as { name: string; document_name?: string };
          executeSignDocument(input, id);
        }
      }
    }
  }, [messages]);

  // Auto-scroll
  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const toggleToolExpansion = (key: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ─── Render a tool-call part ───────────────────────────────────────────────

  const renderToolPart = (
    part: {
      type: string;
      name?: string;
      state?: string;
      toolCallId?: string;
      input?: Record<string, unknown>;
      output?: Record<string, unknown>;
    },
    msgId: string,
    idx: number
  ) => {
    if (part.type !== "tool-call") return null;

    const toolName = part.name ?? "";
    const state = part.state ?? "";
    const input = (part.input ?? {}) as Record<string, unknown>;
    const output = (part.output ?? {}) as Record<string, unknown>;
    const key = part.toolCallId ?? `${msgId}-${idx}`;
    const isExpanded = expandedTools.has(key);

    const toolIcons: Record<string, string> = {
      searchDocuments: "📚",
      getWeather: "🌤️",
      searchWeb: "🌐",
      changeTheme: "🎨",
      signDocument: "✍️",
    };

    const toolColors: Record<string, { bg: string; border: string; text: string }> = {
      searchDocuments: { bg: "bg-blue-50 dark:bg-blue-900/20", border: "border-blue-500", text: "text-blue-900 dark:text-blue-200" },
      getWeather: { bg: "bg-green-50 dark:bg-green-900/20", border: "border-green-500", text: "text-green-900 dark:text-green-200" },
      searchWeb: { bg: "bg-purple-50 dark:bg-purple-900/20", border: "border-purple-500", text: "text-purple-900 dark:text-purple-200" },
      changeTheme: { bg: "bg-indigo-50 dark:bg-indigo-900/20", border: "border-indigo-500", text: "text-indigo-900 dark:text-indigo-200" },
      signDocument: { bg: "bg-pink-50 dark:bg-pink-900/20", border: "border-pink-500", text: "text-pink-900 dark:text-pink-200" },
    };

    const colors = toolColors[toolName] ?? { bg: "bg-gray-50 dark:bg-gray-900/20", border: "border-gray-500", text: "text-gray-900 dark:text-gray-200" };
    const icon = toolIcons[toolName] ?? "🔧";

    // A tool is "done" when output is present, regardless of the exact state
    // string emitted by TanStack AI (which may be "completed", "done",
    // "output-complete", etc. depending on the version).
    const hasOutput = output != null && Object.keys(output).length > 0;

    // Show spinner while still waiting for output
    if (!hasOutput) {
      const label = state === "awaiting-input" ? "Requesting…" : "Running…";
      return (
        <div key={key} className={`my-2 p-3 ${colors.bg} rounded-lg border-l-4 ${colors.border} flex items-center gap-2`}>
          <span className="text-xl">{icon}</span>
          <div className="flex-1 text-sm">
            <span className={`font-medium ${colors.text}`}>{toolName}</span>
            <span className="ml-2 text-xs text-gray-500 dark:text-gray-400 animate-pulse">
              {label}
            </span>
          </div>
          <svg className="animate-spin h-4 w-4 text-gray-400" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      );
    }

    // Output is available — fall through to the completed renderers below

    // signDocument — styled certificate
    if (toolName === "signDocument") {
      return (
        <div key={key} className="my-2">
          <div
            style={{
              border: "2px solid #3b82f6",
              padding: "20px",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)",
              maxWidth: "450px",
              boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
            }}
          >
            <div style={{ fontWeight: "bold", fontSize: "20px", color: "#1e40af", marginBottom: "12px" }}>✍️ Digital Signature</div>
            <div style={{ color: "#1e40af", marginBottom: "6px", fontSize: "16px" }}><strong>Name:</strong> {String(output.name ?? input.name ?? "")}</div>
            <div style={{ color: "#3b82f6", marginBottom: "6px" }}><strong>Date:</strong> {String(output.date ?? "")}</div>
            <div style={{ color: "#3b82f6", marginBottom: "6px" }}><strong>Time:</strong> {String(output.time ?? "")}</div>
            <div style={{ color: "#3b82f6", marginBottom: "6px" }}><strong>Document:</strong> {String(output.document ?? "")}</div>
            <div style={{ color: "#6b7280", fontSize: "11px", marginTop: "12px", paddingTop: "8px", borderTop: "1px solid #cbd5e1" }}>
              Signature ID: {String(output.signature_id ?? "")}
            </div>
          </div>
        </div>
      );
    }

    // changeTheme — simple badge
    if (toolName === "changeTheme") {
      return (
        <div key={key} className={`my-2 p-3 ${colors.bg} rounded-lg border-l-4 ${colors.border}`}>
          <div className="flex items-center gap-2">
            <span className="text-xl">{icon}</span>
            <div className={`text-sm font-medium ${colors.text}`}>
              Theme changed to <strong>{String(output.theme ?? input.theme ?? "")}</strong>
            </div>
          </div>
        </div>
      );
    }

    // Collapsible for searchDocuments / getWeather / searchWeb
    const toolLabel: Record<string, string> = {
      searchDocuments: "Searched Documents",
      getWeather: "Retrieved Weather Data",
      searchWeb: "Web Search Results",
    };

    return (
      <div key={key} className={`my-2 ${colors.bg} rounded-lg border-l-4 ${colors.border} overflow-hidden transition-all duration-300`}>
        <button
          onClick={() => toggleToolExpansion(key)}
          className="w-full p-3 flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <span className="text-xl">{icon}</span>
          <div className={`flex-1 text-left text-sm font-medium ${colors.text}`}>{toolLabel[toolName] ?? toolName}</div>
          <svg className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        <div className={`transition-all duration-300 ease-in-out ${isExpanded ? "max-h-[1000px] opacity-100" : "max-h-0 opacity-0"}`}>
          <div className="px-3 pb-3 text-sm space-y-2">
            {/* RAG */}
            {toolName === "searchDocuments" && (
              <>
                {Array.isArray(output.sources) && (output.sources as ToolSource[]).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                      Sources ({(output.sources as ToolSource[]).length}):
                    </div>
                    {(output.sources as ToolSource[]).map((src, i) => (
                      <div key={i} className="text-xs p-2 bg-white dark:bg-gray-800 rounded border border-blue-200 dark:border-blue-800">
                        <div className="font-medium text-blue-700 dark:text-blue-300">{src.filename}</div>
                        <div className="text-gray-600 dark:text-gray-400 mt-1">{src.text_snippet}…</div>
                        <div className="text-gray-500 dark:text-gray-500 mt-1">Relevance: {((src.score ?? 0) * 100).toFixed(1)}%</div>
                      </div>
                    ))}
                  </div>
                )}
                {output.query && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 border-t pt-2 mt-2">Query: {String(output.query)}</div>
                )}
              </>
            )}

            {/* Weather */}
            {toolName === "getWeather" && (
              <div className="space-y-1">
                <div className="font-medium text-green-900 dark:text-green-200">{String(output.location ?? "")}</div>
                <div className="text-gray-700 dark:text-gray-300">
                  {output.temperature_c != null ? `${output.temperature_c}°C` : ""} • {String(output.conditions ?? "")} • Wind: {output.wind_speed_kmh != null ? `${output.wind_speed_kmh}` : ""} km/h
                </div>
                {output.time ? (
                  <div className="text-xs text-gray-500 dark:text-gray-400">Last updated: {new Date(String(output.time)).toLocaleString()}</div>
                ) : null}
              </div>
            )}

            {/* Web search */}
            {toolName === "searchWeb" && Array.isArray(output.results) && (
              <div className="space-y-2">
                {(output.results as SearchResult[]).map((item, i) => (
                  <div key={i} className="p-2 bg-white dark:bg-gray-800 rounded border border-purple-200 dark:border-purple-800">
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className="font-medium text-purple-700 dark:text-purple-300 hover:underline text-xs">
                      {item.title}
                    </a>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">{item.snippet}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ─── JSX ──────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center">
          <div className="flex-1">
            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              🤖 Agentic RAG Assistant
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              AI-powered assistant with document search, weather, and web capabilities
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${
            isLoading
              ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
              : "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
          }`}>
            {isLoading ? "🤔 Thinking..." : "✅ Ready"}
          </span>
        </div>
      </header>

      {/* Main Chat Area */}
      <main className="max-w-4xl mx-auto w-full px-4 py-6 flex-1 flex flex-col min-h-0">
        <div
          className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col"
          style={{ height: "calc(100vh - 220px)" }}
        >
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && (
              <div className="text-center py-12">
                <div className="text-6xl mb-4">🤖</div>
                <h2 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">
                  Welcome to Agentic RAG Assistant
                </h2>
                <p className="text-gray-500 dark:text-gray-400 mb-6">
                  Ask me anything about documents, weather, or web information
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-2xl mx-auto text-left">
                  <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
                    <div className="text-sm font-medium text-blue-900 dark:text-blue-200">📚 Document Search</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">&quot;What&apos;s in the sample document?&quot;</div>
                  </div>
                  <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="text-sm font-medium text-green-900 dark:text-green-200">🌤️ Weather Info</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">&quot;What&apos;s the weather in Tokyo?&quot;</div>
                  </div>
                  <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
                    <div className="text-sm font-medium text-purple-900 dark:text-purple-200">🌐 Web Search</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">&quot;What&apos;s the latest AI news?&quot;</div>
                  </div>
                  <div className="p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg border border-indigo-200 dark:border-indigo-800">
                    <div className="text-sm font-medium text-indigo-900 dark:text-indigo-200">🎨 Theme Control</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">&quot;Switch to dark mode&quot;</div>
                  </div>
                </div>
              </div>
            )}

            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 overflow-visible ${
                  message.role === "user"
                    ? "bg-gradient-to-r from-blue-500 to-blue-600 text-white"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200"
                }`}>
                  <div className="text-sm mb-1 opacity-75 font-medium">
                    {message.role === "user" ? "You" : "🤖 Assistant"}
                  </div>

                  {/* Render parts */}
                  {message.parts?.map((part, idx) => {
                    if (part.type === "text") {
                      return (
                        <div key={idx} className="text-[15px] leading-relaxed whitespace-pre-wrap break-words w-full">
                          {(part as { type: "text"; content: string }).content}
                        </div>
                      );
                    }
                    if (part.type === "tool-call") {
                      return renderToolPart(
                        part as {
                          type: string;
                          name?: string;
                          state?: string;
                          toolCallId?: string;
                          input?: Record<string, unknown>;
                          output?: Record<string, unknown>;
                        },
                        message.id,
                        idx
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            ))}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-800/50">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = inputValue.trim();
                if (trimmed && !isLoading) {
                  sendMessage(trimmed);
                  setInputValue("");
                }
              }}
              className="flex gap-3"
            >
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                placeholder="Ask me anything… (e.g. 'search documents for invoice', 'weather in Paris')"
                disabled={isLoading}
              />
              <button
                type="submit"
                disabled={isLoading || !inputValue.trim()}
                className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-medium rounded-xl transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Thinking…
                  </span>
                ) : (
                  "Send"
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
