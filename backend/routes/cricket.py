from typing import Literal

from fastapi import APIRouter, HTTPException, Query

from backend.services.cricket_service import get_current_matches


router = APIRouter(prefix="/cricket", tags=["Cricket"])


@router.get("/matches")
def get_matches(
    status: Literal["all", "live", "upcoming", "completed"] = Query(default="all")
):
    try:
        matches = get_current_matches()
        formatted_matches = []

        for match in matches:
            if match.get("matchEnded"):
                match_status = "completed"
            elif match.get("matchStarted"):
                match_status = "live"
            else:
                match_status = "upcoming"

            if status != "all" and match_status != status:
                continue

            formatted_matches.append({
                "id": match.get("id"),
                "name": match.get("name"),
                "match_type": match.get("matchType"),
                "status": match.get("status"),
                "match_status": match_status,
                "teams": match.get("teams", []),
                "team_info": match.get("teamInfo", []),
                "score": match.get("score", []),
                "venue": match.get("venue"),
                "date": match.get("date"),
                "date_time_gmt": match.get("dateTimeGMT")
            })

        return {
            "total": len(formatted_matches),
            "filter": status,
            "matches": formatted_matches
        }

    except ValueError as error:
        raise HTTPException(status_code=503, detail=str(error))

    except Exception:
        raise HTTPException(
            status_code=502,
            detail="Unable to fetch cricket matches."
        )
