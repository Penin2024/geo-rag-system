import json
import asyncio
import logging
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from services.llm_service import LLMService
from services.embedding_service import EmbeddingService
from services.hybrid_search import HybridSearch

logger = logging.getLogger(__name__)

router = APIRouter()

llm = None
embedding = None
search_engine = None

def get_llm():
    global llm
    if llm is None:
        try:
            llm = LLMService()
        except Exception:
            llm = False
    return llm if llm is not False else None

def get_search():
    global search_engine, embedding
    if search_engine is None:
        try:
            embedding = EmbeddingService()
            search_engine = HybridSearch(embedding)
        except Exception:
            search_engine = False
    return search_engine if search_engine is not False else None


class ChatRequest(BaseModel):
    question: str
    history: list = Field(default_factory=list)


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


@router.post("/chat")
async def chat(req: ChatRequest):
    async def generate():
        question = req.question
        search_results = []
        start_time = asyncio.get_event_loop().time()

        # Phase 1: Search knowledge base
        se = get_search()
        if se:
            try:
                search_results = se.search(question, top_k=5)
            except Exception as e:
                logger.error(f"Search failed: {e}")

        # Phase 2: Intent classification (based on question analysis)
        intent_type, confidence, sub_questions = classify_intent(question)
        yield f"event: intent\ndata: {json.dumps({'intent': intent_type, 'confidence': confidence}, ensure_ascii=False)}\n\n"
        await asyncio.sleep(0.1)

        # Phase 3: Sub-questions
        yield f"event: sub_questions\ndata: {json.dumps({'questions': sub_questions}, ensure_ascii=False)}\n\n"
        await asyncio.sleep(0.1)

        # Phase 4: KG path (from search results metadata if available)
        kg_path = build_kg_path(search_results, question)
        yield f"event: kg_path\ndata: {json.dumps(kg_path, ensure_ascii=False)}\n\n"
        await asyncio.sleep(0.1)

        # Phase 5: Build context and generate with LLM
        context = build_context(search_results, question)

        llm_error = False
        try:
            llm_service = get_llm()
            if llm_service:
                prompt = RAG_PROMPT.format(context=context, question=question)
                first_token = True
                async for token in llm_service.generate_stream_with_prompt(prompt):
                    if first_token and token.startswith("[LLM服务异常"):
                        llm_error = True
                        break
                    first_token = False
                    yield f"event: token\ndata: {json.dumps({'text': token}, ensure_ascii=False)}\n\n"
            else:
                llm_error = True
        except Exception as e:
            logger.error(f"LLM failed: {e}")
            llm_error = True

        if llm_error:
            llm_service = get_llm()
            if llm_service:
                try:
                    # Retry with sync non-streaming call
                    content = await llm_service.generate_with_prompt(
                        RAG_PROMPT.format(context=context, question=question))
                    for i in range(0, len(content), 5):
                        chunk = content[i:i+5]
                        yield f"event: token\ndata: {json.dumps({'text': chunk}, ensure_ascii=False)}\n\n"
                        await asyncio.sleep(0.01)
                except Exception:
                    fallback = generate_fallback_answer(question, search_results)
                    for i in range(0, len(fallback), 5):
                        chunk = fallback[i:i+5]
                        yield f"event: token\ndata: {json.dumps({'text': chunk}, ensure_ascii=False)}\n\n"
                        await asyncio.sleep(0.01)
            else:
                fallback = generate_fallback_answer(question, search_results)
                for i in range(0, len(fallback), 5):
                    chunk = fallback[i:i+5]
                    yield f"event: token\ndata: {json.dumps({'text': chunk}, ensure_ascii=False)}\n\n"
                    await asyncio.sleep(0.01)

        await asyncio.sleep(0.05)

        # Phase 6: Sources
        sources = [
            {"docTitle": r.get("title", "未知文档"), "score": r.get("score", 0.5)}
            for r in (search_results[:5] if search_results else [])
        ]
        if not sources:
            sources = [{"docTitle": "录井知识库", "score": 0.5}]
        yield f"event: sources\ndata: {json.dumps({'chunks': sources}, ensure_ascii=False)}\n\n"

        latency = int((asyncio.get_event_loop().time() - start_time) * 1000)
        yield f"event: done\ndata: {json.dumps({'latencyMs': latency})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")


@router.post("/chat/sync")
async def chat_sync(req: ChatRequest):
    """Non-streaming sync endpoint for Java backend integration"""
    question = req.question
    start_time = asyncio.get_event_loop().time()

    # Search knowledge base
    search_results = []
    se = get_search()
    if se:
        try:
            search_results = se.search(question, top_k=5)
        except Exception as e:
            logger.error(f"Search failed: {e}")

    # Intent
    intent_type, confidence, sub_questions = classify_intent(question)

    # KG path
    kg_path = build_kg_path(search_results, question)

    # Generate answer
    context = build_context(search_results, question)

    content = ""
    try:
        llm_service = get_llm()
        if llm_service:
            prompt = RAG_PROMPT.format(context=context, question=question)
            content = await llm_service.generate_with_prompt(prompt)
        else:
            raise Exception("LLM not available")
    except Exception as e:
        logger.error(f"LLM sync failed: {e}")
        content = generate_fallback_answer(question, search_results)

    latency = int((asyncio.get_event_loop().time() - start_time) * 1000)

    sources = [
        {"docTitle": r.get("title", "未知文档"), "score": r.get("score", 0.5)}
        for r in (search_results[:5] if search_results else [])
    ]
    if not sources:
        sources = [{"docTitle": "录井知识库", "score": 0.5}]

    return {
        "intent": {"type": intent_type, "confidence": confidence},
        "subQuestions": sub_questions,
        "kgPath": kg_path,
        "content": content,
        "sources": sources,
        "latencyMs": latency
    }


def classify_intent(question: str):
    """Simple keyword-based intent classification"""
    q = question.lower()

    if any(w in q for w in ["怎么判断", "原因", "为什么", "故障", "异常", "问题", "诊断", "排除"]):
        return "故障诊断", 0.92, ["异常原因分析", "关键指标判断", "鉴别诊断方法", "处理建议"]
    elif any(w in q for w in ["规范", "标准", "步骤", "流程", "规程", "要求"]):
        return "规范检索", 0.90, ["相关规范标准", "操作步骤要点", "关键参数要求"]
    elif any(w in q for w in ["日报", "表格", "填写", "字段", "atsj", "数据表"]):
        return "日报规则", 0.88, ["表结构说明", "字段填写规则", "数据验证方法"]
    elif any(w in q for w in ["什么", "定义", "含义", "解释", "概念"]):
        return "术语查询", 0.95, ["术语定义", "概念解释", "相关知识点"]
    else:
        return "通用问答", 0.80, ["问题分析", "知识检索", "综合回答"]


def build_kg_path(search_results, question):
    """Build a simple KG path from search results"""
    nodes = []
    edges = []

    if search_results:
        # Extract keywords from question as KG nodes
        keywords = extract_keywords(question)
        for i, kw in enumerate(keywords[:4]):
            nodes.append({"label": kw, "type": "concept"})

        for i in range(len(nodes) - 1):
            edges.append({"from": i, "to": i + 1, "relation": "关联"})

        # Add a result node from first search result
        if search_results:
            title = search_results[0].get("title", "")[:10]
            nodes.append({"label": title, "type": "result"})
            if nodes:
                edges.append({"from": len(nodes) - 2, "to": len(nodes) - 1, "relation": "参考"})

    if not nodes:
        nodes = [{"label": "录井知识库", "type": "concept"}]

    return {"nodes": nodes, "edges": edges}


def extract_keywords(text):
    """Extract key Chinese technical terms from text"""
    import re
    keywords = []
    patterns = [
        r'[一-鿿]{2,6}(?:录井|异常|检测|分析|识别|判断)',
        r'[一-鿿]{2,6}(?:规范|标准|规则|步骤|方法)',
        r'(?:钻时|钻压|泥浆|气测|防喷|井控)[一-鿿]{0,4}',
        r'(?:砂岩|泥岩|地层|油气|烃)[一-鿿]{0,4}',
        r'[A-Z]{2,6}',
        r'ATSJ\d+',
    ]
    seen = set()
    for pattern in patterns:
        for match in re.findall(pattern, text):
            if match not in seen:
                seen.add(match)
                keywords.append(match)
    if not keywords:
        # Fallback: extract 2-4 char Chinese words
        for m in re.findall(r'[一-鿿]{2,4}', text):
            if m not in seen:
                seen.add(m)
                keywords.append(m)
    return keywords[:5]


def build_context(search_results, question):
    """Build RAG context from search results"""
    if not search_results:
        return f"用户问题涉及录井领域知识：{question}。请基于你的录井专业知识，给出有据可依的回答。如果无法确定，请诚实说明。"

    parts = []
    for i, r in enumerate(search_results[:5]):
        title = r.get("title", "未知文档")
        snippet = r.get("snippet", "")
        score = r.get("score", 0)
        if snippet:
            parts.append(f"[{i+1}] {title} (相关性: {score:.2f})\n{snippet}")

    if parts:
        return "\n\n".join(parts)
    return f"用户问题：{question}\n请基于录井专业知识回答。"


def generate_fallback_answer(question, search_results):
    """Generate a reasonable fallback answer when LLM is unavailable"""
    if search_results:
        parts = ["## 知识库检索结果\n"]
        for i, r in enumerate(search_results[:3]):
            title = r.get("title", "未知文档")
            snippet = r.get("snippet", "")
            parts.append(f"**{i+1}. {title}**\n{snippet}\n")
        parts.append(f"\n> 以上信息来自录井知识库，供参考。AI 大模型服务暂时不可用，已为您展示检索结果。\n\n## 建议\n请检查 DeepSeek API 配置是否正确，或联系管理员。")
        return "\n".join(parts)
    return f"## 关于「{question}」\n\n抱歉，当前 AI 服务和知识库均不可用。请确保：\n1. Python AI 服务已启动\n2. 知识库中已导入文档\n3. DeepSeek API Key 配置正确\n\n> 此回答为系统离线状态下的兜底回复。"
