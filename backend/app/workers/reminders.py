import asyncio
import logging

from app.db.session import AsyncSessionLocal, close_database_connection
from app.services.business import deliver_due


async def run():
    try:
        while True:
            try:
                async with AsyncSessionLocal() as db:
                    await deliver_due(db)
            except Exception:
                logging.getLogger(__name__).error("Reminder delivery failed; retrying next cycle")
            await asyncio.sleep(30)
    finally:
        await close_database_connection()


if __name__ == "__main__":
    asyncio.run(run())
