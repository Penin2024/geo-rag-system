import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    # Server
    host: str = "0.0.0.0"
    port: int = 8001

    # Security
    internal_key: str = os.getenv("INTERNAL_SERVICE_KEY", "dev-internal-service-key")

    # DeepSeek API
    deepseek_api_key: str = os.getenv("DEEPSEEK_API_KEY", "")
    deepseek_base_url: str = "https://api.deepseek.com"
    deepseek_model: str = "deepseek-chat"

    # ChromaDB
    chroma_persist_dir: str = "./data/chroma"

    # BGE-M3
    embedding_model: str = "BAAI/bge-small-zh-v1.5"  # Cached, 512-dim, 3-4x faster
    reranker_model: str = "BAAI/bge-reranker-v2-m3"

    # Upload
    upload_dir: str = "./uploads"

    # Neo4j (optional for V1)
    neo4j_uri: str = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    neo4j_user: str = os.getenv("NEO4J_USER", "neo4j")
    neo4j_password: str = os.getenv("NEO4J_PASSWORD", "password")

    class Config:
        env_file = ".env"

settings = Settings()
