import fetch from 'node-fetch';

/**
 * Get embeddings using Ollama (nomic-embed-text or configured model).
 * TanStack AI does not yet have a dedicated embeddings API, so we call
 * Ollama's REST endpoint directly – the same approach as before but now
 * Ollama is the *only* embedding provider (matching the user's request).
 */
export async function getEmbedding(text) {
  if (!text || typeof text !== 'string' || text.trim() === '') {
    throw new Error('Invalid text for embedding: must be a non-empty string');
  }

  const OLLAMA_BASE = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
  const EMBED_MODEL = process.env.EMBED_MODEL || 'nomic-embed-text';

  const url = `${OLLAMA_BASE}/api/embeddings`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: EMBED_MODEL, prompt: text }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Ollama embedding error ${res.status}: ${errText}`);
  }

  const data = await res.json();
  if (data.embedding) return data.embedding;
  throw new Error('No embedding returned from Ollama');
}

export default { getEmbedding };

