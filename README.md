# RAG Agent - Agentic RAG with Separate Client/Server

A complete RAG (Retrieval-Augmented Generation) application with separate frontend and backend servers.

## Architecture

- **Backend Server** (`rag-agent/backend-server`): Express.js API server on port 3001
  - `/api/chat` - Streaming chat endpoint with optional RAG context
  - `/api/tools/rag` - Direct RAG search endpoint
  
- **Frontend Client** (`rag-agent/frontend-client`): Next.js app on port 3000
  - React-based chat interface
  - Streaming message support
  - Tool invocation display
  - Dark/light theme support

## Quick Start

### Backend Server

```powershell
cd rag-agent\backend-server
npm install
npm run dev
```

The backend will start on http://localhost:3001

### Frontend Client

```powershell
cd rag-agent\frontend-client
npm install
npm run dev
```

The frontend will start on http://localhost:3000

## Configuration

### Backend Environment Variables (Optional)

Create `rag-agent/backend-server/.env`:

```env
PORT=3001

# Qdrant Vector Database (optional)
QDRANT_HOST=your-qdrant-host
QDRANT_COLLECTION_NAME=your-collection
QDRANT_API_KEY=your-api-key

# Embedding Provider (choose one)
# Option 1: Ollama (local)
OLLAMA_BASE_URL=http://localhost:11434
EMBED_MODEL=nomic-embed-text

# Option 2: Groq
GROQ_ENDPOINT=https://api.groq.com/openai/v1
GROQ_API_KEY=your-groq-key

# Option 3: OpenRouter
OPENROUTER_API_KEY=your-openrouter-key
```

### Frontend Environment Variables (Optional)

Create `rag-agent/frontend-client/.env.local`:

```env
# Override backend URL (defaults to http://localhost:3001)
NEXT_PUBLIC_BACKEND_URL=http://localhost:3001
```

## Features

✅ **Fixed Issues:**
- ✅ Tailwind CSS configuration with proper content paths
- ✅ ESM module compatibility
- ✅ CORS enabled for cross-origin requests
- ✅ Streaming chat responses
- ✅ Backend /api/chat endpoint with RAG support
- ✅ Frontend properly wired to backend
- ✅ Dark mode support
- ✅ Favicon added

## How It Works

1. **User sends a message** in the frontend chat interface
2. **Frontend sends POST** to `http://localhost:3001/api/chat`
3. **Backend processes** the message:
   - Attempts to get embedding for RAG search (if configured)
   - Searches Qdrant for relevant context (if available)
   - Streams response back in chunked format
4. **Frontend displays** the streaming response in real-time

## Testing Without RAG

The application works without RAG/embedding setup! It will:
- Echo back your message
- Show proper streaming behavior
- Display the chat UI correctly

To test:
1. Start both servers (see Quick Start)
2. Open http://localhost:3000
3. Type a message and send
4. You should see: "You said: [your message]"

## Adding RAG Functionality

To enable full RAG capabilities:

1. Set up a Qdrant vector database
2. Add embedding provider credentials (Ollama/Groq/OpenRouter)
3. Configure environment variables in backend `.env`
4. Restart the backend server

The backend will automatically:
- Generate embeddings for user queries
- Search Qdrant for relevant context
- Include context in responses

## Troubleshooting

### CSS Not Loading?
- Make sure `tailwind.config.mjs` exists in frontend-client
- Check that `app/globals.css` is imported in `app/layout.tsx`
- Clear `.next` folder and restart: `rm -r .next; npm run dev`

### Backend Not Responding?
- Check backend is running on port 3001: `http://localhost:3001/`
- Verify CORS is enabled in backend
- Check frontend `NEXT_PUBLIC_BACKEND_URL` environment variable

### Port Already in Use?
- Change backend port in `.env` file
- Update frontend `NEXT_PUBLIC_BACKEND_URL` to match

## Project Structure

```
rag-agent/
├── backend-server/
│   ├── src/
│   │   ├── index.js      # Express server & routes
│   │   ├── ai.js         # Embedding provider logic
│   │   └── qdrant.js     # Vector DB integration
│   ├── package.json
│   └── .env (create this)
│
└── frontend-client/
    ├── app/
    │   ├── page.tsx      # Main chat interface
    │   ├── layout.tsx    # Root layout
    │   └── globals.css   # Tailwind styles
    ├── lib/              # Utilities
    ├── package.json
    ├── tailwind.config.mjs
    └── .env.local (optional)
```

## Technologies Used

**Backend:**
- Express.js
- Node.js
- @qdrant/js-client-rest
- node-fetch

**Frontend:**
- Next.js 16.1.6
- React 19.2.3
- Tailwind CSS 3.4
- TypeScript

---

**Status:** ✅ Fully functional with separate client/server architecture
