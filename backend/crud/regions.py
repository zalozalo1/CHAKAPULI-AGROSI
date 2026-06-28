from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from models.region import GeorgianRegion


async def get_region_data(db: AsyncSession, query: str) -> GeorgianRegion | None:
    q = query.lower().strip()
    result = await db.execute(
        select(GeorgianRegion)
        .where(
            or_(
                GeorgianRegion.name_en.ilike(f"%{q}%"),
                GeorgianRegion.name_ka.ilike(f"%{q}%"),
                GeorgianRegion.aliases.ilike(f"%{q}%"),
            )
        )
        .limit(1)
    )
    return result.scalar_one_or_none()


async def seed_regions(db: AsyncSession) -> None:
    regions = [
        {
            "name_en": "Kakheti",
            "name_ka": "Kakheti",
            "aliases": "kakheti,kakhetia",
            "climate": "Semi-arid continental. Hot dry summers and mild winters.",
            "soil_types": "Chernozem and alluvial soils in the Alazani valley.",
            "avg_temp_c": "1C Jan - 25C Aug",
            "annual_rainfall_mm": "400-600mm",
            "primary_crops": "Grapes, wheat, sunflower, pomegranate, peach, hazelnut.",
            "agricultural_notes": "Georgia's primary wine-producing region.",
            "common_risks": "Summer drought, hail, late spring frost, grapevine diseases.",
        },
        {
            "name_en": "Imereti",
            "name_ka": "Imereti",
            "aliases": "imereti,imeretia",
            "climate": "Humid subtropical transitional. Warm summers and mild wet winters.",
            "soil_types": "Red clay loam and brown forest soils.",
            "avg_temp_c": "4C Jan - 22C Jul",
            "annual_rainfall_mm": "900-1300mm",
            "primary_crops": "Grapes, hazelnuts, maize, tea, vegetables.",
            "agricultural_notes": "Known for qvevri wine and hazelnuts.",
            "common_risks": "Fungal diseases, excessive rainfall, root rot, landslides.",
        },
        {
            "name_en": "Adjara",
            "name_ka": "Adjara",
            "aliases": "adjara,ajara,adjaria",
            "climate": "Humid subtropical with heavy rainfall year-round.",
            "soil_types": "Yellow-red laterite soils near the coast, brown forest soils inland.",
            "avg_temp_c": "6C Jan - 23C Aug",
            "annual_rainfall_mm": "1500-2800mm",
            "primary_crops": "Tea, citrus, hazelnuts, bamboo, corn, tobacco.",
            "agricultural_notes": "Subtropical crops thrive in the coastal climate.",
            "common_risks": "Excess humidity, fungal outbreaks, erosion, flooding.",
        },
        {
            "name_en": "Guria",
            "name_ka": "Guria",
            "aliases": "guria,guriya",
            "climate": "Humid subtropical, slightly drier than Adjara.",
            "soil_types": "Red clay and alluvial soils.",
            "avg_temp_c": "5C Jan - 23C Jul",
            "annual_rainfall_mm": "1200-1800mm",
            "primary_crops": "Hazelnuts, tea, corn, tangerines, persimmon.",
            "agricultural_notes": "Hazelnut cultivation is dominant.",
            "common_risks": "Fungal diseases, hazelnut pests, spring floods.",
        },
        {
            "name_en": "Samegrelo-Zemo Svaneti",
            "name_ka": "Samegrelo-Zemo Svaneti",
            "aliases": "samegrelo,zemo svaneti,svaneti",
            "climate": "Humid subtropical in lowlands, alpine in Svaneti highlands.",
            "soil_types": "Alluvial soils in lowlands, rocky mountain soils in highlands.",
            "avg_temp_c": "-5C Jan highland - 24C Jul lowland",
            "annual_rainfall_mm": "1000-1800mm",
            "primary_crops": "Corn, tea, hazelnuts, potatoes, cattle, alpine grasses.",
            "agricultural_notes": "Fertile Kolkheti lowlands and short highland growing seasons.",
            "common_risks": "Heavy snow, flooding, waterlogging, fungal issues.",
        },
        {
            "name_en": "Shida Kartli",
            "name_ka": "Shida Kartli",
            "aliases": "shida kartli,inner kartli,kartli",
            "climate": "Continental. Cold winters and hot dry summers.",
            "soil_types": "Chernozem and dark gray forest soils.",
            "avg_temp_c": "0C Jan - 24C Jul",
            "annual_rainfall_mm": "450-650mm",
            "primary_crops": "Wheat, barley, sunflower, vegetables, grapes.",
            "agricultural_notes": "Major grain-growing region.",
            "common_risks": "Late spring frosts, summer drought, wind erosion.",
        },
        {
            "name_en": "Kvemo Kartli",
            "name_ka": "Kvemo Kartli",
            "aliases": "kvemo kartli,lower kartli",
            "climate": "Dry continental to semi-arid. Hot summers and cold winters.",
            "soil_types": "Chestnut and gray-brown soils, partially saline.",
            "avg_temp_c": "-1C Jan - 26C Jul",
            "annual_rainfall_mm": "300-500mm",
            "primary_crops": "Wheat, barley, vegetables, grapes.",
            "agricultural_notes": "Irrigation is essential in one of Georgia's driest regions.",
            "common_risks": "Drought, soil salinity, dust storms, extreme summer heat.",
        },
        {
            "name_en": "Samtskhe-Javakheti",
            "name_ka": "Samtskhe-Javakheti",
            "aliases": "samtskhe,javakheti",
            "climate": "Cold highland continental. Very cold winters and cool summers.",
            "soil_types": "Volcanic highland soils and dark meadow soils around lakes.",
            "avg_temp_c": "-8C Jan - 18C Jul",
            "annual_rainfall_mm": "450-700mm",
            "primary_crops": "Potatoes, rye, barley, livestock, dairy.",
            "agricultural_notes": "Short frost-free growing season; known for potatoes.",
            "common_risks": "Late and early frosts, hail, waterlogging.",
        },
        {
            "name_en": "Mtskheta-Mtianeti",
            "name_ka": "Mtskheta-Mtianeti",
            "aliases": "mtskheta,mtianeti,kazbegi",
            "climate": "Continental in valleys, alpine in Caucasus highlands.",
            "soil_types": "Gray forest soils in valleys, rocky alpine soils at altitude.",
            "avg_temp_c": "-4C Jan - 20C Jul",
            "annual_rainfall_mm": "550-850mm",
            "primary_crops": "Potatoes, vegetables, livestock, honey.",
            "agricultural_notes": "Subsistence farming dominates in mountain areas.",
            "common_risks": "Frost, avalanches, short growing seasons, limited arable land.",
        },
        {
            "name_en": "Racha-Lechkhumi and Kvemo Svaneti",
            "name_ka": "Racha-Lechkhumi and Kvemo Svaneti",
            "aliases": "racha,lechkhumi,racha-lechkhumi,kvemo svaneti",
            "climate": "Continental mountain climate with cold snowy winters.",
            "soil_types": "Brown mountain-forest soils and rocky terrain.",
            "avg_temp_c": "-3C Jan - 21C Jul",
            "annual_rainfall_mm": "700-1100mm",
            "primary_crops": "Grapes, walnuts, corn, potatoes.",
            "agricultural_notes": "Known for Khvanchkara wine and small-scale valley farming.",
            "common_risks": "Frost damage, short growing season, difficult terrain.",
        },
        {
            "name_en": "Tbilisi",
            "name_ka": "Tbilisi",
            "aliases": "tbilisi,tblisi,capital",
            "climate": "Semi-arid continental with warm summers and mild winters.",
            "soil_types": "Urban and peri-urban soils, with alluvial soils near the Mtkvari river.",
            "avg_temp_c": "1C Jan - 26C Jul",
            "annual_rainfall_mm": "450-550mm",
            "primary_crops": "Urban gardens, fruit trees, small market gardens.",
            "agricultural_notes": "Primarily urban with some peri-urban agriculture.",
            "common_risks": "Urban heat island effect, air pollution, limited agricultural land.",
        },
        {
            "name_en": "Abkhazia",
            "name_ka": "Abkhazia",
            "aliases": "abkhazia,abkhazeti",
            "climate": "Humid subtropical, similar to Adjara but slightly cooler.",
            "soil_types": "Red-yellow laterite and alluvial soils near the coast.",
            "avg_temp_c": "5C Jan - 23C Aug",
            "annual_rainfall_mm": "1200-1700mm",
            "primary_crops": "Citrus, hazelnuts, tea, grapes, tobacco.",
            "agricultural_notes": "Historically a major agricultural area.",
            "common_risks": "Fungal diseases due to humidity and infrastructure uncertainty.",
        },
    ]

    for item in regions:
        existing = await db.execute(select(GeorgianRegion).where(GeorgianRegion.name_en == item["name_en"]))
        if not existing.scalar_one_or_none():
            db.add(GeorgianRegion(**item))
    await db.commit()
