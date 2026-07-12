from fastapi import APIRouter
from pydantic import BaseModel
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch

router = APIRouter()

# Initialize services (lazy load for quick startup)
embedding = None
search_engine = None

def get_embedding():
    global embedding
    if embedding is None:
        embedding = EmbeddingService()
    return embedding

def get_search():
    global search_engine
    if search_engine is None:
        search_engine = HybridSearch(get_embedding())
    return search_engine

@router.get("/search")
async def search(q: str = "", top_k: int = 10):
    """Semantic + keyword hybrid search"""
    if not q.strip():
        return {"results": [], "total": 0}

    try:
        results = get_search().search(q, top_k)
        return {"results": results, "total": len(results)}
    except Exception as e:
        return {"results": [], "total": 0, "error": str(e)}
