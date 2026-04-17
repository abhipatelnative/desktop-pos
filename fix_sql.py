
import os

input_path = r'd:\migrations\supabase_backup_2026-04-15T17-11-52.sql'
output_path = r'd:\migrations\supabase_backup_fixed.sql'

print(f"Opening {input_path}...")
with open(input_path, 'r', encoding='utf-8') as f:
    sql = f.read()

print("Sanitizing SQL...")
# Fix array syntax
sql = sql.replace("'[]'", "'{}'")
sql = sql.replace("'[\"", "'{\"")
sql = sql.replace("\"]'", "\"} '")

# Comment out transaction blocks
sql = sql.replace("\nBEGIN;", "\n-- BEGIN;")
sql = sql.replace("\nCOMMIT;", "\n-- COMMIT;")

# Also handle cases where there might be spaces
sql = sql.replace("\nBEGIN ;", "\n-- BEGIN ;")
sql = sql.replace("\nCOMMIT ;", "\n-- COMMIT ;")

print(f"Writing fixed SQL to {output_path}...")
with open(output_path, 'w', encoding='utf-8') as f:
    f.write(sql)

print("Migration file sanitized successfully!")
