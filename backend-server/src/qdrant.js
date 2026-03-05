import { QdrantClient } from '@qdrant/js-client-rest';

function buildQdrantUrl() {
  const host = process.env.QDRANT_HOST;
  if (!host) return undefined;
  if (/^https?:\/\//i.test(host)) return host;
  const port = process.env.QDRANT_PORT;
  const protocol = process.env.QDRANT_PROTOCOL || 'https';
  return `${protocol}://${host}${port ? `:${port}` : ''}`;
}

const qdrantUrl = buildQdrantUrl();

export const qdrant = qdrantUrl ? new QdrantClient({ url: qdrantUrl, apiKey: process.env.QDRANT_API_KEY }) : null;

export async function searchQdrant(vector) {
  const collection = process.env.QDRANT_COLLECTION_NAME;
  if (!qdrant || !collection) {
    console.error('Qdrant not initialized or collection name missing');
    return { context: '', sources: [] };
  }

  try {
    const results = await qdrant.search(collection, { vector, limit: 5 });
    const context = results.map((r) => r.payload?.text).filter(Boolean).join('\n\n');
    const sources = results.map((r, i) => ({
      id: `source_${i}`,
      score: r.score || 0,
      text_snippet: (r.payload?.text || '').substring(0, 200),
      filename: r.payload?.filename || 'Unknown'
    }));
    return { context, sources };
  } catch (err) {
    console.error('Qdrant search error:', err);
    return { context: '', sources: [] };
  }
}

export default { searchQdrant };
