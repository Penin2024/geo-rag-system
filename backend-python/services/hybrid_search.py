"""
Hybrid Search — Dense (BGE-M3) + Sparse (BM25) fusion with RRF.
"""
import logging
import chromadb
from chromadb.config import Settings as ChromaSettings
from rank_bm25 import BM25Okapi
from services.embedding_service import EmbeddingService
from config import settings

logger = logging.getLogger(__name__)

class HybridSearch:
    def __init__(self, embedding_service: EmbeddingService):
        self.embedding = embedding_service
        self.chroma_client = None
        self.collection = None
        self.bm25 = None
        self.documents = []
        self.doc_ids = []

    def _init_chroma(self):
        if self.chroma_client is None:
            self.chroma_client = chromadb.PersistentClient(
                path=settings.chroma_persist_dir,
                settings=ChromaSettings(anonymized_telemetry=False)
            )
            try:
                self.collection = self.chroma_client.get_collection("geolog_knowledge")
            except Exception:
                self.collection = self.chroma_client.create_collection(
                    name="geolog_knowledge",
                    metadata={"hnsw:space": "cosine"}
                )
            # Rebuild BM25 from persisted ChromaDB data
            self._rebuild_bm25()

    def _rebuild_bm25(self):
        """Rebuild BM25 index from ChromaDB documents."""
        if not self.collection:
            return
        try:
            all_data = self.collection.get()
            if all_data and all_data.get("ids") and all_data["ids"]:
                texts = all_data.get("documents", [])
                ids = all_data["ids"]
                if texts and ids:
                    tokenized = [self._tokenize(t) for t in texts]
                    self.documents = list(texts)
                    self.doc_ids = list(ids)
                    self.bm25 = BM25Okapi(tokenized)
                    logger.info(f"BM25 rebuilt with {len(texts)} documents")
        except Exception as e:
            logger.warning(f"BM25 rebuild failed: {e}")

    def index_documents(self, chunks: list[dict]):
        """Index document chunks into ChromaDB and BM25.
        Each chunk: {id, content, metadata: {title, category, ...}}"""
        self._init_chroma()

        texts = [c["content"] for c in chunks]
        ids = [c["id"] for c in chunks]
        metadatas = [c.get("metadata", {}) for c in chunks]

        # Dense index (ChromaDB)
        embeddings = self.embedding.encode(texts)
        self.collection.add(
            ids=ids,
            embeddings=embeddings,
            documents=texts,
            metadatas=metadatas
        )

        # Sparse index (BM25)
        tokenized = [self._tokenize(t) for t in texts]
        self.documents.extend(texts)
        self.doc_ids.extend(ids)
        self.bm25 = BM25Okapi(tokenized)

    def search(self, query: str, top_k: int = 10) -> list[dict]:
        """Hybrid search: dense + sparse with RRF fusion.
        Falls back to BM25-only when embeddings are offline (hash-based)."""
        self._init_chroma()

        online = False  # Use BM25-only: more reliable for Chinese domain terminology

        # Dense search (skip when offline — hash vectors are useless)
        dense_results = None
        if online:
            query_embedding = self.embedding.encode_query(query)
            dense_results = self.collection.query(
                query_embeddings=[query_embedding],
                n_results=min(top_k * 2, len(self.documents) if self.documents else 20)
            )

        # Sparse search (BM25) — primary in offline mode
        sparse_results = []
        if self.bm25 is not None:
            tokenized_query = self._tokenize(query)
            scores = self.bm25.get_scores(tokenized_query)
            ranked = sorted(enumerate(scores), key=lambda x: x[1], reverse=True)[:top_k * 2]
            sparse_results = [(self.doc_ids[i], score) for i, score in ranked if score > 0]

        # When offline, use BM25-only ranking (not RRF fusion)
        if not online:
            return self._bm25_results(sparse_results, top_k, query)

        return self._rrf_fusion(dense_results, sparse_results, top_k)

    def _bm25_results(self, sparse_results, top_k, query=""):
        """BM25-only results with metadata from ChromaDB. Generates smart snippets."""
        doc_lookup = self._build_doc_lookup()
        results = []
        max_score = max((s for _, s in sparse_results), default=1)
        for doc_id, score in sparse_results[:top_k]:
            normalized = min(score / max_score, 0.99) if max_score > 0 else 0.5
            meta = doc_lookup.get(doc_id, {})
            full_text = meta.get("full_text", meta.get("snippet", ""))
            snippet = self._build_snippet(full_text, query) if full_text else ""
            results.append({
                "docId": doc_id,
                "title": meta.get("title", "录井知识文档"),
                "snippet": snippet,
                "score": round(normalized, 4),
                "category": meta.get("category", "录井知识")
            })
        return results

    def _build_snippet(self, text, query, context_len=120):
        """Generate a snippet centered around the first matching keyword."""
        if not query or not text:
            return text[:context_len * 2] if text else ""
        # Tokenize query to get search terms
        tokens = self._tokenize(query)
        # Find first occurrence of any query term in text
        best_pos = -1
        for token in tokens:
            pos = text.find(token)
            if pos >= 0 and (best_pos < 0 or pos < best_pos):
                best_pos = pos
        if best_pos >= 0:
            start = max(0, best_pos - context_len)
            end = min(len(text), best_pos + context_len)
            snippet = text[start:end]
            if start > 0:
                snippet = "..." + snippet
            if end < len(text):
                snippet = snippet + "..."
            return snippet
        return text[:context_len * 2]

    def _build_doc_lookup(self):
        """Build a lookup for document metadata from ChromaDB (stores full text)."""
        doc_lookup = {}
        if self.collection:
            try:
                all_data = self.collection.get()
                if all_data and all_data.get("ids"):
                    for i, did in enumerate(all_data["ids"]):
                        meta = all_data.get("metadatas", [{}])[i] if all_data.get("metadatas") else {}
                        doc_text = all_data.get("documents", [""])[i] if all_data.get("documents") else ""
                        doc_lookup[did] = {
                            "title": meta.get("title", meta.get("source", "知识库文档")),
                            "snippet": doc_text[:200] if doc_text else "",
                            "full_text": doc_text,
                            "category": meta.get("category", "录井知识")
                        }
            except Exception:
                pass
        return doc_lookup

    def _rrf_fusion(self, dense_results, sparse_results, top_k, k=60):
        """Reciprocal Rank Fusion"""
        scores = {}

        # Dense ranking
        if dense_results and dense_results.get("ids") and dense_results["ids"][0]:
            for rank, doc_id in enumerate(dense_results["ids"][0]):
                scores[doc_id] = scores.get(doc_id, 0) + 1.0 / (k + rank + 1)

        # Sparse ranking
        for rank, (doc_id, bm25_score) in enumerate(sparse_results):
            scores[doc_id] = scores.get(doc_id, 0) + 1.0 / (k + rank + 1)

        # Sort by RRF score
        ranked = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_k]

        # Build a lookup for document metadata
        doc_lookup = {}
        if self.collection:
            try:
                all_data = self.collection.get()
                if all_data and all_data.get("ids"):
                    for i, did in enumerate(all_data["ids"]):
                        meta = all_data.get("metadatas", [{}])[i] if all_data.get("metadatas") else {}
                        doc_text = all_data.get("documents", [""])[i] if all_data.get("documents") else ""
                        doc_lookup[did] = {
                            "title": meta.get("title", meta.get("source", "知识库文档")),
                            "snippet": doc_text[:200] if doc_text else "",
                            "category": meta.get("category", "录井知识")
                        }
            except Exception:
                pass

        results = []
        for doc_id, score in ranked:
            normalized = min(score * (k + 1) / 2, 0.99)
            meta = doc_lookup.get(doc_id, {})
            results.append({
                "docId": doc_id,
                "title": meta.get("title", "录井知识文档"),
                "snippet": meta.get("snippet", ""),
                "score": round(normalized, 4),
                "category": meta.get("category", "录井知识")
            })

        return results

    def _tokenize(self, text: str) -> list[str]:
        """Chinese/English tokenizer using jieba for Chinese."""
        import re
        try:
            import jieba
            # Add domain terms on first use
            if not hasattr(self, '_jieba_initialized'):
                self._jieba_initialized = True
                _geo_terms = [
                    '气测录井', '钻时录井', '岩屑录井', '钻井液录井', '荧光录井',
                    '钻时', '钻压', '泥浆密度', '泥浆', '防喷器', '井涌', '井漏',
                    '录井', '全烃', '色谱分析', '油气显示', '岩屑', '砂岩', '泥岩',
                    '碳酸盐岩', '后效气', '背景气', '日报表', '完井报告', '地质录井',
                    '中石化', '中石油', 'ATSJ', 'WOB', 'ROP', 'BOP',
                ]
                for t in _geo_terms:
                    jieba.add_word(t)
        except ImportError:
            jieba = None

        tokens = []
        # Split text into segments: Chinese runs vs non-Chinese
        for segment in re.split(r'([一-鿿]+)', text):
            if not segment.strip():
                continue
            if re.match(r'[一-鿿]+', segment):
                if jieba:
                    tokens.extend(jieba.cut(segment))
                else:
                    tokens.extend(list(segment))  # Character-level fallback
            else:
                # English words, numbers
                for word in re.findall(r'[a-zA-Z]+|[0-9]+', segment):
                    tokens.append(word.lower())
        return [t.strip() for t in tokens if t.strip()]
