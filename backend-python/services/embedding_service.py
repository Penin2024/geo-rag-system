"""
Embedding Service — supports both BGE model and offline fallback.
"""
import logging
import hashlib
from config import settings

logger = logging.getLogger(__name__)

class EmbeddingService:
    def __init__(self, model_name: str = None):
        self.model_name = model_name or settings.embedding_model
        self.model = None
        self._offline = False

    def _load(self):
        if self.model is not None:
            return
        try:
            from sentence_transformers import SentenceTransformer
            logger.info(f"Loading embedding model: {self.model_name}")
            self.model = SentenceTransformer(
                self.model_name,
                local_files_only=True  # Don't try to download
            )
            logger.info("Embedding model loaded successfully")
        except Exception as e:
            logger.warning(f"Cannot load embedding model: {e}. Using offline fallback.")
            self.model = False
            self._offline = True

    def encode(self, texts: list[str], batch_size: int = 16) -> list[list[float]]:
        """Encode texts to dense vectors."""
        self._load()
        if self._offline:
            return self._hash_embed(texts)

        try:
            embeddings = self.model.encode(
                texts,
                batch_size=batch_size,
                show_progress_bar=False,
                normalize_embeddings=True
            )
            return embeddings.tolist()
        except Exception as e:
            logger.warning(f"Encode failed, using fallback: {e}")
            return self._hash_embed(texts)

    def encode_query(self, text: str) -> list[float]:
        """Encode a single query."""
        self._load()
        if self._offline:
            return self._hash_embed([text])[0]

        try:
            embedding = self.model.encode(
                [text],
                normalize_embeddings=True
            )
            return embedding[0].tolist()
        except Exception as e:
            logger.warning(f"Query encode failed, using fallback: {e}")
            return self._hash_embed([text])[0]

    def get_dimension(self) -> int:
        """Return embedding dimension (384 for bge-large-zh-v1.5 fallback)."""
        self._load()
        if self._offline:
            return 384
        try:
            return self.model.get_sentence_embedding_dimension()
        except Exception:
            return 384

    @property
    def is_offline(self) -> bool:
        self._load()
        return self._offline

    def _hash_embed(self, texts: list[str]) -> list[list[float]]:
        """Simple hash-based embedding (not semantic, but enables storage).
        The real search quality comes from BM25, not these vectors."""
        dim = 384
        results = []
        for text in texts:
            vec = [0.0] * dim
            # Use character n-grams to create a deterministic "embedding"
            # This gives some weak similarity signal for exact substring matches
            for i in range(0, len(text) - 1, max(1, len(text) // dim)):
                chunk = text[i:i+4]
                h = int(hashlib.md5(chunk.encode()).hexdigest()[:8], 16)
                idx = h % dim
                vec[idx] += 0.1
            # Normalize
            norm = sum(v * v for v in vec) ** 0.5
            if norm > 0:
                vec = [v / norm for v in vec]
            results.append(vec)
        return results
