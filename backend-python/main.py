from fastapi import FastAPI, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from config import settings
from routers import chat, documents, search, health

app = FastAPI(title="GeoLog AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def verify_internal_key(x_internal_key: str = Header(None)):
    if x_internal_key != settings.internal_key:
        raise HTTPException(status_code=403, detail="Forbidden")
    return True

app.include_router(health.router, prefix="/ai/v1", tags=["health"])
app.include_router(chat.router, prefix="/ai/v1", tags=["chat"])
app.include_router(documents.router, prefix="/ai/v1", dependencies=[Depends(verify_internal_key)], tags=["documents"])
app.include_router(search.router, prefix="/ai/v1", tags=["search"])

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.host, port=settings.port, reload=True)
