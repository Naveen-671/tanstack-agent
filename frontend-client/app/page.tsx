"use client";

import React, { useEffect, useRef, useState } from "react";

// Type definitions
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

interface SignatureData {
  name: string;
  date: string;
  time: string;
  document: string;
  signature_id: string;
}

interface ToolInvocation {
  state: 'result' | 'partial-call' | 'call';
  toolName: string;
  result?: Record<string, unknown>;
  args?: Record<string, unknown>;
  queryId?: string;
}

interface BlockedResponse {
  queryId: string;
  toolResults: ToolInvocation[];
  textResponse: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content?: string;
  toolInvocations?: ToolInvocation[];
  blockedResponses?: BlockedResponse[];
}

// Client-side tool executors
const executeThemeChange = (theme: string) => {
  console.log(`🎨 Executing theme change: ${theme}`);
  document.documentElement.setAttribute('data-theme', theme);
  if (theme === 'dark') {
    document.documentElement.classList.add('dark');
    document.body.style.background = '#1a1a1a';
  } else {
    document.documentElement.classList.remove('dark');
    document.body.style.background = '#f9fafb';
  }
};

const executeSignature = (data: SignatureData) => {
  return `
    <div style="border: 2px solid #3b82f6; padding: 20px; border-radius: 12px; background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); max-width: 450px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
      <div style="font-weight: bold; font-size: 20px; color: #1e40af; margin-bottom: 12px;">✍️ Digital Signature</div>
      <div style="color: #1e40af; margin-bottom: 6px; font-size: 16px;"><strong>Name:</strong> ${data.name}</div>
      <div style="color: #3b82f6; margin-bottom: 6px;"><strong>Date:</strong> ${data.date}</div>
      <div style="color: #3b82f6; margin-bottom: 6px;"><strong>Time:</strong> ${data.time}</div>
      <div style="color: #3b82f6; margin-bottom: 6px;"><strong>Document:</strong> ${data.document}</div>
      <div style="color: #6b7280; font-size: 11px; margin-top: 12px; padding-top: 8px; border-top: 1px solid #cbd5e1;">Signature ID: ${data.signature_id}</div>
    </div>
  `;
};

export default function Page() {
  const outgoingQueueRef = useRef<Array<Record<string, unknown>>>([]);
  const activeQueriesRef = useRef<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Process a raw chunk (same format as previous fetch stream chunks)
  const processChunk = (chunk: string) => {
    console.log('Raw chunk (WS):', chunk.substring(0, 200));
    const lines = chunk.split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        console.log('Processing line:', line.substring(0, 80));

        if (line.startsWith('1:')) {
          const parts = line.slice(2).split('|');
          const queryId = parts[parts.length - 1];
          const delta = parts.slice(0, -1).join('|');
          if (delta) {
            const unescapedDelta = delta.replace(/\\n/g, '\n');
            setMessages(prev => {
              const updated = [...prev];
              const lastMsg = updated[updated.length - 1];
              if (lastMsg && lastMsg.role === 'assistant') {
                if (!lastMsg.blockedResponses) lastMsg.blockedResponses = [];
                let blockedResp = lastMsg.blockedResponses.find(br => br.queryId === queryId);
                if (!blockedResp) {
                  blockedResp = { queryId, toolResults: [], textResponse: '' };
                  lastMsg.blockedResponses.push(blockedResp);
                }
                const existing = blockedResp.textResponse || '';
                if (unescapedDelta.startsWith(existing)) {
                  blockedResp.textResponse = unescapedDelta;
                } else {
                  let overlap = 0;
                  const maxCheck = Math.min(existing.length, unescapedDelta.length);
                  for (let i = maxCheck; i > 0; i--) {
                    if (existing.endsWith(unescapedDelta.slice(0, i))) { overlap = i; break; }
                  }
                  blockedResp.textResponse = existing + unescapedDelta.slice(overlap);
                }
              }
              return updated;
            });
          }
        } else if (line.startsWith('0:')) {
          const parts = line.slice(2).split('|');
          const queryId = parts[parts.length - 1];
          const text = parts.slice(0, -1).join('|');
          if (text) {
            const unescapedText = text.replace(/\\n/g, '\n');
            setMessages(prev => {
              const updated = [...prev];
              const lastMsg = updated[updated.length - 1];
              if (lastMsg && lastMsg.role === 'assistant') {
                if (!lastMsg.blockedResponses) lastMsg.blockedResponses = [];
                let blockedResp = lastMsg.blockedResponses.find(br => br.queryId === queryId);
                if (!blockedResp) {
                  blockedResp = { queryId, toolResults: [], textResponse: '' };
                  lastMsg.blockedResponses.push(blockedResp);
                }
                const existing = blockedResp.textResponse || '';
                if (unescapedText.includes(existing)) {
                  blockedResp.textResponse = unescapedText;
                } else {
                  let overlap = 0;
                  const maxCheck = Math.min(existing.length, unescapedText.length);
                  for (let i = maxCheck; i > 0; i--) {
                    if (existing.endsWith(unescapedText.slice(0, i))) { overlap = i; break; }
                  }
                  blockedResp.textResponse = existing + unescapedText.slice(overlap);
                }
              }
              return updated;
            });
          }
        } else if (line.startsWith('6:') || line.startsWith('d:')) {
          try {
            const jsonStr = line.slice(2);
            const toolData = JSON.parse(jsonStr);
            const queryId = toolData.queryId || 'default';
            setMessages(prev => {
              const updated = [...prev];
              const lastMsg = updated[updated.length - 1];
              if (lastMsg && lastMsg.role === 'assistant') {
                if (!lastMsg.blockedResponses) lastMsg.blockedResponses = [];
                let blockedResp = lastMsg.blockedResponses.find(br => br.queryId === queryId);
                if (!blockedResp) {
                  blockedResp = { queryId, toolResults: [], textResponse: '' };
                  lastMsg.blockedResponses.push(blockedResp);
                }
                blockedResp.toolResults.push({ state: 'call', toolName: toolData.toolName || '', args: toolData.args || {}, queryId });
              }
              return updated;
            });
          } catch (e) {
            console.debug('Failed to parse tool call (WS):', line);
          }
        } else if (line.startsWith('a:') || line.startsWith('7:')) {
          try {
            const jsonStr = line.slice(2);
            const parsedResult = JSON.parse(jsonStr) as { queryId?: string; result?: Record<string, unknown> };
            const queryId = parsedResult.queryId || 'default';
            setMessages(prev => {
              const updated = [...prev];
              const lastMsg = updated[updated.length - 1];
              if (lastMsg && lastMsg.role === 'assistant' && lastMsg.blockedResponses) {
                const blockedResp = lastMsg.blockedResponses.find(br => br.queryId === queryId);
                if (blockedResp && blockedResp.toolResults.length > 0) {
                  const lastTool = blockedResp.toolResults[blockedResp.toolResults.length - 1];
                  lastTool.state = 'result';
                  lastTool.result = parsedResult.result ?? {};
                }
              }
              return updated;
            });
          } catch (e) {
            console.debug('Failed to parse tool result (WS):', line);
          }
        }
      } catch (e) {
        console.error('Parse error (WS):', e);
      }
    }
  };

  // Note: WebSocket multiplexing removed - using per-request streaming via fetch

  // Execute client-side tools when tool results come in
  useEffect(() => {
    messages.forEach((message: Message) => {
      if (message.role === 'assistant' && message.toolInvocations) {
        message.toolInvocations.forEach((tool: ToolInvocation) => {
          if (tool.state === 'result' && tool.result) {
            const result = tool.result as Record<string, unknown>;
            
            // Execute theme changes
            if (tool.toolName === 'changeTheme' && result.theme) {
              executeThemeChange(result.theme as string);
            }
          }
        });
      }
    });
  }, [messages]);

  const sendMessage = async (content: string) => {
    // Clean up the content: trim whitespace and remove surrounding quotes if present
    const cleanedContent = content.trim().replace(/^["']|["']$/g, '');
    if (!cleanedContent || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: cleanedContent,
    };

    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);

    try {
      // Use direct POST streaming to /api/chat per-request
      const clientQueryId = `client-${Date.now()}-${Math.random().toString(36).slice(2,9)}`;

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: '',
        blockedResponses: [{ queryId: clientQueryId, toolResults: [], textResponse: '' }],
        toolInvocations: [],
      };

      setMessages(prev => [...prev, assistantMessage]);

      const outgoing = [...messages, userMessage].map(m => ({ role: m.role, content: m.content }));

      // Register active query
      activeQueriesRef.current.add(clientQueryId);
      setIsLoading(true);

      // Fallback to local backend if env var not set
      const backendBase = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001';
      const resp = await fetch(`${backendBase}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: outgoing, clientQueryId }),
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`Upstream error: ${resp.status} ${text}`);
      }

      const reader = resp.body?.getReader();
      if (!reader) throw new Error('No response body');
      const decoder = new TextDecoder();
      let pending = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        pending += chunk;
        const lines = pending.split('\n');
        pending = lines.pop() || '';

        if (lines.length > 0) {
          processChunk(lines.join('\n'));
        }
      }

      if (pending.trim()) {
        processChunk(pending);
      }

      // stream complete
      activeQueriesRef.current.delete(clientQueryId);
      setIsLoading(activeQueriesRef.current.size > 0);
    } catch (error) {
      console.error('Error sending message:', error);
      setIsLoading(false);
    }
  };

  const toggleToolExpansion = (messageId: string, toolIndex: number) => {
    const key = `${messageId}-${toolIndex}`;
    setExpandedTools(prev => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  const isToolExpanded = (messageId: string, toolIndex: number) => {
    return expandedTools.has(`${messageId}-${toolIndex}`);
  };

  const renderWeatherDetails = (result: Record<string, unknown>): React.ReactNode => {
    return (
      <div className="space-y-1">
        <div className="font-medium text-green-900 dark:text-green-200">
          {String(result.location || '')}
        </div>
        <div className="text-gray-700 dark:text-gray-300">
          {result.temperature_c ? `${String(result.temperature_c)}°C` : ''} • {String(result.conditions || '')} • Wind: {result.wind_speed_kmh ? String(result.wind_speed_kmh) : ''} km/h
        </div>
        {String(result.time || '').length > 0 ? (
          <div className="text-xs text-gray-500 dark:text-gray-400">
            Last updated: {new Date(String(result.time)).toLocaleString()}
          </div>
        ) : null}
      </div>
    );
  };

  const renderToolInvocation = (tool: ToolInvocation, index: number, messageId: string): React.ReactNode => {
    const isExpanded = isToolExpanded(messageId, index);
    const result = (tool.result ?? {}) as Record<string, unknown>;

    // Don't render if no result yet
    if (tool.state !== 'result' || !result) return null;
    
    // Prepare weather content early
    // Note: getWeather rendering temporarily disabled due to type inference issues

    const toolIcons: Record<string, string> = {
      searchDocuments: '📚',
      getWeather: '🌤️',
      searchWeb: '🌐',
      changeTheme: '🎨',
      signDocument: '✍️'
    };

    const toolColors: Record<string, { bg: string; border: string; text: string }> = {
      searchDocuments: { bg: 'bg-blue-50 dark:bg-blue-900/20', border: 'border-blue-500', text: 'text-blue-900 dark:text-blue-200' },
      getWeather: { bg: 'bg-green-50 dark:bg-green-900/20', border: 'border-green-500', text: 'text-green-900 dark:text-green-200' },
      searchWeb: { bg: 'bg-purple-50 dark:bg-purple-900/20', border: 'border-purple-500', text: 'text-purple-900 dark:text-purple-200' },
      changeTheme: { bg: 'bg-indigo-50 dark:bg-indigo-900/20', border: 'border-indigo-500', text: 'text-indigo-900 dark:text-indigo-200' },
      signDocument: { bg: 'bg-pink-50 dark:bg-pink-900/20', border: 'border-pink-500', text: 'text-pink-900 dark:text-pink-200' }
    };

    const colors = toolColors[tool.toolName] || { bg: 'bg-gray-50 dark:bg-gray-900/20', border: 'border-gray-500', text: 'text-gray-900 dark:text-gray-200' };
    const icon = toolIcons[tool.toolName] || '🔧';

    if (tool.toolName === 'signDocument') {
      return (
        <div key={index} className="my-2">
          <div dangerouslySetInnerHTML={{ __html: executeSignature(result as unknown as SignatureData) }} />
        </div>
      );
    }

    if (tool.toolName === 'changeTheme') {
      return (
        <div key={index} className={`my-2 p-3 ${colors.bg} rounded-lg border-l-4 ${colors.border}`}>
          <div className="flex items-center gap-2">
            <span className="text-xl">{icon}</span>
            <div className="flex-1 text-sm">
              <div className={`font-medium ${colors.text}`}>
                Theme changed to {result.theme as string}
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div key={index} className={`my-2 ${colors.bg} rounded-lg border-l-4 ${colors.border} overflow-hidden transition-all duration-300`}>
        <button
          onClick={() => toggleToolExpansion(messageId, index)}
          className="w-full p-3 flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <span className="text-xl">{icon}</span>
          <div className="flex-1 text-left text-sm">
            <div className={`font-medium ${colors.text}`}>
              {tool.toolName === 'searchDocuments' && 'Searched Documents'}
              {tool.toolName === 'getWeather' && 'Retrieved Weather Data'}
              {tool.toolName === 'searchWeb' && 'Web Search Results'}
            </div>
          </div>
          <svg
            className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        <div
          className={`transition-all duration-300 ease-in-out ${
            isExpanded ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'
          }`}
        >
          <div className="px-3 pb-3 text-sm space-y-2">
            {/* RAG Tool Details */}
            {tool.toolName === 'searchDocuments' ? (
              <>
                {result.sources && Array.isArray(result.sources) && (result.sources as ToolSource[]).length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                      Sources ({(result.sources as ToolSource[]).length}):
                    </div>
                    {(result.sources as ToolSource[]).map((source: ToolSource, idx: number) => (
                      <div key={idx} className="text-xs p-2 bg-white dark:bg-gray-800 rounded border border-blue-200 dark:border-blue-800">
                        <div className="font-medium text-blue-700 dark:text-blue-300">{source.filename}</div>
                        <div className="text-gray-600 dark:text-gray-400 mt-1">{source.text_snippet}...</div>
                        <div className="text-gray-500 dark:text-gray-500 mt-1">
                          Relevance: {((source.score || 0) * 100).toFixed(1)}%
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {result.query && (
                  <div className="text-xs text-gray-500 dark:text-gray-400 border-t pt-2 mt-2">
                    Query: {String(result.query)}
                  </div>
                )}
              </>
            ) : null}

            {tool.toolName === 'getWeather' ? renderWeatherDetails(result) : null}

            {/* Web Search Tool Details */}
            {tool.toolName === 'searchWeb' && result.results && Array.isArray(result.results) ? (
              <div className="space-y-2">
                {(result.results as SearchResult[]).map((item: SearchResult, idx: number) => (
                  <div key={idx} className="p-2 bg-white dark:bg-gray-800 rounded border border-purple-200 dark:border-purple-800">
                    <a 
                      href={item.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="font-medium text-purple-700 dark:text-purple-300 hover:underline text-xs"
                    >
                      {item.title}
                    </a>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">{item.snippet}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center">
            <div className="flex-1">
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                🤖 Agentic RAG Assistant
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                AI-powered assistant with document search, weather, and web capabilities
              </p>
            </div>
            <div className="ml-auto">
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                isLoading 
                  ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200' 
                  : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
              }`}>
                {isLoading ? '🤔 Thinking...' : '✅ Ready'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Chat Area */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col" style={{ height: 'calc(100vh - 220px)' }}>
          
          {/* Messages Container */}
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
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                      &quot;What&apos;s in the sample document?&quot;
                    </div>
                  </div>
                  <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="text-sm font-medium text-green-900 dark:text-green-200">🌤️ Weather Info</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                      &quot;What&apos;s the weather in Tokyo?&quot;
                    </div>
                  </div>
                  <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
                    <div className="text-sm font-medium text-purple-900 dark:text-purple-200">🌐 Web Search</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                      &quot;What&apos;s the latest AI news?&quot;
                    </div>
                  </div>
                  <div className="p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg border border-indigo-200 dark:border-indigo-800">
                    <div className="text-sm font-medium text-indigo-900 dark:text-indigo-200">🎨 Theme Control</div>
                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                      &quot;Switch to dark mode&quot;
                    </div>
                  </div>
                </div>
              </div>
            )}

            {messages.map((message: Message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 overflow-visible ${
                    message.role === 'user'
                      ? 'bg-gradient-to-r from-blue-500 to-blue-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
                  }`}
                >
                  <div className="text-sm mb-1 opacity-75 font-medium">
                    {message.role === 'user' ? 'You' : '🤖 Assistant'}
                  </div>
                  
                  {/* Main message content */}
                  {message.content && (
                    <div className="text-[15px] leading-relaxed whitespace-pre-wrap break-words w-full">
                      {message.content}
                    </div>
                  )}
                  
                  {/* Tool invocations - collapsible */}
                  {message.toolInvocations && message.toolInvocations.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {message.toolInvocations.map((tool: ToolInvocation, idx: number) => 
                        renderToolInvocation(tool, idx, message.id)
                      )}
                    </div>
                  )}

                  {/* Blocked Responses - Tool Results + LLM Text Response */}
                  {message.blockedResponses && message.blockedResponses.length > 0 && (
                    <div className="mt-3 space-y-3">
                      {message.blockedResponses.map((blocked: BlockedResponse, blockIdx: number) => (
                        <div key={blockIdx} className="bg-white dark:bg-gray-600 rounded-lg p-4 space-y-3 border-l-4 border-cyan-500 w-full overflow-visible">
                          {/* Tool Results Block */}
                          {blocked.toolResults.length > 0 && (
                            <div className="space-y-2 w-full">
                              <div className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wide">
                                📦 Resources
                              </div>
                              {blocked.toolResults.map((tool: ToolInvocation, tIdx: number) => (
                                renderToolInvocation(tool, tIdx, `${message.id}-${blockIdx}`)
                              ))}
                            </div>
                          )}
                          
                          {/* LLM Text Response */}
                          {blocked.textResponse && (
                            <div className="pt-2 border-t border-gray-300 dark:border-gray-500 w-full overflow-visible">
                              <div className="text-xs font-semibold text-gray-600 dark:text-gray-300 uppercase tracking-wide mb-2">
                                💬 Response
                              </div>
                              <div className="text-[14px] leading-relaxed text-gray-800 dark:text-gray-100 whitespace-pre-wrap break-words w-full">
                                {blocked.textResponse}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Area */}
          <div className="border-t border-gray-200 dark:border-gray-700 p-4 bg-gray-50 dark:bg-gray-800/50">
            <form onSubmit={(e) => {
              e.preventDefault();
              const trimmedInput = inputValue.trim();
              if (trimmedInput && !isLoading) {
                sendMessage(trimmedInput);
                setInputValue('');
              }
            }} className="flex gap-3">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="flex-1 px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                placeholder="Ask me anything... (e.g., 'search documents for invoice', 'weather in Paris')"
                disabled={isLoading}
              />
              <button
                type="submit"
                className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-medium rounded-xl transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                disabled={isLoading || !inputValue.trim()}
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Thinking...
                  </span>
                ) : (
                  'Send'
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
