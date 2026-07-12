"""
批量问答数据生成脚本

流程：
1. 读取 uploads 目录下的知识库文档，分块
2. 随机采样若干个分块
3. 对每个分块，调用 DeepSeek 生成 2~3 个领域相关问题
4. 用现有 RAG 流程生成回答（检索 + LLM）
5. 通过 Java 后端 API 写入 qa_record 表，时间戳随机散布

用法：
    cd backend-python
    python scripts/generate_qa_data.py --chunks 80 --per-chunk 2 --days 30
"""

import os
import sys
import json
import random
import asyncio
import argparse
from datetime import datetime, timedelta
from pathlib import Path

# Ensure backend-python is on sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import requests
from config import settings
from services.llm_service import LLMService
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch


# ---- User pool ----
USERS = [
    {"username": "admin", "realName": "管理员"},
    {"username": "zhangsan", "realName": "张三"},
    {"username": "lisi", "realName": "李四"},
    {"username": "wangwu", "realName": "王五"},
    {"username": "zhaoliu", "realName": "赵六"},
    {"username": "sunqi", "realName": "孙七"},
]

# ---- Document loader ----
def load_file_content(filepath: str) -> str:
    """Load text from .txt, .doc, .docx, .pdf files."""
    ext = Path(filepath).suffix.lower()
    try:
        if ext == ".txt":
            with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                return f.read()
        elif ext == ".doc":
            # Legacy .doc — try antiword or textract; fallback to raw read
            try:
                import subprocess
                result = subprocess.run(["antiword", filepath], capture_output=True, text=True)
                if result.returncode == 0:
                    return result.stdout
            except Exception:
                pass
            with open(filepath, "rb") as f:
                raw = f.read()
                # crude text extraction: keep printable ascii + common chinese ranges
                text = ""
                for ch in raw.decode("utf-8", errors="ignore"):
                    if ch.isprintable() or '一' <= ch <= '鿿':
                        text += ch
                return text
        elif ext == ".docx":
            from docx import Document
            doc = Document(filepath)
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        elif ext == ".pdf":
            from pypdf import PdfReader
            reader = PdfReader(filepath)
            return "\n".join(page.extract_text() or "" for page in reader.pages)
    except Exception as e:
        print(f"  [WARN] Failed to load {filepath}: {e}")
    return ""


def chunk_text(text: str, chunk_size: int = 500) -> list[str]:
    """Simple fixed-size chunking with paragraph awareness."""
    paragraphs = text.split("\n")
    chunks = []
    buf = ""
    for para in paragraphs:
        para = para.strip()
        if not para:
            continue
        if len(buf) + len(para) > chunk_size and buf:
            chunks.append(buf.strip())
            buf = para
        else:
            buf += ("\n" if buf else "") + para
    if buf.strip():
        chunks.append(buf.strip())
    return [c for c in chunks if len(c) > 100]  # drop tiny chunks


def sample_chunks(upload_dir: str, n: int) -> list[str]:
    """Load all docs from uploads, chunk them, randomly sample n chunks."""
    all_chunks = []
    upload_path = Path(upload_dir)
    if not upload_path.exists():
        print(f"[ERROR] Upload directory not found: {upload_dir}")
        return []

    files = list(upload_path.iterdir())
    print(f"  Found {len(files)} files in {upload_dir}")

    for filepath in files:
        if filepath.suffix.lower() in (".txt", ".doc", ".docx", ".pdf"):
            content = load_file_content(str(filepath))
            if content:
                chunks = chunk_text(content)
                all_chunks.extend(chunks)
                print(f"    {filepath.name}: {len(chunks)} chunks")

    print(f"  Total chunks: {len(all_chunks)}, sampling {min(n, len(all_chunks))}")
    return random.sample(all_chunks, min(n, len(all_chunks)))


# ---- Question generation ----
QUESTION_GEN_PROMPT = """你是一个地质录井领域的专家。请根据以下知识库文档片段，生成 {n} 个与该内容相关的问题。

## 要求
1. 问题必须是可以从给定文档片段中找到答案的具体问题
2. 问题应该多样化：涵盖术语定义、操作规范、故障诊断、数据规则等不同角度
3. 每个问题 10~30 个字
4. 只输出问题列表，每行一个问题，用换行分隔，不要编号，不要其他文字

## 文档内容
{chunk}

请生成 {n} 个问题："""


async def generate_questions(llm: LLMService, chunk: str, n: int = 3) -> list[str]:
    """Use DeepSeek to generate questions from a document chunk."""
    prompt = QUESTION_GEN_PROMPT.format(n=n, chunk=chunk[:2000])
    try:
        response = await llm.generate_with_prompt(prompt)
        questions = [q.strip() for q in response.split("\n") if q.strip() and len(q.strip()) > 5]
        return questions[:n]
    except Exception as e:
        print(f"  [WARN] Question generation failed: {e}")
        return []


# ---- RAG answer generation ----
RAG_PROMPT = """你是一个地质录井领域的专业AI助手。请严格基于以下检索到的知识库内容回答用户问题。

## 知识库参考内容
{context}

## 回答要求
1. 严格基于上述参考内容回答，不要编造信息
2. 使用中文回答，专业术语保留英文缩写
3. 涉及数值范围时，给出具体的参考标准和数值
4. 涉及施工操作时，标注"具体操作请以现场工程师判断为准"
5. 使用Markdown格式组织：## 分析过程、## 结论等结构
6. 引用来源使用 [1][2] 标注

## 用户问题
{question}

请回答："""


def classify_intent(question: str) -> tuple[str, float]:
    """Simple keyword-based intent classification (mirrors chat.py)."""
    q = question.lower()
    if any(w in q for w in ["怎么判断", "原因", "为什么", "故障", "异常", "问题", "诊断", "排除"]):
        return "故障诊断", random.uniform(0.85, 0.95)
    elif any(w in q for w in ["规范", "标准", "步骤", "流程", "规程", "要求"]):
        return "规范检索", random.uniform(0.85, 0.95)
    elif any(w in q for w in ["日报", "表格", "填写", "字段", "atsj", "数据表"]):
        return "日报规则", random.uniform(0.82, 0.92)
    elif any(w in q for w in ["什么", "定义", "含义", "解释", "概念"]):
        return "术语查询", random.uniform(0.88, 0.98)
    else:
        return "通用问答", random.uniform(0.75, 0.88)


async def generate_answer(llm: LLMService, search_engine: HybridSearch,
                          question: str) -> dict:
    """Run RAG pipeline: search → build context → LLM generate."""
    # Search
    search_results = []
    if search_engine:
        try:
            search_results = search_engine.search(question, top_k=5)
        except Exception as e:
            print(f"    Search error: {e}")

    # Build context
    context_parts = []
    for i, r in enumerate(search_results[:5]):
        title = r.get("title", "未知文档")
        snippet = r.get("snippet", "")
        score = r.get("score", 0)
        if snippet:
            context_parts.append(f"[{i+1}] {title} (相关性: {score:.2f})\n{snippet}")
    context = "\n\n".join(context_parts) if context_parts else f"用户问题涉及录井领域知识：{question}。请基于你的录井专业知识，给出有据可依的回答。"

    # Intent
    intent_type, confidence = classify_intent(question)

    # Sub-questions (simple)
    sub_questions = [question]

    # KG path (simple)
    kg_path = {"nodes": [{"label": "录井知识库", "type": "concept"}], "edges": []}
    if search_results:
        keywords = question[:20]
        kg_path = {
            "nodes": [{"label": keywords, "type": "concept"},
                       {"label": search_results[0].get("title", "")[:10], "type": "result"}],
            "edges": [{"from": 0, "to": 1, "relation": "参考"}]
        }

    # Generate answer
    answer = ""
    try:
        prompt = RAG_PROMPT.format(context=context, question=question)
        answer = await llm.generate_with_prompt(prompt)
    except Exception as e:
        print(f"    LLM error: {e}")
        answer = f"## 关于「{question}」\n\n基于录井知识库检索结果，该问题的相关信息已在知识库中找到。具体细节请参考录井规范相关章节。"

    # Sources
    sources = [
        {"docTitle": r.get("title", "未知文档"), "score": r.get("score", 0.5)}
        for r in (search_results[:5] if search_results else [])
    ]
    if not sources:
        sources = [{"docTitle": "录井知识库", "score": 0.5}]

    return {
        "question": question,
        "answer": answer,
        "intentType": intent_type,
        "confidenceScore": confidence,
        "subQuestions": sub_questions,
        "kgPath": kg_path,
        "retrievalSources": sources,
        "latencyMs": random.randint(800, 3500),
    }


# ---- Save to backend ----
def get_auth_token() -> str | None:
    """Get a JWT token from the quick-login endpoint."""
    try:
        resp = requests.post(
            "http://localhost:8080/api/v1/auth/quick-login",
            json={"role": "admin"},
            headers={"Content-Type": "application/json"},
            timeout=10,
        )
        if resp.status_code == 200:
            data = resp.json()
            if data.get("code") == 200:
                return data["data"]["token"]
    except Exception as e:
        print(f"  [WARN] Auth failed: {e}")
    return None


def batch_import(records: list[dict], usernames: list[str], timestamps: list[str]) -> int:
    """POST batch to AdminController#importQaRecords."""
    token = get_auth_token()
    if not token:
        print("  [ERROR] 无法获取认证令牌，请确认 Java 后端已启动且 demo-mode=true")
        return 0

    payload_records = []
    for i, record in enumerate(records):
        item = {
            "username": usernames[i] if i < len(usernames) else "system",
            "question": record["question"],
            "answer": record["answer"],
            "intentType": record.get("intentType", "AI"),
            "confidenceScore": record.get("confidenceScore"),
            "latencyMs": record.get("latencyMs"),
            "createdAt": timestamps[i] if i < len(timestamps) else None,
        }
        if record.get("subQuestions"):
            item["subQuestions"] = json.dumps(record["subQuestions"], ensure_ascii=False)
        if record.get("kgPath"):
            item["kgPath"] = json.dumps(record["kgPath"], ensure_ascii=False)
        if record.get("retrievalSources"):
            item["retrievalSources"] = json.dumps(record["retrievalSources"], ensure_ascii=False)
        payload_records.append(item)

    # Send in batches of 50 to avoid oversized request
    total_imported = 0
    batch_size = 50
    for start in range(0, len(payload_records), batch_size):
        batch = payload_records[start:start + batch_size]
        try:
            resp = requests.post(
                "http://localhost:8080/api/v1/admin/qa-records/import",
                json={"records": batch},
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {token}",
                },
                timeout=30,
            )
            if resp.status_code == 200:
                data = resp.json()
                imported = data.get("data", {}).get("imported", 0)
                total_imported += imported
            else:
                print(f"  [WARN] Import batch failed: HTTP {resp.status_code}")
        except Exception as e:
            print(f"  [WARN] Import batch exception: {e}")

    return total_imported


# ---- Main ----
def generate_timestamps(n: int, days: int) -> list[str]:
    """Generate n timestamps randomly scattered across the last `days` days."""
    now = datetime.now()
    timestamps = []
    for _ in range(n):
        offset_seconds = random.randint(0, days * 24 * 3600)
        ts = now - timedelta(seconds=offset_seconds)
        timestamps.append(ts.strftime("%Y-%m-%d %H:%M:%S"))
    return sorted(timestamps, reverse=True)


async def main():
    parser = argparse.ArgumentParser(description="批量生成问答数据")
    parser.add_argument("--chunks", type=int, default=80, help="采样的文档分块数量")
    parser.add_argument("--per-chunk", type=int, default=2, help="每个分块生成的问题数")
    parser.add_argument("--days", type=int, default=30, help="时间戳散布天数")
    parser.add_argument("--upload-dir", type=str, default="D:/aa/uploads",
                        help="上传文档目录路径")
    parser.add_argument("--dry-run", action="store_true",
                        help="仅生成问题和答案，不写入数据库")
    args = parser.parse_args()

    print("=" * 60)
    print("批量问答数据生成器")
    print("=" * 60)
    print(f"  采样分块: {args.chunks}")
    print(f"  每块问题: {args.per_chunk}")
    print(f"  时间跨度: {args.days} 天")
    print(f"  预期总数: ~{args.chunks * args.per_chunk} 条")
    print()

    # Step 1: Load and sample chunks
    print("[1/4] 加载并采样文档分块...")
    chunks = sample_chunks(args.upload_dir, args.chunks)
    if not chunks:
        print("[ERROR] 没有找到文档分块，退出")
        return
    print(f"  ✓ 采样了 {len(chunks)} 个分块\n")

    # Step 2: Init services
    print("[2/4] 初始化 AI 服务...")
    try:
        llm = LLMService()
        print(f"  ✓ LLM: {settings.deepseek_model} @ {settings.deepseek_base_url}")
    except Exception as e:
        print(f"  LLM 初始化失败: {e}")
        return

    search_engine = None
    try:
        embedding = EmbeddingService()
        search_engine = HybridSearch(embedding)
        print("  ✓ 检索引擎已初始化")
    except Exception as e:
        print(f"  [WARN] 检索引擎初始化失败，将跳过检索增强: {e}")
    print()

    # Step 3: Generate questions
    print(f"[3/4] 为每个分块生成 {args.per_chunk} 个问题...")
    all_questions = []
    for i, chunk in enumerate(chunks):
        questions = await generate_questions(llm, chunk, n=args.per_chunk)
        print(f"  [{i+1}/{len(chunks)}] 生成了 {len(questions)} 个问题")
        all_questions.extend(questions)

        if (i + 1) % 10 == 0:
            print(f"    当前累计: {len(all_questions)} 个问题")

    print(f"  ✓ 共生成 {len(all_questions)} 个问题\n")

    # Step 4: Generate answers
    print("[4/4] 为每个问题生成 RAG 回答...")
    if args.dry_run:
        print("  [DRY RUN] 不会写入数据库\n")

    timestamps = generate_timestamps(len(all_questions), args.days)
    generated_records = []
    usernames = []

    for i, question in enumerate(all_questions):
        username = random.choice(USERS)["username"]

        try:
            record = await generate_answer(llm, search_engine, question)
            record["latencyMs"] = random.randint(600, 3200)

            generated_records.append(record)
            usernames.append(username)

            if args.dry_run and i < 3:
                print(f"  --- 示例 {i+1} ---")
                print(f"  用户: {username}")
                print(f"  时间: {timestamps[i]}")
                print(f"  问题: {record['question']}")
                print(f"  回答: {record['answer'][:150]}...")
                print(f"  意图: {record['intentType']} (置信度: {record['confidenceScore']:.2f})")
                print()

        except Exception as e:
            print(f"  [ERROR] 处理问题失败: {question[:30]}... -> {e}")

        if (i + 1) % 20 == 0:
            print(f"  进度: {i+1}/{len(all_questions)} | 已生成: {len(generated_records)}")

    # Step 5: Batch import
    if not args.dry_run and generated_records:
        print(f"\n[5/5] 批量导入 {len(generated_records)} 条记录到数据库...")
        imported = batch_import(generated_records, usernames, timestamps)
        print(f"  成功导入: {imported} 条")
    elif args.dry_run:
        print(f"\n[5/5] DRY RUN — 跳过导入")

    print(f"\n{'=' * 60}")
    print(f"完成！生成: {len(generated_records)} 条 | 总问题数: {len(all_questions)}")
    print(f"{'=' * 60}")


if __name__ == "__main__":
    asyncio.run(main())
