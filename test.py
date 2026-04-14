from dotenv import load_dotenv
import os
from openai import OpenAI

load_dotenv()

client = OpenAI(api_key=os.getenv("AI_API_Key"))

response = client.responses.create(
    model="gpt-5.4",
    input="Summarize this webpage, 'https://medium.com/muthoni-wanyoike/implementing-text-summarization-using-openais-gpt-api-d9e0c68f9290'"
)

print(response.output_text)