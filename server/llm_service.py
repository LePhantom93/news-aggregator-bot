"""
LLM service for translating news and generating political analysis.
Uses the Manus built-in LLM API for translations and analysis.
"""

import os
import json
import logging
from typing import Dict, Optional, Tuple
import requests

logger = logging.getLogger(__name__)

class LLMService:
    """Service for LLM-based translation and analysis."""
    
    def __init__(self):
        self.api_url = os.getenv("BUILT_IN_FORGE_API_URL", "")
        self.api_key = os.getenv("BUILT_IN_FORGE_API_KEY", "")
        self.timeout = 30
    
    def _call_llm(self, messages: list, temperature: float = 0.7) -> Optional[str]:
        """
        Call the LLM API.
        
        Args:
            messages: List of message dictionaries with 'role' and 'content'
            temperature: Temperature for generation (0-1)
            
        Returns:
            Generated text or None if error
        """
        if not self.api_url or not self.api_key:
            logger.error("LLM API credentials not configured")
            return None
        
        try:
            headers = {
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json"
            }
            
            payload = {
                "model": "gpt-4o-mini",  # Using a cost-effective model
                "messages": messages,
                "temperature": temperature,
                "max_tokens": 2000
            }
            
            response = requests.post(
                f"{self.api_url}/v1/chat/completions",
                json=payload,
                headers=headers,
                timeout=self.timeout
            )
            
            response.raise_for_status()
            data = response.json()
            
            if data.get("choices") and len(data["choices"]) > 0:
                return data["choices"][0]["message"]["content"]
            
            logger.warning("No choices in LLM response")
            return None
            
        except requests.RequestException as e:
            logger.error(f"LLM API request failed: {e}")
            return None
        except Exception as e:
            logger.error(f"Unexpected error calling LLM: {e}")
            return None
    
    def translate_to_persian(self, text: str, source_language: str = "en") -> Optional[str]:
        """
        Translate text to Persian.
        
        Args:
            text: Text to translate
            source_language: Source language code (default: en)
            
        Returns:
            Translated text in Persian or None if error
        """
        if not text or len(text.strip()) == 0:
            return None
        
        messages = [
            {
                "role": "system",
                "content": "You are a professional translator. Translate the given text to Persian (Farsi). Maintain the original meaning and tone. Provide only the translation without any additional commentary."
            },
            {
                "role": "user",
                "content": f"Translate this {source_language} text to Persian:\n\n{text}"
            }
        ]
        
        return self._call_llm(messages, temperature=0.3)
    
    def analyze_news_dual_perspective(self, headline: str, article_text: str) -> Optional[Dict[str, str]]:
        """
        Generate political analysis from two perspectives: conservative and Marxist.
        
        Args:
            headline: News headline
            article_text: Full article text
            
        Returns:
            Dictionary with 'conservative' and 'marxist' keys containing analysis
        """
        if not headline or not article_text:
            return None
        
        # Conservative analysis
        conservative_messages = [
            {
                "role": "system",
                "content": """You are a political analyst writing from a right-wing conservative perspective. 
Analyze the given news from a conservative viewpoint, focusing on:
1. How this affects traditional values and national sovereignty
2. Economic implications from a free-market perspective
3. Impact on Iran and the broader Middle East region
4. Concerns about government overreach or international interference
Keep the analysis balanced but clearly from a conservative viewpoint. Write in Persian."""
            },
            {
                "role": "user",
                "content": f"Analyze this news from a conservative perspective:\n\nHeadline: {headline}\n\nArticle: {article_text[:1000]}"
            }
        ]
        
        # Marxist analysis
        marxist_messages = [
            {
                "role": "system",
                "content": """You are a political analyst writing from a Marxist left-wing perspective.
Analyze the given news from a Marxist viewpoint, focusing on:
1. Class struggle and capitalist exploitation
2. Imperialism and international power dynamics
3. Impact on working class and oppressed peoples in Iran and globally
4. Systemic inequality and structural injustice
5. Revolutionary potential and resistance movements
Keep the analysis balanced but clearly from a Marxist perspective. Write in Persian."""
            },
            {
                "role": "user",
                "content": f"Analyze this news from a Marxist perspective:\n\nHeadline: {headline}\n\nArticle: {article_text[:1000]}"
            }
        ]
        
        conservative_analysis = self._call_llm(conservative_messages, temperature=0.7)
        marxist_analysis = self._call_llm(marxist_messages, temperature=0.7)
        
        if conservative_analysis and marxist_analysis:
            return {
                "conservative": conservative_analysis,
                "marxist": marxist_analysis
            }
        
        return None
    
    def summarize_article(self, article_text: str, max_sentences: int = 3) -> Optional[str]:
        """
        Summarize an article in Persian.
        
        Args:
            article_text: Full article text
            max_sentences: Maximum number of sentences in summary
            
        Returns:
            Summarized text in Persian or None if error
        """
        if not article_text or len(article_text.strip()) == 0:
            return None
        
        messages = [
            {
                "role": "system",
                "content": f"Summarize the given text in Persian in no more than {max_sentences} sentences. Maintain the key information and original meaning."
            },
            {
                "role": "user",
                "content": f"Summarize this article:\n\n{article_text[:2000]}"
            }
        ]
        
        return self._call_llm(messages, temperature=0.3)
