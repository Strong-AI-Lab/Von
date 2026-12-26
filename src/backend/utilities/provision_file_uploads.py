"""Preview or provision the shared vocabulary required for private uploads."""

import argparse
import json

from pymongo.errors import PyMongoError

from ..security.access_control import bypass_access_control
from ..services import concept_service
from ..services.computer_file_copy_service import (
    FILE_COPY_TYPE_ID,
    FileCopyTypeUnavailable,
    read_upload_type,
)
from ..vontology.utils_vontology import THING_PRIMARY_ID

INFORMATION = "#V#store_of_information"


def provision_file_uploads(*, apply: bool = False, approved: bool = False) -> dict:
    """Operator entry point. Do not repair existing nodes or relink orphans."""
    if apply and not approved:
        raise ValueError("Applying requires --approved")
    with bypass_access_control():
        if read_upload_type(FILE_COPY_TYPE_ID):
            return {"ready": True, "missing": []}
        parent = INFORMATION if read_upload_type(INFORMATION) else THING_PRIMARY_ID
        plan = []
        if parent == THING_PRIMARY_ID and not read_upload_type(parent):
            plan.append((parent, "Thing", []))
        plan.append((FILE_COPY_TYPE_ID, "Computer File Copy", [parent]))
        if not apply:
            return {
                "ready": False,
                "missing": [key for key, _, _ in plan],
                "parent": parent,
            }
        for key, name, parents in plan:
            concept_service.create_concept(
                concept_id=key,
                name=name,
                parent_concept_ids=parents,
                create_as_instance=False,
                visibility_scope_mode=concept_service.CONCEPT_SCOPE_GLOBAL_GENERAL,
                maintain_relationship_inverses=False,
                resolve_visibility_from_event_namespace=False,
            )
            doc = read_upload_type(key)
            if not doc or doc["relationships"].get("is_a_type_of") != parents:
                raise RuntimeError(f"Could not verify {key}")
        return {"ready": True, "missing": [], "created": [key for key, _, _ in plan]}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Create missing types")
    parser.add_argument(
        "--approved", action="store_true", help="Approve the global definitions"
    )
    args = parser.parse_args()
    try:
        report = provision_file_uploads(apply=args.apply, approved=args.approved)
    except FileCopyTypeUnavailable as exc:
        parser.error(f"Incompatible upload prerequisite {exc}")
    except ValueError as exc:
        parser.error(str(exc))
    except (concept_service.ConceptServiceError, PyMongoError, RuntimeError):
        parser.error("Setup incomplete. Preview the current state before retrying.")
    print(json.dumps(report))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
