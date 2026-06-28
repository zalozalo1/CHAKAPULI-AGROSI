from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from models.plant import Plant, PlantTip


PLANT_SEED = [
    {
        "id": "grapevine",
        "name_en": "Grapevine",
        "name_ka": "Grapevine",
        "emoji": "\U0001f347",
        "category": "Fruit",
        "season_en": "Spring - Autumn",
        "season_ka": "Spring - Autumn",
        "difficulty": "medium",
        "water": "Moderate",
        "sunlight": "Full sun",
        "color": "#7C5CFF",
        "description_en": "Georgia is the cradle of wine with over 8,000 years of viticulture. Grapevines thrive in Kakheti and across the country.",
        "description_ka": "Georgia is the cradle of wine with over 8,000 years of viticulture. Grapevines thrive in Kakheti and across the country.",
        "tips": [
            "Prune in late winter before buds swell.",
            "Train vines on trellises for airflow.",
            "Watch for mildew in humid weeks.",
        ],
    },
    {
        "id": "hazelnut",
        "name_en": "Hazelnut",
        "name_ka": "Hazelnut",
        "emoji": "\U0001f330",
        "category": "Nut",
        "season_en": "Autumn harvest",
        "season_ka": "Autumn harvest",
        "difficulty": "easy",
        "water": "Moderate",
        "sunlight": "Full / partial sun",
        "color": "#C98A3B",
        "description_en": "Hazelnuts are a key export crop of western Georgia, especially Samegrelo and Guria.",
        "description_ka": "Hazelnuts are a key export crop of western Georgia, especially Samegrelo and Guria.",
        "tips": [
            "Plant several varieties for cross-pollination.",
            "Keep the base clear of weeds.",
            "Harvest when husks turn brown.",
        ],
    },
    {
        "id": "tea",
        "name_en": "Tea",
        "name_ka": "Tea",
        "emoji": "\U0001f375",
        "category": "Beverage crop",
        "season_en": "Spring - Summer",
        "season_ka": "Spring - Summer",
        "difficulty": "medium",
        "water": "High",
        "sunlight": "Partial sun",
        "color": "#2FA36B",
        "description_en": "The humid subtropical west, especially Adjara and Guria, is famous for Georgian tea plantations.",
        "description_ka": "The humid subtropical west, especially Adjara and Guria, is famous for Georgian tea plantations.",
        "tips": [
            "Pick the top two leaves and a bud.",
            "Acidic soil keeps bushes healthy.",
            "Shade young plants in their first year.",
        ],
    },
    {
        "id": "citrus",
        "name_en": "Citrus",
        "name_ka": "Citrus",
        "emoji": "\U0001f34a",
        "category": "Fruit",
        "season_en": "Autumn - Winter",
        "season_ka": "Autumn - Winter",
        "difficulty": "medium",
        "water": "Moderate",
        "sunlight": "Full sun",
        "color": "#F39C12",
        "description_en": "Mandarins, oranges and lemons grow along the warm Black Sea coast of Adjara.",
        "description_ka": "Mandarins, oranges and lemons grow along the warm Black Sea coast of Adjara.",
        "tips": [
            "Protect from frost with covers.",
            "Feed with nitrogen in spring.",
            "Harvest mandarins from November.",
        ],
    },
    {
        "id": "wheat",
        "name_en": "Wheat",
        "name_ka": "Wheat",
        "emoji": "\U0001f33e",
        "category": "Grain",
        "season_en": "Autumn sow - Summer reap",
        "season_ka": "Autumn sow - Summer reap",
        "difficulty": "easy",
        "water": "Low",
        "sunlight": "Full sun",
        "color": "#D4A017",
        "description_en": "Ancient Georgian wheat varieties like Dika and Zanduri grow on the plains of Kartli and Javakheti.",
        "description_ka": "Ancient Georgian wheat varieties like Dika and Zanduri grow on the plains of Kartli and Javakheti.",
        "tips": [
            "Sow in autumn for a strong root system.",
            "Rotate with legumes to enrich soil.",
            "Reap when stalks are golden and dry.",
        ],
    },
    {
        "id": "tomato",
        "name_en": "Tomato",
        "name_ka": "Tomato",
        "emoji": "\U0001f345",
        "category": "Vegetable",
        "season_en": "Late spring - Summer",
        "season_ka": "Late spring - Summer",
        "difficulty": "easy",
        "water": "Regular",
        "sunlight": "Full sun",
        "color": "#E74C3C",
        "description_en": "A garden staple across Georgia, perfect for fresh salads and homemade sauces.",
        "description_ka": "A garden staple across Georgia, perfect for fresh salads and homemade sauces.",
        "tips": [
            "Stake plants to support heavy fruit.",
            "Water at the base, not the leaves.",
            "Remove side shoots for bigger fruit.",
        ],
    },
    {
        "id": "maize",
        "name_en": "Maize",
        "name_ka": "Maize",
        "emoji": "\U0001f33d",
        "category": "Grain",
        "season_en": "Spring - Autumn",
        "season_ka": "Spring - Autumn",
        "difficulty": "easy",
        "water": "Regular",
        "sunlight": "Full sun",
        "color": "#F1C40F",
        "description_en": "Maize is the heart of western Georgian cuisine, the base of mchadi and ghomi.",
        "description_ka": "Maize is the heart of western Georgian cuisine, the base of mchadi and ghomi.",
        "tips": [
            "Sow in blocks for good pollination.",
            "Hill soil around stalks for stability.",
            "Harvest when kernels are milky-firm.",
        ],
    },
    {
        "id": "blueberry",
        "name_en": "Blueberry",
        "name_ka": "Blueberry",
        "emoji": "\U0001fad0",
        "category": "Berry",
        "season_en": "Summer",
        "season_ka": "Summer",
        "difficulty": "hard",
        "water": "High",
        "sunlight": "Full sun",
        "color": "#3F6FD1",
        "description_en": "A fast-growing export berry, increasingly cultivated in western Georgian lowlands.",
        "description_ka": "A fast-growing export berry, increasingly cultivated in western Georgian lowlands.",
        "tips": [
            "Needs acidic soil (pH 4.5-5.5).",
            "Mulch with pine bark to keep moisture.",
            "Net the bushes against birds.",
        ],
    },
]


async def list_plants(db: AsyncSession) -> list[Plant]:
    result = await db.execute(select(Plant).options(selectinload(Plant.tips)).order_by(Plant.name_en))
    return list(result.scalars().all())


async def get_plant(db: AsyncSession, plant_id: str) -> Plant | None:
    result = await db.execute(
        select(Plant).options(selectinload(Plant.tips)).where(Plant.id == plant_id)
    )
    return result.scalar_one_or_none()


async def seed_plants(db: AsyncSession) -> None:
    for item in PLANT_SEED:
        tips = item["tips"]
        values = {key: value for key, value in item.items() if key != "tips"}
        plant = await db.get(Plant, item["id"])
        if plant:
            for key, value in values.items():
                setattr(plant, key, value)
            await db.execute(delete(PlantTip).where(PlantTip.plant_id == plant.id))
        else:
            plant = Plant(**values)
            db.add(plant)

        for index, tip in enumerate(tips):
            db.add(
                PlantTip(
                    plant_id=item["id"],
                    text_en=tip,
                    text_ka=tip,
                    position=index,
                )
            )

    await db.commit()
