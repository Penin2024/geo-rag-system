"""
Batch import all documents from 毕设材料 into the knowledge base.
"""
import os
import sys
import re
import hashlib
import logging

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config import settings
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch

logging.basicConfig(level=logging.INFO, format='%(asctime)s [%(levelname)s] %(message)s')
logger = logging.getLogger(__name__)

DOC_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "毕设材料")

def parse_file(filepath):
    """Parse any supported file type to plain text."""
    ext = os.path.splitext(filepath)[1].lower()

    if ext == '.doc':
        return parse_doc(filepath)
    elif ext == '.docx':
        return parse_docx(filepath)
    elif ext == '.pdf':
        return parse_pdf(filepath)
    elif ext in ('.xls', '.xlsx'):
        return parse_excel(filepath)
    elif ext in ('.txt', '.md'):
        with open(filepath, 'r', encoding='utf-8', errors='replace') as f:
            return f.read()
    else:
        return ""


def parse_doc(filepath):
    """Parse old .doc files — try UTF-16LE first (best for Chinese docs), then textract, then olefile."""
    text = parse_doc_utf16(filepath)
    if text and len(text) > 200:
        return text
    try:
        import textract
        text = textract.process(filepath).decode('utf-8', errors='replace')
        logger.info(f"  textract parsed .doc: {len(text)} chars")
        return text
    except Exception as e:
        logger.warning(f"  textract failed for .doc: {e}")
    return parse_doc_ole(filepath)


def parse_doc_utf16(filepath):
    """Extract text from .doc by reading raw bytes as UTF-16LE.
    Works well for Chinese .doc files created by modern Word versions."""
    try:
        with open(filepath, 'rb') as f:
            data = f.read()
        # .doc files store text in UTF-16LE internally
        text = data.decode('utf-16-le', errors='ignore')
        # Filter: keep only printable characters and common whitespace
        text = ''.join(c for c in text if c.isprintable() or c in '\n\r\t')
        if len(text) > 200:
            text = clean_doc_text(text)
            logger.info(f"  UTF-16LE parsed .doc: {len(text)} chars")
            return text
    except Exception as e:
        logger.warning(f"  UTF-16LE parse failed: {e}")
    return ""


def clean_doc_text(text):
    """Remove binary garbage from UTF-16LE decoded .doc text.
    Keeps: Chinese, ASCII alphanumeric, common punctuation, whitespace.
    Removes: isolated random Unicode chars from binary formatting data."""
    import re
    result = []
    # Split into segments of valid text, drop garbage
    for segment in re.split(r'([一-鿿　-〿＀-￯a-zA-Z0-9\s\-_.,;:!?()（）【】《》、：；""''＋＝－×÷％＃@/\\|\[\]{}<>]+)', text):
        if re.match(r'^[一-鿿　-〿＀-￯a-zA-Z0-9\s\-_.,;:!?()（）【】《》、：；""''＋＝－×÷％＃@/\\|\[\]{}<>]+$', segment):
            if len(segment.strip()) > 0:
                result.append(segment)
    return '\n'.join(result)


def parse_doc_ole(filepath):
    """Fallback: extract text from .doc using olefile (reads WordDocument stream)."""
    try:
        import olefile
        ole = olefile.OleFileIO(filepath)
        if ole.exists('WordDocument'):
            # Try reading the text from the main document stream
            data = ole.openstream('WordDocument').read()
            # Extract readable text (crude: just take printable ASCII/Chinese chars)
            text = extract_readable(data)
            ole.close()
            if len(text) > 200:
                logger.info(f"  olefile parsed .doc: {len(text)} chars")
                return text
        ole.close()
    except Exception as e:
        logger.warning(f"  olefile failed for .doc: {e}")
    return ""


def parse_docx(filepath):
    try:
        from docx import Document
        doc = Document(filepath)
        text = "\n".join(p.text for p in doc.paragraphs)
        logger.info(f"  python-docx parsed: {len(text)} chars")
        return text
    except Exception as e:
        logger.warning(f"  docx parse failed: {e}")
        return ""


def parse_pdf(filepath):
    try:
        from pypdf import PdfReader
        reader = PdfReader(filepath)
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        logger.info(f"  pypdf parsed: {len(text)} chars")
        return text
    except Exception as e:
        logger.warning(f"  pdf parse failed: {e}")
        return ""


def parse_excel(filepath):
    try:
        if filepath.endswith('.xls'):
            import xlrd
            wb = xlrd.open_workbook(filepath)
            parts = []
            for sheet in wb.sheet_names():
                ws = wb.sheet_by_name(sheet)
                parts.append(f"## {sheet}")
                for row_idx in range(ws.nrows):
                    row = [str(ws.cell_value(row_idx, c)) for c in range(ws.ncols)]
                    parts.append("\t".join(row))
            text = "\n".join(parts)
        else:
            import openpyxl
            wb = openpyxl.load_workbook(filepath, data_only=True)
            parts = []
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                parts.append(f"## {sheet_name}")
                for row in ws.iter_rows(values_only=True):
                    parts.append("\t".join(str(c) if c is not None else "" for c in row))
            text = "\n".join(parts)
        logger.info(f"  excel parsed: {len(text)} chars")
        return text
    except Exception as e:
        logger.warning(f"  excel parse failed: {e}")
        return ""


def extract_readable(data):
    """Extract readable text from binary data, including Chinese characters."""
    result = []
    i = 0
    while i < len(data):
        b = data[i]
        if 0x20 <= b <= 0x7E:  # ASCII printable
            result.append(chr(b))
        elif b >= 0x80:  # Multi-byte (UTF-8 / GBK Chinese)
            # Try to read 2-3 byte sequences
            if i + 2 < len(data):
                try:
                    chunk = data[i:i+3]
                    char = chunk.decode('utf-8')
                    if char.isprintable():
                        result.append(char)
                        i += 2
                    else:
                        i += 1
                        continue
                except:
                    try:
                        chunk = data[i:i+2]
                        char = chunk.decode('gbk', errors='ignore')
                        if char and char.isprintable():
                            result.append(char)
                            i += 1
                    except:
                        pass
        i += 1
    text = ''.join(result)
    # Filter: keep sequences of 3+ readable chars
    return text


def clean_text(text):
    """Clean and normalize extracted text."""
    text = re.sub(r'\n{3,}', '\n\n', text)
    text = re.sub(r' {2,}', ' ', text)
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', text)
    return text.strip()


def chunk_text(text, chunk_size=500, overlap=80):
    """Split text into overlapping chunks."""
    chunks = []
    sentences = re.split(r'(?<=[。！？.!?\n])\s*', text)
    current = ""
    for sent in sentences:
        if len(current) + len(sent) > chunk_size and current:
            chunks.append(current.strip())
            if len(current) > overlap:
                current = current[-overlap:] + sent
            else:
                current = sent
        else:
            current += sent
    if current.strip():
        chunks.append(current.strip())
    return chunks


def guess_category(filepath):
    name = os.path.basename(filepath).lower()
    dirname = os.path.basename(os.path.dirname(filepath)).lower()
    combined = name + dirname
    if any(w in combined for w in ['规范', 'spec', 'standard']):
        return '录井规范'
    elif any(w in combined for w in ['报告', 'report', '完井']):
        return '报告编写'
    elif any(w in combined for w in ['日报', 'daily', 'atsj', '模板', '字段']):
        return '日报规则'
    elif any(w in combined for w in ['术语', '词汇', 'term', 'glossary', '词典', '石油专业']):
        return '术语词汇'
    return '录井规范'


def main():
    logger.info(f"Scanning: {DOC_DIR}")

    # Initialize services
    logger.info("Loading embedding model...")
    emb = EmbeddingService()
    se = HybridSearch(emb)
    total_chunks = 0
    files_processed = 0

    for root, dirs, files in os.walk(DOC_DIR):
        # Skip temp files
        dirs[:] = [d for d in dirs if d != '新建文件夹']
        for f in files:
            if f.startswith('~$'):
                continue
            filepath = os.path.join(root, f)
            ext = os.path.splitext(f)[1].lower()
            if ext not in ('.doc', '.docx', '.pdf', '.xls', '.xlsx', '.txt'):
                continue

            logger.info(f"Processing: {f}")
            text = parse_file(filepath)

            if not text or len(text.strip()) < 50:
                logger.warning(f"  SKIP: no meaningful text extracted from {f}")
                continue

            text = clean_text(text)
            chunks = chunk_text(text)
            if not chunks:
                logger.warning(f"  SKIP: no chunks generated from {f}")
                continue

            category = guess_category(filepath)
            file_id = hashlib.md5(filepath.encode()).hexdigest()[:12]

            chunk_docs = []
            for i, chunk in enumerate(chunks):
                if len(chunk.strip()) < 20:
                    continue
                chunk_id = f"{file_id}_{i}"
                chunk_docs.append({
                    "id": chunk_id,
                    "content": chunk,
                    "metadata": {
                        "title": f,
                        "documentId": file_id,
                        "chunkIndex": i,
                        "category": category,
                        "source": os.path.relpath(filepath, DOC_DIR)
                    }
                })

            if chunk_docs:
                se.index_documents(chunk_docs)
                total_chunks += len(chunk_docs)
                files_processed += 1
                logger.info(f"  Indexed {len(chunk_docs)} chunks (category: {category})")

    logger.info(f"DONE: {files_processed} files, {total_chunks} chunks indexed")


if __name__ == "__main__":
    main()
