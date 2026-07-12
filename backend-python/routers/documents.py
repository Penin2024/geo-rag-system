import os
import re
import hashlib
import logging
import asyncio
import subprocess
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from config import settings
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch

logger = logging.getLogger(__name__)

router = APIRouter()

# Tesseract config
_TESSERACT_EXE = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
_TESSDATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tessdata")
_TESSDATA_DIR = os.path.abspath(_TESSDATA_DIR)
if not os.path.isdir(_TESSDATA_DIR):
    _TESSDATA_DIR = r"D:\aa\tmp\tessdata"

embedding = None
search_engine = None
_executor = ThreadPoolExecutor(max_workers=2)
_processing_status: dict = {}  # docId -> {"status": "processing|done|error", "message": str, "chunkCount": int}

def get_search():
    global search_engine, embedding
    if search_engine is None:
        try:
            embedding = EmbeddingService()
            search_engine = HybridSearch(embedding)
        except Exception:
            search_engine = False
    return search_engine if search_engine is not False else None

class ProcessRequest(BaseModel):
    documentId: str
    filePath: str
    fileType: str


@router.post("/documents/process")
async def process_document(req: ProcessRequest):
    """Process a document asynchronously: returns immediately, processes in background."""
    if not os.path.exists(req.filePath):
        raise HTTPException(status_code=404, detail="File not found")

    _processing_status[req.documentId] = {"status": "processing", "stage": "parse", "message": "开始处理...", "chunkCount": 0, "totalChunks": 0}

    def _process():
        try:
            # 1. Parse (with automatic OCR fallback for scanned PDFs)
            _processing_status[req.documentId] = {"status": "processing", "stage": "parse", "message": "正在解析文档（扫描版将自动OCR识别）...", "chunkCount": 0, "totalChunks": 0}
            text = parse_document(req.filePath, req.fileType)
            text = clean_text(text)
            if not text.strip():
                _processing_status[req.documentId] = {"status": "error", "stage": "error", "message": "文档内容为空（即使OCR也无法识别，请检查PDF质量）", "chunkCount": 0, "totalChunks": 0}
                return

            # Detect scanned/image-based PDF (very little text extracted from large file)
            file_size = os.path.getsize(req.filePath) if os.path.exists(req.filePath) else 0
            if file_size > 100_000 and len(text) < 500:
                _processing_status[req.documentId] = {"status": "error", "stage": "error", "message": f"PDF仅提取到{len(text)}字符，可能是扫描版/图片型PDF，缺少文本层。请使用带文字层的PDF文件", "chunkCount": 0, "totalChunks": 0}
                return

            # 2. Chunk (fast - <1 second)
            _processing_status[req.documentId] = {"status": "processing", "stage": "chunk", "message": "正在文本分块...", "chunkCount": 0, "totalChunks": 0}
            chunks = chunk_text(text, chunk_size=500, overlap=100)
            title = os.path.basename(req.filePath)

            # 3. Embed & store (slow - can take minutes)
            _processing_status[req.documentId] = {"status": "processing", "stage": "embed", "message": "正在生成向量嵌入（BGE-large-zh-v1.5, CPU）...", "chunkCount": 0, "totalChunks": len(chunks)}
            se = get_search()
            if se:
                chunk_docs = []
                for i, chunk in enumerate(chunks):
                    chunk_docs.append({
                        "id": f"{req.documentId}_{i}",
                        "content": chunk,
                        "metadata": {
                            "title": title, "documentId": req.documentId,
                            "chunkIndex": i, "category": guess_category(title)
                        }
                    })
                se.index_documents(chunk_docs)
                _processing_status[req.documentId] = {"status": "done", "stage": "done", "message": f"入库完成", "chunkCount": len(chunks), "totalChunks": len(chunks)}
            else:
                _processing_status[req.documentId] = {"status": "done", "stage": "done", "message": "已分块（搜索服务未就绪）", "chunkCount": len(chunks), "totalChunks": len(chunks)}
        except Exception as e:
            logger.error(f"Document processing error: {e}")
            _processing_status[req.documentId] = {"status": "error", "stage": "embed", "message": str(e)[:200], "chunkCount": 0, "totalChunks": 0}

    _executor.submit(_process)
    return {"status": "processing", "documentId": req.documentId, "message": "文档已提交处理"}


@router.get("/documents/process/{document_id}/status")
async def get_process_status(document_id: str):
    """Get processing status for a document."""
    status = _processing_status.get(document_id)
    if status is None:
        return {"status": "unknown", "documentId": document_id}
    return {"status": status["status"], "stage": status.get("stage", ""), "documentId": document_id, "message": status["message"], "chunkCount": status["chunkCount"]}


@router.delete("/documents/{document_id}")
async def delete_document(document_id: str):
    """Remove document vectors from ChromaDB"""
    try:
        se = get_search()
        if se and se.collection:
            # Delete chunks with matching documentId prefix
            all_data = se.collection.get()
            if all_data and all_data.get("ids"):
                ids_to_delete = [did for did in all_data["ids"] if did.startswith(f"{document_id}_")]
                if ids_to_delete:
                    se.collection.delete(ids=ids_to_delete)
                    logger.info(f"Deleted {len(ids_to_delete)} chunks for document {document_id}")
        return {"status": "success", "documentId": document_id}
    except Exception as e:
        logger.error(f"Document deletion error: {e}")
        return {"status": "error", "documentId": document_id, "message": str(e)}


def _ocr_pdf_with_tesseract(file_path: str, dpi: int = 200) -> str:
    """OCR a scanned/image-based PDF using tesseract via subprocess (zero Python deps)."""
    if not os.path.exists(_TESSERACT_EXE):
        logger.warning("Tesseract not found at %s, OCR unavailable", _TESSERACT_EXE)
        return ""

    try:
        import fitz
    except ImportError:
        logger.warning("fitz not available for OCR rendering")
        return ""

    tess_env = {**os.environ, "TESSDATA_PREFIX": _TESSDATA_DIR}
    doc = fitz.open(file_path)
    all_text = []
    for i, page in enumerate(doc):
        pix = page.get_pixmap(dpi=dpi)
        img_path = os.path.join(os.path.dirname(file_path), f"_ocr_page_{i}.png")
        pix.save(img_path)
        try:
            result = subprocess.run(
                [_TESSERACT_EXE, img_path, "stdout", "-l", "chi_sim+eng"],
                capture_output=True, timeout=120,
                env=tess_env
            )
            page_text = result.stdout.decode("utf-8", errors="replace").strip()
            if page_text:
                all_text.append(page_text)
        except Exception as e:
            logger.warning(f"OCR page {i} failed: {e}")
        finally:
            try:
                os.remove(img_path)
            except OSError:
                pass
    doc.close()
    return "\n".join(all_text)


def parse_document(file_path: str, file_type: str) -> str:
    """Parse document text based on file type"""
    ext = file_type.lower() if file_type else os.path.splitext(file_path)[1].lower().lstrip(".")

    if ext in ("txt", "md"):
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            return f.read()

    elif ext == "pdf":
        text = ""
        # 1. Try PyMuPDF (fitz) first — better text extraction
        try:
            import fitz
            doc = fitz.open(file_path)
            parts = []
            for page in doc:
                t = page.get_text()
                if t.strip():
                    parts.append(t)
            doc.close()
            text = "\n".join(parts)
            if len(text) > 200:
                return text
        except ImportError:
            logger.warning("fitz not installed")
        except Exception as e:
            logger.warning(f"fitz parse failed: {e}")

        # 2. Try pypdf as fallback
        try:
            from pypdf import PdfReader
            reader = PdfReader(file_path)
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
            if len(text) > 200:
                return text
        except ImportError:
            logger.warning("pypdf not installed")
        except Exception as e:
            logger.warning(f"pypdf parse failed: {e}")

        # 3. If text is too short, this is likely a scanned/image-based PDF — try OCR
        if len(text) < 200:
            logger.warning(f"PDF appears to be scanned/image-based (extracted only {len(text)} chars), trying OCR...")
            ocr_text = _ocr_pdf_with_tesseract(file_path)
            if ocr_text and len(ocr_text) > len(text):
                logger.info(f"OCR extracted {len(ocr_text)} chars from {file_path}")
                return ocr_text
            logger.warning(f"OCR also failed or returned less text ({len(ocr_text)} chars)")
            return text  # Return what little we got; caller should check length
        return text

    elif ext == "docx":
        try:
            from docx import Document
            doc = Document(file_path)
            return "\n".join(p.text for p in doc.paragraphs)
        except Exception:
            logger.warning("python-docx failed, trying basic read")
            return _basic_read(file_path)

    elif ext == "doc":
        # Old .doc files need UTF-16LE or textract — NOT python-docx
        text = _parse_doc_utf16(file_path)
        if text:
            return text
        try:
            import textract
            text = textract.process(file_path).decode('utf-8', errors='replace')
            if text.strip():
                return text
        except Exception:
            pass
        return _basic_read(file_path)

    elif ext in ("xls", "xlsx"):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(file_path, data_only=True)
            parts = []
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                parts.append(f"## {sheet_name}")
                for row in ws.iter_rows(values_only=True):
                    parts.append("\t".join(str(c) if c is not None else "" for c in row))
            return "\n".join(parts)
        except ImportError:
            logger.warning("openpyxl not installed, trying basic read")
            return _basic_read(file_path)

    else:
        return _basic_read(file_path)


def _basic_read(file_path: str) -> str:
    """Fallback: try reading as text"""
    try:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            return f.read()
    except Exception:
        return ""


def _parse_doc_utf16(file_path: str) -> str:
    """Parse old .doc via UTF-16LE decoding, filtering binary garbage."""
    try:
        with open(file_path, 'rb') as f:
            data = f.read()
        text = data.decode('utf-16-le', errors='ignore')
        text = ''.join(c for c in text if c.isprintable() or c in '\n\r\t')
        if len(text) < 200:
            return ""
        # Filter to keep only readable segments
        import re
        result = []
        for seg in re.split(r'([一-鿿a-zA-Z0-9\s\-_.,;:!?()（）【】《》、：；""''＋＝－×÷％＃@/\\\[\]{}<>]+)', text):
            if re.match(r'^[一-鿿a-zA-Z0-9\s\-_.,;:!?()（）【】《》、：；""''＋＝－×÷％＃@/\\\[\]{}<>]+$', seg):
                if len(seg.strip()) > 0:
                    result.append(seg)
        cleaned = '\n'.join(result)
        logger.info(f"  UTF-16LE parsed .doc: {len(cleaned)} chars")
        return cleaned if len(cleaned) > 200 else ""
    except Exception as e:
        logger.warning(f"  UTF-16LE parse failed: {e}")
        return ""


def clean_text(text: str) -> str:
    """Clean and normalize extracted text, filter garbled lines."""
    # Remove excessive whitespace
    text = re.sub(r'\n{3,}', '\n\n', text)
    text = re.sub(r' {2,}', ' ', text)
    # Remove control characters except newlines and tabs
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text)
    # Filter garbled lines using jieba
    text = _filter_garbled_lines(text)
    return text.strip()


def _filter_garbled_lines(text: str) -> str:
    """Remove lines that decode to random CJK chars (binary garbage)."""
    try:
        import jieba
    except ImportError:
        return text
    lines = text.split('\n')
    kept = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            kept.append(line)
            continue
        # Count valid Chinese words
        words = list(jieba.cut(stripped))
        real_words = [w for w in words if len(w) >= 2 and not w.isascii()]
        # Also count ASCII content
        ascii_chars = sum(1 for c in stripped if c.isascii() and c.isalpha())
        # If line has < 2 real Chinese words AND < 10 ASCII alpha chars, it's likely garbage
        if len(real_words) >= 2 or ascii_chars >= 10 or any(c.isdigit() for c in stripped):
            kept.append(line)
    return '\n'.join(kept)


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 100) -> list[str]:
    """Split text into overlapping chunks, preserving sentence boundaries"""
    chunks = []
    sentences = re.split(r'(?<=[。！？.!?\n])\s*', text)
    current = ""
    for sent in sentences:
        if len(current) + len(sent) > chunk_size and current:
            chunks.append(current.strip())
            # Keep overlap
            if len(current) > overlap:
                current = current[-overlap:] + sent
            else:
                current = sent
        else:
            current += sent
    if current.strip():
        chunks.append(current.strip())
    if not chunks:
        chunks = [text[:chunk_size]]
    return chunks


def guess_category(filename: str) -> str:
    """Guess document category from filename"""
    name = filename.lower()
    if any(w in name for w in ["规范", "标准", "spec", "standard"]):
        return "录井规范"
    elif any(w in name for w in ["报告", "report", "完井"]):
        return "报告编写"
    elif any(w in name for w in ["日报", "daily", "report", "atsj", "模板"]):
        return "日报规则"
    elif any(w in name for w in ["术语", "词汇", "term", "glossary", "词典"]):
        return "术语词汇"
    else:
        return "录井规范"
