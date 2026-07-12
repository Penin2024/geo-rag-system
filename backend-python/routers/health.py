from fastapi import APIRouter
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch

router = APIRouter()

_embedding = None
_search_engine = None

def _get_search():
    global _search_engine, _embedding
    if _search_engine is None:
        try:
            _embedding = EmbeddingService()
            _search_engine = HybridSearch(_embedding)
        except Exception:
            _search_engine = False
    return _search_engine if _search_engine is not False else None

@router.get("/health")
def health_check():
    return {"status": "ok", "service": "geolog-ai", "version": "1.0.0"}

@router.get("/search/stats")
async def search_stats():
    """Get knowledge base statistics for the search page guidance."""
    try:
        se = _get_search()
        if se:
            se._init_chroma()
            if se.collection:
                all_data = se.collection.get()
                ids = all_data.get("ids", []) or []
                metadatas = all_data.get("metadatas", []) or []

                titles = set()
                cat_counts = {}
                for m in metadatas:
                    if m:
                        title = m.get("title", "")
                        cat = m.get("category", "录井规范")
                        if title:
                            titles.add(title)
                        cat_counts[cat] = cat_counts.get(cat, 0) + 1

                categories = sorted(
                    [{"name": k, "count": v} for k, v in cat_counts.items()],
                    key=lambda x: x["count"], reverse=True
                )

                return {
                    "totalChunks": len(ids),
                    "totalDocuments": len(titles),
                    "categories": categories
                }
        return {"totalChunks": 0, "totalDocuments": 0, "categories": []}
    except Exception as e:
        return {"totalChunks": 0, "totalDocuments": 0, "categories": [], "error": str(e)}
