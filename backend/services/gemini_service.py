import os
import google.generativeai as genai
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

class GeminiService:
    def __init__(self):
        api_key = os.getenv("GOOGLE_API_KEY")
        if not api_key or api_key == "your_api_key_here":
            self.enabled = False
            print("[!] Gemini API key not found. AI features will be disabled.")
        else:
            self.enabled = True
            genai.configure(api_key=api_key)
            self.model = genai.GenerativeModel('gemini-flash-latest')
            print("[*] Gemini API initialized successfully.")

    def generate_response(self, prompt, student_context=None):
        if not self.enabled:
            return None

        # Build context-aware system prompt
        system_prompt = "You are a helpful Student Support Agent for Vignan's University.\n"
        if student_context:
            system_prompt += f"Context: You are talking to {student_context.get('name')}, a student in the {student_context.get('department')} department (Year {student_context.get('year')}, Sem {student_context.get('semester')}).\n"
        
        system_prompt += "Provide helpful, concise, and professional answers. If you are unsure about university-specific policies that aren't in the context, suggest the student contact the academic office.\n\n"
        
        full_prompt = system_prompt + "Student Query: " + prompt

        try:
            response = self.model.generate_content(full_prompt)
            return response.text
        except Exception as e:
            print(f"[!] Gemini generation error: {e}")
            return None
