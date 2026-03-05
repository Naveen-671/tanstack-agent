import { z } from 'zod';
import { toolDefinition } from '@tanstack/ai';
import { searchQdrant } from './qdrant.js';
import { getEmbedding } from './ai.js';
import { convertToolsToProviderFormat } from '@tanstack/ai-openrouter';

// ─────────────────────────────────────────────
// RAG Tool — server-side: queries Qdrant + Ollama embeddings
// ─────────────────────────────────────────────
const ragDef = toolDefinition({
  name: 'searchDocuments',
  description:
    "Search the knowledge base for relevant documents and answer questions based on them. " +
    "Call this with a 'query' parameter containing the user's question.",
  inputSchema: z.object({
    query: z.string().min(1).describe('The user question or search query'),
  }),
  outputSchema: z.object({
    answer: z.string(),
    sources: z.array(
      z.object({
        id: z.string(),
        score: z.number(),
        text_snippet: z.string(),
        filename: z.string(),
      })
    ),
    query: z.string(),
    tool: z.string(),
    error: z.string().optional(),
  }),
});

export const ragTool = ragDef.server(async ({ query }) => {
  console.log(`📚 RAG Tool: Searching for '${query}'`);
  try {
    const embedding = await getEmbedding(query);
    const { context, sources } = await searchQdrant(embedding);

    if (!context) {
      return { answer: 'No relevant documents found.', sources: [], query, tool: 'rag' };
    }

    // Use OpenRouter (configured via env) for answer synthesis inside RAG
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return { answer: context.substring(0, 500), sources, query, tool: 'rag' };
    }

    const systemPrompt = `You are a helpful AI assistant that answers questions based on provided documents.\n\nContext:\n${context}\n\nInstructions:\n- Answer based on the provided context\n- If the answer is not in the context, say so clearly\n- Be concise but thorough`;

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query },
        ],
        temperature: 0.7,
        max_tokens: 1024,
      }),
    });

    if (!response.ok) {
      return { answer: context.substring(0, 500), sources, query, tool: 'rag' };
    }

    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content || 'Unable to generate answer.';
    console.log(`✅ RAG Tool: Found ${sources.length} sources`);
    return { answer, sources, query, tool: 'rag' };
  } catch (error) {
    console.error('RAG tool error:', error);
    return {
      error: `RAG error: ${error.message}`,
      answer: 'Unable to retrieve documents.',
      sources: [],
      query,
      tool: 'rag',
    };
  }
});

// ─────────────────────────────────────────────
// Weather Tool — server-side
// ─────────────────────────────────────────────
const weatherDef = toolDefinition({
  name: 'getWeather',
  description: 'Get current weather information for any location worldwide.',
  inputSchema: z.object({
    location: z.string().describe('Location name (e.g., "New Delhi", "Paris", "Tokyo")'),
  }),
  outputSchema: z.object({
    location: z.string().optional(),
    temperature_c: z.number().optional(),
    conditions: z.string().optional(),
    wind_speed_kmh: z.number().optional(),
    time: z.string().optional(),
    tool: z.string(),
    error: z.string().optional(),
  }),
});

export const weatherTool = weatherDef.server(async ({ location }) => {
  console.log(`🌤️  Weather Tool: Getting weather for '${location}'`);
  try {
    const cleanLocation = location.replace(/, US|, UK|, JP/gi, '').trim();
    const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanLocation)}&count=1&language=en&format=json`;

    const geocodeResponse = await fetch(geocodeUrl);
    const geocodeData = await geocodeResponse.json();

    if (!geocodeData.results?.length) {
      return { error: `Location '${location}' not found`, location, tool: 'weather' };
    }

    const { latitude, longitude, name, country } = geocodeData.results[0];
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&temperature_unit=celsius&windspeed_unit=kmh`;
    const weatherResponse = await fetch(weatherUrl);
    const weatherData = await weatherResponse.json();
    const current = weatherData.current_weather;

    if (!current) {
      return { error: 'Weather data not available', tool: 'weather' };
    }

    const conditionsMap = {
      0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
      45: 'Foggy', 48: 'Foggy', 51: 'Light drizzle', 53: 'Moderate drizzle',
      55: 'Dense drizzle', 61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
      80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
      95: 'Thunderstorm', 96: 'Thunderstorm with hail',
    };

    return {
      location: `${name}, ${country}`,
      temperature_c: current.temperature,
      conditions: conditionsMap[current.weathercode] || 'Unknown',
      wind_speed_kmh: current.windspeed,
      time: current.time,
      tool: 'weather',
    };
  } catch (error) {
    return { error: `Weather API error: ${error.message}`, tool: 'weather' };
  }
});

// ─────────────────────────────────────────────
// Web Search Tool — server-side
// ─────────────────────────────────────────────
const webSearchDef = toolDefinition({
  name: 'searchWeb',
  description:
    'Search the web for current information and news. Use this for recent events not in documents.',
  inputSchema: z.object({
    query: z.string().describe('The search query'),
  }),
  outputSchema: z.object({
    results: z.array(
      z.object({ title: z.string(), snippet: z.string(), url: z.string() })
    ),
    query: z.string(),
    tool: z.string(),
    error: z.string().optional(),
  }),
});

export const webSearchTool = webSearchDef.server(async ({ query }) => {
  console.log(`🌐 Web Search Tool: Searching for '${query}'`);
  const apiKey = process.env.SERP_API_KEY;
  if (!apiKey) {
    return { error: 'SerpAPI key not configured', results: [], query, tool: 'web_search' };
  }
  try {
    const params = new URLSearchParams({ q: query, api_key: apiKey, engine: 'google', num: '5', gl: 'us', hl: 'en' });
    const response = await fetch(`https://serpapi.com/search?${params}`);
    const data = await response.json();
    const results = (data.organic_results || []).map(r => ({
      title: r.title || '',
      snippet: r.snippet || '',
      url: r.link || '',
    }));
    return { results, query, tool: 'web_search' };
  } catch (error) {
    return { error: `Web search error: ${error.message}`, results: [], query, tool: 'web_search' };
  }
});

// ─────────────────────────────────────────────
// Theme Tool — client-side (no execute on server; browser executes)
// ─────────────────────────────────────────────
export const themeDef = toolDefinition({
  name: 'changeTheme',
  description: 'Change the UI theme. Supports dark, light, auto, blue, purple, green.',
  inputSchema: z.object({
    theme: z.string().describe('Theme name: dark, light, auto, blue, purple, green'),
  }),
  outputSchema: z.object({
    theme: z.string(),
    success: z.boolean(),
  }),
  // No .server() — this is a client tool; server only forwards the definition
});

// ─────────────────────────────────────────────
// Signature Tool — client-side (browser renders the signature stamp)
// ─────────────────────────────────────────────
export const signatureDef = toolDefinition({
  name: 'signDocument',
  description: 'Create a digital signature stamp with name, date, and time.',
  inputSchema: z.object({
    name: z.string().describe("Signer's name"),
    document_name: z.string().optional().describe('Optional document being signed'),
  }),
  outputSchema: z.object({
    name: z.string(),
    timestamp: z.string(),
    date: z.string(),
    time: z.string(),
    document: z.string(),
    signature_id: z.string(),
    success: z.boolean(),
  }),
  // No .server() — client tool
});

export default { ragTool, weatherTool, webSearchTool, themeDef, signatureDef };