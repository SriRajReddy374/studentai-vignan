import os
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()

api_key = os.getenv("GOOGLE_API_KEY")
print(f"Testing API Key: {api_key[:10]}...")

genai.configure(api_key=api_key)
model = genai.GenerativeModel('gemini-flash-latest')

try:
    response = model.generate_content("Hello, are you working?")
    print("Response Success!")
    print(response.text)
except Exception as e:
    print(f"Response Failed: {e}")
