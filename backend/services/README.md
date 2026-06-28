# Services Architecture

This directory contains the core business logic of the AGROSI backend. These services act as the "middlemen" that sit between the raw database/API endpoints and your future FastAPI routes.

## 1. Universal Chat Router (`chat_service.py`)

### What it does
Instead of creating a separate Python function for every single AI agent in the app (Main Agent, Plant Specialist, Region Agent), we built a **Universal Agent Router**.

When the frontend sends a chat message, it simply provides an `agent_type` string (e.g., `"plant_specialist"`). 

This service dynamically:
1. Validates the `agent_type` against the `AGENT_CONFIGS` dictionary.
2. Reads the correct system prompt markdown file from the `agents/prompts` folder.
3. Selects the correct OpenRouter LLM model mapped in `config.py` for that specific agent.
4. Reads the chat history from the PostgreSQL database to provide conversational memory.
5. Injects the user's personal context (like Region and Soil Type) into the prompt.
6. Calls the OpenRouter API asynchronously in a background thread.
7. Saves the LLM's response back to the database.

### Why we did it this way
- **DRY (Don't Repeat Yourself):** By centralizing the routing logic, your team only has to maintain ONE chat function. If you want to add a 5th agent later (e.g., "Market Pricing Agent"), you don't need to write any new database or LLM code. You just add the new name to the dictionary at the top of the file!
- **Frontend Simplicity:** The frontend team only needs to hit *one* generic chat endpoint. They just swap out the `"agent_type"` string depending on what button the user clicked in the UI (like your floating robot idea).

## 2. Plant Image Analyzer (`plant_service.py`)

### What it does
This service coordinates the complex multi-step process of diagnosing a plant from a photo.

It sequentially:
1. Calls the **Kindwise API** to perform scientific disease recognition.
2. Formats that raw scientific output into a text block.
3. Calls a secondary **OpenRouter translation node** to convert the English scientific text into structured Georgian JSON.
4. **Crucially:** It passes the original raw image *alongside* the text to the translation node so the LLM can visually identify the plant's common name if Kindwise fails to recognize it.
5. If the primary Kindwise pipeline fails, it catches the error and silently routes the image to the `fallback_api_handler` in `helpers/LLM_fallback.py`.

### Why we did it this way
- **Data Structuring:** Kindwise provides amazing data, but it's English and unstructured for our specific UI needs. The translation node ensures the frontend receives a perfect Georgian JSON object every time.
- **High Availability:** Hackathon demos break. By implementing the fallback architecture, if Kindwise goes down or you run out of credits during the presentation, the OpenRouter vision model instantly takes over and provides a diagnosis using the exact same JSON schema. The user (and judges) will never know the primary API failed!
