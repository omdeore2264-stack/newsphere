from backend.services.cricket_service import get_current_matches

matches = get_current_matches()

if matches:
    print("AVAILABLE MATCH FIELDS:")
    print(list(matches[0].keys()))
else:
    print("No match data available.")
