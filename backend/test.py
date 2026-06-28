"""
Test code for LLM fallback, making sure it outputs in the specified JSON format.
This is a standalone test script for validating the backend architecture without spinning up a full server.
It provides a configuration switch (TEST_MODE) to isolate and test specific modules (like image analysis or chat persistence).
"""

import json
import asyncio
from services.plant_service import analyze_plant_image

from database.database import init_db, AsyncSessionLocal
from database.crud import create_chat_session, get_sessions_for_user
from services.chat_service import universal_agent_chat

async def main():
    # --- Configuration Switch ---
    # Set this to "plant_analyzer" to test the image API
    # Set this to "chatbot" to test the universal agricultural chatbot router
    # Set this to "executor_test" to test exeuctor loop and tool calling
    TEST_MODE = "executor_test" 
    
    # Mock User ID for testing the database
    MOCK_USER_ID = "test_user_999"

    # Simulated data from the user's profile
    dummy_user_data = {
        "region": "Kakheti",
        "soil_type": "Clay loam",
        "experience_level": "Beginner",
        "plot_size": "0.5 Hectares"
    }

    if TEST_MODE == "plant_analyzer":
        image_path = r"backend\unhealthy_plant.jpg"
        
        print("=== Testing Primary API (if key is valid) ===")
        result = await analyze_plant_image(image_path, force_fallback=True, user_data=dummy_user_data)
        
        print("\n=== FINAL RESULT ===")
        print(json.dumps(result, indent=2, ensure_ascii=False))
        
    elif TEST_MODE == "chatbot":
        print("=== Testing Universal Chatbot Router ===")
        
        await init_db()
        
        async with AsyncSessionLocal() as db:
            # --- TEST 1: MAIN AGENT ---
            print("\n[TEST 1: Creating Main Agent Chat]")
            main_session = await create_chat_session(db, user_id=MOCK_USER_ID, agent_type="main_agent")
            
            test_msg_1 = "I want to start planting some tomatoes. Any quick advice?"
            print(f"User: '{test_msg_1}'")
            response_1 = await universal_agent_chat(db, main_session.id, "main_agent", test_msg_1, dummy_user_data)
            print(f"Main Agent: {response_1}")
            
            # --- TEST 2: PLANT SPECIALIST AGENT ---
            print("\n[TEST 2: Creating Plant Specialist Chat]")
            spec_session = await create_chat_session(db, user_id=MOCK_USER_ID, agent_type="plant_specialist")
            
            test_msg_2 = "My tomato leaves are turning yellow with brown spots. What is happening?"
            print(f"User: '{test_msg_2}'")
            response_2 = await universal_agent_chat(db, spec_session.id, "plant_specialist", test_msg_2, dummy_user_data)
            print(f"Plant Specialist: {response_2}")
            
            # --- VERIFY SESSIONS ---
            print("\n=== FETCHING ALL SESSIONS FOR USER ===")
            user_sessions = await get_sessions_for_user(db, MOCK_USER_ID)
            for s in user_sessions:
                print(f"- Session ID: {s.id} | Agent: {s.agent_type}")

    elif TEST_MODE == "executor_test":
        """
        EXECUTOR TEST
        Validates that the executor action loop fires correctly for both:
          1. DB Query  — asking about a specific Georgian region should trigger action: "query"
                         and the executor should fetch & inject the DB result before responding.
          2. Web Search — asking about a live/recent topic should trigger action: "web_search"
                         and the executor should run a DuckDuckGo search and inject results.

        Switch TEST_MODE = "executor_test" to run this.
        Both tests use the region_agent since it is configured to ALWAYS query before talking.
        """
        print("=== Testing Executor Action Loop ===\n")

        await init_db()

        async with AsyncSessionLocal() as db:

            # --- TEST 1: DB QUERY ACTION ---
            # Asking about Adjara — the region agent is instructed to always fire a "query" first.
            print("[TEST 1: DB Query — Adjara region data]")
            session_1 = await create_chat_session(db, user_id=MOCK_USER_ID, agent_type="region_agent")
            msg_1 = "Tell me about farming conditions in Adjara."
            print(f"User: '{msg_1}'")
            response_1 = await universal_agent_chat(db, session_1.id, "region_agent", msg_1, dummy_user_data)
            print(f"\nAgent (Georgian): {response_1}\n")
            print("-" * 60)

            # --- TEST 2: WEB SEARCH ACTION ---
            # Asking about a current/live topic — no region name, forces web_search.
            print("\n[TEST 2: Web Search — current tomato disease outbreaks]")
            session_2 = await create_chat_session(db, user_id=MOCK_USER_ID, agent_type="main_agent")
            msg_2 = "Are there any recent tomato late blight outbreaks in Georgia this year? I need the latest info."
            print(f"User: '{msg_2}'")
            response_2 = await universal_agent_chat(db, session_2.id, "main_agent", msg_2, dummy_user_data)
            print(f"\nAgent (Georgian): {response_2}\n")

if __name__ == "__main__":
    asyncio.run(main())