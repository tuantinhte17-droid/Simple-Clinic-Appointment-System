from dotenv import load_dotenv
load_dotenv()

from app.database import init_db, seed_db, get_db_url

print(f"Connecting to PostgreSQL: {get_db_url()}")

print("Initializing Schema (PostgreSQL)...")
init_db()
print("✓ Schema initialized.")

print("Seeding Initial Data (PostgreSQL)...")
seed_db()
print("✓ Data seeded successfully.")