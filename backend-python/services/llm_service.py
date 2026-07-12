"""
LLM Service — DeepSeek API integration via OpenAI-compatible SDK.
"""
import logging
from openai import AsyncOpenAI
from config import settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """你是一个地质录井领域的专业AI助手。你拥有录井规范、完井报告标准、日报规则和石油术语等专业知识。

回答要求：
1. 使用中文回答
2. 基于录井规范和专业文献给出有据可依的回答
3. 涉及数值范围时，给出具体的参考标准和数值
4. 涉及施工操作时，标注"具体操作请以现场工程师判断为准"
5. 使用Markdown格式组织回答：## 分析过程、## 结论等结构
6. 引用来源使用[1][2]标注"""

class LLMService:
    def __init__(self):
        self.client = AsyncOpenAI(
            api_key=settings.deepseek_api_key,
            base_url=settings.deepseek_base_url
        )
        self.model = settings.deepseek_model

    async def generate_stream(self, question: str):
        """Stream generate answer via DeepSeek API"""
        try:
            stream = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": question}
                ],
                temperature=0.3,
                max_tokens=2048,
                stream=True
            )
            async for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
        except Exception as e:
            logger.error(f"DeepSeek API error: {e}")
            yield f"[LLM服务异常: {str(e)[:100]}]\n\n请检查 DeepSeek API Key 和网络连接。"

    async def generate_stream_with_prompt(self, prompt: str):
        """Stream generate with a full prompt (RAG context already included)"""
        try:
            stream = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "user", "content": prompt}
                ],
                temperature=0.3,
                max_tokens=2048,
                stream=True
            )
            async for chunk in stream:
                if chunk.choices[0].delta.content:
                    yield chunk.choices[0].delta.content
        except Exception as e:
            logger.error(f"DeepSeek API stream error: {e}")
            yield f"[LLM服务异常: {str(e)[:100]}]\n\n请检查 DeepSeek API Key 和网络连接。"

    async def generate(self, question: str) -> str:
        """Non-streaming generate"""
        try:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": question}
                ],
                temperature=0.3,
                max_tokens=2048
            )
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"DeepSeek API error: {e}")
            return f"[LLM服务异常: {str(e)[:100]}]\n\n请检查 DeepSeek API Key 和网络连接。"

    async def generate_with_prompt(self, prompt: str) -> str:
        """Non-streaming generate with a full prompt (RAG context included).
        Raises exception on failure so caller can handle fallback."""
        response = await self.client.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            max_tokens=2048
        )
        return response.choices[0].message.content
