from backend.services.cricket_service import get_current_matches

try:
    matches = get_current_matches()

    print("API STATUS: SUCCESS")
    print("TOTAL MATCHES:", len(matches))

    if matches:
        match = matches[0]
        print("MATCH:", match.get("name", "N/A"))
        print("STATUS:", match.get("status", "N/A"))
        print("SCORE:", match.get("score", []))
    else:
        print("No current matches returned.")

except Exception as error:
    print("API TEST FAILED")
    print("ERROR TYPE:", type(error).__name__)

    if hasattr(error, "response"):
        print("HTTP STATUS:", error.response.status_code)
